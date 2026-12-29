# SmartGlow Electrical Architecture & Safety Specification

> **CRITICAL DISCLAIMER:** SmartGlow specifies hardware interfaces and electrical segregation guidelines for a real-world installation, **not** a substitute for site-specific engineering sign-off. A licensed electrician must design, inspect, test, and commission all 220–240V AC mains wiring, earthing, and protection switchgear.

---

## 1. Strict AC vs. DC Power Segregation

| Domain | Voltage | Loads | Switching Hardware | Isolation Barrier |
| :--- | :--- | :--- | :--- | :--- |
| **AC Mains** | 220–240V AC, 50Hz | Conventional decorative string lights, floodlights, rope lights | Optocoupler-isolated relay boards + DIN-rail certified contactors | Dual-chamber enclosure, >= 8 mm creepage/clearance, zero direct GPIO contact |
| **DC Low Voltage** | 5V / 12V / 24V DC | SMD2835/5050 LED strips, WS2815/WS2812B addressable RGB | Logic-level N-channel MOSFET boards (with flyback/gate resistors) & buck/SMPS drivers | Common-ground isolated from mains neutral/earth; fused per bus run |

### Non-Negotiable Hardware Rules
1. **ESP32 GPIO Isolation**: ESP32 pins operate at **3.3V logic**. They must drive optocoupler inputs (`PC817` / `EL817` or solid-state zero-cross relays) or MOSFET gate drivers (`TC4427` / logic-level opto-isolated stages)—**never** directly connect to 220–240V AC lines.
2. **Physical Compartment Separation**: High-voltage AC contactors, terminal blocks, and MCB/RCBO breakers must reside in an earthed IP65 metal or UL94-V0 insulated enclosure separate from the low-voltage 3.3V/5V/12V/24V control enclosure.
3. **Ordinary AC String Limitation**: Individual LEDs on a standard unaddressed 220–240V AC string cannot be individually toggled. To achieve independent quantity selection on AC strings, each selectable group must be wired to its own isolated relay/contactor output circuit.

---

## 2. Protection Panel Requirements

1. **MCB (Miniature Circuit Breaker)**: Dedicated Type-B/C MCB per AC zone branch sized to conductor ampacity and total string wattage (with inrush margin for LED driver SMPS units).
2. **RCD / RCBO (30 mA)**: Mandatory residual-current earth-leakage protection on **all** outdoor decorative circuits (`Main Gate`, `Entrance`, `Balcony`, `Garden`, `Roof`, `Front/Back Building`).
3. **SPD (Surge Protection Device)**: Type 2 SPD at the distribution board input to protect Raspberry Pi 5, DC SMPS drivers, and ESP32 nodes from lightning/grid transients.
4. **Earthing**: Continuous protective earth (`PE`) bonding to all metallic enclosures, outdoor poles, and power supply chassis.
5. **DC Branch Fusing**: Inline automotive/blade or polyfuse protection on every 5V, 12V, and 24V LED feeder cable to prevent thermal faults on long runs.
6. **Cable Sizing**: Calculate voltage drop (< 3% on 5V/12V DC runs) and select flame-retardant (`FR-LSH`), UV-resistant outdoor cables (`IP65`/`IP67` waterproof glands & connectors).

---

## 3. Fail-Safe, Manual Override & Emergency Isolation

1. **Safe Power-On Boot State**:
   - ESP32 firmware configures relay/MOSFET GPIOs to an explicit `OFF` state before enabling output drivers, using hardware pull-down/pull-up resistors aligned with active-low or active-high relay board polarity so boot transients do **not** flicker lights.
2. **Local Manual Override**:
   - Every zone enclosure includes a physical **Auto / Off / Manual ON** selector switch (`GPIO_MANUAL_OVERRIDE`) so the building lighting can operate or be cut off locally even if the Wi-Fi router or Raspberry Pi 5 is offline for maintenance.
3. **Emergency Power Isolation**:
   - A prominent, latched **Emergency Stop / Mains Isolator** physically disconnects load power upstream of the smart relays/contactors.
   - Software **Emergency OFF** (`POST /api/master/emergency-off`) immediately halts active schedules, dispatches high-priority `ALL_OFF` MQTT broadcasts across `Z01`–`Z10`, and locks scheduled auto-re-enable until cleared by an operator.
4. **Power-Failure Safe Recovery**:
   - Raspberry Pi 5 runs behind a **UPS** to prevent SD/PostgreSQL corruption during brownouts.
   - ESP32 controllers persist last acknowledged safe state in non-volatile flash (`NVS`) and enter failsafe `OFF` if MQTT heartbeat loss exceeds the watchdog timeout.
