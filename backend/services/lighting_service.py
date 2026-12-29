"""Core lighting control, exact-ID quantity selection, zone scaling, and scene execution."""

from __future__ import annotations

import random
from collections import defaultdict
from datetime import datetime, timezone
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.database.models import Device, Light, Scene, SceneAction, SystemState, Zone
from backend.services.mqtt_service import mqtt_service


def get_runtime_config(db: Session) -> dict[str, Any]:
    """Read or initialize global runtime state dictionary."""
    row = db.scalar(select(SystemState).where(SystemState.config_key == "runtime_config"))
    if row is None:
        cfg = {
            "installed_capacity": 200,
            "active_mode": "NORMAL",
            "selection_method": "ZONE_WISE",
            "emergency_off": False,
            "offline_mode": False,
            "last_command_seq": 1,
        }
        row = SystemState(config_key="runtime_config", config_value=cfg)
        db.add(row)
        db.flush()
    return dict(row.config_value)


def update_runtime_config(db: Session, updates: dict[str, Any]) -> dict[str, Any]:
    """Persist partial updates to runtime_config."""
    row = db.scalar(select(SystemState).where(SystemState.config_key == "runtime_config"))
    cfg = get_runtime_config(db) if row is None else dict(row.config_value)
    cfg.update(updates)
    if row is None:
        row = SystemState(config_key="runtime_config", config_value=cfg)
        db.add(row)
    else:
        row.config_value = cfg
    db.flush()
    return cfg


def get_selected_endpoint_ids(db: Session) -> list[str]:
    """Return exact persisted list of selected endpoint IDs."""
    row = db.scalar(select(SystemState).where(SystemState.config_key == "selected_endpoint_ids"))
    if row is None:
        on_ids = [
            lid for (lid,) in db.execute(select(Light.light_id).where(Light.is_installed.is_(True), Light.is_on.is_(True)))
        ]
        row = SystemState(config_key="selected_endpoint_ids", config_value={"light_ids": on_ids})
        db.add(row)
        db.flush()
        return on_ids
    return list((row.config_value or {}).get("light_ids", []))


def save_selected_endpoint_ids(db: Session, light_ids: list[str]) -> list[str]:
    """Persist exact list of endpoint IDs in deterministic order."""
    unique_ordered = list(dict.fromkeys(light_ids))
    row = db.scalar(select(SystemState).where(SystemState.config_key == "selected_endpoint_ids"))
    if row is None:
        row = SystemState(config_key="selected_endpoint_ids", config_value={"light_ids": unique_ordered})
        db.add(row)
    else:
        row.config_value = {"light_ids": unique_ordered}
    db.flush()
    return unique_ordered


def _dispatch_grouped_commands(
    db: Session,
    lights: list[Light],
    action: str,
    mode: str,
    source: str,
) -> list[dict[str, Any]]:
    """Group changed lights by zone and emit one MQTT zone command per affected zone."""
    by_zone: dict[str, list[Light]] = defaultdict(list)
    for light in lights:
        by_zone[light.zone_id].append(light)

    dispatches: list[dict[str, Any]] = []
    for zone_id in sorted(by_zone.keys()):
        zone_lights = by_zone[zone_id]
        avg_brightness = round(sum(l.brightness for l in zone_lights) / max(1, len(zone_lights)))
        sample_color = zone_lights[0].rgb_color if zone_lights else "#FFB347"
        res = mqtt_service.dispatch_zone_command(
            db=db,
            zone_id=zone_id,
            selected_lights=[l.light_id for l in zone_lights],
            action=action,
            brightness=avg_brightness if action != "OFF" else 0,
            rgb_color=sample_color,
            mode=mode,
            source=source,
        )
        dispatches.append(res)
    return dispatches


def _sync_selected_from_db(db: Session) -> list[str]:
    db.flush()
    active_ids = [
        lid
        for (lid,) in db.execute(
            select(Light.light_id)
            .where(Light.is_installed.is_(True), Light.is_on.is_(True))
            .order_by(Light.light_id)
        )
    ]
    return save_selected_endpoint_ids(db, active_ids)


def _assert_not_emergency_locked(db: Session, action: str) -> None:
    cfg = get_runtime_config(db)
    if cfg.get("emergency_off") and action.upper() not in {"OFF", "CLEAR_EMERGENCY"}:
        raise ValueError("Emergency OFF is active. Clear emergency latch before turning lights ON.")


def control_individual_lights(
    db: Session,
    light_ids: list[str],
    action: str = "ON",
    brightness: int | None = None,
    rgb_color: str | None = None,
    source: str = "DASHBOARD",
) -> dict[str, Any]:
    """Turn specific endpoint IDs ON/OFF or adjust brightness/RGB color."""
    normalized_action = action.upper()
    _assert_not_emergency_locked(db, normalized_action)

    lights = list(
        db.scalars(
            select(Light)
            .where(Light.light_id.in_(light_ids), Light.is_installed.is_(True))
            .order_by(Light.light_id)
        )
    )
    if not lights:
        raise ValueError("No matching installed light endpoints found.")

    now = datetime.now(timezone.utc)
    for light in lights:
        if normalized_action == "ON":
            light.is_on = True
        elif normalized_action == "OFF":
            light.is_on = False
        elif normalized_action == "TOGGLE":
            light.is_on = not light.is_on
        if brightness is not None:
            light.brightness = max(0, min(100, brightness))
        if rgb_color is not None:
            light.rgb_color = rgb_color
        light.last_changed_at = now

    cfg = get_runtime_config(db)
    selected_ids = _sync_selected_from_db(db)
    dispatches = _dispatch_grouped_commands(db, lights, normalized_action, cfg.get("active_mode", "NORMAL"), source)
    db.commit()
    return {
        "updated_count": len(lights),
        "updated_ids": [l.light_id for l in lights],
        "selected_endpoint_ids": selected_ids,
        "dispatches": dispatches,
    }


def _round_robin_zone_selection(installed: list[Light], quantity: int, target_zones: list[str] | None) -> list[Light]:
    """Select exact lights distributed across requested zones (or all 10 zones evenly)."""
    filtered = [l for l in installed if not target_zones or l.zone_id in target_zones]
    buckets: dict[str, list[Light]] = defaultdict(list)
    for light in filtered:
        buckets[light.zone_id].append(light)

    chosen: list[Light] = []
    zone_keys = sorted(buckets.keys())
    idx = 0
    while len(chosen) < quantity and zone_keys:
        progressed = False
        for zk in zone_keys:
            if idx < len(buckets[zk]) and len(chosen) < quantity:
                chosen.append(buckets[zk][idx])
                progressed = True
        if not progressed:
            break
        idx += 1
    return chosen


def select_quantity(
    db: Session,
    quantity: int,
    method: str = "ZONE_WISE",
    manual_light_ids: list[str] | None = None,
    target_zones: list[str] | None = None,
    preset_code: str | None = None,
    brightness: int | None = None,
    random_seed: int | None = None,
    source: str = "QUANTITY_SELECTOR",
) -> dict[str, Any]:
    """
    Select exact endpoint IDs to operate out of total installed lights.
    Persists exact light IDs (not just a count) and commands affected ESP32 zones.
    """
    normalized_method = method.upper()
    if quantity > 0:
        _assert_not_emergency_locked(db, "ON")

    installed = list(
        db.scalars(select(Light).where(Light.is_installed.is_(True)).order_by(Light.light_id))
    )
    total_installed = len(installed)
    target_qty = max(0, min(quantity, total_installed))

    if target_qty == 0:
        chosen: list[Light] = []
    elif normalized_method == "MANUAL":
        manual_set = list(dict.fromkeys(manual_light_ids or []))
        by_id = {l.light_id: l for l in installed}
        chosen = [by_id[lid] for lid in manual_set if lid in by_id]
        if target_qty > 0 and len(chosen) > target_qty:
            chosen = chosen[:target_qty]
    elif normalized_method == "PRESET" and preset_code:
        scene = db.scalar(select(Scene).where(Scene.scene_code == preset_code))
        if not scene:
            raise ValueError(f"Saved quantity preset '{preset_code}' not found.")
        preset_ids = [sa.light_id for sa in sorted(scene.actions, key=lambda x: x.sequence_order)]
        by_id = {l.light_id: l for l in installed}
        chosen = [by_id[lid] for lid in preset_ids if lid in by_id]
    elif normalized_method == "RANDOM":
        pool = [l for l in installed if not target_zones or l.zone_id in target_zones]
        rng = random.Random(random_seed)
        sample_count = min(target_qty, len(pool))
        chosen = sorted(rng.sample(pool, sample_count), key=lambda l: l.light_id)
    else:
        # ZONE_WISE balanced distribution
        chosen = _round_robin_zone_selection(installed, target_qty, target_zones)

    chosen_ids = {l.light_id for l in chosen}
    now = datetime.now(timezone.utc)
    changed_on: list[Light] = []
    changed_off: list[Light] = []

    for light in installed:
        should_be_on = light.light_id in chosen_ids
        if light.is_on != should_be_on or (should_be_on and brightness is not None and light.brightness != brightness):
            light.is_on = should_be_on
            if should_be_on and brightness is not None:
                light.brightness = max(0, min(100, brightness))
            light.last_changed_at = now
            if should_be_on:
                changed_on.append(light)
            else:
                changed_off.append(light)

    ordered_ids = [l.light_id for l in sorted(chosen, key=lambda item: item.light_id)]
    save_selected_endpoint_ids(db, ordered_ids)
    cfg = update_runtime_config(db, {"selection_method": normalized_method})

    dispatches: list[dict[str, Any]] = []
    if changed_on:
        dispatches.extend(_dispatch_grouped_commands(db, changed_on, "ON", cfg.get("active_mode", "NORMAL"), source))
    if changed_off:
        dispatches.extend(_dispatch_grouped_commands(db, changed_off, "OFF", cfg.get("active_mode", "NORMAL"), source))

    db.commit()
    return {
        "installed_count": total_installed,
        "selected_count": len(ordered_ids),
        "remaining_off_count": total_installed - len(ordered_ids),
        "selection_method": normalized_method,
        "selected_endpoint_ids": ordered_ids,
        "dispatches": dispatches,
    }


def control_zone(
    db: Session,
    zone_id: str,
    action: str = "ON",
    brightness: int | None = None,
    rgb_color: str | None = None,
    manual_override: bool | None = None,
    source: str = "ZONE_CONTROL",
) -> dict[str, Any]:
    """Operate all installed lights inside a specific zone (Z01..Z10)."""
    normalized_action = action.upper()
    if normalized_action == "ON":
        _assert_not_emergency_locked(db, normalized_action)

    zone = db.scalar(select(Zone).where(Zone.zone_id == zone_id))
    if not zone:
        raise ValueError(f"Zone '{zone_id}' not found.")

    if manual_override is not None:
        zone.manual_override = manual_override

    lights = list(
        db.scalars(
            select(Light)
            .where(Light.zone_id == zone_id, Light.is_installed.is_(True))
            .order_by(Light.light_id)
        )
    )
    now = datetime.now(timezone.utc)
    for light in lights:
        if normalized_action in {"ON", "OFF"}:
            light.is_on = normalized_action == "ON"
        if brightness is not None:
            light.brightness = max(0, min(100, brightness))
        if rgb_color is not None:
            light.rgb_color = rgb_color
        light.last_changed_at = now

    cfg = get_runtime_config(db)
    selected_ids = _sync_selected_from_db(db)
    dispatches = _dispatch_grouped_commands(db, lights, normalized_action, cfg.get("active_mode", "NORMAL"), source)
    db.commit()
    return {
        "zone_id": zone_id,
        "action": normalized_action,
        "affected_lights": len(lights),
        "selected_endpoint_ids": selected_ids,
        "dispatches": dispatches,
    }


def set_installed_capacity(db: Session, capacity: int) -> dict[str, Any]:
    """Adjust installed light endpoint scale across 100..500 endpoints evenly across Z01..Z10."""
    target = max(100, min(500, capacity))
    zones = list(db.scalars(select(Zone).order_by(Zone.zone_id)))
    base_per_zone = target // len(zones)
    extra = target % len(zones)
    now = datetime.now(timezone.utc)

    installed_count = 0
    for idx, zone in enumerate(zones):
        zone_limit = base_per_zone + (1 if idx < extra else 0)
        zone_lights = list(db.scalars(select(Light).where(Light.zone_id == zone.zone_id).order_by(Light.light_id)))
        for slot_idx, light in enumerate(zone_lights):
            should_install = slot_idx < zone_limit
            light.is_installed = should_install
            if not should_install:
                light.is_on = False
            else:
                installed_count += 1
            light.last_changed_at = now

    update_runtime_config(db, {"installed_capacity": installed_count})
    selected_ids = _sync_selected_from_db(db)
    db.commit()
    return {
        "installed_capacity": installed_count,
        "selected_count": len(selected_ids),
    }


def master_control(
    db: Session,
    action: str,
    installed_capacity: int | None = None,
    source: str = "MASTER_CONTROL",
) -> dict[str, Any]:
    """Handle ALL_ON, ALL_OFF, HALF_ON, EMERGENCY_OFF, CLEAR_EMERGENCY, and capacity changes."""
    if installed_capacity is not None:
        set_installed_capacity(db, installed_capacity)

    normalized = action.upper()
    if normalized == "CLEAR_EMERGENCY":
        cfg = update_runtime_config(db, {"emergency_off": False, "active_mode": "NORMAL"})
        db.commit()
        return {"action": normalized, "emergency_off": cfg["emergency_off"], "selected_count": len(get_selected_endpoint_ids(db))}

    if normalized == "EMERGENCY_OFF":
        installed = list(db.scalars(select(Light).where(Light.is_installed.is_(True)).order_by(Light.light_id)))
        now = datetime.now(timezone.utc)
        for light in installed:
            light.is_on = False
            light.last_changed_at = now
        save_selected_endpoint_ids(db, [])
        update_runtime_config(db, {"emergency_off": True, "active_mode": "EMERGENCY_STOP"})
        for scene in db.scalars(select(Scene)):
            scene.is_active = False
        emergency_dispatch = mqtt_service.dispatch_emergency_broadcast(db, source=source)
        zone_dispatches = _dispatch_grouped_commands(db, installed, "OFF", "EMERGENCY_STOP", source)
        db.commit()
        return {
            "action": "EMERGENCY_OFF",
            "emergency_off": True,
            "selected_count": 0,
            "emergency_dispatch": emergency_dispatch,
            "dispatches": zone_dispatches,
        }

    installed = list(db.scalars(select(Light).where(Light.is_installed.is_(True)).order_by(Light.light_id)))
    if normalized == "ALL_ON":
        return select_quantity(db, quantity=len(installed), method="ZONE_WISE", source=source)
    if normalized == "ALL_OFF":
        return select_quantity(db, quantity=0, method="ZONE_WISE", source=source)
    if normalized == "HALF_ON":
        return select_quantity(db, quantity=len(installed) // 2, method="ZONE_WISE", source=source)

    raise ValueError(f"Unsupported master control action '{action}'.")


def activate_scene(
    db: Session,
    scene_code: str,
    apply_to_selected_only: bool = True,
    source: str = "SCENES",
) -> dict[str, Any]:
    """Activate a lighting mode or saved quantity preset."""
    _assert_not_emergency_locked(db, "ON")
    scene = db.scalar(select(Scene).where(Scene.scene_code == scene_code))
    if not scene:
        raise ValueError(f"Scene '{scene_code}' not found.")

    installed = list(db.scalars(select(Light).where(Light.is_installed.is_(True)).order_by(Light.light_id)))
    now = datetime.now(timezone.utc)

    # Mark active scene if it is a primary lighting mode
    if scene.category == "MODE":
        for item in db.scalars(select(Scene).where(Scene.category == "MODE")):
            item.is_active = item.id == scene.id
        update_runtime_config(db, {"active_mode": scene.mode_type})

    if scene.category == "QUANTITY_PRESET":
        preset_ids = [sa.light_id for sa in sorted(scene.actions, key=lambda x: x.sequence_order)]
        return select_quantity(
            db=db,
            quantity=len(preset_ids),
            method="MANUAL",
            manual_light_ids=preset_ids,
            brightness=scene.default_brightness,
            source=source,
        )

    current_selected = set(get_selected_endpoint_ids(db))
    target_lights = [l for l in installed if (not apply_to_selected_only or not current_selected or l.light_id in current_selected)]

    rgb_palette = ["#FFB347", "#10B981", "#F59E0B", "#FB7185", "#FFD27D", "#38BDF8"]
    changed: list[Light] = []

    if scene.mode_type == "ENERGY_SAVING":
        # Keep up to 50% of selected lights on at reduced wattage/brightness
        keep_count = max(1, len(target_lights) // 2)
        keep_ids = {l.light_id for l in target_lights[:keep_count]}
        for light in installed:
            should_on = light.light_id in keep_ids
            light.is_on = should_on
            if should_on:
                light.brightness = scene.default_brightness
                light.rgb_color = scene.default_color
            light.last_changed_at = now
            changed.append(light)
    else:
        target_ids = {l.light_id for l in target_lights}
        for idx, light in enumerate(installed):
            if light.light_id in target_ids:
                light.is_on = True
                light.brightness = scene.default_brightness
                if scene.mode_type == "RGB":
                    light.rgb_color = rgb_palette[idx % len(rgb_palette)]
                elif scene.mode_type == "CELEBRATION":
                    light.rgb_color = "#FF9E2C" if idx % 2 == 0 else "#FFD27D"
                else:
                    light.rgb_color = scene.default_color
                light.last_changed_at = now
                changed.append(light)

    selected_ids = _sync_selected_from_db(db)
    dispatches = _dispatch_grouped_commands(db, changed, "MODE", scene.mode_type, source)
    db.commit()
    return {
        "scene_code": scene.scene_code,
        "name": scene.name,
        "mode_type": scene.mode_type,
        "animation_pattern": scene.animation_pattern,
        "selected_count": len(selected_ids),
        "selected_endpoint_ids": selected_ids,
        "dispatches": dispatches,
    }


def save_quantity_preset(
    db: Session,
    name: str,
    light_ids: list[str],
    brightness: int = 95,
    description: str = "",
) -> Scene:
    """Save an exact endpoint ID combination as a reusable quantity preset."""
    slug = "".join(ch if ch.isalnum() else "_" for ch in name.upper()).strip("_")[:32]
    code = f"PRESET_{slug}_{int(datetime.now(timezone.utc).timestamp()) % 10000}"
    installed_set = {
        lid for (lid,) in db.execute(select(Light.light_id).where(Light.is_installed.is_(True)))
    }
    valid_ids = [lid for lid in dict.fromkeys(light_ids) if lid in installed_set]
    if not valid_ids:
        raise ValueError("Preset must contain at least one installed light endpoint ID.")

    scene = Scene(
        scene_code=code,
        name=name,
        category="QUANTITY_PRESET",
        mode_type="PRESET",
        description=description or f"Saved combination of {len(valid_ids)} exact endpoints",
        default_brightness=max(0, min(100, brightness)),
        default_color="#FFB347",
        animation_pattern="STATIC",
        is_active=False,
    )
    db.add(scene)
    db.flush()

    for idx, lid in enumerate(valid_ids, start=1):
        db.add(
            SceneAction(
                scene_id=scene.id,
                light_id=lid,
                action="ON",
                brightness=scene.default_brightness,
                rgb_color="#FFB347",
                sequence_order=idx,
            )
        )
    db.commit()
    db.refresh(scene)
    return scene


def create_custom_scene(
    db: Session,
    name: str,
    light_ids: list[str],
    brightness: int = 90,
    rgb_color: str = "#FFB347",
    animation_pattern: str = "WARM_GLOW",
    description: str = "",
) -> Scene:
    """Create a custom lighting scene with explicit endpoint actions."""
    slug = "".join(ch if ch.isalnum() else "_" for ch in name.upper()).strip("_")[:32]
    code = f"CUSTOM_{slug}_{int(datetime.now(timezone.utc).timestamp()) % 10000}"
    installed_set = {
        lid for (lid,) in db.execute(select(Light.light_id).where(Light.is_installed.is_(True)))
    }
    valid_ids = [lid for lid in dict.fromkeys(light_ids) if lid in installed_set]
    if not valid_ids:
        valid_ids = list(sorted(installed_set))

    scene = Scene(
        scene_code=code,
        name=name,
        category="MODE",
        mode_type="CUSTOM",
        description=description or f"Custom mode across {len(valid_ids)} endpoints",
        default_brightness=max(0, min(100, brightness)),
        default_color=rgb_color,
        animation_pattern=animation_pattern,
        is_active=False,
    )
    db.add(scene)
    db.flush()
    for idx, lid in enumerate(valid_ids, start=1):
        db.add(
            SceneAction(
                scene_id=scene.id,
                light_id=lid,
                action="ON",
                brightness=scene.default_brightness,
                rgb_color=rgb_color,
                sequence_order=idx,
            )
        )
    db.commit()
    db.refresh(scene)
    return scene
