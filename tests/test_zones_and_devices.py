"""Tests for 10-zone control, ESP32 offline watchdog failsafe, and Emergency OFF."""

from __future__ import annotations


def test_ten_zones_capacity_and_control(client):
    zones_res = client.get("/api/zones")
    assert zones_res.status_code == 200
    zones = zones_res.json()["zones"]
    assert len(zones) == 10
    assert sum(z["capacity"] for z in zones) == 500
    assert [z["zone_id"] for z in zones] == [f"Z{i:02d}" for i in range(1, 11)]

    # Toggle Z03 Balcony OFF and enable manual_override
    ctrl_res = client.post(
        "/api/zones/control",
        json={"zone_id": "Z03", "action": "OFF", "manual_override": True},
    )
    assert ctrl_res.status_code == 200
    assert ctrl_res.json()["zone_id"] == "Z03"

    updated_zones = {z["zone_id"]: z for z in client.get("/api/zones").json()["zones"]}
    assert updated_zones["Z03"]["active_count"] == 0
    assert updated_zones["Z03"]["manual_override"] is True


def test_esp32_offline_watchdog_failsafe_and_recovery(client):
    # Simulate ESP32-Z01 going offline
    sim_off = client.post("/api/devices/ESP32-Z01/simulate-offline", json={"offline": True})
    assert sim_off.status_code == 200
    assert sim_off.json()["status"] == "OFFLINE"

    # Zone Z01 lights should be forced to safe OFF state
    z01_lights = client.get("/api/lights?zone_id=Z01&is_on=true").json()
    assert z01_lights["total"] == 0

    # Command sent while device offline should record OFFLINE_QUEUED
    client.post("/api/zones/control", json={"zone_id": "Z01", "action": "ON"})
    logs = client.get("/api/logs?limit=5").json()["logs"]
    assert any(log["zone_id"] == "Z01" and log["status"] == "OFFLINE_QUEUED" for log in logs)

    # Restore ESP32-Z01 online
    sim_on = client.post("/api/devices/ESP32-Z01/simulate-offline", json={"offline": False})
    assert sim_on.status_code == 200
    assert sim_on.json()["status"] == "ONLINE"


def test_emergency_off_latch_blocks_on_until_cleared(client):
    emg = client.post("/api/master/emergency-off")
    assert emg.status_code == 200
    assert emg.json()["emergency_off"] is True
    assert emg.json()["selected_count"] == 0

    # Attempt to turn lights ON while Emergency OFF is latched -> 400 error
    blocked = client.post("/api/master/control", json={"action": "ALL_ON"})
    assert blocked.status_code == 400
    assert "Emergency OFF" in blocked.json()["detail"]

    # Clear emergency latch -> lights can operate again
    clear = client.post("/api/master/control", json={"action": "CLEAR_EMERGENCY"})
    assert clear.status_code == 200
    assert clear.json()["emergency_off"] is False

    allowed = client.post("/api/quantity/select", json={"quantity": 40, "method": "ZONE_WISE"})
    assert allowed.status_code == 200
    assert allowed.json()["selected_count"] == 40
