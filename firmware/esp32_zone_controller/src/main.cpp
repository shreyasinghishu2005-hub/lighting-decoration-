/**
 * SmartGlow Distributed Zone Controller Firmware (ESP32-WROOM-32)
 *
 * Responsibilities:
 *  - Safe boot initialization (all AC relays and DC MOSFET outputs forced OFF)
 *  - Local Wi-Fi + MQTT command reception (`smartglow/zone/{id}/command`)
 *  - Emergency Stop listener (`smartglow/master/emergency`)
 *  - Hardware Watchdog (`esp_task_wdt`) & local NVS state persistence
 *  - Physical local manual override switch handling
 */

#include <Arduino.h>
#include <ArduinoJson.h>
#include <Preferences.h>
#include <PubSubClient.h>
#include <WiFi.h>
#include <esp_task_wdt.h>

#include "config.h"
#include "../../ac_controller/ac_relay_driver.h"
#include "../../dc_controller/dc_pwm_rgb_driver.h"

WiFiClient wifiClient;
PubSubClient mqttClient(wifiClient);
Preferences nvsStore;

AcRelayDriver acDriver;
DcPwmRgbDriver dcDriver;

static bool endpointStates[MAX_ZONE_ENDPOINTS] = {false};
static uint8_t endpointBrightness[MAX_ZONE_ENDPOINTS] = {100};
static bool emergencyLatched = false;
static bool manualOverrideActive = false;
static unsigned long lastHeartbeatMs = 0;
static unsigned long lastMqttAttemptMs = 0;

/**
 * Map global Light ID (e.g., "L001".."L500") to zero-based local channel index [0..49].
 */
int parseLocalChannelIndex(const char* lightId) {
  if (!lightId || lightId[0] != 'L') return -1;
  int globalNum = atoi(lightId + 1);
  if (globalNum <= 0) return -1;
  return (globalNum - 1) % MAX_ZONE_ENDPOINTS;
}

uint32_t parseHexColor(const char* hexStr) {
  if (!hexStr || hexStr[0] != '#') return 0xFFB347;
  return (uint32_t)strtoul(hexStr + 1, nullptr, 16);
}

void persistSafeStateToNvs() {
  nvsStore.begin("smartglow", false);
  nvsStore.putBytes("states", endpointStates, sizeof(endpointStates));
  nvsStore.putBool("emergency", emergencyLatched);
  nvsStore.end();
}

void applyHardwareOutputs() {
  if (emergencyLatched) {
    acDriver.allOff();
    dcDriver.allOff();
    return;
  }

  for (int ch = 0; ch < MAX_ZONE_ENDPOINTS; ch++) {
    bool active = manualOverrideActive ? true : endpointStates[ch];
    // Convention: every 3rd channel is AC relay/contactor circuit; others are DC PWM/RGB
    if ((ch + 1) % 3 == 0) {
      acDriver.setChannel(ch, active);
    } else {
      dcDriver.setChannel(ch, active, endpointBrightness[ch]);
    }
  }
}

void publishZoneStatus(const char* commandId, const char* ackStatus) {
  JsonDocument doc;
  doc["command_id"] = commandId;
  doc["zone_id"] = ZONE_ID;
  doc["device_id"] = DEVICE_ID;
  doc["ack_status"] = ackStatus;
  doc["wifi_rssi"] = WiFi.RSSI();
  doc["uptime_sec"] = millis() / 1000;
  doc["manual_override"] = manualOverrideActive;
  doc["emergency_latched"] = emergencyLatched;

  JsonArray activeArr = doc["active_lights"].to<JsonArray>();
  int zoneBase = (atoi(ZONE_NUM) - 1) * MAX_ZONE_ENDPOINTS;
  char idBuf[8];
  for (int ch = 0; ch < MAX_ZONE_ENDPOINTS; ch++) {
    if (endpointStates[ch]) {
      snprintf(idBuf, sizeof(idBuf), "L%03d", zoneBase + ch + 1);
      activeArr.add(idBuf);
    }
  }

  char outBuffer[1024];
  serializeJson(doc, outBuffer, sizeof(outBuffer));
  mqttClient.publish(TOPIC_ZONE_STATUS, outBuffer, false);
}

void onMqttMessage(char* topic, byte* payload, unsigned int length) {
  JsonDocument doc;
  DeserializationError err = deserializeJson(doc, payload, length);
  if (err) {
    return;
  }

  const char* cmdId = doc["command_id"] | "CMD-000";
  const char* action = doc["action"] | "ON";
  uint8_t brightness = doc["brightness"] | 100;
  uint32_t rgb = parseHexColor(doc["rgb_color"] | "#FFB347");
  const char* mode = doc["mode"] | "NORMAL";

  if (strcmp(topic, TOPIC_EMERGENCY) == 0 || strcmp(action, "EMERGENCY_OFF") == 0) {
    emergencyLatched = true;
    memset(endpointStates, 0, sizeof(endpointStates));
    applyHardwareOutputs();
    persistSafeStateToNvs();
    publishZoneStatus(cmdId, "ACK");
    return;
  }

  // Normal zone command clears soft latch unless hardware pin is asserted
  emergencyLatched = (digitalRead(PIN_EMERGENCY_SENSE) == LOW);
  if (emergencyLatched) {
    publishZoneStatus(cmdId, "BLOCKED_EMERGENCY");
    return;
  }

  bool turnOn = (strcmp(action, "OFF") != 0);
  JsonArray selected = doc["selected_lights"].as<JsonArray>();
  for (JsonVariant item : selected) {
    int ch = parseLocalChannelIndex(item.as<const char*>());
    if (ch >= 0 && ch < MAX_ZONE_ENDPOINTS) {
      endpointStates[ch] = turnOn;
      endpointBrightness[ch] = brightness;
    }
  }

  dcDriver.setMode(mode, rgb);
  applyHardwareOutputs();
  persistSafeStateToNvs();
  publishZoneStatus(cmdId, "ACK");
}

void ensureConnections() {
  if (WiFi.status() != WL_CONNECTED) {
    WiFi.mode(WIFI_STA);
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
    return;
  }

  if (!mqttClient.connected() && millis() - lastMqttAttemptMs > 5000) {
    lastMqttAttemptMs = millis();
    if (mqttClient.connect(DEVICE_ID, MQTT_USER, MQTT_PASS)) {
      mqttClient.subscribe(TOPIC_ZONE_COMMAND, 1);
      mqttClient.subscribe(TOPIC_EMERGENCY, 1);
      publishZoneStatus("BOOT-SYNC", "ONLINE");
    }
  }
}

void setup() {
  Serial.begin(115200);
  memset(endpointBrightness, 100, sizeof(endpointBrightness));
  pinMode(PIN_MANUAL_OVERRIDE, INPUT_PULLUP);
  pinMode(PIN_EMERGENCY_SENSE, INPUT_PULLUP);
  pinMode(PIN_STATUS_LED, OUTPUT);
  digitalWrite(PIN_STATUS_LED, LOW);

  // Initialize hardware drivers in guaranteed OFF safe state BEFORE connecting Wi-Fi
  acDriver.begin(I2C_SDA_PIN, I2C_SCL_PIN);
  dcDriver.begin(RGB_DATA_PIN, RGB_NUM_PIXELS);
  acDriver.allOff();
  dcDriver.allOff();

  // Enable ESP32 hardware task watchdog
  esp_task_wdt_init(WATCHDOG_TIMEOUT_SEC, true);
  esp_task_wdt_add(nullptr);

  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  mqttClient.setServer(MQTT_BROKER_IP, MQTT_BROKER_PORT);
  mqttClient.setBufferSize(2048);
  mqttClient.setCallback(onMqttMessage);
}

void loop() {
  esp_task_wdt_reset();

  // Check physical safety & manual override switches every cycle
  bool hwEmergency = (digitalRead(PIN_EMERGENCY_SENSE) == LOW);
  bool hwOverride = (digitalRead(PIN_MANUAL_OVERRIDE) == LOW);
  if (hwEmergency != emergencyLatched || hwOverride != manualOverrideActive) {
    emergencyLatched = hwEmergency;
    manualOverrideActive = hwOverride;
    applyHardwareOutputs();
  }

  ensureConnections();
  mqttClient.loop();
  dcDriver.animateTick();

  if (mqttClient.connected() && millis() - lastHeartbeatMs >= HEARTBEAT_INTERVAL_MS) {
    lastHeartbeatMs = millis();
    digitalWrite(PIN_STATUS_LED, !digitalRead(PIN_STATUS_LED));
    publishZoneStatus("HEARTBEAT", "ONLINE");
  }
}
