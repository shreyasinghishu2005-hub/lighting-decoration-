#pragma once

#include <Arduino.h>
#include <FastLED.h>

/**
 * Low-Voltage 5V / 12V / 24V DC MOSFET PWM & Addressable RGB Controller
 *
 * Drives non-addressable LED strips via hardware LEDC PWM + MOSFETs and
 * addressable WS2815 / WS2812B strips via FastLED.
 */
class DcPwmRgbDriver {
public:
  void begin(int rgbDataPin, int numPixels);
  void setChannel(int channel, bool on, uint8_t brightnessPct);
  void setMode(const char* modeName, uint32_t rgbHex);
  void animateTick();
  void allOff();

private:
  static constexpr int MAX_PIXELS = 50;
  CRGB leds_[MAX_PIXELS];
  int numPixels_ = MAX_PIXELS;
  uint32_t activeColor_ = 0xFFB347;
  bool chaseActive_ = false;
  bool rgbCycleActive_ = false;
  uint16_t animStep_ = 0;
  unsigned long lastAnimMs_ = 0;
};
