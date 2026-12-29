import { useMemo, useState } from "react";
import { Search, Sliders, Sun } from "lucide-react";

const WARM_RGB_SWATCHES = ["#FFB347", "#FFD27D", "#FF9E2C", "#10B981", "#EF4444", "#38BDF8"];

export default function LightMatrix({ lights, zones, emergencyOff, busy, onControlLights }) {
  const [zoneFilter, setZoneFilter] = useState("ALL");
  const [powerFilter, setPowerFilter] = useState("ALL");
  const [stateFilter, setStateFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const [inspectedId, setInspectedId] = useState(null);
  const [customBrightness, setCustomBrightness] = useState(90);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return lights.filter((light) => {
      if (zoneFilter !== "ALL" && light.zone_id !== zoneFilter) return false;
      if (powerFilter !== "ALL" && light.power_type !== powerFilter) return false;
      if (stateFilter === "ON" && !light.is_on) return false;
      if (stateFilter === "OFF" && light.is_on) return false;
      if (q && !light.light_id.toLowerCase().includes(q) && !light.name.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [lights, zoneFilter, powerFilter, stateFilter, search]);

  const inspectedLight = useMemo(
    () => lights.find((l) => l.light_id === inspectedId) || filtered[0] || null,
    [lights, filtered, inspectedId]
  );

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <section className="sg-panel">
        <div className="sg-panel-header">
          <div>
            <h2 className="sg-panel-title">Individual Endpoint Matrix ({lights.length} Installed)</h2>
            <p className="sg-panel-subtitle">
              Click any light node to toggle its isolated AC circuit or DC MOSFET/RGB output; use inspector to tune PWM &amp; RGB
            </p>
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              disabled={busy || emergencyOff || filtered.length === 0}
              onClick={() => onControlLights(filtered.map((l) => l.light_id), "ON")}
              className="sg-btn sg-btn--primary"
            >
              Turn Filtered ON ({filtered.length})
            </button>
            <button
              type="button"
              disabled={busy || filtered.length === 0}
              onClick={() => onControlLights(filtered.map((l) => l.light_id), "OFF")}
              className="sg-btn"
            >
              Turn Filtered OFF
            </button>
          </div>
        </div>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(155px, 1fr))",
            gap: 10,
            marginBottom: 16,
          }}
        >
          <div style={{ position: "relative" }}>
            <Search size={14} style={{ position: "absolute", left: 10, top: 11, color: "var(--text-muted)" }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search L001 or name..."
              className="sg-input"
              style={{ paddingLeft: 30 }}
            />
          </div>

          <select value={zoneFilter} onChange={(e) => setZoneFilter(e.target.value)} className="sg-select">
            <option value="ALL">All 10 Zones</option>
            {zones.map((z) => (
              <option key={z.zone_id} value={z.zone_id}>
                {z.zone_id} · {z.name}
              </option>
            ))}
          </select>

          <select value={powerFilter} onChange={(e) => setPowerFilter(e.target.value)} className="sg-select">
            <option value="ALL">AC + DC Circuits</option>
            <option value="AC">AC 220–240V Only</option>
            <option value="DC">DC 5V / 12V / 24V Only</option>
          </select>

          <select value={stateFilter} onChange={(e) => setStateFilter(e.target.value)} className="sg-select">
            <option value="ALL">All States</option>
            <option value="ON">Lit / Active Only</option>
            <option value="OFF">Standby / OFF Only</option>
          </select>
        </div>

        {inspectedLight && (
          <div
            style={{
              marginBottom: 16,
              padding: "13px 15px",
              borderRadius: 11,
              background: "var(--bg-inset)",
              border: "1px solid var(--border-strong)",
              display: "flex",
              flexWrap: "wrap",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 14,
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <span className="sg-mono" style={{ color: "var(--tungsten-glow)", fontWeight: 700 }}>
                  {inspectedLight.light_id}
                </span>
                <strong>{inspectedLight.name}</strong>
                <span className={`sg-badge ${inspectedLight.power_type === "AC" ? "sg-badge--ac" : "sg-badge--dc"}`}>
                  {inspectedLight.power_type} {inspectedLight.voltage} · {inspectedLight.control_type}
                </span>
              </div>
              <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)", marginTop: 4 }}>
                Controller <span className="sg-mono">{inspectedLight.device_id}</span> · GPIO/Ch{" "}
                <span className="sg-mono">{inspectedLight.channel_pin}</span> · Rated{" "}
                <span className="sg-mono">{inspectedLight.wattage}W</span>
              </div>
            </div>

            {inspectedLight.power_type === "DC" ? (
              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.8rem" }}>
                  <Sun size={14} color="#fbbf24" /> PWM
                  <input
                    type="range"
                    min="10"
                    max="100"
                    value={customBrightness}
                    onChange={(e) => setCustomBrightness(Number(e.target.value))}
                  />
                  <span className="sg-mono">{customBrightness}%</span>
                </label>
                <button
                  type="button"
                  disabled={busy || emergencyOff}
                  onClick={() => onControlLights([inspectedLight.light_id], "ON", customBrightness)}
                  className="sg-btn sg-btn--primary"
                  style={{ padding: "5px 10px", fontSize: "0.76rem" }}
                >
                  <Sliders size={13} /> Apply PWM
                </button>
                <div style={{ display: "flex", gap: 5 }}>
                  {WARM_RGB_SWATCHES.map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      disabled={busy || emergencyOff}
                      onClick={() => onControlLights([inspectedLight.light_id], "ON", customBrightness, hex)}
                      title={`Set color ${hex}`}
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: "50%",
                        background: hex,
                        border: inspectedLight.rgb_color === hex ? "2px solid #fff" : "1px solid rgba(255,255,255,0.25)",
                        cursor: "pointer",
                      }}
                    />
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ fontSize: "0.79rem", color: "#fdba74" }}>
                220–240V AC switched circuit (isolated {inspectedLight.control_type.toLowerCase()} — ON/OFF only)
              </div>
            )}
          </div>
        )}

        <div className="sg-light-grid">
          {filtered.map((light) => (
            <button
              key={light.light_id}
              type="button"
              disabled={busy || (emergencyOff && !light.is_on)}
              onClick={() => {
                setInspectedId(light.light_id);
                setCustomBrightness(light.brightness);
                onControlLights([light.light_id], light.is_on ? "OFF" : "ON");
              }}
              className={`sg-light-node ${light.is_on ? "on" : ""}`}
              style={{ "--bulb-color": light.rgb_color || "#ffd27d" }}
            >
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%" }}>
                <span className="sg-mono" style={{ fontSize: "0.79rem", fontWeight: 600 }}>
                  {light.light_id}
                </span>
                <span className="sg-bulb-dot" />
              </div>
              <div style={{ fontSize: "0.71rem", color: "var(--text-secondary)", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                {light.zone_id} · {light.power_type} {light.voltage}
              </div>
              <div className="sg-mono" style={{ fontSize: "0.69rem", color: light.is_on ? "var(--tungsten-glow)" : "var(--text-muted)" }}>
                {light.is_on ? `${light.control_type === "RELAY" || light.control_type === "CONTACTOR" ? "ON" : `${light.brightness}%`}` : "OFF"}
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
