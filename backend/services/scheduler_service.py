"""Local offline-capable lighting scheduler with solar sunrise/sunset calculation."""

from __future__ import annotations

import asyncio
import os
from datetime import date, datetime, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo

from astral import LocationInfo
from astral.sun import sun
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.database.connection import SessionLocal
from backend.database.models import Schedule, ScheduleAction
from backend.services import lighting_service
from backend.services.realtime_hub import realtime_hub

DAY_NAMES = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"]


def get_local_solar_times(target_date: date | None = None) -> dict[str, str]:
    """Compute local sunrise & sunset HH:MM strings completely offline via Astral."""
    tz_name = os.getenv("SMARTGLOW_TIMEZONE", "Asia/Kolkata")
    lat = float(os.getenv("SMARTGLOW_LATITUDE", "28.6139"))
    lon = float(os.getenv("SMARTGLOW_LONGITUDE", "77.2090"))
    tz = ZoneInfo(tz_name)
    day = target_date or datetime.now(tz).date()
    loc = LocationInfo("SmartGlow Site", "Local", tz_name, lat, lon)
    solar = sun(loc.observer, date=day, tzinfo=tz)
    return {
        "sunrise": solar["sunrise"].strftime("%H:%M"),
        "sunset": solar["sunset"].strftime("%H:%M"),
        "timezone": tz_name,
    }


def resolve_effective_trigger_time(schedule: Schedule, ref_date: date | None = None) -> str | None:
    """Resolve HH:MM trigger time for fixed or solar schedules."""
    if schedule.schedule_type == "SUNRISE_SUNSET" and schedule.solar_event:
        solar = get_local_solar_times(ref_date)
        base_str = solar["sunrise"] if schedule.solar_event.upper() == "SUNRISE" else solar["sunset"]
        base_dt = datetime.strptime(base_str, "%H:%M") + timedelta(minutes=schedule.solar_offset_min or 0)
        return base_dt.strftime("%H:%M")
    return schedule.trigger_time


def is_schedule_due(schedule: Schedule, now_local: datetime) -> bool:
    """Determine if a schedule matches the current minute and has not yet run in this minute."""
    if not schedule.is_enabled:
        return False

    today_str = now_local.strftime("%Y-%m-%d")
    weekday_code = DAY_NAMES[now_local.weekday()]

    if schedule.schedule_type == "FESTIVAL" and schedule.festival_date:
        if schedule.festival_date != today_str:
            return False
    elif schedule.schedule_type == "WEEKLY" and schedule.days_of_week:
        if weekday_code not in schedule.days_of_week:
            return False

    effective_hhmm = resolve_effective_trigger_time(schedule, now_local.date())
    if not effective_hhmm or effective_hhmm != now_local.strftime("%H:%M"):
        return False

    if schedule.last_run_at is not None:
        last_run = schedule.last_run_at
        if last_run.tzinfo is None:
            last_run = last_run.replace(tzinfo=timezone.utc)
        last_local = last_run.astimezone(now_local.tzinfo)
        if last_local.strftime("%Y-%m-%d %H:%M") == now_local.strftime("%Y-%m-%d %H:%M"):
            return False
    return True


def execute_schedule(
    db: Session,
    schedule: Schedule,
    source: str = "SCHEDULER",
    run_at: datetime | None = None,
) -> dict[str, Any]:
    """Execute all ordered actions for a schedule, respecting Emergency OFF safety lock."""
    cfg = lighting_service.get_runtime_config(db)
    if cfg.get("emergency_off"):
        return {
            "schedule_id": schedule.id,
            "name": schedule.name,
            "executed": False,
            "reason": "Blocked by active Emergency OFF latch",
        }

    results: list[dict[str, Any]] = []
    ordered_actions = sorted(schedule.actions, key=lambda a: a.step_order)

    if schedule.target_quantity is not None and not ordered_actions:
        results.append(
            lighting_service.select_quantity(
                db=db,
                quantity=schedule.target_quantity,
                method=schedule.selection_method or "ZONE_WISE",
                source=source,
            )
        )

    for action_row in ordered_actions:
        act = action_row.action.upper()
        if act == "QUANTITY":
            qty = schedule.target_quantity if schedule.target_quantity is not None else len(action_row.target_lights)
            results.append(
                lighting_service.select_quantity(
                    db=db,
                    quantity=qty,
                    method=schedule.selection_method or "ZONE_WISE",
                    brightness=action_row.brightness,
                    source=source,
                )
            )
        elif act == "MODE" and schedule.target_mode:
            results.append(
                lighting_service.activate_scene(
                    db=db,
                    scene_code=schedule.target_mode,
                    apply_to_selected_only=True,
                    source=source,
                )
            )
        elif action_row.zone_id and not action_row.target_lights:
            results.append(
                lighting_service.control_zone(
                    db=db,
                    zone_id=action_row.zone_id,
                    action=act,
                    brightness=action_row.brightness,
                    rgb_color=action_row.rgb_color,
                    source=source,
                )
            )
        elif action_row.target_lights:
            results.append(
                lighting_service.control_individual_lights(
                    db=db,
                    light_ids=list(action_row.target_lights),
                    action=act,
                    brightness=action_row.brightness,
                    rgb_color=action_row.rgb_color,
                    source=source,
                )
            )
        elif act == "OFF":
            results.append(lighting_service.master_control(db=db, action="ALL_OFF", source=source))

    schedule.last_run_at = (run_at or datetime.now(timezone.utc)).astimezone(timezone.utc)
    db.commit()
    return {
        "schedule_id": schedule.id,
        "name": schedule.name,
        "executed": True,
        "steps_executed": len(results),
        "results": results,
    }


def evaluate_due_schedules(db: Session, now_local: datetime | None = None) -> list[dict[str, Any]]:
    """Scan all enabled schedules on the local server and execute due items."""
    tz = ZoneInfo(os.getenv("SMARTGLOW_TIMEZONE", "Asia/Kolkata"))
    ref_time = now_local or datetime.now(tz)
    schedules = list(db.scalars(select(Schedule).where(Schedule.is_enabled.is_(True))))
    executed: list[dict[str, Any]] = []
    for sched in schedules:
        if is_schedule_due(sched, ref_time):
            executed.append(execute_schedule(db, sched, source="LOCAL_SCHEDULER", run_at=ref_time))
    return executed


class SchedulerRunner:
    """Async background loop running directly on Raspberry Pi / local server."""

    def __init__(self, poll_seconds: int = 15) -> None:
        self.poll_seconds = poll_seconds
        self._task: asyncio.Task | None = None
        self._running = False

    def start(self) -> None:
        if self._task is None or self._task.done():
            self._running = True
            self._task = asyncio.create_task(self._loop())

    async def stop(self) -> None:
        self._running = False
        if self._task is not None:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None

    async def _loop(self) -> None:
        while self._running:
            try:
                with SessionLocal() as db:
                    outcomes = evaluate_due_schedules(db)
                    if outcomes:
                        await realtime_hub.broadcast("schedule_executed", {"outcomes": outcomes})
            except Exception:
                pass
            await asyncio.sleep(self.poll_seconds)


scheduler_runner = SchedulerRunner()
