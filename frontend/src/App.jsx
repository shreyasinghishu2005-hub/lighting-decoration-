import { useState } from "react";
import {
  Activity,
  AlertTriangle,
  CalendarClock,
  Cpu,
  Flame,
  Grid,
  Hash,
  Layers,
  LayoutDashboard,
  Palette,
  RefreshCw,
  Settings,
} from "lucide-react";

import LightingBackdrop from "../dashboard/LightingBackdrop";
import MasterControlBar from "../dashboard/MasterControlBar";
import OverviewPanel from "../dashboard/OverviewPanel";
import EnergyMonitor from "../dashboard/EnergyMonitor";
import DeviceMonitor from "../dashboard/DeviceMonitor";
import SettingsPanel from "../dashboard/SettingsPanel";
import LightMatrix from "../light-control/LightMatrix";
import ZoneManager from "../zone-management/ZoneManager";
import QuantitySelector from "../quantity-selector/QuantitySelector";
import SchedulerManager from "../scheduler/SchedulerManager";
import ScenesManager from "../scenes/ScenesManager";
import { useSmartGlow } from "./hooks/useSmartGlow";

const NAV_ITEMS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "quantity", label: "Quantity Selection", icon: Hash },
  { id: "zones", label: "Zone Management", icon: Layers },
  { id: "lights", label: "Individual Lights", icon: Grid },
  { id: "scheduler", label: "Scheduler", icon: CalendarClock },
  { id: "scenes", label: "Lighting Modes", icon: Palette },
  { id: "energy", label: "Energy Monitoring", icon: Activity },
  { id: "devices", label: "Device Monitoring", icon: Cpu },
  { id: "settings", label: "Settings & Safety", icon: Settings },
];

export default function App() {
  const [activeTab, setActiveTab] = useState("overview");
  const [ambientOnly, setAmbientOnly] = useState(false);
  const {
    overview,
    lights,
    zones,
    schedules,
    solar,
    scenes,
    presets,
    devices,
    users,
    wsConnected,
    loading,
    busy,
    error,
    clearError,
    refreshAll,
    actions,
  } = useSmartGlow();

  const runtime = overview?.runtime || {};
  const energy = overview?.energy || {};
  const selectedIds = overview?.selected_endpoint_ids || [];
  const installedCount = energy.installed_lights_count || runtime.installed_capacity || 200;
  const activeCount = energy.active_lights_count || 0;
  const activeMode = runtime.active_mode || "NORMAL";
  const emergencyOff = Boolean(runtime.emergency_off);
  const offlineMode = Boolean(runtime.offline_mode);

  return (
    <>
      <LightingBackdrop
        activeCount={activeCount}
        installedCount={installedCount}
        mode={activeMode}
        emergencyOff={emergencyOff}
        zones={zones}
      />

      <div className="sg-shell">
        <header className="sg-topbar">
          <div className="sg-brand">
            <div className="sg-brand-mark">
              <Flame size={20} />
            </div>
            <div>
              <h1>SmartGlow</h1>
              <div className="sg-brand-sub">Centralized Smart Lighting Automation · 100–500 AC/DC Endpoints</div>
            </div>
          </div>

          <div className="sg-status-strip">
            <span className={`sg-pill ${wsConnected ? "sg-pill--live" : "sg-pill--offline"}`}>
              <span className="sg-dot" />
              {wsConnected ? "Live WebSocket Sync" : "Reconnecting..."}
            </span>
            <span className={`sg-pill ${offlineMode ? "sg-pill--offline" : ""}`}>
              {offlineMode ? "LAN Offline Autonomous" : "Online + Local Sync"}
            </span>
            <span className="sg-pill sg-mono">
              {activeCount}/{installedCount} ON · {Math.round(energy.total_watts || 0)}W
            </span>
            {emergencyOff && (
              <span className="sg-pill sg-pill--danger">
                <AlertTriangle size={13} /> EMERGENCY STOP LATCHED
              </span>
            )}
            <button
              type="button"
              onClick={() => setAmbientOnly((prev) => !prev)}
              className={`sg-btn ${ambientOnly ? "sg-btn--primary" : ""}`}
              style={{ padding: "6px 11px", fontSize: "0.78rem" }}
              title="Toggle full Diwali night lights showcase"
            >
              {ambientOnly ? "Show Controls" : "Diwali Night View"}
            </button>
            <button type="button" onClick={refreshAll} className="sg-btn" style={{ padding: "6px 10px" }} title="Refresh state">
              <RefreshCw size={14} />
            </button>
          </div>
        </header>

        {!ambientOnly && (
        <div className="sg-layout">
          <aside className="sg-sidebar" aria-label="SmartGlow Sections">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`sg-nav-btn ${activeTab === item.id ? "active" : ""}`}
                >
                  <Icon size={16} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </aside>

          <main className="sg-main">
            {error && (
              <div
                className="sg-panel"
                style={{
                  borderColor: "rgba(239,68,68,0.6)",
                  background: "rgba(127,29,29,0.35)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "11px 16px",
                }}
              >
                <span style={{ fontSize: "0.85rem", color: "#fecaca" }}>{error}</span>
                <button type="button" onClick={clearError} className="sg-btn" style={{ padding: "4px 10px", fontSize: "0.76rem" }}>
                  Dismiss
                </button>
              </div>
            )}

            <MasterControlBar
              runtime={runtime}
              energy={energy}
              busy={busy}
              onMasterControl={actions.masterControl}
              onEmergencyOff={actions.emergencyOff}
            />

            {loading && !overview ? (
              <div className="sg-panel" style={{ textAlign: "center", padding: 40, color: "var(--text-secondary)" }}>
                Connecting to SmartGlow Raspberry Pi Central Control Server...
              </div>
            ) : (
              <>
                {activeTab === "overview" && (
                  <OverviewPanel
                    overview={overview}
                    zones={zones}
                    busy={busy}
                    onToggleZone={actions.controlZone}
                    onNavigate={setActiveTab}
                  />
                )}
                {activeTab === "quantity" && (
                  <QuantitySelector
                    lights={lights}
                    zones={zones}
                    selectedIds={selectedIds}
                    presets={presets}
                    runtime={runtime}
                    busy={busy}
                    onSelectQuantity={actions.selectQuantity}
                    onSavePreset={actions.saveQuantityPreset}
                    onActivateScene={actions.activateScene}
                  />
                )}
                {activeTab === "zones" && (
                  <ZoneManager
                    zones={zones}
                    emergencyOff={emergencyOff}
                    busy={busy}
                    onControlZone={actions.controlZone}
                  />
                )}
                {activeTab === "lights" && (
                  <LightMatrix
                    lights={lights}
                    zones={zones}
                    emergencyOff={emergencyOff}
                    busy={busy}
                    onControlLights={actions.controlLights}
                  />
                )}
                {activeTab === "scheduler" && (
                  <SchedulerManager
                    schedules={schedules}
                    zones={zones}
                    solar={solar}
                    emergencyOff={emergencyOff}
                    busy={busy}
                    onCreateSchedule={actions.createSchedule}
                    onToggleSchedule={actions.toggleSchedule}
                    onRunScheduleNow={actions.runScheduleNow}
                    onDeleteSchedule={actions.deleteSchedule}
                    onEmergencyOff={actions.emergencyOff}
                  />
                )}
                {activeTab === "scenes" && (
                  <ScenesManager
                    scenes={scenes}
                    selectedIds={selectedIds}
                    emergencyOff={emergencyOff}
                    busy={busy}
                    onActivateScene={actions.activateScene}
                    onCreateScene={actions.createScene}
                  />
                )}
                {activeTab === "energy" && <EnergyMonitor overview={overview} />}
                {activeTab === "devices" && (
                  <DeviceMonitor
                    devices={devices}
                    busy={busy}
                    onToggleDeviceOffline={actions.toggleDeviceOffline}
                  />
                )}
                {activeTab === "settings" && (
                  <SettingsPanel
                    runtime={runtime}
                    users={users}
                    solar={solar}
                    busy={busy}
                    onToggleOfflineMode={actions.toggleOfflineMode}
                  />
                )}
              </>
            )}
          </main>
        </div>
        )}
      </div>
    </>
  );
}
