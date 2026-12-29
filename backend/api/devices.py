"""API routes for device connectivity, energy telemetry, command logs, and settings."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import desc, select
from sqlalchemy.orm import Session

from backend.api.schemas import DeviceOfflineSimulateRequest, OfflineModeToggleRequest
from backend.database.connection import get_db
from backend.database.models import CommandLog, Device, User
from backend.services import lighting_service, monitoring_service
from backend.services.realtime_hub import realtime_hub

router = APIRouter(prefix="/api", tags=["devices-monitoring"])


@router.get("/overview")
def get_overview(db: Session = Depends(get_db)):
    """Return full aggregated system state for dashboard hydration."""
    return monitoring_service.get_system_overview(db)


@router.get("/devices/status")
def get_devices_status(db: Session = Depends(get_db)):
    """Return status of Raspberry Pi 5 central controller and all ESP32 zone nodes."""
    devices = list(db.scalars(select(Device).order_by(Device.device_id)))
    return {
        "devices": [
            {
                "device_id": d.device_id,
                "name": d.name,
                "device_type": d.device_type,
                "zone_id": d.zone_id,
                "ip_address": d.ip_address,
                "mac_address": d.mac_address,
                "protocol": d.protocol,
                "firmware_version": d.firmware_version,
                "status": d.status,
                "wifi_rssi": d.wifi_rssi,
                "uptime_sec": d.uptime_sec,
                "watchdog_timeout_sec": d.watchdog_timeout_sec,
                "offline_simulated": d.offline_simulated,
                "safe_state": d.safe_state,
                "last_heartbeat": d.last_heartbeat.isoformat() if d.last_heartbeat else None,
            }
            for d in devices
        ]
    }


@router.post("/devices/{device_id}/simulate-offline")
async def simulate_device_offline(
    device_id: str,
    payload: DeviceOfflineSimulateRequest,
    db: Session = Depends(get_db),
):
    """Toggle simulated offline state on an ESP32 controller to verify watchdog fail-safe."""
    try:
        device = monitoring_service.toggle_device_offline(db, device_id, payload.offline)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc

    overview = monitoring_service.get_system_overview(db)
    await realtime_hub.broadcast("device_updated", overview)
    return {"device_id": device.device_id, "status": device.status, "offline_simulated": device.offline_simulated}


@router.get("/energy")
def get_energy_data(db: Session = Depends(get_db)):
    """Return live AC/DC power wattage, zone load breakdown, and recent telemetry samples."""
    return monitoring_service.compute_energy_snapshot(db)


@router.post("/energy/sample")
def capture_energy_sample(db: Session = Depends(get_db)):
    """Record a fresh telemetry sample point."""
    row = monitoring_service.record_telemetry_point(db)
    return {
        "id": row.id,
        "power_watts": row.power_watts,
        "recorded_at": row.recorded_at.isoformat(),
    }


@router.get("/logs")
def get_command_logs(limit: int = 30, db: Session = Depends(get_db)):
    """Return recent MQTT command and acknowledgement audit logs."""
    rows = list(db.scalars(select(CommandLog).order_by(desc(CommandLog.created_at)).limit(min(limit, 100))))
    return {
        "logs": [
            {
                "id": r.id,
                "command_id": r.command_id,
                "zone_id": r.zone_id,
                "device_id": r.device_id,
                "selected_lights": r.selected_lights,
                "action": r.action,
                "status": r.status,
                "ack_latency_ms": r.ack_latency_ms,
                "source": r.source,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    }


@router.get("/settings")
def get_settings(db: Session = Depends(get_db)):
    """Return runtime configuration and operator roles."""
    cfg = lighting_service.get_runtime_config(db)
    users = list(db.scalars(select(User).order_by(User.id)))
    return {
        "runtime": cfg,
        "users": [
            {
                "id": u.id,
                "username": u.username,
                "full_name": u.full_name,
                "role": u.role,
                "is_active": u.is_active,
            }
            for u in users
        ],
    }


@router.post("/settings/offline-mode")
async def toggle_offline_mode(payload: OfflineModeToggleRequest, db: Session = Depends(get_db)):
    """Simulate internet WAN disconnection while keeping local LAN scheduler & MQTT operational."""
    cfg = lighting_service.update_runtime_config(db, {"offline_mode": payload.offline_mode})
    db.commit()
    overview = monitoring_service.get_system_overview(db)
    await realtime_hub.broadcast("settings_updated", overview)
    return {"offline_mode": cfg["offline_mode"]}
