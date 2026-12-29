import { AlertTriangle, Power, RotateCcw, Sliders } from "lucide-react";

const CAPACITY_PRESETS = [100, 200, 300, 400, 500];

export default function MasterControlBar({ runtime, energy, busy, onMasterControl, onEmergencyOff }) {
  const installed = energy?.installed_lights_count || runtime?.installed_capacity || 200;
  const active = energy?.active_lights_count || 0;
  const isEmergency = Boolean(runtime?.emergency_off);

  return (
    <section className="sg-panel" style={{ borderColor: isEmergency ? "rgba(239,68,68,0.55)" : undefined }}>
      <div className="sg-panel-header" style={{ marginBottom: 12 }}>
        <div>
          <h2 className="sg-panel-title">Master Control &amp; Endpoint Scaling</h2>
          <p className="sg-panel-subtitle">
            Centralized AC/DC switching across {installed} installed endpoints ({active} active · {installed - active} standby)
          </p>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <span style={{ fontSize: "0.78rem", color: "var(--text-secondary)", display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Sliders size={14} /> Active Scale:
          </span>
          {CAPACITY_PRESETS.map((cap) => (
            <button
              key={cap}
              type="button"
              disabled={busy}
              onClick={() => onMasterControl("SET_CAPACITY", cap)}
              className={`sg-btn sg-mono ${installed === cap ? "sg-btn--primary" : ""}`}
              style={{ padding: "5px 10px", fontSize: "0.78rem" }}
            >
              {cap}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          <button
            type="button"
            disabled={busy || isEmergency}
            onClick={() => onMasterControl("ALL_ON")}
            className="sg-btn sg-btn--primary"
          >
            <Power size={15} /> All Lights ON ({installed})
          </button>
          <button
            type="button"
            disabled={busy || isEmergency}
            onClick={() => onMasterControl("HALF_ON")}
            className="sg-btn"
          >
            50% ON ({Math.floor(installed / 2)})
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => onMasterControl("ALL_OFF")}
            className="sg-btn"
          >
            All Lights OFF
          </button>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
          {isEmergency && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onMasterControl("CLEAR_EMERGENCY")}
              className="sg-btn sg-btn--emerald"
            >
              <RotateCcw size={15} /> Reset Emergency Latch
            </button>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={onEmergencyOff}
            className="sg-btn sg-btn--danger"
          >
            <AlertTriangle size={15} /> EMERGENCY OFF
          </button>
        </div>
      </div>
    </section>
  );
}
