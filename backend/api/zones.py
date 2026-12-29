"""API routes for 10-zone management (Z01..Z10, 50 endpoints each)."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.api.schemas import ZoneControlRequest
from backend.database.connection import get_db
from backend.database.models import Device, Light, Zone
from backend.services import lighting_service, monitoring_service
from backend.services.realtime_hub import realtime_hub

router = APIRouter(prefix="/api/zones", tags=["zones"])


@router.get("")
def list_zones(db: Session = Depends(get_db)):
    """Return all 10 zones with installed capacity, active counts, power mix, and device link."""
    zones = list(db.scalars(select(Zone).order_by(Zone.zone_id)))
    devices_by_zone = {
        d.zone_id: d for d in db.scalars(select(Device).where(Device.zone_id.is_not(None)))
    }
    energy = monitoring_service.compute_energy_snapshot(db)
    watts_map = {item["zone_id"]: item["power_watts"] for item in energy["zone_breakdown"]}

    payload = []
    for zone in zones:
        installed = list(db.scalars(select(Light).where(Light.zone_id == zone.zone_id, Light.is_installed.is_(True))))
        active = [l for l in installed if l.is_on]
        ac_count = sum(1 for l in installed if l.power_type == "AC")
        dc_count = len(installed) - ac_count
        device = devices_by_zone.get(zone.zone_id)
        payload.append(
            {
                "zone_id": zone.zone_id,
                "name": zone.name,
                "location": zone.location,
                "capacity": zone.capacity,
                "installed_count": len(installed),
                "active_count": len(active),
                "ac_count": ac_count,
                "dc_count": dc_count,
                "power_watts": watts_map.get(zone.zone_id, 0.0),
                "is_enabled": zone.is_enabled,
                "manual_override": zone.manual_override,
                "description": zone.description,
                "device": {
                    "device_id": device.device_id,
                    "status": device.status,
                    "protocol": device.protocol,
                    "wifi_rssi": device.wifi_rssi,
                }
                if device
                else None,
            }
        )
    return {"zones": payload}


@router.post("/control")
async def control_zone(payload: ZoneControlRequest, db: Session = Depends(get_db)):
    """Control all installed lights in a specific zone."""
    try:
        result = lighting_service.control_zone(
            db=db,
            zone_id=payload.zone_id,
            action=payload.action,
            brightness=payload.brightness,
            rgb_color=payload.rgb_color,
            manual_override=payload.manual_override,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    overview = monitoring_service.get_system_overview(db)
    await realtime_hub.broadcast("zone_updated", overview)
    return result
