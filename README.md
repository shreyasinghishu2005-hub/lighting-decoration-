# SmartGlow — Centralized Smart Lighting Automation System

**SmartGlow** is an IoT-based centralized lighting automation platform engineered to control **100–500 decorative and architectural lights** across 10 physical zones from a single web dashboard or mobile application—supporting **both online and offline local execution**.

It bridges conventional **220–240V AC decorative circuits** (isolated relays & certified contactors) and **5V / 12V / 24V DC LED lighting** (MOSFET PWM dimming & addressable RGB controllers) under a unified, hardware-safe control plane.

---

## Key Capabilities

- **100–500 Independent Endpoints** across **10 Zones (`Z01`–`Z10`, 50 endpoints/zone)**:
  - `Z01` Main Gate · `Z02` Entrance · `Z03` Balcony · `Z04` Garden · `Z05` Roof
  - `Z06` Front Building · `Z07` Back Building · `Z08` Indoor Decoration · `Z09` RGB Decoration · `Z10` Special Effects
- **Light Quantity Selection (Exact ID Tracking)**: Choose `10`, `20`, `50`, `100`, `50%`, or any custom quantity via **Manual**, **Random**, or **Zone-wise** selection. SmartGlow persists exact endpoint IDs (e.g., `["L001", "L002", ...]`) rather than a blind count.
- **Offline-First Local Scheduling**: Central scheduler runs directly on the Raspberry Pi 5 with RTC backup timekeeping (`DS3231`), executing Daily, Weekly, Festival, Sunrise/Sunset, Sequence, and Custom-Quantity schedules even without internet connectivity.
- **Lighting Modes & Scenes**: Festival Mode, Normal Mode, Celebration Mode (sequential animations), RGB Mode, Energy Saving Mode, and user-defined Custom Modes.
- **Real-Time Monitoring & Safety**: Live WebSocket state sync, per-circuit energy telemetry, ESP32 watchdog heartbeats, MQTT command/acknowledgement audit logs, local manual override, and Emergency OFF.

---

## Project Structure

```text
SmartGlow/
├── frontend/
│   ├── dashboard/          # Overview, master control, energy, device health & settings
│   ├── light-control/      # Individual 100–500 endpoint matrix (AC, DC PWM, RGB)
│   ├── zone-management/    # Z01–Z10 zone dashboards and circuit capacity meters
│   ├── quantity-selector/  # Exact-ID quantity selection & saved preset combinations
│   ├── scheduler/          # Daily/weekly/festival/solar/sequence scheduler & Emergency OFF
│   └── scenes/             # Lighting modes & custom scene orchestrator
├── mobile-app/             # Flutter Android/iOS companion application
├── backend/
│   ├── main.py             # FastAPI application, WebSocket broker & background runner
│   ├── api/                # REST endpoints (lights, zones, schedules, scenes, devices)
│   ├── services/           # MQTT bridge, scheduler, lighting engine, energy monitoring
│   └── database/           # PostgreSQL DDL schema, SQLAlchemy ORM models & seed engine
├── firmware/
│   ├── esp32_zone_controller/  # ESP32 Wi-Fi/Ethernet/RS-485 MQTT zone node firmware
│   ├── ac_controller/          # Isolated optocoupler relay & contactor AC driver
│   └── dc_controller/          # 5V/12V/24V MOSFET PWM & WS2815/WS2812 RGB driver
├── tests/                  # Automated backend & API test suite
└── documentation/          # Architecture, electrical safety & protocol references
```

---

## Hardware Bill of Materials (Reference Deployment)

| Component | Qty | Purpose |
| :--- | :--- | :--- |
| **Raspberry Pi 5 (4GB)** | 1 | Central control server (FastAPI, MQTT broker, Scheduler, PostgreSQL) |
| **ESP32-WROOM-32** | 5–10 | Distributed zone controllers (50 endpoints/zone capacity) |
| **RTC Module (DS3231)** | 1 | Hardware backup timekeeping when offline / after power loss |
| **Wi-Fi Router / AP** | 1–2 | Dedicated local IoT VLAN / Ethernet uplink |
| **Isolated Relay Modules** | As required | Optocoupler-isolated low/medium-load 220–240V AC switching |
| **Certified Contactors** | As required | High-load AC decorative string mains switching |
| **DC LED Drivers** | As required | Regulated 5V / 12V / 24V DC power supplies |
| **MOSFET Controllers** | As required | Logic-level PWM dimming & RGB LED strip control |
| **UPS** | 1 | Uninterruptible power backup for Raspberry Pi 5 & router |
| **Electrical Protection Panel** | 1 | MCB, RCD/RCBO, Surge Protection (SPD), Earthing & Emergency Isolator |

---

## Safety Notice

> **Important:** AC (220–240V) and DC (5V/12V/24V) power distribution must remain physically and electrically segregated. ESP32 GPIO pins must never connect directly to mains voltage. All mains switching panels, earthing, MCB/RCBO protection, and enclosures must be designed and commissioned by a licensed electrician. See [`documentation/electrical-safety.md`](documentation/electrical-safety.md).

---

## Localhost Quick Start

### 1. Start the Integrated Localhost Server (Web Dashboard + API + WebSocket + Scheduler)
```powershell
# From SmartGlow root directory:
.\run_localhost.ps1
```
Or manually:
```powershell
cd SmartGlow
backend\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```
Open in your browser:
- **SmartGlow Dashboard**: `http://127.0.0.1:8000`
- **Swagger REST API Docs**: `http://127.0.0.1:8000/docs`
- **Live WebSocket Stream**: `ws://127.0.0.1:8000/ws/live`

### 2. Run Automated Tests & Frontend Build
```powershell
backend\.venv\Scripts\python.exe -m pytest -v
cd frontend; npm run build
```

