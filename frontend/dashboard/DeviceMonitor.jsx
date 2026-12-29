import { Cpu, Wifi, WifiOff } from "lucide-react";

export default function DeviceMonitor({ devices, busy, onToggleDeviceOffline }) {
  const onlineCount = devices.filter((d) => d.status === "ONLINE").length;

  return (
    <section className="sg-panel">
      <div className="sg-panel-header">
        <div>
          <h2 className="sg-panel-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <Cpu size={17} color="#fbbf24" /> Hardware Controllers &amp; Watchdog Health
          </h2>
          <p className="sg-panel-subtitle">
            {onlineCount}/{devices.length} controllers online · Simulate an ESP32 dropout to verify failsafe OFF recovery
          </p>
        </div>
      </div>

      <div className="sg-table-wrap">
        <table className="sg-table">
          <thead>
            <tr>
              <th>Device ID</th>
              <th>Role / Zone</th>
              <th>Protocol &amp; IP</th>
              <th>Signal</th>
              <th>Firmware</th>
              <th>Safe State</th>
              <th>Status</th>
              <th>Failsafe Test</th>
            </tr>
          </thead>
          <tbody>
            {devices.map((dev) => {
              const isOnline = dev.status === "ONLINE";
              return (
                <tr key={dev.device_id}>
                  <td className="sg-mono" style={{ color: "var(--tungsten-glow)" }}>{dev.device_id}</td>
                  <td>
                    <div style={{ fontWeight: 500 }}>{dev.name}</div>
                    <div style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>
                      {dev.zone_id ? `Zone ${dev.zone_id}` : "Central Automation Server"} · MAC {dev.mac_address}
                    </div>
                  </td>
                  <td className="sg-mono">
                    <div>{dev.ip_address}</div>
                    <div style={{ fontSize: "0.73rem", color: "var(--text-secondary)" }}>{dev.protocol}</div>
                  </td>
                  <td className="sg-mono">{dev.wifi_rssi} dBm</td>
                  <td className="sg-mono">{dev.firmware_version}</td>
                  <td className="sg-mono">{dev.safe_state}</td>
                  <td>
                    <span className={`sg-badge ${isOnline ? "sg-badge--ok" : "sg-badge--off"}`}>
                      {isOnline ? <Wifi size={12} style={{ marginRight: 4 }} /> : <WifiOff size={12} style={{ marginRight: 4 }} />}
                      {dev.status}
                    </span>
                  </td>
                  <td>
                    {dev.device_type === "ESP32_ZONE" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onToggleDeviceOffline(dev.device_id, isOnline)}
                        className={`sg-btn ${isOnline ? "" : "sg-btn--emerald"}`}
                        style={{ padding: "5px 10px", fontSize: "0.75rem" }}
                      >
                        {isOnline ? "Simulate Dropout" : "Reconnect Node"}
                      </button>
                    ) : (
                      <span style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>UPS Protected</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
