import { Cpu, MapPin, Power, ShieldAlert } from "lucide-react";

export default function ZoneManager({ zones, emergencyOff, busy, onControlZone }) {
  return (
    <section className="sg-panel">
      <div className="sg-panel-header">
        <div>
          <h2 className="sg-panel-title">Zone Management (10 Zones · 500 Planned Capacity)</h2>
          <p className="sg-panel-subtitle">
            Each zone provisions 50 independent AC/DC endpoints served by an isolated ESP32 controller
          </p>
        </div>
      </div>

      <div className="sg-grid-zones">
        {zones.map((zone) => {
          const pct = zone.installed_count > 0 ? Math.round((zone.active_count / zone.installed_count) * 100) : 0;
          const anyOn = zone.active_count > 0;
          const devOnline = zone.device?.status === "ONLINE";

          return (
            <article
              key={zone.zone_id}
              className="sg-kpi-card"
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 11,
                borderColor: anyOn ? "rgba(251, 191, 36, 0.32)" : undefined,
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8 }}>
                <div>
                  <span className="sg-mono" style={{ fontSize: "0.78rem", color: "var(--amber-400)", fontWeight: 700 }}>
                    {zone.zone_id}
                  </span>
                  <h3 style={{ margin: "2px 0 0", fontSize: "1rem" }}>{zone.name}</h3>
                  <div style={{ fontSize: "0.76rem", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: 4, marginTop: 2 }}>
                    <MapPin size={12} /> {zone.location}
                  </div>
                </div>
                <span className={`sg-badge ${devOnline ? "sg-badge--ok" : "sg-badge--off"}`}>
                  {devOnline ? "ONLINE" : "OFFLINE"}
                </span>
              </div>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.79rem", marginBottom: 5 }}>
                  <span className="sg-mono">
                    {zone.active_count} / {zone.installed_count} Active
                  </span>
                  <span className="sg-mono" style={{ color: "var(--text-secondary)" }}>
                    Cap {zone.capacity} · {Math.round(zone.power_watts)}W
                  </span>
                </div>
                <div className="sg-meter">
                  <div className="sg-meter-fill" style={{ width: `${pct}%` }} />
                </div>
              </div>

              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <span className="sg-badge sg-badge--ac">{zone.ac_count} AC</span>
                <span className="sg-badge sg-badge--dc">{zone.dc_count} DC</span>
                {zone.device && (
                  <span className="sg-badge" style={{ background: "rgba(255,255,255,0.06)", color: "var(--text-secondary)" }}>
                    <Cpu size={11} style={{ marginRight: 4 }} /> {zone.device.protocol}
                  </span>
                )}
              </div>

              <div style={{ display: "flex", gap: 8, marginTop: "auto", paddingTop: 4 }}>
                <button
                  type="button"
                  disabled={busy || emergencyOff || !devOnline}
                  onClick={() => onControlZone(zone.zone_id, "ON")}
                  className={`sg-btn ${anyOn ? "sg-btn--primary" : ""}`}
                  style={{ flex: 1, padding: "7px 8px", fontSize: "0.78rem" }}
                >
                  <Power size={13} /> Zone ON
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onControlZone(zone.zone_id, "OFF")}
                  className="sg-btn"
                  style={{ flex: 1, padding: "7px 8px", fontSize: "0.78rem" }}
                >
                  Zone OFF
                </button>
              </div>

              <button
                type="button"
                disabled={busy}
                onClick={() => onControlZone(zone.zone_id, "STATUS", { manual_override: !zone.manual_override })}
                className={`sg-btn ${zone.manual_override ? "sg-btn--danger" : ""}`}
                style={{ padding: "5px 10px", fontSize: "0.74rem" }}
              >
                <ShieldAlert size={13} /> Local Manual Override: {zone.manual_override ? "LATCHED" : "AUTO"}
              </button>
            </article>
          );
        })}
      </div>
    </section>
  );
}
