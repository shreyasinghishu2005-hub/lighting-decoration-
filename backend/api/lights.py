"""API routes for individual lights, quantity selection, presets, and master control."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.api.schemas import (
    LightControlRequest,
    MasterControlRequest,
    QuantityPresetCreateRequest,
    QuantitySelectRequest,
)
from backend.database.connection import get_db
from backend.database.models import Light, Scene
from backend.services import lighting_service, monitoring_service
from backend.services.realtime_hub import realtime_hub

router = APIRouter(prefix="/api", tags=["lights"])


def _serialize_light(light: Light) -> dict:
    return {
        "light_id": light.light_id,
        "name": light.name,
        "zone_id": light.zone_id,
        "device_id": light.device_id,
        "power_type": light.power_type,
        "voltage": light.voltage,
        "control_type": light.control_type,
        "channel_pin": light.channel_pin,
        "is_installed": light.is_installed,
        "is_on": light.is_on,
        "brightness": light.brightness,
        "rgb_color": light.rgb_color,
        "wattage": light.wattage,
        "last_changed_at": light.last_changed_at.isoformat() if light.last_changed_at else None,
    }


@router.get("/lights")
def list_lights(
    zone_id: str | None = Query(default=None),
    power_type: str | None = Query(default=None),
    is_on: bool | None = Query(default=None),
    installed_only: bool = Query(default=True),
    db: Session = Depends(get_db),
):
    """Return configured light endpoints along with current selected IDs."""
    stmt = select(Light).order_by(Light.light_id)
    if installed_only:
        stmt = stmt.where(Light.is_installed.is_(True))
    if zone_id:
        stmt = stmt.where(Light.zone_id == zone_id)
    if power_type:
        stmt = stmt.where(Light.power_type == power_type.upper())
    if is_on is not None:
        stmt = stmt.where(Light.is_on.is_(is_on))

    lights = list(db.scalars(stmt))
    cfg = lighting_service.get_runtime_config(db)
    selected_ids = lighting_service.get_selected_endpoint_ids(db)
    return {
        "total": len(lights),
        "selected_endpoint_ids": selected_ids,
        "runtime": cfg,
        "lights": [_serialize_light(l) for l in lights],
    }


@router.post("/lights/control")
async def control_lights(payload: LightControlRequest, db: Session = Depends(get_db)):
    """Control individual lights by explicit endpoint ID list."""
    try:
        result = lighting_service.control_individual_lights(
            db=db,
            light_ids=payload.light_ids,
            action=payload.action,
            brightness=payload.brightness,
            rgb_color=payload.rgb_color,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    overview = monitoring_service.get_system_overview(db)
    await realtime_hub.broadcast("lights_updated", overview)
    return result


@router.post("/quantity/select")
async def select_quantity(payload: QuantitySelectRequest, db: Session = Depends(get_db)):
    """Select an exact operating light count and persist the resolved endpoint IDs."""
    try:
        result = lighting_service.select_quantity(
            db=db,
            quantity=payload.quantity,
            method=payload.method,
            manual_light_ids=payload.manual_light_ids,
            target_zones=payload.target_zones,
            preset_code=payload.preset_code,
            brightness=payload.brightness,
            random_seed=payload.random_seed,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    overview = monitoring_service.get_system_overview(db)
    await realtime_hub.broadcast("quantity_updated", overview)
    return result


@router.get("/quantity/presets")
def list_quantity_presets(db: Session = Depends(get_db)):
    """Return saved exact-ID quantity combinations."""
    presets = list(
        db.scalars(select(Scene).where(Scene.category == "QUANTITY_PRESET").order_by(Scene.id))
    )
    return {
        "presets": [
            {
                "scene_code": p.scene_code,
                "name": p.name,
                "description": p.description,
                "default_brightness": p.default_brightness,
                "light_ids": [sa.light_id for sa in sorted(p.actions, key=lambda x: x.sequence_order)],
                "count": len(p.actions),
            }
            for p in presets
        ]
    }


@router.post("/quantity/presets")
async def create_quantity_preset(payload: QuantityPresetCreateRequest, db: Session = Depends(get_db)):
    """Save a custom list of exact light endpoint IDs as a reusable preset."""
    try:
        preset = lighting_service.save_quantity_preset(
            db=db,
            name=payload.name,
            light_ids=payload.light_ids,
            brightness=payload.brightness,
            description=payload.description,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    light_ids = [sa.light_id for sa in sorted(preset.actions, key=lambda x: x.sequence_order)]
    await realtime_hub.broadcast("presets_updated", {"scene_code": preset.scene_code})
    return {
        "scene_code": preset.scene_code,
        "name": preset.name,
        "count": len(light_ids),
        "light_ids": light_ids,
    }


@router.post("/master/control")
async def master_control(payload: MasterControlRequest, db: Session = Depends(get_db)):
    """All-light master ON/OFF/50%, capacity scaling (100-500), or Emergency control."""
    try:
        if payload.action.upper() == "SET_CAPACITY":
            if payload.installed_capacity is None:
                raise ValueError("installed_capacity is required when action is SET_CAPACITY.")
            result = lighting_service.set_installed_capacity(db, payload.installed_capacity)
        else:
            result = lighting_service.master_control(
                db=db,
                action=payload.action,
                installed_capacity=payload.installed_capacity,
            )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    overview = monitoring_service.get_system_overview(db)
    await realtime_hub.broadcast("master_updated", overview)
    return result


@router.post("/master/emergency-off")
async def emergency_off(db: Session = Depends(get_db)):
    """Immediate emergency stop across all 10 zones."""
    result = lighting_service.master_control(db=db, action="EMERGENCY_OFF", source="EMERGENCY_BUTTON")
    overview = monitoring_service.get_system_overview(db)
    await realtime_hub.broadcast("emergency_off", overview)
    return result
