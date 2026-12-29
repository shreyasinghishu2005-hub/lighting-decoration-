#pragma once

#include <Arduino.h>

/**
 * Optocoupler-Isolated 220-240V AC Relay & Contactor Driver
 *
 * Uses I2C MCP23017 GPIO expanders to drive isolated relay coils without
 * exposing ESP32 3.3V pins directly to mains voltage.
 */
class AcRelayDriver {
public:
  void begin(int sdaPin, int sclPin);
  void setChannel(int channel, bool on);
  void allOff();

private:
  bool initialized_ = false;
  static constexpr bool ACTIVE_LOW_RELAYS = true;
};
