# SmartGlow System Architecture

## 1. End-to-End Control Topology

```text
+-------------------------------------------------------------------+
|               Mobile App (Flutter) / Web Dashboard (React.js)      |
+---------------------------------+---------------------------------+
                                  | REST API (HTTP) + WebSocket (/ws/live)
                                  v
+-------------------------------------------------------------------+
|                     Central Control Server                         |
|     Raspberry Pi 5 · FastAPI · PostgreSQL · Python Scheduler       |
|         Mosquitto MQTT Broker · RTC (DS3231) · UPS Backup          |
+---------------------------------+---------------------------------+
                                  | Local Wi-Fi / Ethernet / RS-485
         +------------------------+------------------------+
         |                        |                        |
         v                        v                        v
+-----------------+      +-----------------+      +-----------------+
| Zone 01 (Z01)   |      | Zone 02 (Z02)   | ...  | Zone 10 (Z10)   |
| ESP32 Controller|      | ESP32 Controller|      | ESP32 Controller|
| Up to 50 lights |      | Up to 50 lights |      | Up to 50 lights |
+--------+--------+      +--------+--------+      +--------+--------+
         |                        |                        |
   +-----+-----+            +-----+-----+            +-----+-----+
   |           |            |           |            |           |
   v           v            v           v            v           v
[AC Relays/ [DC MOSFET   [AC Relays/ [DC MOSFET   [AC Relays/ [DC MOSFET
Contactors]  PWM / RGB]   Contactors]  PWM / RGB]   Contactors]  PWM / RGB]
   |           |            |           |            |           |
   v           v            v           v            v           v
220-240V AC 5/12/24V DC   220-240V AC 5/12/24V DC   220-240V AC 5/12/24V DC
 Strings     LEDs/Strips   Strings     LEDs/Strips   Strings     LEDs/Strips
```

---

## 2. Technology Stack

| Layer | Technology | Role |
| :--- | :--- | :--- |
| **Web Dashboard** | React.js + Vite | Live control plane, quantity matrix, energy telemetry, schedule UI |
| **Mobile App** | Flutter | Local-network & remote control for Android/iOS |
| **Backend API** | Python FastAPI | REST endpoints, WebSocket real-time state fan-out, auth & validation |
| **Database** | PostgreSQL | 10-table relational store for endpoints, exact IDs, schedules, logs & telemetry |
| **Local Messaging** | MQTT | Low-latency pub/sub command delivery & ack telemetry per zone |
| **Automation Engine** | Python Async Scheduler | Local time/solar/sequence scheduler independent of internet access |
| **Zone Controllers** | ESP32-WROOM-32 | Distributed 50-endpoint drivers with NVS fail-safe recovery & watchdog |
| **Central Host** | Raspberry Pi 5 + DS3231 RTC + UPS | Always-on edge automation server |

---

## 3. Zone Allocation Matrix (500 Planned Endpoints)

| Zone ID | Location | Capacity | Typical Load Profile |
| :--- | :--- | :---: | :--- |
| `Z01` | Main Gate | 50 | AC pillar circuits, 24V warm LED outline strips |
| `Z02` | Entrance | 50 | AC foyer strings, 12V downlights & arch fixtures |
| `Z03` | Balcony | 50 | AC railing strings, 12V warm dimmer channels |
| `Z04` | Garden | 50 | Waterproof IP65 12V/24V pathway & tree uplights |
| `Z05` | Roof | 50 | High-load AC parapet contactors, 24V perimeter runs |
| `Z06` | Front Building | 50 | Vertical AC waterfall circuits & architectural wash |
| `Z07` | Back Building | 50 | Perimeter security + decorative AC/DC fixtures |
| `Z08` | Indoor Decoration | 50 | 5V/12V ambient cove strips & accent lamps |
| `Z09` | RGB Decoration | 50 | 12V WS2815 / 5V WS2812B addressable RGB channels |
| `Z10` | Special Effects | 50 | Chaser arrays, synchronized festival/celebration zones |
| **Total** | **10 Zones** | **500** | **Mixed AC (220–240V) & DC (5V/12V/24V)** |

---

## 4. Online & Offline Resilience

1. **Zero Cloud Dependency**: All scheduling, scene computation, quantity endpoint resolution, and MQTT command dispatch execute inside the local LAN on the Raspberry Pi 5.
2. **RTC Backup**: A battery-backed `DS3231` hardware RTC preserves accurate wall-clock time across internet outages and power cuts, ensuring sunrise/sunset and evening schedules (`06:00 PM` – `11:00 PM`) fire reliably.
3. **Controller Watchdog & Safe Recovery**:
   - Each ESP32 publishes periodic heartbeat telemetry to `smartglow/zone/{id}/status`.
   - If the central server loses connectivity to a node for longer than the watchdog window, the node is flagged `OFFLINE` on the dashboard and defaults outputs to its configured safe boot state (`OFF` by default unless local manual override is latched).
   - When power restores, the Raspberry Pi queries active schedules for the current time window and reconciles physical state with PostgreSQL state.

---

## 5. Phased Scaling Strategy (10–20 Prototype to 100–500 Endpoints)

1. **Stage 1 (10–20 Endpoint Bench Prototype)**:
   - 1 Raspberry Pi 5 + 1 ESP32 + 1 isolated AC relay circuit + 1 12V DC MOSFET/RGB strip.
   - Verify galvanic isolation, quantity ID selection, offline schedule triggering, and Emergency OFF.
2. **Stage 2 (100–200 Endpoints)**:
   - Deploy 4–5 ESP32 zone controllers across core zones (`Z01`–`Z05`).
   - Validate simultaneous MQTT burst dispatch and energy telemetry accuracy.
3. **Stage 3 (500-Endpoint Full Deployment)**:
   - Scale to all 10 zones (`Z01`–`Z10`) with RS-485 bus fallback for distant garden/gate/roof nodes and dedicated IoT Wi-Fi access points.
