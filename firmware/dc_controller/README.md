# SmartGlow DC LED Controller (`5V / 12V / 24V DC`)

## Driver Design
- **MOSFET PWM Channels**: Uses logic-level N-channel MOSFETs (`IRLZ44N` / `AOD4184`) with `100 ohm` gate series resistors and `10k ohm` pull-downs to keep strips strictly `OFF` during ESP32 boot.
- **5 kHz Hardware LEDC + Gamma Correction**: Prevents audible coil whine and camera flicker while providing smooth warm-tungsten dimming.
- **Addressable RGB (`WS2815 12V` / `WS2812B 5V`)**: Dual-signal WS2815 strips prevent single-LED failure from breaking downstream segments in outdoor installations.
