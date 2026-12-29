#pragma once

// ============================================================================
// SmartGlow ESP32 Zone Controller Hardware Configuration
// Change ZONE_ID and ZONE_NUM per physical node (Z01..Z10).
// ============================================================================

#define SMARTGLOW_FIRMWARE_VERSION "1.4.2-wdt"
#define ZONE_ID "Z01"
#define ZONE_NUM "01"
#define DEVICE_ID "ESP32-Z01"

// Maximum independently controlled endpoints per zone node
#define MAX_ZONE_ENDPOINTS 50

// Local Wi-Fi & Raspberry Pi 5 MQTT Broker Settings
#define WIFI_SSID "SmartGlow-IoT-LAN"
#define WIFI_PASSWORD "CHANGE_ME_WIFI_PASS"

#define MQTT_BROKER_IP "192.168.10.10"
#define MQTT_BROKER_PORT 1883
#define MQTT_USER "smartglow"
#define MQTT_PASS "CHANGE_ME_MQTT_PASS"

#define TOPIC_ZONE_COMMAND "smartglow/zone/" ZONE_NUM "/command"
#define TOPIC_ZONE_STATUS  "smartglow/zone/" ZONE_NUM "/status"
#define TOPIC_EMERGENCY    "smartglow/master/emergency"

// I2C Bus for MCP23017 Isolated Relay Expander (AC Switching)
#define I2C_SDA_PIN 21
#define I2C_SCL_PIN 22

// RS-485 Transceiver Pins (Optional Long-Range Bus for Gate/Garden/Roof)
#define RS485_TX_PIN 17
#define RS485_RX_PIN 16
#define RS485_DE_RE_PIN 4

// Physical Safety & Manual Override Pins (Active LOW with internal pull-up)
#define PIN_MANUAL_OVERRIDE 32
#define PIN_EMERGENCY_SENSE 33
#define PIN_STATUS_LED      2

// DC Low-Voltage Outputs
#define DC_PWM_CHANNELS     8
#define RGB_DATA_PIN        18
#define RGB_NUM_PIXELS      50

// Hardware Watchdog & Heartbeat Intervals
#define WATCHDOG_TIMEOUT_SEC 30
#define HEARTBEAT_INTERVAL_MS 10000
