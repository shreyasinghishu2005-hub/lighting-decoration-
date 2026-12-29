"""Seed SmartGlow database with 10 zones, 500 planned endpoints (200 active by default), schedules, and scenes."""

from __future__ import annotations

import hashlib
import os
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.database.connection import SessionLocal, init_db
from backend.database.models import (
    CommandLog,
    Device,
    Light,
    Scene,
    SceneAction,
    Schedule,
    ScheduleAction,
    SystemState,
    Telemetry,
    User,
    Zone,
)

ZONES_SPEC = [
    ("Z01", "Main Gate", "Perimeter Entry Arch & Pillars", "AC_DC_MIXED"),
    ("Z02", "Entrance", "Foyer Canopy & Driveway", "AC_DC_MIXED"),
    ("Z03", "Balcony", "Upper Terrace & Glass Railings", "AC_DC_MIXED"),
    ("Z04", "Garden", "Landscape Pathways & Trees", "DC_WATERPROOF"),
    ("Z05", "Roof", "Parapet Outline & Skyline Strings", "AC_CONTACTOR"),
    ("Z06", "Front Building", "Primary Facade Vertical Curtain", "AC_CONTACTOR"),
    ("Z07", "Back Building", "Rear Courtyard & Service Facade", "AC_DC_MIXED"),
    ("Z08", "Indoor Decoration", "Atrium Cove & Ceiling Lamps", "DC_PWM"),
    ("Z09", "RGB Decoration", "Addressable WS2815 / WS2812B Matrix", "DC_RGB"),
    ("Z10", "Special Effects", "Synchronized Festival Chaser Arrays", "AC_DC_MIXED"),
]

DEFAULT_WARM_PALETTE = [
    "#FFB347",
    "#FF9E2C",
    "#FFD27D",
    "#F59E0B",
    "#FFA726",
]


def hash_password(password: str) -> str:
    """Deterministic salted PBKDF2-SHA256 hash for local user records."""
    salt = b"smartglow-local-salt"
    digest = hashlib.pbkdf2_hmac("sha256", password.encode("utf-8"), salt, 100_000)
    return f"pbkdf2_sha256${digest.hex()}"


def _light_profile(zone_id: str, index_in_zone: int) -> tuple[str, str, str, float, str]:
    """Choose realistic AC/DC power type, voltage, control type, wattage, and color per zone."""
    if zone_id == "Z09":
        return ("DC", "12V" if index_in_zone % 2 == 0 else "5V", "RGB", 14.5, "#FFB347")
    if zone_id in {"Z04", "Z08"}:
        voltage = "24V" if zone_id == "Z04" and index_in_zone % 2 == 0 else "12V"
        return ("DC", voltage, "PWM", 11.0, "#FFD27D")
    if zone_id in {"Z05", "Z06"} and index_in_zone % 5 != 0:
        return ("AC", "230V", "CONTACTOR" if index_in_zone % 3 == 0 else "RELAY", 28.0, "#FFB347")
    if index_in_zone % 3 == 0:
        return ("AC", "230V", "RELAY", 24.0, "#FFA726")
    if index_in_zone % 5 == 0:
        return ("DC", "12V", "RGB", 15.0, "#FFB347")
    return ("DC", "24V" if index_in_zone % 2 == 0 else "12V", "PWM", 12.5, DEFAULT_WARM_PALETTE[index_in_zone % 5])


def seed_database(db: Session, installed_capacity: int | None = None) -> None:
    """Populate database if empty; idempotent across repeated invocations."""
    existing_zone = db.scalar(select(Zone).limit(1))
    if existing_zone is not None:
        return

    default_cap = installed_capacity or int(os.getenv("SMARTGLOW_DEFAULT_CAPACITY", "200"))
    default_cap = max(100, min(500, default_cap))

    # 1. Users
    db.add_all([
        User(
            username="admin",
            full_name="Shreya Singh (Chief Operator)",
            password_hash=hash_password("smartglow-admin"),
            role="ADMIN",
            is_active=True,
        ),
        User(
            username="operator",
            full_name="Facility Lighting Operator",
            password_hash=hash_password("smartglow-operator"),
            role="OPERATOR",
            is_active=True,
        ),
    ])

    # 2. Zones (Z01..Z10, 50 endpoints each = 500 planned)
    for zone_id, name, location, profile in ZONES_SPEC:
        db.add(
            Zone(
                zone_id=zone_id,
                name=name,
                location=location,
                capacity=50,
                is_enabled=True,
                manual_override=False,
                description=f"50-endpoint capacity · Profile: {profile}",
            )
        )
    db.flush()

    # 3. Devices (1 Raspberry Pi 5 Central Server + 10 ESP32 Zone Controllers)
    now = datetime.now(timezone.utc)
    db.add(
        Device(
            device_id="RPI5-CENTRAL",
            name="Raspberry Pi 5 Central Control Server",
            device_type="RASPBERRY_PI",
            zone_id=None,
            ip_address="192.168.10.10",
            mac_address="D8:3A:DD:91:00:01",
            protocol="ETHERNET_LOCAL",
            firmware_version="SmartGlow-OS 2.4.0",
            status="ONLINE",
            wifi_rssi=-20,
            uptime_sec=432180,
            watchdog_timeout_sec=15,
            offline_simulated=False,
            safe_state="RECOVER_LAST",
            last_heartbeat=now,
        )
    )

    for idx, (zone_id, name, _loc, _prof) in enumerate(ZONES_SPEC, start=1):
        protocol = "RS485_MQTT" if zone_id in {"Z01", "Z04", "Z05"} else "WIFI_MQTT"
        db.add(
            Device(
                device_id=f"ESP32-{zone_id}",
                name=f"ESP32 Node · {name}",
                device_type="ESP32_ZONE",
                zone_id=zone_id,
                ip_address=f"192.168.10.{100 + idx}",
                mac_address=f"24:6F:28:A1:10:{idx:02X}",
                protocol=protocol,
                firmware_version="1.4.2-wdt",
                status="ONLINE",
                wifi_rssi=-46 - (idx * 2),
                uptime_sec=184200 + idx * 145,
                watchdog_timeout_sec=30,
                offline_simulated=False,
                safe_state="OFF",
                last_heartbeat=now,
            )
        )
    db.flush()

    # 4. Lights (500 total across Z01..Z10, first `default_cap` installed, first 120 ON as realistic default)
    all_lights: list[Light] = []
    # Spread installed lights evenly across all 10 zones so every zone shows live hardware!
    per_zone_installed = default_cap // len(ZONES_SPEC)
    initial_on_per_zone = 12  # 120 ON / 200 installed

    global_counter = 1
    for zone_idx, (zone_id, zone_name, _loc, _prof) in enumerate(ZONES_SPEC):
        for slot in range(1, 51):
            light_id = f"L{global_counter:03d}"
            power_type, voltage, control_type, wattage, color = _light_profile(zone_id, slot)
            installed = slot <= per_zone_installed
            is_on = installed and (slot <= initial_on_per_zone)
            light = Light(
                light_id=light_id,
                name=f"{zone_name} {power_type} #{slot:02d}",
                zone_id=zone_id,
                device_id=f"ESP32-{zone_id}",
                power_type=power_type,
                voltage=voltage,
                control_type=control_type,
                channel_pin=(slot - 1) % 32 + 1,
                is_installed=installed,
                is_on=is_on,
                brightness=92 if is_on else 85,
                rgb_color=color,
                wattage=wattage,
                last_changed_at=now,
            )
            all_lights.append(light)
            global_counter += 1

    db.add_all(all_lights)
    db.flush()

    selected_on_ids = [l.light_id for l in all_lights if l.is_on]

    # 5. Default Evening & Festival Schedule Timeline (Section 8)
    schedule_specs = [
        ("Main Gate Evening ON", "DAILY", "18:00", None, "NORMAL", None, "Z01", "ON", 100),
        ("Balcony Ambient ON", "DAILY", "18:15", None, "NORMAL", None, "Z03", "ON", 90),
        ("Garden Pathways ON", "DAILY", "18:30", None, "NORMAL", None, "Z04", "ON", 95),
        ("Roof Skyline ON", "DAILY", "19:00", None, "FESTIVAL", None, "Z05", "ON", 100),
        ("Celebration Sequence", "SEQUENCE", "20:00", None, "CELEBRATION", None, "Z10", "MODE", 100),
        ("Garden Late Night OFF", "DAILY", "22:30", None, "ENERGY_SAVING", None, "Z04", "OFF", 0),
        ("All Selected Lights OFF", "DAILY", "23:00", None, "NORMAL", None, None, "OFF", 0),
        ("Sunset Auto-Enable (120 Qty)", "SUNRISE_SUNSET", None, "SUNSET", "FESTIVAL", 120, None, "QUANTITY", 95),
    ]

    for idx, (s_name, s_type, t_time, solar_ev, mode, qty, z_id, action, bright) in enumerate(schedule_specs, start=1):
        sched = Schedule(
            name=s_name,
            schedule_type=s_type,
            trigger_time=t_time,
            solar_event=solar_ev,
            solar_offset_min=0,
            days_of_week=["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"],
            festival_date="2026-11-08" if s_type == "FESTIVAL" else None,
            target_mode=mode,
            target_quantity=qty,
            selection_method="ZONE_WISE" if qty else None,
            is_enabled=True,
            offline_capable=True,
        )
        db.add(sched)
        db.flush()

        zone_targets = (
            [l.light_id for l in all_lights if l.is_installed and l.zone_id == z_id]
            if z_id
            else selected_on_ids[:20]
        )
        db.add(
            ScheduleAction(
                schedule_id=sched.id,
                zone_id=z_id,
                target_lights=zone_targets,
                action=action,
                brightness=bright,
                rgb_color="#FFB347",
                delay_seconds=0,
                step_order=idx,
            )
        )

    # 6. Scenes (6 Core Lighting Modes + 2 Saved Quantity Presets)
    installed_lights = [l for l in all_lights if l.is_installed]
    scenes_data = [
        ("FESTIVAL", "Festival Mode", "MODE", "FESTIVAL", "Full warm incandescent Diwali illumination across all selected endpoints", 100, "#FFB347", "WARM_GLOW", False),
        ("NORMAL", "Normal Mode", "MODE", "NORMAL", "Balanced daily architectural perimeter and foyer lighting", 85, "#FFD27D", "STATIC", True),
        ("CELEBRATION", "Celebration Mode", "MODE", "CELEBRATION", "Sequential traveling chase wave across facade, roof, and garden zones", 100, "#FF9E2C", "CHASE_WAVE", False),
        ("RGB", "RGB Mode", "MODE", "RGB", "Dynamic warm-amber, emerald, coral, and gold addressable strip transitions", 95, "#F59E0B", "SPECTRUM_CYCLE", False),
        ("ENERGY_SAVING", "Energy Saving", "MODE", "ENERGY_SAVING", "Reduced 45% wattage operation keeping perimeter and gate circuits active", 55, "#F59E0B", "DIMMED_ECO", False),
        ("CUSTOM", "Custom Architectural", "MODE", "CUSTOM", "Operator-tailored mix of warm tungsten facade and subtle garden accents", 78, "#FFC266", "TWINKLE_SOFT", False),
        ("PRESET_DIWALI_120", "Diwali Evening 120", "QUANTITY_PRESET", "PRESET", "Saved combination of 120 core facade, gate, and balcony lights", 95, "#FFB347", "STATIC", False),
        ("PRESET_ECO_50", "Late Night Perimeter 50", "QUANTITY_PRESET", "PRESET", "Saved combination of 50 low-wattage security and gate circuits", 60, "#FFD27D", "STATIC", False),
    ]

    for code, name, cat, mode_type, desc, bright, color, pattern, active in scenes_data:
        scene = Scene(
            scene_code=code,
            name=name,
            category=cat,
            mode_type=mode_type,
            description=desc,
            default_brightness=bright,
            default_color=color,
            animation_pattern=pattern,
            is_active=active,
        )
        db.add(scene)
        db.flush()

        target_subset = (
            selected_on_ids
            if code == "PRESET_DIWALI_120"
            else [l.light_id for l in installed_lights[:50]]
            if code == "PRESET_ECO_50"
            else [l.light_id for l in installed_lights]
        )
        for seq_idx, lid in enumerate(target_subset, start=1):
            db.add(
                SceneAction(
                    scene_id=scene.id,
                    light_id=lid,
                    action="ON",
                    brightness=bright,
                    rgb_color=color,
                    sequence_order=seq_idx,
                )
            )

    # 7. Historical Telemetry (last 12 intervals for live chart)
    for step in range(12):
        ts = now - timedelta(minutes=(11 - step) * 15)
        factor = 0.72 + (step % 4) * 0.08
        ac_w = round(1080.0 * factor, 1)
        dc_w = round(920.0 * factor, 1)
        db.add(
            Telemetry(
                device_id="RPI5-CENTRAL",
                zone_id=None,
                power_watts=round(ac_w + dc_w, 1),
                ac_watts=ac_w,
                dc_watts=dc_w,
                voltage_ac=231.4,
                voltage_dc=12.05,
                active_lights_count=len(selected_on_ids),
                temperature_c=41.2 + (step % 3) * 0.4,
                online_status="ONLINE",
                recorded_at=ts,
            )
        )

    # 8. Initial Command Log
    db.add(
        CommandLog(
            command_id="CMD-001",
            zone_id="Z01",
            device_id="ESP32-Z01",
            selected_lights=["L001", "L002", "L003"],
            action="ON",
            payload_json={
                "command_id": "CMD-001",
                "zone_id": "Z01",
                "selected_lights": ["L001", "L002", "L003"],
                "action": "ON",
            },
            status="ACKED",
            ack_latency_ms=11,
            source="BOOT_SYNC",
            created_at=now,
            acked_at=now,
        )
    )

    # 9. System State (exact active selection IDs, capacity, offline simulation, emergency stop)
    db.add_all([
        SystemState(
            config_key="runtime_config",
            config_value={
                "installed_capacity": default_cap,
                "active_mode": "NORMAL",
                "selection_method": "ZONE_WISE",
                "emergency_off": False,
                "offline_mode": False,
                "last_command_seq": 1,
            },
        ),
        SystemState(
            config_key="selected_endpoint_ids",
            config_value={"light_ids": selected_on_ids},
        ),
    ])

    db.commit()


if __name__ == "__main__":
    init_db()
    with SessionLocal() as session:
        seed_database(session)
        print("SmartGlow database initialized and seeded successfully.")
