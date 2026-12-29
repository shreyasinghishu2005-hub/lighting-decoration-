-- SmartGlow PostgreSQL Reference Schema (10 Core Domain Tables + Runtime State)
-- Compatible with PostgreSQL 15+ on Raspberry Pi 5

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(64) UNIQUE NOT NULL,
    full_name VARCHAR(120) NOT NULL,
    password_hash VARCHAR(256) NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'OPERATOR',
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS zones (
    zone_id VARCHAR(8) PRIMARY KEY,
    name VARCHAR(64) NOT NULL,
    location VARCHAR(120) NOT NULL,
    capacity INTEGER NOT NULL DEFAULT 50,
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    manual_override BOOLEAN NOT NULL DEFAULT FALSE,
    description TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS devices (
    device_id VARCHAR(32) PRIMARY KEY,
    name VARCHAR(96) NOT NULL,
    device_type VARCHAR(32) NOT NULL,
    zone_id VARCHAR(8) REFERENCES zones(zone_id) ON DELETE SET NULL,
    ip_address VARCHAR(45) NOT NULL,
    mac_address VARCHAR(32) NOT NULL,
    protocol VARCHAR(24) NOT NULL DEFAULT 'WIFI_MQTT',
    firmware_version VARCHAR(32) NOT NULL DEFAULT '1.2.0',
    status VARCHAR(24) NOT NULL DEFAULT 'ONLINE',
    wifi_rssi INTEGER NOT NULL DEFAULT -52,
    uptime_sec INTEGER NOT NULL DEFAULT 0,
    watchdog_timeout_sec INTEGER NOT NULL DEFAULT 30,
    offline_simulated BOOLEAN NOT NULL DEFAULT FALSE,
    safe_state VARCHAR(16) NOT NULL DEFAULT 'OFF',
    last_heartbeat TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS lights (
    light_id VARCHAR(16) PRIMARY KEY,
    name VARCHAR(96) NOT NULL,
    zone_id VARCHAR(8) NOT NULL REFERENCES zones(zone_id) ON DELETE CASCADE,
    device_id VARCHAR(32) NOT NULL REFERENCES devices(device_id) ON DELETE CASCADE,
    power_type VARCHAR(8) NOT NULL CHECK (power_type IN ('AC', 'DC')),
    voltage VARCHAR(12) NOT NULL,
    control_type VARCHAR(24) NOT NULL,
    channel_pin INTEGER NOT NULL,
    is_installed BOOLEAN NOT NULL DEFAULT TRUE,
    is_on BOOLEAN NOT NULL DEFAULT FALSE,
    brightness INTEGER NOT NULL DEFAULT 100 CHECK (brightness >= 0 AND brightness <= 100),
    rgb_color VARCHAR(16) NOT NULL DEFAULT '#FFB347',
    wattage DOUBLE PRECISION NOT NULL DEFAULT 12.0,
    last_changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS schedules (
    id SERIAL PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    schedule_type VARCHAR(32) NOT NULL,
    trigger_time VARCHAR(8),
    solar_event VARCHAR(16),
    solar_offset_min INTEGER NOT NULL DEFAULT 0,
    days_of_week JSONB NOT NULL DEFAULT '["MON","TUE","WED","THU","FRI","SAT","SUN"]'::jsonb,
    festival_date VARCHAR(16),
    target_mode VARCHAR(32),
    target_quantity INTEGER,
    selection_method VARCHAR(32),
    is_enabled BOOLEAN NOT NULL DEFAULT TRUE,
    offline_capable BOOLEAN NOT NULL DEFAULT TRUE,
    last_run_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS schedule_actions (
    id SERIAL PRIMARY KEY,
    schedule_id INTEGER NOT NULL REFERENCES schedules(id) ON DELETE CASCADE,
    zone_id VARCHAR(8) REFERENCES zones(zone_id) ON DELETE CASCADE,
    target_lights JSONB NOT NULL DEFAULT '[]'::jsonb,
    action VARCHAR(32) NOT NULL,
    brightness INTEGER DEFAULT 100,
    rgb_color VARCHAR(16),
    delay_seconds INTEGER NOT NULL DEFAULT 0,
    step_order INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS scenes (
    id SERIAL PRIMARY KEY,
    scene_code VARCHAR(48) UNIQUE NOT NULL,
    name VARCHAR(96) NOT NULL,
    category VARCHAR(32) NOT NULL DEFAULT 'MODE',
    mode_type VARCHAR(32) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    default_brightness INTEGER NOT NULL DEFAULT 100,
    default_color VARCHAR(16) NOT NULL DEFAULT '#FFB347',
    animation_pattern VARCHAR(48) NOT NULL DEFAULT 'STATIC',
    is_active BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS scene_actions (
    id SERIAL PRIMARY KEY,
    scene_id INTEGER NOT NULL REFERENCES scenes(id) ON DELETE CASCADE,
    light_id VARCHAR(16) NOT NULL REFERENCES lights(light_id) ON DELETE CASCADE,
    action VARCHAR(16) NOT NULL DEFAULT 'ON',
    brightness INTEGER NOT NULL DEFAULT 100,
    rgb_color VARCHAR(16) NOT NULL DEFAULT '#FFB347',
    sequence_order INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS telemetry (
    id SERIAL PRIMARY KEY,
    device_id VARCHAR(32) REFERENCES devices(device_id) ON DELETE CASCADE,
    zone_id VARCHAR(8) REFERENCES zones(zone_id) ON DELETE CASCADE,
    power_watts DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    ac_watts DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    dc_watts DOUBLE PRECISION NOT NULL DEFAULT 0.0,
    voltage_ac DOUBLE PRECISION NOT NULL DEFAULT 230.0,
    voltage_dc DOUBLE PRECISION NOT NULL DEFAULT 12.0,
    active_lights_count INTEGER NOT NULL DEFAULT 0,
    temperature_c DOUBLE PRECISION NOT NULL DEFAULT 36.5,
    online_status VARCHAR(24) NOT NULL DEFAULT 'ONLINE',
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS command_logs (
    id SERIAL PRIMARY KEY,
    command_id VARCHAR(32) NOT NULL,
    zone_id VARCHAR(8) REFERENCES zones(zone_id) ON DELETE SET NULL,
    device_id VARCHAR(32) REFERENCES devices(device_id) ON DELETE SET NULL,
    selected_lights JSONB NOT NULL DEFAULT '[]'::jsonb,
    action VARCHAR(32) NOT NULL,
    payload_json JSONB NOT NULL DEFAULT '{}'::jsonb,
    status VARCHAR(24) NOT NULL DEFAULT 'ACKED',
    ack_latency_ms INTEGER NOT NULL DEFAULT 14,
    source VARCHAR(32) NOT NULL DEFAULT 'DASHBOARD',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    acked_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS system_state (
    config_key VARCHAR(64) PRIMARY KEY,
    config_value JSONB NOT NULL DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_lights_zone ON lights(zone_id);
CREATE INDEX IF NOT EXISTS idx_lights_installed_on ON lights(is_installed, is_on);
CREATE INDEX IF NOT EXISTS idx_telemetry_recorded ON telemetry(recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_command_logs_created ON command_logs(created_at DESC);
