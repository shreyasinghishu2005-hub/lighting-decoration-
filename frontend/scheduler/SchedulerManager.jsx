import { useState } from "react";
import { AlertTriangle, CalendarClock, Play, Plus, Sunrise, Sunset, Trash2 } from "lucide-react";

const SCHEDULE_TYPES = [
  { value: "DAILY", label: "Daily Schedule" },
  { value: "WEEKLY", label: "Weekly Schedule" },
  { value: "FESTIVAL", label: "Festival Date" },
  { value: "SUNRISE_SUNSET", label: "Sunrise / Sunset" },
  { value: "SEQUENCE", label: "Sequence Lighting" },
  { value: "QUANTITY", label: "Custom Quantity" },
];

export default function SchedulerManager({
  schedules,
  zones,
  solar,
  emergencyOff,
  busy,
  onCreateSchedule,
  onToggleSchedule,
  onRunScheduleNow,
  onDeleteSchedule,
  onEmergencyOff,
}) {
  const [name, setName] = useState("");
  const [scheduleType, setScheduleType] = useState("DAILY");
  const [triggerTime, setTriggerTime] = useState("18:30");
  const [solarEvent, setSolarEvent] = useState("SUNSET");
  const [targetZone, setTargetZone] = useState("Z01");
  const [action, setAction] = useState("ON");
  const [targetQty, setTargetQty] = useState(100);
  const [festivalDate, setFestivalDate] = useState("2026-11-08");

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;

    const payload = {
      name: name.trim(),
      schedule_type: scheduleType,
      trigger_time: scheduleType === "SUNRISE_SUNSET" ? null : triggerTime,
      solar_event: scheduleType === "SUNRISE_SUNSET" ? solarEvent : null,
      festival_date: scheduleType === "FESTIVAL" ? festivalDate : null,
      target_quantity: scheduleType === "QUANTITY" ? Number(targetQty) : null,
      selection_method: "ZONE_WISE",
      actions:
        scheduleType === "QUANTITY"
          ? []
          : [
              {
                zone_id: targetZone === "ALL" ? null : targetZone,
                action,
                brightness: action === "OFF" ? 0 : 95,
              },
            ],
    };

    await onCreateSchedule(payload);
    setName("");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <section className="sg-panel">
        <div className="sg-panel-header">
          <div>
            <h2 className="sg-panel-title" style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <CalendarClock size={17} color="#fbbf24" /> Automatic Scheduling Engine (Local &amp; Offline-Capable)
            </h2>
            <p className="sg-panel-subtitle">
              Executes directly on Raspberry Pi 5 with DS3231 RTC — internet loss never interrupts stored schedules
            </p>
          </div>

          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span className="sg-pill sg-mono">
              <Sunrise size={13} color="#fbbf24" /> {solar.sunrise || "06:30"}
            </span>
            <span className="sg-pill sg-mono">
              <Sunset size={13} color="#ea580c" /> {solar.sunset || "18:00"}
            </span>
            <button type="button" disabled={busy} onClick={onEmergencyOff} className="sg-btn sg-btn--danger">
              <AlertTriangle size={14} /> Emergency OFF
            </button>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
            gap: 10,
            padding: 14,
            borderRadius: 12,
            background: "var(--bg-inset)",
            border: "1px solid var(--border-subtle)",
            marginBottom: 16,
            alignItems: "end",
          }}
        >
          <div>
            <label style={{ display: "block", fontSize: "0.74rem", color: "var(--text-secondary)", marginBottom: 4 }}>
              Schedule Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Gate Diwali Glow"
              className="sg-input"
              required
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "0.74rem", color: "var(--text-secondary)", marginBottom: 4 }}>
              Schedule Type
            </label>
            <select value={scheduleType} onChange={(e) => setScheduleType(e.target.value)} className="sg-select">
              {SCHEDULE_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          {scheduleType === "SUNRISE_SUNSET" ? (
            <div>
              <label style={{ display: "block", fontSize: "0.74rem", color: "var(--text-secondary)", marginBottom: 4 }}>
                Solar Trigger
              </label>
              <select value={solarEvent} onChange={(e) => setSolarEvent(e.target.value)} className="sg-select">
                <option value="SUNSET">Local Sunset ({solar.sunset})</option>
                <option value="SUNRISE">Local Sunrise ({solar.sunrise})</option>
              </select>
            </div>
          ) : (
            <div>
              <label style={{ display: "block", fontSize: "0.74rem", color: "var(--text-secondary)", marginBottom: 4 }}>
                Time (24h Local)
              </label>
              <input type="time" value={triggerTime} onChange={(e) => setTriggerTime(e.target.value)} className="sg-input sg-mono" />
            </div>
          )}

          {scheduleType === "FESTIVAL" && (
            <div>
              <label style={{ display: "block", fontSize: "0.74rem", color: "var(--text-secondary)", marginBottom: 4 }}>
                Festival Date
              </label>
              <input type="date" value={festivalDate} onChange={(e) => setFestivalDate(e.target.value)} className="sg-input sg-mono" />
            </div>
          )}

          {scheduleType === "QUANTITY" ? (
            <div>
              <label style={{ display: "block", fontSize: "0.74rem", color: "var(--text-secondary)", marginBottom: 4 }}>
                Target Quantity
              </label>
              <input
                type="number"
                min="0"
                max="500"
                value={targetQty}
                onChange={(e) => setTargetQty(e.target.value)}
                className="sg-input sg-mono"
              />
            </div>
          ) : (
            <>
              <div>
                <label style={{ display: "block", fontSize: "0.74rem", color: "var(--text-secondary)", marginBottom: 4 }}>
                  Target Zone
                </label>
                <select value={targetZone} onChange={(e) => setTargetZone(e.target.value)} className="sg-select">
                  <option value="ALL">All Selected</option>
                  {zones.map((z) => (
                    <option key={z.zone_id} value={z.zone_id}>
                      {z.zone_id} · {z.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label style={{ display: "block", fontSize: "0.74rem", color: "var(--text-secondary)", marginBottom: 4 }}>
                  Action
                </label>
                <select value={action} onChange={(e) => setAction(e.target.value)} className="sg-select">
                  <option value="ON">Turn ON</option>
                  <option value="OFF">Turn OFF</option>
                </select>
              </div>
            </>
          )}

          <button type="submit" disabled={busy || !name.trim()} className="sg-btn sg-btn--primary">
            <Plus size={15} /> Add Schedule
          </button>
        </form>

        <div className="sg-table-wrap">
          <table className="sg-table">
            <thead>
              <tr>
                <th>Time</th>
                <th>Schedule Name</th>
                <th>Type</th>
                <th>Operation</th>
                <th>Offline Ready</th>
                <th>State</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {schedules.map((sched) => (
                <tr key={sched.id}>
                  <td className="sg-mono" style={{ color: "var(--tungsten-glow)", fontWeight: 600 }}>
                    {sched.effective_time || sched.trigger_time || "--:--"}
                  </td>
                  <td style={{ fontWeight: 500 }}>{sched.name}</td>
                  <td>
                    <span className="sg-badge sg-badge--dc">{sched.schedule_type}</span>
                  </td>
                  <td style={{ color: "var(--text-secondary)" }}>
                    {sched.target_quantity != null
                      ? `Quantity ${sched.target_quantity} (${sched.selection_method})`
                      : sched.target_mode
                        ? `Mode: ${sched.target_mode}`
                        : sched.actions?.[0]
                          ? `${sched.actions[0].zone_id || "ALL"} -> ${sched.actions[0].action}`
                          : "Configured"}
                  </td>
                  <td>
                    <span className="sg-badge sg-badge--ok">LOCAL RTC</span>
                  </td>
                  <td>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onToggleSchedule(sched.id)}
                      className={`sg-btn ${sched.is_enabled ? "sg-btn--emerald" : ""}`}
                      style={{ padding: "4px 9px", fontSize: "0.73rem" }}
                    >
                      {sched.is_enabled ? "ENABLED" : "PAUSED"}
                    </button>
                  </td>
                  <td>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        type="button"
                        disabled={busy || emergencyOff}
                        onClick={() => onRunScheduleNow(sched.id)}
                        className="sg-btn"
                        style={{ padding: "4px 8px", fontSize: "0.73rem" }}
                        title="Execute schedule now"
                      >
                        <Play size={12} /> Run
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onDeleteSchedule(sched.id)}
                        className="sg-btn sg-btn--danger"
                        style={{ padding: "4px 8px", fontSize: "0.73rem" }}
                        title="Delete schedule"
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
