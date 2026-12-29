import { Activity, Cpu, Lightbulb, Terminal, Zap } from "lucide-react";

export default function OverviewPanel({ overview, zones, busy, onToggleZone, onNavigate }) {
  const energy = overview?.energy || {};
  const devSummary = overview?.devices_summary || { total: 11, online: 11, offline: 0 };
  const runtime = overview?.runtime || {};
  const commands = overview?.recent_commands || [];

  const installed = energy.installed_lights_count || 0;
  const active = energy.active_lights_count || 0;
  const inactive = Math.max(0, installed - active);
  const pct = installed > 0 ? Math.round((active / installed) * 100) : 0;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="sg-kpi-grid">
        <div className="sg-kpi-card">
          <div className="sg-kpi-label">Active / Installed Lights</div>
          <div className="sg-kpi-value">
            {active} <span style={{ fontSize: "0.95rem", color: "var(--text-secondary)" }}>/ {installed}</span>
          </div>
          <div className="sg-meter" style={{ marginTop: 8 }}>
            <div className="sg-meter-fill" style={{ width: `${pct}%` }} />
          </div>
          <div className="sg-kpi-meta">{pct}% illumination · {inactive} OFF · Max 500 cap</div>
        </div>

        <div className="sg-kpi-card">
          <div className="sg-kpi-label">Total Electrical Load</div>
          <div className="sg-kpi-value">{Math.round(energy.total_watts || 0)} W</div>
          <div className="sg-kpi-meta sg-mono">
            AC: {Math.round(energy.ac_watts || 0)}W · DC: {Math.round(energy.dc_watts || 0)}W
          </div>
        </div>

        <div className="sg-kpi-card">
          <div className="sg-kpi-label">Controller Nodes</div>
          <div className="sg-kpi-value" style={{ color: devSummary.offline > 0 ? "#fca5a5" : "#6ee7b7" }}>
            {devSummary.online}/{devSummary.total}
          </div>
          <div className="sg-kpi-meta">
            RPi 5 Central + 10 ESP32 Zone Controllers
          </div>
        </div>

        <div className="sg-kpi-card">
          <div className="sg-kpi-label">Active Mode &amp; Selection</div>
          <div className="sg-kpi-value" style={{ fontSize: "1.18rem", paddingTop: 4 }}>
            {runtime.emergency_off ? "EMERGENCY STOP" : runtime.active_mode || "NORMAL"}
          </div>
          <div className="sg-kpi-meta">
            Method: <span className="sg-mono">{runtime.selection_method || "ZONE_WISE"}</span>
          </div>
        </div>
      </div>

      <div className="sg-grid-2">
        <section className="sg-panel">
          <div className="sg-panel-header">
            <div>
              <h3 className="sg-panel-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Lightbulb size={16} color="#fbbf24" /> 10-Zone Illumination Matrix
              </h3>
              <p className="sg-panel-subtitle">50 planned endpoints per zone · instant circuit control</p>
            </div>
            <button type="button" className="sg-btn" onClick={() => onNavigate("zones")}>
              Open Zones
            </button>
          </div>

          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {zones.map((zone) => {
              const zPct = zone.installed_count > 0 ? Math.round((zone.active_count / zone.installed_count) * 100) : 0;
              const isZoneOn = zone.active_count > 0;
              return (
                <div
                  key={zone.zone_id}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr auto",
                    gap: 10,
                    alignItems: "center",
                    padding: "8px 10px",
                    borderRadius: 10,
                    background: "var(--bg-inset)",
                    border: "1px solid var(--border-subtle)",
                  }}
                >
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.84rem", marginBottom: 5 }}>
                      <span>
                        <strong className="sg-mono" style={{ color: "var(--amber-400)" }}>{zone.zone_id}</strong> · {zone.name}
                      </span>
                      <span className="sg-mono" style={{ color: "var(--text-secondary)", fontSize: "0.78rem" }}>
                        {zone.active_count}/{zone.installed_count} ON · {Math.round(zone.power_watts)}W
                      </span>
                    </div>
                    <div className="sg-meter">
                      <div className="sg-meter-fill" style={{ width: `${zPct}%` }} />
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || runtime.emergency_off}
                    onClick={() => onToggleZone(zone.zone_id, isZoneOn ? "OFF" : "ON")}
                    className={`sg-btn ${isZoneOn ? "sg-btn--primary" : ""}`}
                    style={{ padding: "5px 11px", fontSize: "0.76rem" }}
                  >
                    {isZoneOn ? "OFF" : "ON"}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section className="sg-panel">
          <div className="sg-panel-header">
            <div>
              <h3 className="sg-panel-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <Terminal size={16} color="#fbbf24" /> Live MQTT Dispatch &amp; Ack Stream
              </h3>
              <p className="sg-panel-subtitle">Exact endpoint ID payloads sent to ESP32 zone nodes</p>
            </div>
            <button type="button" className="sg-btn" onClick={() => onNavigate("devices")}>
              <Cpu size={14} /> Nodes
            </button>
          </div>

          <div className="sg-table-wrap">
            <table className="sg-table">
              <thead>
                <tr>
                  <th>Command</th>
                  <th>Zone</th>
                  <th>Action</th>
                  <th>IDs</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {commands.map((cmd) => (
                  <tr key={`${cmd.command_id}-${cmd.created_at}`}>
                    <td className="sg-mono" style={{ color: "var(--tungsten-glow)" }}>{cmd.command_id}</td>
                    <td className="sg-mono">{cmd.zone_id || "ALL"}</td>
                    <td>{cmd.action}</td>
                    <td className="sg-mono">{cmd.count}</td>
                    <td>
                      <span className={`sg-badge ${cmd.status === "ACKED" ? "sg-badge--ok" : "sg-badge--off"}`}>
                        {cmd.status} {cmd.ack_latency_ms ? `(${cmd.ack_latency_ms}ms)` : ""}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div
            style={{
              marginTop: 14,
              padding: "11px 13px",
              borderRadius: 10,
              background: "var(--bg-inset)",
              border: "1px solid var(--border-subtle)",
              fontSize: "0.78rem",
              color: "var(--text-secondary)",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 10,
            }}
          >
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Zap size={14} color="#f59e0b" /> AC 230V &amp; DC 5V/12V/24V buses electrically isolated
            </span>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
              <Activity size={14} color="#10b981" /> Est. {energy.estimated_daily_kwh || 0} kWh/day
            </span>
          </div>
        </section>
      </div>
    </div>
  );
}
