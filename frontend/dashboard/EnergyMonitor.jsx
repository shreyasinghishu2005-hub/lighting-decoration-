import { Activity, Zap } from "lucide-react";

export default function EnergyMonitor({ overview }) {
  const energy = overview?.energy || {};
  const history = energy.history || [];
  const zones = energy.zone_breakdown || [];

  const totalW = Math.max(1, energy.total_watts || 0);
  const acShare = Math.round(((energy.ac_watts || 0) / totalW) * 100);
  const dcShare = 100 - acShare;

  // Build responsive SVG polyline for recent power history
  const maxWatts = Math.max(400, ...history.map((h) => h.power_watts || 0));
  const chartW = 680;
  const chartH = 190;
  const points = history.map((pt, idx) => {
    const x = history.length > 1 ? (idx / (history.length - 1)) * (chartW - 40) + 20 : chartW / 2;
    const y = chartH - 22 - ((pt.power_watts || 0) / maxWatts) * (chartH - 44);
    return { x, y, watts: pt.power_watts, active: pt.active_lights_count };
  });
  const polylinePoints = points.map((p) => `${p.x},${p.y}`).join(" ");

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <div className="sg-kpi-grid">
        <div className="sg-kpi-card">
          <div className="sg-kpi-label">Live Total Load</div>
          <div className="sg-kpi-value">{Math.round(energy.total_watts || 0)} W</div>
          <div className="sg-kpi-meta">Combined AC + DC decorative load</div>
        </div>
        <div className="sg-kpi-card">
          <div className="sg-kpi-label">220–240V AC Bus</div>
          <div className="sg-kpi-value" style={{ color: "#fdba74" }}>{Math.round(energy.ac_watts || 0)} W</div>
          <div className="sg-kpi-meta sg-mono">{energy.voltage_ac || 231.2} V · {acShare}% share</div>
        </div>
        <div className="sg-kpi-card">
          <div className="sg-kpi-label">5V / 12V / 24V DC Bus</div>
          <div className="sg-kpi-value" style={{ color: "#fde68a" }}>{Math.round(energy.dc_watts || 0)} W</div>
          <div className="sg-kpi-meta sg-mono">{energy.voltage_dc || 12.04} V · {dcShare}% share</div>
        </div>
        <div className="sg-kpi-card">
          <div className="sg-kpi-label">Estimated Evening Usage</div>
          <div className="sg-kpi-value">{energy.estimated_daily_kwh || 0} kWh</div>
          <div className="sg-kpi-meta">Approx. Rs {energy.estimated_monthly_cost_inr || 0} / month (5h/day)</div>
        </div>
      </div>

      <section className="sg-panel">
        <div className="sg-panel-header">
          <div>
            <h2 className="sg-panel-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Activity size={17} color="#fbbf24" /> Power Telemetry Trend (Watts)
            </h2>
            <p className="sg-panel-subtitle">Real-time AC/DC load curve captured by Raspberry Pi 5 central telemetry service</p>
          </div>
          <span className="sg-pill sg-mono">Peak in window: {Math.round(maxWatts)} W</span>
        </div>

        <div style={{ width: "100%", overflowX: "auto" }}>
          <svg viewBox={`0 0 ${chartW} ${chartH}`} style={{ width: "100%", minWidth: 460, height: 210 }}>
            <defs>
              <linearGradient id="sgPowerGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fbbf24" stopOpacity="0.4" />
                <stop offset="100%" stopColor="#fbbf24" stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {[0.25, 0.5, 0.75].map((frac) => {
              const gy = chartH - 22 - frac * (chartH - 44);
              return (
                <line
                  key={frac}
                  x1="20"
                  y1={gy}
                  x2={chartW - 20}
                  y2={gy}
                  stroke="rgba(255,210,125,0.1)"
                  strokeDasharray="4 4"
                />
              );
            })}
            {points.length > 1 && (
              <>
                <polygon
                  points={`20,${chartH - 22} ${polylinePoints} ${points[points.length - 1].x},${chartH - 22}`}
                  fill="url(#sgPowerGrad)"
                />
                <polyline fill="none" stroke="#fbbf24" strokeWidth="2.5" points={polylinePoints} />
              </>
            )}
            {points.map((pt, idx) => (
              <circle key={idx} cx={pt.x} cy={pt.y} r="4" fill="#ffd27d" stroke="#08090b" strokeWidth="1.5">
                <title>{`${Math.round(pt.watts)} W (${pt.active} lights)`}</title>
              </circle>
            ))}
          </svg>
        </div>
      </section>

      <section className="sg-panel">
        <div className="sg-panel-header">
          <div>
            <h3 className="sg-panel-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <Zap size={16} color="#ea580c" /> Zone Load Distribution
            </h3>
          </div>
        </div>
        <div className="sg-table-wrap">
          <table className="sg-table">
            <thead>
              <tr>
                <th>Zone</th>
                <th>Location</th>
                <th>Active / Installed</th>
                <th>Load (Watts)</th>
                <th>Share</th>
              </tr>
            </thead>
            <tbody>
              {zones.map((z) => {
                const share = Math.round(((z.power_watts || 0) / totalW) * 100);
                return (
                  <tr key={z.zone_id}>
                    <td className="sg-mono" style={{ color: "var(--amber-400)" }}>{z.zone_id}</td>
                    <td>{z.name}</td>
                    <td className="sg-mono">{z.active_lights} / {z.installed_lights}</td>
                    <td className="sg-mono">{Math.round(z.power_watts)} W</td>
                    <td style={{ minWidth: 130 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <div className="sg-meter">
                          <div className="sg-meter-fill" style={{ width: `${share}%` }} />
                        </div>
                        <span className="sg-mono" style={{ fontSize: "0.75rem" }}>{share}%</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
