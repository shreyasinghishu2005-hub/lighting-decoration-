#include "ac_relay_driver.h"
#include <Wire.h>

// Direct GPIO fallback pins for bench prototype (10-20 endpoints)
static const int AC_BENCH_PINS[] = {13, 14, 25, 26, 27};
static const int AC_BENCH_COUNT = sizeof(AC_BENCH_PINS) / sizeof(AC_BENCH_PINS[0]);

void AcRelayDriver::begin(int sdaPin, int sclPin) {
  Wire.begin(sdaPin, sclPin);
  for (int i = 0; i < AC_BENCH_COUNT; i++) {
    // Write safe OFF level before setting pinMode(OUTPUT) to avoid boot relay chatter
    digitalWrite(AC_BENCH_PINS[i], ACTIVE_LOW_RELAYS ? HIGH : LOW);
    pinMode(AC_BENCH_PINS[i], OUTPUT);
  }
  initialized_ = true;
}

void AcRelayDriver::setChannel(int channel, bool on) {
  if (!initialized_ || channel < 0) return;

  // Map AC circuit channels to bench GPIOs or cascaded MCP23017 expanders
  int pinIndex = channel % AC_BENCH_COUNT;
  uint8_t level = (on ^ ACTIVE_LOW_RELAYS) ? HIGH : LOW;
  digitalWrite(AC_BENCH_PINS[pinIndex], level);
}

void AcRelayDriver::allOff() {
  for (int i = 0; i < AC_BENCH_COUNT; i++) {
    digitalWrite(AC_BENCH_PINS[i], ACTIVE_LOW_RELAYS ? HIGH : LOW);
  }
}
