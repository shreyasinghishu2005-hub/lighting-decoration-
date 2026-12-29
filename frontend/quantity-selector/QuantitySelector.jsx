import { useEffect, useMemo, useState } from "react";
import { BookmarkPlus, CheckSquare, Hash, Layers, Shuffle } from "lucide-react";

export default function QuantitySelector({
  lights,
  zones,
  selectedIds = [],
  presets = [],
  runtime,
  busy,
  onSelectQuantity,
  onSavePreset,
  onActivateScene,
}) {
  const installedCount = lights.length;
  const emergencyOff = Boolean(runtime?.emergency_off);

  const [quantity, setQuantity] = useState(selectedIds.length || 120);
  const [method, setMethod] = useState(runtime?.selection_method || "ZONE_WISE");
  const [targetZones, setTargetZones] = useState([]);
  const [manualIds, setManualIds] = useState(selectedIds);
  const [presetName, setPresetName] = useState("");
  const [manualSearch, setManualSearch] = useState("");

  useEffect(() => {
    setQuantity(selectedIds.length);
    setManualIds(selectedIds);
  }, [selectedIds]);

  const filteredManualLights = useMemo(() => {
    const q = manualSearch.trim().toLowerCase();
    if (!q) return lights;
    return lights.filter((l) => l.light_id.toLowerCase().includes(q) || l.name.toLowerCase().includes(q) || l.zone_id.toLowerCase().includes(q));
  }, [lights, manualSearch]);

  const toggleZone = (zid) => {
    setTargetZones((prev) => (prev.includes(zid) ? prev.filter((item) => item !== zid) : [...prev, zid]));
  };

  const toggleManualId = (lid) => {
    setManualIds((prev) => (prev.includes(lid) ? prev.filter((item) => item !== lid) : [...prev, lid]));
  };

  const handleApply = () => {
    if (method === "MANUAL") {
      onSelectQuantity({
        quantity: manualIds.length,
        method: "MANUAL",
        manual_light_ids: manualIds,
      });
    } else {
      onSelectQuantity({
        quantity: Number(quantity),
        method,
        target_zones: targetZones.length > 0 ? targetZones : null,
      });
    }
  };

  const handleQuickQty = (qty) => {
    const clamped = Math.max(0, Math.min(installedCount, qty));
    setQuantity(clamped);
    onSelectQuantity({
      quantity: clamped,
      method: method === "MANUAL" ? "ZONE_WISE" : method,
      target_zones: targetZones.length > 0 ? targetZones : null,
    });
  };

  const handleSavePreset = async (e) => {
    e.preventDefault();
    if (!presetName.trim() || selectedIds.length === 0) return;
    await onSavePreset(presetName.trim(), selectedIds, 95);
    setPresetName("");
  };

  const activeCount = selectedIds.length;
  const remainingOff = Math.max(0, installedCount - activeCount);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <section className="sg-panel">
        <div className="sg-panel-header">
          <div>
            <h2 className="sg-panel-title">SmartGlow Quantity Controller (Exact Endpoint ID Tracking)</h2>
            <p className="sg-panel-subtitle">
              Choose how many lights to operate out of {installedCount} installed endpoints — exact endpoint IDs are resolved and stored
            </p>
          </div>
          <span className="sg-pill sg-mono">
            {activeCount} Selected ON · {remainingOff} Remaining OFF
          </span>
        </div>

        <div className="sg-kpi-grid" style={{ marginBottom: 16 }}>
          <div className="sg-kpi-card">
            <div className="sg-kpi-label">Installed Light Endpoints</div>
            <div className="sg-kpi-value">{installedCount}</div>
          </div>
          <div className="sg-kpi-card">
            <div className="sg-kpi-label">Selected ON</div>
            <div className="sg-kpi-value" style={{ color: "#fbbf24" }}>{activeCount}</div>
          </div>
          <div className="sg-kpi-card">
            <div className="sg-kpi-label">Remaining OFF</div>
            <div className="sg-kpi-value" style={{ color: "var(--text-secondary)" }}>{remainingOff}</div>
          </div>
        </div>

        <div
          style={{
            padding: 16,
            borderRadius: 12,
            background: "var(--bg-inset)",
            border: "1px solid var(--border-subtle)",
            marginBottom: 16,
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, marginBottom: 10 }}>
            <label style={{ fontSize: "0.86rem", fontWeight: 600 }}>
              Select Operating Quantity ({method === "MANUAL" ? manualIds.length : quantity} / {installedCount})
            </label>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {[10, 20, 50, 100].filter((n) => n <= installedCount).map((n) => (
                <button
                  key={n}
                  type="button"
                  disabled={busy || emergencyOff}
                  onClick={() => handleQuickQty(n)}
                  className="sg-btn sg-mono"
                  style={{ padding: "5px 10px", fontSize: "0.76rem" }}
                >
                  {n}
                </button>
              ))}
              <button
                type="button"
                disabled={busy || emergencyOff}
                onClick={() => handleQuickQty(Math.floor(installedCount / 2))}
                className="sg-btn sg-mono"
                style={{ padding: "5px 10px", fontSize: "0.76rem" }}
              >
                50% ON
              </button>
              <button
                type="button"
                disabled={busy || emergencyOff}
                onClick={() => handleQuickQty(installedCount)}
                className="sg-btn sg-mono"
                style={{ padding: "5px 10px", fontSize: "0.76rem" }}
              >
                All ON
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleQuickQty(0)}
                className="sg-btn sg-mono"
                style={{ padding: "5px 10px", fontSize: "0.76rem" }}
              >
                All OFF
              </button>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 100px", gap: 14, alignItems: "center" }}>
            <input
              type="range"
              min="0"
              max={installedCount}
              disabled={method === "MANUAL"}
              value={method === "MANUAL" ? manualIds.length : quantity}
              onChange={(e) => setQuantity(Number(e.target.value))}
            />
            <input
              type="number"
              min="0"
              max={installedCount}
              disabled={method === "MANUAL"}
              value={method === "MANUAL" ? manualIds.length : quantity}
              onChange={(e) => setQuantity(Math.max(0, Math.min(installedCount, Number(e.target.value) || 0)))}
              className="sg-input sg-mono"
            />
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 14, alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
              <button
                type="button"
                onClick={() => setMethod("ZONE_WISE")}
                className={`sg-btn ${method === "ZONE_WISE" ? "sg-btn--primary" : ""}`}
              >
                <Layers size={14} /> Zone-wise Selection
              </button>
              <button
                type="button"
                onClick={() => setMethod("RANDOM")}
                className={`sg-btn ${method === "RANDOM" ? "sg-btn--primary" : ""}`}
              >
                <Shuffle size={14} /> Random Selection
              </button>
              <button
                type="button"
                onClick={() => setMethod("MANUAL")}
                className={`sg-btn ${method === "MANUAL" ? "sg-btn--primary" : ""}`}
              >
                <CheckSquare size={14} /> Manual Light IDs
              </button>
            </div>

            <button
              type="button"
              disabled={busy || (emergencyOff && (method === "MANUAL" ? manualIds.length > 0 : quantity > 0))}
              onClick={handleApply}
              className="sg-btn sg-btn--primary"
            >
              Apply Quantity Selection
            </button>
          </div>
        </div>

        {(method === "ZONE_WISE" || method === "RANDOM") && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ fontSize: "0.79rem", color: "var(--text-secondary)", marginBottom: 8 }}>
              Optional zone filter (leave unselected to balance evenly across all 10 zones):
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {zones.map((z) => {
                const picked = targetZones.includes(z.zone_id);
                return (
                  <button
                    key={z.zone_id}
                    type="button"
                    onClick={() => toggleZone(z.zone_id)}
                    className={`sg-btn ${picked ? "sg-btn--primary" : ""}`}
                    style={{ padding: "5px 10px", fontSize: "0.76rem" }}
                  >
                    <span className="sg-mono">{z.zone_id}</span> · {z.name}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {method === "MANUAL" && (
          <div style={{ marginBottom: 16 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, marginBottom: 8 }}>
              <span style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                Manual Light ID Picker ({manualIds.length} IDs checked)
              </span>
              <input
                type="text"
                value={manualSearch}
                onChange={(e) => setManualSearch(e.target.value)}
                placeholder="Filter L001, Z04..."
                className="sg-input"
                style={{ maxWidth: 220 }}
              />
            </div>
            <div
              style={{
                maxHeight: 220,
                overflowY: "auto",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(105px, 1fr))",
                gap: 6,
                padding: 10,
                borderRadius: 10,
                background: "var(--bg-inset)",
                border: "1px solid var(--border-subtle)",
              }}
            >
              {filteredManualLights.map((light) => {
                const checked = manualIds.includes(light.light_id);
                return (
                  <button
                    key={light.light_id}
                    type="button"
                    onClick={() => toggleManualId(light.light_id)}
                    className={`sg-btn sg-mono ${checked ? "sg-btn--primary" : ""}`}
                    style={{ padding: "5px 7px", fontSize: "0.74rem", justifyContent: "space-between" }}
                  >
                    <span>{light.light_id}</span>
                    <span style={{ opacity: 0.7 }}>{light.zone_id}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <div className="sg-grid-2">
        <section className="sg-panel">
          <div className="sg-panel-header">
            <div>
              <h3 className="sg-panel-title" style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <BookmarkPlus size={16} color="#fbbf24" /> Saved Quantity Combinations
              </h3>
              <p className="sg-panel-subtitle">Persist and recall exact endpoint combinations with one tap</p>
            </div>
          </div>

          <form onSubmit={handleSavePreset} style={{ display: "flex", gap: 8, marginBottom: 14 }}>
            <input
              type="text"
              value={presetName}
              onChange={(e) => setPresetName(e.target.value)}
              placeholder={`Save current ${selectedIds.length} IDs as preset...`}
              className="sg-input"
            />
            <button type="submit" disabled={busy || !presetName.trim() || selectedIds.length === 0} className="sg-btn sg-btn--primary">
              Save
            </button>
          </form>

          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {presets.map((p) => (
              <div
                key={p.scene_code}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 10,
                  padding: "10px 12px",
                  borderRadius: 10,
                  background: "var(--bg-inset)",
                  border: "1px solid var(--border-subtle)",
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: "0.86rem" }}>{p.name}</div>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                    {p.count} exact endpoints · {p.description}
                  </div>
                </div>
                <button
                  type="button"
                  disabled={busy || emergencyOff}
                  onClick={() => onActivateScene(p.scene_code)}
                  className="sg-btn"
                  style={{ padding: "6px 11px", fontSize: "0.77rem" }}
                >
                  Apply ({p.count})
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="sg-panel">
          <div className="sg-panel-header">
            <div>
              <h3 className="sg-panel-title" style={{ display: "flex", alignItems: "center", gap: 7 }}>
                <Hash size={16} color="#fbbf24" /> Persisted Active Endpoint IDs ({selectedIds.length})
              </h3>
              <p className="sg-panel-subtitle">Exact light IDs dispatched over MQTT (never stored as a bare count)</p>
            </div>
          </div>

          <div
            className="sg-mono"
            style={{
              maxHeight: 240,
              overflowY: "auto",
              padding: 12,
              borderRadius: 10,
              background: "var(--bg-inset)",
              border: "1px solid var(--border-subtle)",
              fontSize: "0.75rem",
              lineHeight: 1.65,
              color: "var(--tungsten-glow)",
              display: "flex",
              flexWrap: "wrap",
              gap: 6,
            }}
          >
            {selectedIds.length === 0 ? (
              <span style={{ color: "var(--text-muted)" }}>No endpoints currently active (0 / {installedCount}).</span>
            ) : (
              selectedIds.map((lid) => (
                <span
                  key={lid}
                  style={{
                    padding: "2px 6px",
                    borderRadius: 5,
                    background: "rgba(245, 158, 11, 0.14)",
                    border: "1px solid rgba(245, 158, 11, 0.28)",
                  }}
                >
                  {lid}
                </span>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
