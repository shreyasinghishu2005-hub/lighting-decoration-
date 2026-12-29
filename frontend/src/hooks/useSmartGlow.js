import { useCallback, useEffect, useRef, useState } from "react";

async function apiRequest(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(payload.detail || `Request failed (${response.status})`);
  }
  return payload;
}

/**
 * Central SmartGlow state hook backed by FastAPI REST endpoints and live /ws/live updates.
 */
export function useSmartGlow() {
  const [overview, setOverview] = useState(null);
  const [lights, setLights] = useState([]);
  const [zones, setZones] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [solar, setSolar] = useState({ sunrise: "--:--", sunset: "--:--", timezone: "Asia/Kolkata" });
  const [scenes, setScenes] = useState([]);
  const [presets, setPresets] = useState([]);
  const [devices, setDevices] = useState([]);
  const [logs, setLogs] = useState([]);
  const [users, setUsers] = useState([]);
  const [wsConnected, setWsConnected] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const wsRef = useRef(null);

  const refreshAll = useCallback(async () => {
    try {
      const [
        ovData,
        lightsData,
        zonesData,
        schedData,
        scenesData,
        presetsData,
        devData,
        logsData,
        settingsData,
      ] = await Promise.all([
        apiRequest("/api/overview"),
        apiRequest("/api/lights?installed_only=true"),
        apiRequest("/api/zones"),
        apiRequest("/api/schedules"),
        apiRequest("/api/scenes"),
        apiRequest("/api/quantity/presets"),
        apiRequest("/api/devices/status"),
        apiRequest("/api/logs?limit=25"),
        apiRequest("/api/settings"),
      ]);

      setOverview(ovData);
      setLights(lightsData.lights || []);
      setZones(zonesData.zones || []);
      setSchedules(schedData.schedules || []);
      setSolar(schedData.solar || {});
      setScenes(scenesData.scenes || []);
      setPresets(presetsData.presets || []);
      setDevices(devData.devices || []);
      setLogs(logsData.logs || []);
      setUsers(settingsData.users || []);
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    let reconnectTimer = null;
    let alive = true;

    const connectWs = () => {
      const proto = window.location.protocol === "https:" ? "wss" : "ws";
      const ws = new WebSocket(`${proto}://${window.location.host}/ws/live`);
      wsRef.current = ws;

      ws.onopen = () => {
        if (alive) setWsConnected(true);
      };

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data);
          if (msg.event === "initial_state" || msg.event?.endsWith("_updated") || msg.event === "emergency_off" || msg.event === "scene_activated" || msg.event === "schedule_executed" || msg.event === "telemetry_tick") {
            if (msg.data?.energy) setOverview(msg.data);
            refreshAll();
          } else {
            refreshAll();
          }
        } catch {
          // Ignore malformed frame
        }
      };

      ws.onclose = () => {
        if (alive) {
          setWsConnected(false);
          reconnectTimer = setTimeout(connectWs, 3000);
        }
      };
    };

    connectWs();
    return () => {
      alive = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (wsRef.current) wsRef.current.close();
    };
  }, [refreshAll]);

  const runAction = useCallback(
    async (fn) => {
      setBusy(true);
      setError(null);
      try {
        const result = await fn();
        await refreshAll();
        return result;
      } catch (err) {
        setError(err.message);
        throw err;
      } finally {
        setBusy(false);
      }
    },
    [refreshAll]
  );

  return {
    overview,
    lights,
    zones,
    schedules,
    solar,
    scenes,
    presets,
    devices,
    logs,
    users,
    wsConnected,
    loading,
    busy,
    error,
    clearError: () => setError(null),
    refreshAll,
    actions: {
      masterControl: (action, installedCapacity = null) =>
        runAction(() =>
          apiRequest("/api/master/control", {
            method: "POST",
            body: JSON.stringify({ action, installed_capacity: installedCapacity }),
          })
        ),
      emergencyOff: () =>
        runAction(() => apiRequest("/api/master/emergency-off", { method: "POST" })),
      controlLights: (lightIds, action, brightness = null, rgbColor = null) =>
        runAction(() =>
          apiRequest("/api/lights/control", {
            method: "POST",
            body: JSON.stringify({
              light_ids: lightIds,
              action,
              brightness,
              rgb_color: rgbColor,
            }),
          })
        ),
      selectQuantity: (payload) =>
        runAction(() =>
          apiRequest("/api/quantity/select", {
            method: "POST",
            body: JSON.stringify(payload),
          })
        ),
      saveQuantityPreset: (name, lightIds, brightness = 95) =>
        runAction(() =>
          apiRequest("/api/quantity/presets", {
            method: "POST",
            body: JSON.stringify({ name, light_ids: lightIds, brightness }),
          })
        ),
      controlZone: (zoneId, action, options = {}) =>
        runAction(() =>
          apiRequest("/api/zones/control", {
            method: "POST",
            body: JSON.stringify({ zone_id: zoneId, action, ...options }),
          })
        ),
      createSchedule: (payload) =>
        runAction(() =>
          apiRequest("/api/schedules", {
            method: "POST",
            body: JSON.stringify(payload),
          })
        ),
      toggleSchedule: (id) =>
        runAction(() => apiRequest(`/api/schedules/${id}/toggle`, { method: "POST" })),
      runScheduleNow: (id) =>
        runAction(() => apiRequest(`/api/schedules/${id}/run`, { method: "POST" })),
      deleteSchedule: (id) =>
        runAction(() => apiRequest(`/api/schedules/${id}`, { method: "DELETE" })),
      activateScene: (sceneCode, applyToSelectedOnly = true) =>
        runAction(() =>
          apiRequest("/api/scenes/activate", {
            method: "POST",
            body: JSON.stringify({ scene_code: sceneCode, apply_to_selected_only: applyToSelectedOnly }),
          })
        ),
      createScene: (payload) =>
        runAction(() =>
          apiRequest("/api/scenes", {
            method: "POST",
            body: JSON.stringify(payload),
          })
        ),
      toggleDeviceOffline: (deviceId, offline) =>
        runAction(() =>
          apiRequest(`/api/devices/${deviceId}/simulate-offline`, {
            method: "POST",
            body: JSON.stringify({ offline }),
          })
        ),
      toggleOfflineMode: (offlineMode) =>
        runAction(() =>
          apiRequest("/api/settings/offline-mode", {
            method: "POST",
            body: JSON.stringify({ offline_mode: offlineMode }),
          })
        ),
    },
  };
}
