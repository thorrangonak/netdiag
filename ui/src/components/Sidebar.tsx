import type { TabId } from "../App";
import { Icon, type IconKey } from "../lib/icons";

interface NavItem {
  id: TabId;
  iconKey: Exclude<IconKey, "Settings" | "Play" | "Logo" | "Bell" | "Refresh" | "Down" | "Up" | "Globe" | "Robot" | "Buffer2">;
  label: string;
  badge?: string;
}

const NAV: NavItem[] = [
  { id: "dashboard",   iconKey: "Dashboard", label: "Dashboard" },
  { id: "speedtest",   iconKey: "Speed",     label: "Speed Test" },
  { id: "ping",        iconKey: "Ping",      label: "Ping / Game Servers", badge: "12" },
  { id: "bufferbloat", iconKey: "Buffer",    label: "Bufferbloat" },
  { id: "network",     iconKey: "Wifi",      label: "Network / Wi-Fi" },
  { id: "ai",          iconKey: "Brain",     label: "AI Analysis", badge: "•" },
];

interface Props {
  activeTab: TabId;
  onTabChange: (t: TabId) => void;
  connected: boolean;
  pingMs: number | null;
}

export function Sidebar({ activeTab, onTabChange, connected, pingMs }: Props) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-mark">
          <Icon.Logo />
        </div>
        <div>
          <div className="brand-name">NetDiag</div>
          <div className="brand-sub">v0.3.0 · Beta</div>
        </div>
      </div>

      <div className="nav-section-label">Diagnostics</div>
      {NAV.map((n) => {
        const Ico = Icon[n.iconKey];
        const active = activeTab === n.id;
        return (
          <div
            key={n.id}
            className={"nav-item" + (active ? " active" : "")}
            onClick={() => onTabChange(n.id)}
          >
            <span className="ico"><Ico /></span>
            <span>{n.label}</span>
            {n.badge && <span className="badge">{n.badge}</span>}
          </div>
        );
      })}

      <div className="sidebar-spacer" />

      <div className="nav-section-label">Account</div>
      <div className="sidebar-foot">
        <div className="avatar">EK</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="foot-name">Emre K.</div>
          <div className="foot-sub">
            <span className="dot" style={{ background: connected ? "var(--success)" : "var(--text-muted)" }} />
            {connected ? `Connected · ${pingMs !== null ? pingMs.toFixed(0) + "ms" : "—"}` : "Offline"}
          </div>
        </div>
        <div className="icon-btn" style={{ width: 26, height: 26, borderRadius: 7 }}>
          <Icon.Settings />
        </div>
      </div>
    </aside>
  );
}
