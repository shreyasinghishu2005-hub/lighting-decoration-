"""Tests for offline scheduling, lighting scenes, energy telemetry, and WebSockets."""

from __future__ import annotations

from datetime import datetime
from zoneinfo import ZoneInfo

from backend.database import connection
from backend.services import scheduler_service


def test_lighting_modes_and_energy_monitoring(client):
    scenes_res = client.get("/api/scenes")
    assert scenes_res.status_code == 200
    codes = {s["scene_code"] for s in scenes_res.json()["scenes"]}
    assert {"FESTIVAL", "NORMAL", "CELEBRATION", "RGB", "ENERGY_SAVING", "CUSTOM"}.issubset(codes)

    # Activate Energy Saving mode -> reduces active lights / wattage
    before_watts = client.get("/api/energy").json()["total_watts"]
    eco = client.post("/api/scenes/activate", json={"scene_code": "ENERGY_SAVING"})
    assert eco.status_code == 200
    after_watts = client.get("/api/energy").json()["total_watts"]
    assert after_watts < before_watts

    # Create a custom lighting scene
    custom = client.post(
        "/api/scenes",
        json={
            "name": "Warm Diwali Porch",
            "light_ids": ["L001", "L002", "L051"],
            "brightness": 95,
            "rgb_color": "#FFB347",
            "animation_pattern": "TWINKLE_SOFT",
        },
    )
    assert custom.status_code == 200
    assert custom.json()["mode_type"] == "CUSTOM"


def test_offline_scheduler_solar_and_due_evaluation(client):
    sched_list = client.get("/api/schedules").json()
    assert "sunrise" in sched_list["solar"]
    assert "sunset" in sched_list["solar"]
    assert len(sched_list["schedules"]) >= 8

    # Toggle offline WAN simulation ON and verify local scheduler still creates & triggers schedules
    offline_res = client.post("/api/settings/offline-mode", json={"offline_mode": True})
    assert offline_res.status_code == 200
    assert offline_res.json()["offline_mode"] is True

    create_res = client.post(
        "/api/schedules",
        json={
            "name": "Offline Quantity 80 Test",
            "schedule_type": "DAILY",
            "trigger_time": "19:45",
            "target_quantity": 80,
            "selection_method": "ZONE_WISE",
        },
    )
    assert create_res.status_code == 200
    sched_id = create_res.json()["id"]

    # Evaluate local scheduler at exact 19:45 IST
    ist = ZoneInfo("Asia/Kolkata")
    target_dt = datetime(2026, 12, 29, 19, 45, tzinfo=ist)
    with connection.SessionLocal() as db:
        outcomes = scheduler_service.evaluate_due_schedules(db, now_local=target_dt)
        assert any(o["schedule_id"] == sched_id and o["executed"] is True for o in outcomes)
        # Re-evaluating within the same minute must NOT double-fire
        second_pass = scheduler_service.evaluate_due_schedules(db, now_local=target_dt)
        assert not any(o["schedule_id"] == sched_id for o in second_pass)

    # Verify quantity changed to 80
    assert len(client.get("/api/lights?is_on=true").json()["lights"]) == 80


def test_websocket_live_stream(client):
    with client.websocket_connect("/ws/live") as ws:
        initial = ws.receive_json()
        assert initial["event"] == "initial_state"
        assert initial["data"]["energy"]["installed_lights_count"] == 200

        ws.send_text("ping")
        pong = ws.receive_json()
        assert pong["event"] == "pong"
