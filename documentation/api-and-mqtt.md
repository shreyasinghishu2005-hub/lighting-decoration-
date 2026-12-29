# SmartGlow Communication Protocol & API Reference

## 1. MQTT Topic Architecture

All local zone communication travels over MQTT on the local Raspberry Pi 5 broker (`1883` LAN / `8883` TLS with username & password ACLs).

| Topic Pattern | Direction | QoS | Purpose |
| :--- | :--- | :---: | :--- |
| `smartglow/zone/{zone_num}/command` | Server -> ESP32 | 1 | Dispatch light IDs, action, brightness, RGB & command ID |
| `smartglow/zone/{zone_num}/status` | ESP32 -> Server | 1 | Command acknowledgement, active states, wattage, RSSI & health |
| `smartglow/master/emergency` | Server -> All Zones | 1 | Immediate hardware-priority `EMERGENCY_OFF` broadcast |

`{zone_num}` is zero-padded `01` through `10` (corresponding to `Z01`–`Z10`).

### Example Command Payload (`smartglow/zone/01/command`)
```json
{
  "command_id": "CMD-001",
  "zone_id": "Z01",
  "selected_lights": ["L001", "L002", "L003"],
  "action": "ON",
  "brightness": 100,
  "rgb_color": "#FFB347",
  "mode": "NORMAL",
  "timestamp": "2026-12-29T18:00:00+05:30"
}
```

### Example Status & Ack Payload (`smartglow/zone/01/status`)
```json
{
  "command_id": "CMD-001",
  "zone_id": "Z01",
  "device_id": "ESP32-Z01",
  "ack_status": "ACK",
  "active_lights": ["L001", "L002", "L003"],
  "power_watts": 64.5,
  "voltage_ac": 231.2,
  "voltage_dc": 12.04,
  "wifi_rssi": -54,
  "uptime_sec": 84210,
  "manual_override": false
}
```

---

## 2. REST API Endpoints

| Method & Path | Function |
| :--- | :--- |
| `GET /api/lights` | List all configured lights (filterable by `zone_id`, `power_type`, `is_on`) |
| `POST /api/lights/control` | Control individual light IDs (`ON`, `OFF`, `brightness`, `rgb_color`) |
| `POST /api/quantity/select` | Select operating quantity (`manual`, `random`, `zone_wise`), persisting exact endpoint IDs |
| `GET /api/quantity/presets` | List saved endpoint-ID selection presets |
| `POST /api/quantity/presets` | Save a reusable named combination of endpoint IDs |
| `GET /api/zones` | List all 10 zones (`Z01`–`Z10`) with active/total capacity and load |
| `POST /api/zones/control` | Turn an entire zone ON/OFF or set zone brightness/mode |
| `POST /api/master/control` | Master All-Lights ON/OFF or scale active endpoint capacity (100–500) |
| `POST /api/master/emergency-off` | Immediate Emergency OFF across all zones + schedule lock |
| `GET /api/schedules` | List configured schedules and action timelines |
| `POST /api/schedules` | Create Daily, Weekly, Festival, Sunrise/Sunset, Sequence, or Quantity schedule |
| `POST /api/schedules/{id}/toggle` | Enable or disable a schedule |
| `DELETE /api/schedules/{id}` | Remove a schedule |
| `GET /api/scenes` | List built-in & custom lighting modes (`Festival`, `Normal`, `Celebration`, `RGB`, `Energy Saving`, `Custom`) |
| `POST /api/scenes/activate` | Apply a lighting mode / scene across selected or all endpoints |
| `POST /api/scenes` | Create a custom scene with exact endpoint selection |
| `GET /api/devices/status` | Live ESP32 controller & Raspberry Pi server status, RSSI, watchdog & offline toggle |
| `GET /api/energy` | Current power consumption, AC/DC split, daily kWh estimate & telemetry series |
| `GET /api/logs` | Recent MQTT command & acknowledgement audit logs |
| `WS /ws/live` | Real-time state delta broadcast to Web Dashboard & Mobile App |
