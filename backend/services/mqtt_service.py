"""Local MQTT dispatcher with Paho-MQTT broker support and hardware zone emulator."""

from __future__ import annotations

import json
import os
import random
from datetime import datetime, timezone
from typing import Any

import paho.mqtt.client as mqtt
from sqlalchemy import select
from sqlalchemy.orm import Session

from backend.database.models import CommandLog, Device, SystemState


def _zone_topic_segment(zone_id: str | None) -> str:
    """Normalize 'Z01' -> '01' for smartglow/zone/{id}/command topics."""
    if not zone_id:
        return "00"
    digits = "".join(ch for ch in zone_id if ch.isdigit())
    return digits.zfill(2) if digits else "00"


def _next_command_id(db: Session) -> str:
    """Atomically increment and format sequential command IDs (e.g. CMD-002)."""
    state = db.scalar(select(SystemState).where(SystemState.config_key == "runtime_config"))
    seq = 1
    if state is None:
        state = SystemState(
            config_key="runtime_config",
            config_value={
                "installed_capacity": 200,
                "active_mode": "NORMAL",
                "selection_method": "ZONE_WISE",
                "emergency_off": False,
                "offline_mode": False,
                "last_command_seq": 1,
            },
        )
        db.add(state)
    else:
        cfg = dict(state.config_value or {})
        seq = int(cfg.get("last_command_seq", 0)) + 1
        cfg["last_command_seq"] = seq
        state.config_value = cfg
    return f"CMD-{seq:03d}"


class MqttService:
    """Dispatches SmartGlow zone commands over Mosquitto MQTT or local zone simulator."""

    def __init__(self) -> None:
        self.enabled = os.getenv("MQTT_ENABLED", "false").lower() == "true"
        self.broker_host = os.getenv("MQTT_BROKER_HOST", "127.0.0.1")
        self.broker_port = int(os.getenv("MQTT_BROKER_PORT", "1883"))
        self.username = os.getenv("MQTT_USERNAME")
        self.password = os.getenv("MQTT_PASSWORD")
        self._client: mqtt.Client | None = None
        self._connected = False

    def connect(self) -> bool:
        """Connect to external local Mosquitto broker when MQTT_ENABLED=true."""
        if not self.enabled:
            return False
        try:
            client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2, client_id="smartglow-central-server")
            if self.username:
                client.username_pw_set(self.username, self.password)
            client.connect(self.broker_host, self.broker_port, keepalive=30)
            client.loop_start()
            self._client = client
            self._connected = True
            return True
        except Exception:
            self._connected = False
            return False

    def disconnect(self) -> None:
        if self._client is not None:
            try:
                self._client.loop_stop()
                self._client.disconnect()
            except Exception:
                pass
        self._connected = False

    def _publish_raw(self, topic: str, payload: dict[str, Any]) -> bool:
        if self._client and self._connected:
            try:
                info = self._client.publish(topic, json.dumps(payload), qos=1)
                return info.rc == mqtt.MQTT_ERR_SUCCESS
            except Exception:
                return False
        return True

    def dispatch_zone_command(
        self,
        db: Session,
        zone_id: str,
        selected_lights: list[str],
        action: str,
        brightness: int = 100,
        rgb_color: str = "#FFB347",
        mode: str = "NORMAL",
        source: str = "DASHBOARD",
    ) -> dict[str, Any]:
        """Build JSON zone command, publish to MQTT topic, and log acknowledgement."""
        now = datetime.now(timezone.utc)
        command_id = _next_command_id(db)
        topic = f"smartglow/zone/{_zone_topic_segment(zone_id)}/command"

        payload = {
            "command_id": command_id,
            "zone_id": zone_id,
            "selected_lights": selected_lights,
            "action": action,
            "brightness": brightness,
            "rgb_color": rgb_color,
            "mode": mode,
            "timestamp": now.isoformat(),
        }

        device = db.scalar(select(Device).where(Device.zone_id == zone_id))
        device_id = device.device_id if device else None
        node_offline = bool(device and (device.offline_simulated or device.status == "OFFLINE"))

        if node_offline:
            status = "OFFLINE_QUEUED"
            latency_ms = 0
            acked_at = None
        else:
            published = self._publish_raw(topic, payload)
            status = "ACKED" if published else "FAILED"
            latency_ms = random.randint(8, 19) if published else 0
            acked_at = now if published else None
            if device and published:
                device.last_heartbeat = now
                device.status = "ONLINE"

        log_entry = CommandLog(
            command_id=command_id,
            zone_id=zone_id,
            device_id=device_id,
            selected_lights=selected_lights,
            action=action,
            payload_json=payload,
            status=status,
            ack_latency_ms=latency_ms,
            source=source,
            created_at=now,
            acked_at=acked_at,
        )
        db.add(log_entry)
        return {
            "command_id": command_id,
            "topic": topic,
            "zone_id": zone_id,
            "device_id": device_id,
            "status": status,
            "ack_latency_ms": latency_ms,
            "count": len(selected_lights),
        }

    def dispatch_emergency_broadcast(self, db: Session, source: str = "EMERGENCY") -> dict[str, Any]:
        """Broadcast high-priority EMERGENCY_OFF across smartglow/master/emergency and all zones."""
        now = datetime.now(timezone.utc)
        command_id = _next_command_id(db)
        payload = {
            "command_id": command_id,
            "action": "EMERGENCY_OFF",
            "timestamp": now.isoformat(),
        }
        self._publish_raw("smartglow/master/emergency", payload)
        log_entry = CommandLog(
            command_id=command_id,
            zone_id=None,
            device_id="RPI5-CENTRAL",
            selected_lights=[],
            action="EMERGENCY_OFF",
            payload_json=payload,
            status="ACKED",
            ack_latency_ms=4,
            source=source,
            created_at=now,
            acked_at=now,
        )
        db.add(log_entry)
        return {"command_id": command_id, "topic": "smartglow/master/emergency", "status": "ACKED"}


mqtt_service = MqttService()
