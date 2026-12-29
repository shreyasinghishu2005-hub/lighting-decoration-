"""SQLAlchemy ORM models matching the 10-table SmartGlow database specification."""

from __future__ import annotations

from datetime import datetime, timezone

from sqlalchemy import (
    JSON,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from backend.database.connection import Base


def utcnow() -> datetime:
    """Return timezone-aware UTC timestamp."""
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    username: Mapped[str] = mapped_column(String(64), unique=True, nullable=False)
    full_name: Mapped[str] = mapped_column(String(120), nullable=False)
    password_hash: Mapped[str] = mapped_column(String(256), nullable=False)
    role: Mapped[str] = mapped_column(String(32), default="OPERATOR", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Zone(Base):
    __tablename__ = "zones"

    zone_id: Mapped[str] = mapped_column(String(8), primary_key=True)
    name: Mapped[str] = mapped_column(String(64), nullable=False)
    location: Mapped[str] = mapped_column(String(120), nullable=False)
    capacity: Mapped[int] = mapped_column(Integer, default=50, nullable=False)
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    manual_override: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)

    lights: Mapped[list["Light"]] = relationship("Light", back_populates="zone", cascade="all, delete-orphan")
    devices: Mapped[list["Device"]] = relationship("Device", back_populates="zone")


class Device(Base):
    __tablename__ = "devices"

    device_id: Mapped[str] = mapped_column(String(32), primary_key=True)
    name: Mapped[str] = mapped_column(String(96), nullable=False)
    device_type: Mapped[str] = mapped_column(String(32), nullable=False)
    zone_id: Mapped[str | None] = mapped_column(String(8), ForeignKey("zones.zone_id", ondelete="SET NULL"))
    ip_address: Mapped[str] = mapped_column(String(45), nullable=False)
    mac_address: Mapped[str] = mapped_column(String(32), nullable=False)
    protocol: Mapped[str] = mapped_column(String(24), default="WIFI_MQTT", nullable=False)
    firmware_version: Mapped[str] = mapped_column(String(32), default="1.2.0", nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="ONLINE", nullable=False)
    wifi_rssi: Mapped[int] = mapped_column(Integer, default=-52, nullable=False)
    uptime_sec: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    watchdog_timeout_sec: Mapped[int] = mapped_column(Integer, default=30, nullable=False)
    offline_simulated: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    safe_state: Mapped[str] = mapped_column(String(16), default="OFF", nullable=False)
    last_heartbeat: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    zone: Mapped[Zone | None] = relationship("Zone", back_populates="devices")
    lights: Mapped[list["Light"]] = relationship("Light", back_populates="device")


class Light(Base):
    __tablename__ = "lights"

    light_id: Mapped[str] = mapped_column(String(16), primary_key=True)
    name: Mapped[str] = mapped_column(String(96), nullable=False)
    zone_id: Mapped[str] = mapped_column(String(8), ForeignKey("zones.zone_id", ondelete="CASCADE"), index=True)
    device_id: Mapped[str] = mapped_column(String(32), ForeignKey("devices.device_id", ondelete="CASCADE"))
    power_type: Mapped[str] = mapped_column(String(8), nullable=False)
    voltage: Mapped[str] = mapped_column(String(12), nullable=False)
    control_type: Mapped[str] = mapped_column(String(24), nullable=False)
    channel_pin: Mapped[int] = mapped_column(Integer, nullable=False)
    is_installed: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_on: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    brightness: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    rgb_color: Mapped[str] = mapped_column(String(16), default="#FFB347", nullable=False)
    wattage: Mapped[float] = mapped_column(Float, default=12.0, nullable=False)
    last_changed_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    zone: Mapped[Zone] = relationship("Zone", back_populates="lights")
    device: Mapped[Device] = relationship("Device", back_populates="lights")


class Schedule(Base):
    __tablename__ = "schedules"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    schedule_type: Mapped[str] = mapped_column(String(32), nullable=False)
    trigger_time: Mapped[str | None] = mapped_column(String(8))
    solar_event: Mapped[str | None] = mapped_column(String(16))
    solar_offset_min: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    days_of_week: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    festival_date: Mapped[str | None] = mapped_column(String(16))
    target_mode: Mapped[str | None] = mapped_column(String(32))
    target_quantity: Mapped[int | None] = mapped_column(Integer)
    selection_method: Mapped[str | None] = mapped_column(String(32))
    is_enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    offline_capable: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    last_run_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    actions: Mapped[list["ScheduleAction"]] = relationship(
        "ScheduleAction", back_populates="schedule", cascade="all, delete-orphan"
    )


class ScheduleAction(Base):
    __tablename__ = "schedule_actions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    schedule_id: Mapped[int] = mapped_column(Integer, ForeignKey("schedules.id", ondelete="CASCADE"))
    zone_id: Mapped[str | None] = mapped_column(String(8), ForeignKey("zones.zone_id", ondelete="CASCADE"))
    target_lights: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    action: Mapped[str] = mapped_column(String(32), nullable=False)
    brightness: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    rgb_color: Mapped[str | None] = mapped_column(String(16))
    delay_seconds: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    step_order: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    schedule: Mapped[Schedule] = relationship("Schedule", back_populates="actions")


class Scene(Base):
    __tablename__ = "scenes"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    scene_code: Mapped[str] = mapped_column(String(48), unique=True, nullable=False)
    name: Mapped[str] = mapped_column(String(96), nullable=False)
    category: Mapped[str] = mapped_column(String(32), default="MODE", nullable=False)
    mode_type: Mapped[str] = mapped_column(String(32), nullable=False)
    description: Mapped[str] = mapped_column(Text, default="", nullable=False)
    default_brightness: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    default_color: Mapped[str] = mapped_column(String(16), default="#FFB347", nullable=False)
    animation_pattern: Mapped[str] = mapped_column(String(48), default="STATIC", nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    actions: Mapped[list["SceneAction"]] = relationship(
        "SceneAction", back_populates="scene", cascade="all, delete-orphan"
    )


class SceneAction(Base):
    __tablename__ = "scene_actions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    scene_id: Mapped[int] = mapped_column(Integer, ForeignKey("scenes.id", ondelete="CASCADE"))
    light_id: Mapped[str] = mapped_column(String(16), ForeignKey("lights.light_id", ondelete="CASCADE"))
    action: Mapped[str] = mapped_column(String(16), default="ON", nullable=False)
    brightness: Mapped[int] = mapped_column(Integer, default=100, nullable=False)
    rgb_color: Mapped[str] = mapped_column(String(16), default="#FFB347", nullable=False)
    sequence_order: Mapped[int] = mapped_column(Integer, default=1, nullable=False)

    scene: Mapped[Scene] = relationship("Scene", back_populates="actions")


class Telemetry(Base):
    __tablename__ = "telemetry"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    device_id: Mapped[str | None] = mapped_column(String(32), ForeignKey("devices.device_id", ondelete="CASCADE"))
    zone_id: Mapped[str | None] = mapped_column(String(8), ForeignKey("zones.zone_id", ondelete="CASCADE"))
    power_watts: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    ac_watts: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    dc_watts: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    voltage_ac: Mapped[float] = mapped_column(Float, default=230.0, nullable=False)
    voltage_dc: Mapped[float] = mapped_column(Float, default=12.0, nullable=False)
    active_lights_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    temperature_c: Mapped[float] = mapped_column(Float, default=36.5, nullable=False)
    online_status: Mapped[str] = mapped_column(String(24), default="ONLINE", nullable=False)
    recorded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)


class CommandLog(Base):
    __tablename__ = "command_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    command_id: Mapped[str] = mapped_column(String(32), nullable=False)
    zone_id: Mapped[str | None] = mapped_column(String(8), ForeignKey("zones.zone_id", ondelete="SET NULL"))
    device_id: Mapped[str | None] = mapped_column(String(32), ForeignKey("devices.device_id", ondelete="SET NULL"))
    selected_lights: Mapped[list] = mapped_column(JSON, default=list, nullable=False)
    action: Mapped[str] = mapped_column(String(32), nullable=False)
    payload_json: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    status: Mapped[str] = mapped_column(String(24), default="ACKED", nullable=False)
    ack_latency_ms: Mapped[int] = mapped_column(Integer, default=14, nullable=False)
    source: Mapped[str] = mapped_column(String(32), default="DASHBOARD", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)
    acked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class SystemState(Base):
    __tablename__ = "system_state"

    config_key: Mapped[str] = mapped_column(String(64), primary_key=True)
    config_value: Mapped[dict] = mapped_column(JSON, default=dict, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)
