"""API routes for lighting modes and custom scenes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.api.schemas import SceneActivateRequest, SceneCreateRequest
from backend.database.connection import get_db
from backend.database.models import Scene
from backend.services import lighting_service, monitoring_service
from backend.services.realtime_hub import realtime_hub

router = APIRouter(prefix="/api/scenes", tags=["scenes"])


def _serialize_scene(scene: Scene) -> dict:
    return {
        "id": scene.id,
        "scene_code": scene.scene_code,
        "name": scene.name,
        "category": scene.category,
        "mode_type": scene.mode_type,
        "description": scene.description,
        "default_brightness": scene.default_brightness,
        "default_color": scene.default_color,
        "animation_pattern": scene.animation_pattern,
        "is_active": scene.is_active,
        "endpoint_count": len(scene.actions),
    }


@router.get("")
def list_scenes(db: Session = Depends(get_db)):
    """Return all lighting modes and saved endpoint presets."""
    scenes = list(db.scalars(select(Scene).order_by(Scene.id)))
    return {"scenes": [_serialize_scene(s) for s in scenes]}


@router.post("/activate")
async def activate_scene(payload: SceneActivateRequest, db: Session = Depends(get_db)):
    """Activate a lighting mode (Festival, Normal, Celebration, RGB, Energy Saving, Custom)."""
    try:
        result = lighting_service.activate_scene(
            db=db,
            scene_code=payload.scene_code,
            apply_to_selected_only=payload.apply_to_selected_only,
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    overview = monitoring_service.get_system_overview(db)
    await realtime_hub.broadcast("scene_activated", overview)
    return result


@router.post("")
async def create_custom_scene(payload: SceneCreateRequest, db: Session = Depends(get_db)):
    """Create a custom user-defined lighting mode."""
    scene = lighting_service.create_custom_scene(
        db=db,
        name=payload.name,
        light_ids=payload.light_ids,
        brightness=payload.brightness,
        rgb_color=payload.rgb_color,
        animation_pattern=payload.animation_pattern,
        description=payload.description,
    )
    serialized = _serialize_scene(scene)
    await realtime_hub.broadcast("scene_created", serialized)
    return serialized
