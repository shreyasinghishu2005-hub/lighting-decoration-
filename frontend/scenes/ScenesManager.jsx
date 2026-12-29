import { useState } from "react";
import { Flame, Leaf, Palette, Plus, Sparkles, Sun } from "lucide-react";

const MODE_ICONS = {
  FESTIVAL: Flame,
  NORMAL: Sun,
  CELEBRATION: Sparkles,
  RGB: Palette,
  ENERGY_SAVING: Leaf,
  CUSTOM: Sparkles,
};

export default function ScenesManager({ scenes, selectedIds, emergencyOff, busy, onActivateScene, onCreateScene }) {
  const [applySelectedOnly, setApplySelectedOnly] = useState(true);
  const [customName, setCustomName] = useState("");
  const [customColor, setCustomColor] = useState("#FFB347");
  const [customBrightness, setCustomBrightness] = useState(90);
  const [customPattern, setCustomPattern] = useState("WARM_GLOW");

  const modeScenes = scenes.filter((s) => s.category === "MODE");

  const handleCreateCustom = async (e) => {
    e.preventDefault();
    if (!customName.trim()) return;
    await onCreateScene({
      name: customName.trim(),
      light_ids: selectedIds,
      brightness: Number(customBrightness),
      rgb_color: customColor,
      animation_pattern: customPattern,
    });
    setCustomName("");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <section className="sg-panel">
        <div className="sg-panel-header">
          <div>
            <h2 className="sg-panel-title">Lighting Modes &amp; Celebration Sequences</h2>
            <p className="sg-panel-subtitle">
              Watch the architectural lighting backdrop and endpoints react live across Festival, Celebration, RGB, and Eco modes
            </p>
          </div>
          <label style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.82rem", cursor: "pointer" }}>
            <input
              type="checkbox"
              checked={applySelectedOnly}
              onChange={(e) => setApplySelectedOnly(e.target.checked)}
            />
            Apply only to active quantity ({selectedIds.length} lights)
          </label>
        </div>

        <div className="sg-grid-zones">
          {modeScenes.map((scene) => {
            const Icon = MODE_ICONS[scene.mode_type] || Sparkles;
            return (
              <article
                key={scene.scene_code}
                className="sg-kpi-card"
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                  borderColor: scene.is_active ? "rgba(251, 191, 36, 0.6)" : undefined,
                  boxShadow: scene.is_active ? "0 0 22px rgba(245, 158, 11, 0.16)" : undefined,
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span
                    style={{
                      width: 32,
                      height: 32,
                      borderRadius: 9,
                      display: "grid",
                      placeItems: "center",
                      background: "rgba(255, 179, 71, 0.14)",
                      color: scene.default_color || "#fbbf24",
                      border: "1px solid rgba(255, 179, 71, 0.28)",
                    }}
                  >
                    <Icon size={16} />
                  </span>
                  <span className={`sg-badge ${scene.is_active ? "sg-badge--ok" : "sg-badge--dc"}`}>
                    {scene.is_active ? "ACTIVE" : scene.animation_pattern}
                  </span>
                </div>

                <div>
                  <h3 style={{ margin: 0, fontSize: "0.98rem" }}>{scene.name}</h3>
                  <p style={{ margin: "4px 0 0", fontSize: "0.78rem", color: "var(--text-secondary)", lineHeight: 1.4 }}>
                    {scene.description}
                  </p>
                </div>

                <div className="sg-mono" style={{ fontSize: "0.75rem", color: "var(--text-secondary)" }}>
                  Brightness {scene.default_brightness}% · Color {scene.default_color}
                </div>

                <button
                  type="button"
                  disabled={busy || emergencyOff}
                  onClick={() => onActivateScene(scene.scene_code, applySelectedOnly)}
                  className={`sg-btn ${scene.is_active ? "sg-btn--primary" : ""}`}
                  style={{ marginTop: "auto" }}
                >
                  {scene.is_active ? "Mode Active" : `Activate ${scene.name}`}
                </button>
              </article>
            );
          })}
        </div>
      </section>

      <section className="sg-panel">
        <div className="sg-panel-header">
          <div>
            <h3 className="sg-panel-title">Create Custom Lighting Scene</h3>
            <p className="sg-panel-subtitle">Store a custom filament tint, brightness, and sequence across your active endpoints</p>
          </div>
        </div>

        <form
          onSubmit={handleCreateCustom}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))",
            gap: 10,
            alignItems: "end",
          }}
        >
          <div>
            <label style={{ display: "block", fontSize: "0.74rem", color: "var(--text-secondary)", marginBottom: 4 }}>
              Scene Name
            </label>
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="e.g. Rooftop Gold Party"
              className="sg-input"
              required
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.74rem", color: "var(--text-secondary)", marginBottom: 4 }}>
              Pattern
            </label>
            <select value={customPattern} onChange={(e) => setCustomPattern(e.target.value)} className="sg-select">
              <option value="WARM_GLOW">Warm Glow</option>
              <option value="TWINKLE_SOFT">Soft Twinkle</option>
              <option value="CHASE_WAVE">Sequential Chase</option>
              <option value="STATIC">Static Architectural</option>
            </select>
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.74rem", color: "var(--text-secondary)", marginBottom: 4 }}>
              Brightness ({customBrightness}%)
            </label>
            <input
              type="range"
              min="15"
              max="100"
              value={customBrightness}
              onChange={(e) => setCustomBrightness(Number(e.target.value))}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.74rem", color: "var(--text-secondary)", marginBottom: 4 }}>
              Hue Hex
            </label>
            <input type="color" value={customColor} onChange={(e) => setCustomColor(e.target.value)} className="sg-input" style={{ height: 37, padding: 3 }} />
          </div>

          <button type="submit" disabled={busy || !customName.trim()} className="sg-btn sg-btn--primary">
            <Plus size={15} /> Save Custom Scene
          </button>
        </form>
      </section>
    </div>
  );
}
