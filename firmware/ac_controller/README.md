# SmartGlow AC Switching Controller (`220–240V AC`)

## Electrical Architecture
- **Opto-Isolated Relay Modules**: ESP32 3.3V outputs or I2C `MCP23017` expanders drive optocouplers (`PC817` / `EL817`) with active-low safe initialization (`HIGH` = relay OFF during reset/boot).
- **High-Load Contactors**: Heavy decorative runs (Roof `Z05`, Front Building `Z06`, Main Gate `Z01`) use small relay outputs to switch DIN-rail AC contactors (`25A–40A`) equipped with RC snubbers across coils.
- **Protection**: Upstream Type-B/C MCB + `30 mA` RCBO + continuous `PE` earthing inside a separate locked mains enclosure.
