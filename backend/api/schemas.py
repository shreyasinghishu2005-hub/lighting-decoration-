"""Pydantic request/response schemas for SmartGlow API endpoints."""

from __future__ import annotations

from pydantic import BaseModel, Field


class LightControlRequest(BaseModel):
    light_ids: list[str] = Field(..., min_length=1)
    action: str = Field(default="ON")
    brightness: int | None = Field(default=None, ge=0, le=100)
    rgb_color: str | None = Field(default=None)


class QuantitySelectRequest(BaseModel):
    quantity: int = Field(..., ge=0, le=500)
    method: str = Field(default="ZONE_WISE")
    manual_light_ids: list[str] | None = None
    target_zones: list[str] | None = None
    preset_code: str | None = None
    brightness: int | None = Field(default=None, ge=0, le=100)
    random_seed: int | None = None


class QuantityPresetCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=64)
    light_ids: list[str] = Field(..., min_length=1)
    brightness: int = Field(default=95, ge=0, le=100)
    description: str = ""


class MasterControlRequest(BaseModel):
    action: str = Field(..., description="ALL_ON, ALL_OFF, HALF_ON, EMERGENCY_OFF, CLEAR_EMERGENCY, SET_CAPACITY")
    installed_capacity: int | None = Field(default=None, ge=100, le=500)


class ZoneControlRequest(BaseModel):
    zone_id: str
    action: str = Field(default="ON")
    brightness: int | None = Field(default=None, ge=0, le=100)
    rgb_color: str | None = None
    manual_override: bool | None = None


class ScheduleActionInput(BaseModel):
    zone_id: str | None = None
    target_lights: list[str] = Field(default_factory=list)
    action: str = Field(default="ON")
    brightness: int = Field(default=100, ge=0, le=100)
    rgb_color: str | None = "#FFB347"
    delay_seconds: int = Field(default=0, ge=0)


class ScheduleCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    schedule_type: str = Field(default="DAILY")
    trigger_time: str | None = None
    solar_event: str | None = None
    solar_offset_min: int = 0
    days_of_week: list[str] = Field(default_factory=lambda: ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"])
    festival_date: str | None = None
    target_mode: str | None = None
    target_quantity: int | None = Field(default=None, ge=0, le=500)
    selection_method: str | None = "ZONE_WISE"
    is_enabled: bool = True
    actions: list[ScheduleActionInput] = Field(default_factory=list)


class SceneActivateRequest(BaseModel):
    scene_code: str
    apply_to_selected_only: bool = True


class SceneCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=96)
    light_ids: list[str] = Field(default_factory=list)
    brightness: int = Field(default=90, ge=0, le=100)
    rgb_color: str = "#FFB347"
    animation_pattern: str = "WARM_GLOW"
    description: str = ""


class DeviceOfflineSimulateRequest(BaseModel):
    offline: bool


class OfflineModeToggleRequest(BaseModel):
    offline_mode: bool
