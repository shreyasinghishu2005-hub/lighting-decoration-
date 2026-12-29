"""Tests for 100-500 light scaling, individual control, and exact-ID quantity selection."""

from __future__ import annotations


def test_initial_seeded_lights_and_capacity_scaling(client):
    res = client.get("/api/lights")
    assert res.status_code == 200
    data = res.json()
    assert data["total"] == 200
    assert len(data["selected_endpoint_ids"]) == 120

    # Scale capacity up to 500 endpoints
    scale_500 = client.post("/api/master/control", json={"action": "SET_CAPACITY", "installed_capacity": 500})
    assert scale_500.status_code == 200
    assert scale_500.json()["installed_capacity"] == 500

    res_500 = client.get("/api/lights")
    assert res_500.json()["total"] == 500

    # Scale down to minimum 100 endpoints
    scale_100 = client.post("/api/master/control", json={"action": "SET_CAPACITY", "installed_capacity": 100})
    assert scale_100.status_code == 200
    assert scale_100.json()["installed_capacity"] == 100


def test_quantity_selection_persists_exact_endpoint_ids(client):
    # Select 100 lights via zone-wise distribution
    qty_res = client.post(
        "/api/quantity/select",
        json={"quantity": 100, "method": "ZONE_WISE", "brightness": 88},
    )
    assert qty_res.status_code == 200
    body = qty_res.json()
    assert body["selected_count"] == 100
    assert body["remaining_off_count"] == 100
    assert len(body["selected_endpoint_ids"]) == 100
    assert len(set(body["selected_endpoint_ids"])) == 100

    # Confirm persisted exact IDs match active lights in GET /api/lights
    lights_on = client.get("/api/lights?is_on=true").json()
    assert lights_on["total"] == 100
    assert [l["light_id"] for l in lights_on["lights"]] == body["selected_endpoint_ids"]

    # Manual exact selection
    manual_ids = ["L001", "L002", "L051", "L101", "L151"]
    manual_res = client.post(
        "/api/quantity/select",
        json={"quantity": 5, "method": "MANUAL", "manual_light_ids": manual_ids},
    )
    assert manual_res.status_code == 200
    assert manual_res.json()["selected_endpoint_ids"] == manual_ids

    # Deterministic random selection
    rnd_res = client.post(
        "/api/quantity/select",
        json={"quantity": 25, "method": "RANDOM", "random_seed": 42},
    )
    assert rnd_res.status_code == 200
    assert rnd_res.json()["selected_count"] == 25
    assert len(rnd_res.json()["selected_endpoint_ids"]) == 25


def test_save_and_activate_quantity_preset_and_individual_control(client):
    preset_ids = ["L001", "L002", "L003", "L051", "L052"]
    save_res = client.post(
        "/api/quantity/presets",
        json={"name": "Gate Entry Combo", "light_ids": preset_ids, "brightness": 90},
    )
    assert save_res.status_code == 200
    code = save_res.json()["scene_code"]

    act_res = client.post("/api/scenes/activate", json={"scene_code": code})
    assert act_res.status_code == 200
    assert act_res.json()["selected_endpoint_ids"] == preset_ids

    # Individual light control with RGB and brightness
    ctrl_res = client.post(
        "/api/lights/control",
        json={"light_ids": ["L004", "L005"], "action": "ON", "brightness": 75, "rgb_color": "#FFD27D"},
    )
    assert ctrl_res.status_code == 200
    assert "L004" in ctrl_res.json()["selected_endpoint_ids"]
    assert "L005" in ctrl_res.json()["selected_endpoint_ids"]

    # Check MQTT command log captured command payload
    logs = client.get("/api/logs?limit=5").json()["logs"]
    assert len(logs) >= 1
    assert logs[0]["status"] == "ACKED"
    assert logs[0]["zone_id"] == "Z01"
