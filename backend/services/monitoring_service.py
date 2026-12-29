"""Energy telemetry, controller watchdog health, and system diagnostics."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from backend.database.models import CommandLog, Device, Light, Telemetry, Zone
from backend.services.lighting_service import get_runtime_config, get_selected_endpoint_ids


def _effective_light_watts(light: Light) -> float:
    """Compute realistic wattage accounting for PWM/RGB dimming vs switched AC circuits."""
    if not light.is_on or not light.is_installed:
        return 0.0
    if light.power_type == "AC":
        return light.wattage
    scale = 0.15 + 0.85 * (max(0, min(100, light.brightness)) / 100.0)
    return round(light.wattage * scale, 2)


def compute_energy_snapshot(db: Session) -> dict[str, Any]:
    """Calculate live AC/DC wattage, zone load breakdown, and recent telemetry series."""
    installed = list(db.scalars(select(Light).where(Light.is_installed.is_(True))))
    zones = list(db.scalars(select(Zone).order_by(Zone.zone_id)))

    ac_watts = 0.0
    dc_watts = 0.0
    active_count = 0
    zone_watts: dict[str, float] = {z.zone_id: 0.0 for z in zones}
    zone_active: dict[str, int] = {z.zone_id: 0 for z in zones}
    zone_installed: dict[str, int] = {z.zone_id: 0 for z in zones}

    for light in installed:
        zone_installed[light.zone_id] = zone_installed.get(light.zone_id, 0) + 1
        if light.is_on:
            active_count += 1
            zone_active[light.zone_id] = zone_active.get(light.zone_id, 0) + 1
            watts = _effective_light_watts(light)
            zone_watts[light.zone_id] = round(zone_watts.get(light.zone_id, 0.0) + watts, 1)
            if light.power_type == "AC":
                ac_watts += watts
            else:
                dc_watts += watts

    total_watts = round(ac_watts + dc_watts, 1)
    est_daily_kwh = round((total_watts * 5.0) / 1000.0, 2)
    est_monthly_cost_inr = round(est_daily_kwh * 30 * 7.5, 0)

    history = list(
        db.scalars(select(Telemetry).order_by(desc(Telemetry.recorded_at)).limit(20))
    )
    history_points = [
        {
            "timestamp": row.recorded_at.isoformat(),
            "power_watts": row.power_watts,
            "ac_watts": row.ac_watts,
            "dc_watts": row.dc_watts,
            "active_lights_count": row.active_lights_count,
        }
        for row in reversed(history)
    ]

    return {
        "total_watts": total_watts,
        "ac_watts": round(ac_watts, 1),
        "dc_watts": round(dc_watts, 1),
        "voltage_ac": 231.2,
        "voltage_dc": 12.04,
        "active_lights_count": active_count,
        "installed_lights_count": len(installed),
        "estimated_daily_kwh": est_daily_kwh,
        "estimated_monthly_cost_inr": est_monthly_cost_inr,
        "zone_breakdown": [
            {
                "zone_id": z.zone_id,
                "name": z.name,
                "active_lights": zone_active[z.zone_id],
                "installed_lights": zone_installed[z.zone_id],
                "power_watts": zone_watts[z.zone_id],
            }
            for z in zones
        ],
        "history": history_points,
    }


def record_telemetry_point(db: Session) -> Telemetry:
    """Persist a live telemetry sample for charts and audit history."""
    snap = compute_energy_snapshot(db)
    row = Telemetry(
        device_id="RPI5-CENTRAL",
        zone_id=None,
        power_watts=snap["total_watts"],
        ac_watts=snap["ac_watts"],
        dc_watts=snap["dc_watts"],
        voltage_ac=snap["voltage_ac"],
        voltage_dc=snap["voltage_dc"],
        active_lights_count=snap["active_lights_count"],
        temperature_c=41.8,
        online_status="ONLINE",
        recorded_at=datetime.now(timezone.utc),
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return row


def toggle_device_offline(db: Session, device_id: str, offline: bool) -> Device:
    """Simulate or clear an ESP32 controller disconnect to verify watchdog/safe-state recovery."""
    device = db.scalar(select(Device).where(Device.device_id == device_id))
    if not device:
        raise ValueError(f"Device '{device_id}' not found.")

    device.offline_simulated = offline
    device.status = "OFFLINE" if offline else "ONLINE"
    if not offline:
        device.last_heartbeat = datetime.now(timezone.utc)
    elif device.zone_id:
        # Watchdog failsafe forces zone lights to safe_state (OFF) when controller drops offline
        lights = db.scalars(select(Light).where(Light.zone_id == device.zone_id, Light.is_installed.is_(True)))
        for light in lights:
            if device.safe_state == "OFF":
                light.is_on = False
    db.commit()
    db.refresh(device)
    return device


def get_system_overview(db: Session) -> dict[str, Any]:
    """Assemble aggregated dashboard state for single-call hydration."""
    cfg = get_runtime_config(db)
    selected_ids = get_selected_endpoint_ids(db)
    energy = compute_energy_snapshot(db)
    devices = list(db.scalars(select(Device).order_by(Device.device_id)))
    online_devices = sum(1 for d in devices if d.status == "ONLINE")
    recent_logs = list(db.scalars(select(CommandLog).order_by(desc(CommandLog.created_at)).limit(12)))

    return {
        "runtime": cfg,
        "selected_endpoint_ids": selected_ids,
        "energy": energy,
        "devices_summary": {
            "total": len(devices),
            "online": online_devices,
            "offline": len(devices) - online_devices,
        },
        "recent_commands": [
            {
                "command_id": log.command_id,
                "zone_id": log.zone_id,
                "action": log.action,
                "count": len(log.selected_lights or []),
                "status": log.status,
                "ack_latency_ms": log.ack_latency_ms,
                "source": log.source,
                "created_at": log.created_at.isoformat() if log.created_at else None,
            }
            for log in recent_logs
        ],
    }
