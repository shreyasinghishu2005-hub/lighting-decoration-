#include "dc_pwm_rgb_driver.h"

// Hardware PWM MOSFET pins for 5V / 12V / 24V non-addressable LED strips
static const int DC_PWM_PINS[] = {15, 19, 23, 5};
static const int DC_PWM_COUNT = sizeof(DC_PWM_PINS) / sizeof(DC_PWM_PINS[0]);

// CIE-1931 approximate gamma correction lookup for smooth LED dimming
static uint8_t applyGamma(uint8_t pct) {
  float norm = constrain(pct, 0, 100) / 100.0f;
  return (uint8_t)(powf(norm, 2.2f) * 255.0f);
}

void DcPwmRgbDriver::begin(int rgbDataPin, int numPixels) {
  (void)rgbDataPin; // FastLED template pin must be compile-time constant (GPIO 18)
  numPixels_ = min(numPixels, MAX_PIXELS);
  for (int i = 0; i < DC_PWM_COUNT; i++) {
    ledcSetup(i, 5000, 8);
    ledcAttachPin(DC_PWM_PINS[i], i);
    ledcWrite(i, 0);
  }

  FastLED.addLeds<WS2812B, 18, GRB>(leds_, numPixels_);
  FastLED.setBrightness(220);
  allOff();
}

void DcPwmRgbDriver::setChannel(int channel, bool on, uint8_t brightnessPct) {
  if (channel < 0) return;
  uint8_t duty = on ? applyGamma(brightnessPct) : 0;

  if (channel < DC_PWM_COUNT) {
    ledcWrite(channel, duty);
  }

  int pixelIdx = channel % numPixels_;
  if (!on) {
    leds_[pixelIdx] = CRGB::Black;
  } else {
    CRGB color((activeColor_ >> 16) & 0xFF, (activeColor_ >> 8) & 0xFF, activeColor_ & 0xFF);
    color.nscale8_video(duty);
    leds_[pixelIdx] = color;
  }
  FastLED.show();
}

void DcPwmRgbDriver::setMode(const char* modeName, uint32_t rgbHex) {
  activeColor_ = rgbHex;
  chaseActive_ = (strcmp(modeName, "CELEBRATION") == 0);
  rgbCycleActive_ = (strcmp(modeName, "RGB") == 0);
}

void DcPwmRgbDriver::animateTick() {
  if ((!chaseActive_ && !rgbCycleActive_) || millis() - lastAnimMs_ < 90) {
    return;
  }
  lastAnimMs_ = millis();
  animStep_++;

  if (rgbCycleActive_) {
    uint8_t hue = (animStep_ * 4) & 0xFF;
    for (int i = 0; i < numPixels_; i++) {
      if (leds_[i]) {
        leds_[i] = CHSV((hue + i * 7) & 0xFF, 220, 220);
      }
    }
    FastLED.show();
  } else if (chaseActive_) {
    for (int i = 0; i < numPixels_; i++) {
      if (leds_[i]) {
        uint8_t pulse = ((i + animStep_) % 4 == 0) ? 255 : 110;
        leds_[i] = CRGB(255, 165, 50).nscale8(pulse);
      }
    }
    FastLED.show();
  }
}

void DcPwmRgbDriver::allOff() {
  chaseActive_ = false;
  rgbCycleActive_ = false;
  for (int i = 0; i < DC_PWM_COUNT; i++) {
    ledcWrite(i, 0);
  }
  fill_solid(leds_, numPixels_, CRGB::Black);
  FastLED.show();
}
