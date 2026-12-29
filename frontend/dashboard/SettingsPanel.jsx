import { Lock, ShieldCheck, Users, WifiOff } from "lucide-react";

const SAFETY_CHECKLIST = [
  "Separate physical enclosures for 220–240V AC switchgear and 5/12/24V DC drivers",
  "Optocoupler isolation between ESP32 3.3V GPIOs and AC relay/contactor coils",
  "Dedicated Type-B/C MCB and 30 mA RCD/RCBO earth-leakage protection on outdoor zones",
  "Type-2 Surge Protection Device (SPD) & continuous protective earth (PE) bonding",
  "Local physical Auto / OFF / Manual ON override switches on every zone panel",
  "DS3231 RTC backup clock & UPS power backup on Raspberry Pi 5 central server",
];

export default function SettingsPanel({ runtime, users, solar, busy, onToggleOfflineMode }) {
  const offlineActive = Boolean(runtime?.offline_mode);

  return (
    <div className="sg-grid-2">
      <section className="sg-panel">
        <div className="sg-panel-header">
          <div>
            <h2 className="sg-panel-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <WifiOff size={17} color="#fbbf24" /> Online &amp; Offline Resilience Mode
            </h2>
            <p className="sg-panel-subtitle">
              Test internet disconnection: local FastAPI, MQTT, and DS3231 solar scheduling keep running uninterrupted
            </p>
          </div>
        </div>

        <div
          style={{
            padding: 14,
            borderRadius: 11,
            background: "var(--bg-inset)",
            border: "1px solid var(--border-subtle)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 12,
            marginBottom: 16,
          }}
        >
          <div>
            <div style={{ fontWeight: 600 }}>
              {offlineActive ? "WAN Internet Disconnected (Local LAN Active)" : "Online + Local LAN Synchronized"}
            </div>
            <div style={{ fontSize: "0.79rem", color: "var(--text-secondary)", marginTop: 3 }}>
              Offline Astral Solar Clock ({solar.timezone}): Sunrise <span className="sg-mono">{solar.sunrise}</span> · Sunset{" "}
              <span className="sg-mono">{solar.sunset}</span>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => onToggleOfflineMode(!offlineActive)}
            className={`sg-btn ${offlineActive ? "sg-btn--primary" : ""}`}
          >
            {offlineActive ? "Restore WAN Link" : "Test Offline Mode"}
          </button>
        </div>

        <h3 className="sg-panel-title" style={{ fontSize: "0.94rem", marginBottom: 10, display: "flex", alignItems: "center", gap: 7 }}>
          <Users size={15} color="#fbbf24" /> Operator Access &amp; Roles
        </h3>
        <div className="sg-table-wrap">
          <table className="sg-table">
            <thead>
              <tr>
                <th>Username</th>
                <th>Name</th>
                <th>Role</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="sg-mono">{u.username}</td>
                  <td>{u.full_name}</td>
                  <td>
                    <span className="sg-badge sg-badge--dc">
                      <Lock size={11} style={{ marginRight: 4 }} />
                      {u.role}
                    </span>
                  </td>
                  <td>
                    <span className="sg-badge sg-badge--ok">{u.is_active ? "ACTIVE" : "DISABLED"}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="sg-panel">
        <div className="sg-panel-header">
          <div>
            <h2 className="sg-panel-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <ShieldCheck size={17} color="#10b981" /> Electrical Safety &amp; Commissioning Gate
            </h2>
            <p className="sg-panel-subtitle">Mandatory physical protection before energizing 220–240V AC decorative loads</p>
          </div>
        </div>

        <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 10, fontSize: "0.85rem", color: "var(--text-secondary)" }}>
          {SAFETY_CHECKLIST.map((item) => (
            <li key={item} style={{ lineHeight: 1.45 }}>
              <span style={{ color: "var(--text-primary)" }}>{item}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
