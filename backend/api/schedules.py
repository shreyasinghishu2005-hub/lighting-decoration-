"""API routes for local offline-first scheduling automation."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.api.schemas import ScheduleCreateRequest
from backend.database.connection import get_db
from backend.database.models import Schedule, ScheduleAction
from backend.services import monitoring_service, scheduler_service
from backend.services.realtime_hub import realtime_hub

router = APIRouter(prefix="/api/schedules", tags=["schedules"])


def _serialize_schedule(sched: Schedule) -> dict:
    return {
        "id": sched.id,
        "name": sched.name,
        "schedule_type": sched.schedule_type,
        "trigger_time": sched.trigger_time,
        "effective_time": scheduler_service.resolve_effective_trigger_time(sched),
        "solar_event": sched.solar_event,
        "solar_offset_min": sched.solar_offset_min,
        "days_of_week": sched.days_of_week,
        "festival_date": sched.festival_date,
        "target_mode": sched.target_mode,
        "target_quantity": sched.target_quantity,
        "selection_method": sched.selection_method,
        "is_enabled": sched.is_enabled,
        "offline_capable": sched.offline_capable,
        "last_run_at": sched.last_run_at.isoformat() if sched.last_run_at else None,
        "actions": [
            {
                "id": act.id,
                "zone_id": act.zone_id,
                "target_lights": act.target_lights,
                "action": act.action,
                "brightness": act.brightness,
                "rgb_color": act.rgb_color,
                "delay_seconds": act.delay_seconds,
                "step_order": act.step_order,
            }
            for act in sorted(sched.actions, key=lambda a: a.step_order)
        ],
    }


@router.get("")
def list_schedules(db: Session = Depends(get_db)):
    """List stored local schedules along with offline astronomical sunrise/sunset times."""
    schedules = list(db.scalars(select(Schedule).order_by(Schedule.id)))
    return {
        "solar": scheduler_service.get_local_solar_times(),
        "schedules": [_serialize_schedule(s) for s in schedules],
    }


@router.post("")
async def create_schedule(payload: ScheduleCreateRequest, db: Session = Depends(get_db)):
    """Create a Daily, Weekly, Festival, Sunrise/Sunset, Sequence, or Quantity schedule."""
    sched = Schedule(
        name=payload.name,
        schedule_type=payload.schedule_type.upper(),
        trigger_time=payload.trigger_time,
        solar_event=payload.solar_event.upper() if payload.solar_event else None,
        solar_offset_min=payload.solar_offset_min,
        days_of_week=payload.days_of_week,
        festival_date=payload.festival_date,
        target_mode=payload.target_mode.upper() if payload.target_mode else None,
        target_quantity=payload.target_quantity,
        selection_method=payload.selection_method.upper() if payload.selection_method else "ZONE_WISE",
        is_enabled=payload.is_enabled,
        offline_capable=True,
    )
    db.add(sched)
    db.flush()

    if payload.actions:
        for idx, act in enumerate(payload.actions, start=1):
            db.add(
                ScheduleAction(
                    schedule_id=sched.id,
                    zone_id=act.zone_id,
                    target_lights=act.target_lights,
                    action=act.action.upper(),
                    brightness=act.brightness,
                    rgb_color=act.rgb_color,
                    delay_seconds=act.delay_seconds,
                    step_order=idx,
                )
            )
    elif payload.target_quantity is not None:
        db.add(
            ScheduleAction(
                schedule_id=sched.id,
                zone_id=None,
                target_lights=[],
                action="QUANTITY",
                brightness=95,
                rgb_color="#FFB347",
                delay_seconds=0,
                step_order=1,
            )
        )

    db.commit()
    db.refresh(sched)
    serialized = _serialize_schedule(sched)
    await realtime_hub.broadcast("schedule_created", serialized)
    return serialized


@router.post("/{schedule_id}/toggle")
async def toggle_schedule(schedule_id: int, db: Session = Depends(get_db)):
    """Enable or disable an existing schedule."""
    sched = db.scalar(select(Schedule).where(Schedule.id == schedule_id))
    if not sched:
        raise HTTPException(status_code=404, detail="Schedule not found.")
    sched.is_enabled = not sched.is_enabled
    db.commit()
    db.refresh(sched)
    serialized = _serialize_schedule(sched)
    await realtime_hub.broadcast("schedule_updated", serialized)
    return serialized


@router.post("/{schedule_id}/run")
async def run_schedule_now(schedule_id: int, db: Session = Depends(get_db)):
    """Immediately execute a schedule for testing or manual sequence override."""
    sched = db.scalar(select(Schedule).where(Schedule.id == schedule_id))
    if not sched:
        raise HTTPException(status_code=404, detail="Schedule not found.")
    outcome = scheduler_service.execute_schedule(db, sched, source="MANUAL_SCHEDULE_TRIGGER")
    overview = monitoring_service.get_system_overview(db)
    await realtime_hub.broadcast("schedule_executed", overview)
    return outcome


@router.delete("/{schedule_id}")
async def delete_schedule(schedule_id: int, db: Session = Depends(get_db)):
    """Delete a schedule."""
    sched = db.scalar(select(Schedule).where(Schedule.id == schedule_id))
    if not sched:
        raise HTTPException(status_code=404, detail="Schedule not found.")
    db.delete(sched)
    db.commit()
    await realtime_hub.broadcast("schedule_deleted", {"id": schedule_id})
    return {"deleted": True, "id": schedule_id}
