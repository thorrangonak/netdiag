import type { TabProps } from "./types";
import { Icon } from "../../lib/icons";

const TYPE_ICONS: Record<string, string> = {
  "Wi-Fi": "📶",
  Ethernet: "🔌",
  VPN: "🔒",
  Virtual: "🖥",
  Bluetooth: "🔵",
  Loopback: "🔄",
};

function fmtBytes(b: number): string {
  if (b === 0) return "0 B";
  const i = Math.floor(Math.log(b) / Math.log(1024));
  return `${(b / Math.pow(1024, i)).toFixed(1)} ${["B", "KB", "MB", "GB", "TB"][i]}`;
}

function signalColor(percent: number): string {
  if (percent >= 80) return "#22c55e";
  if (percent >= 60) return "#f59e0b";
  return "#ef4444";
}

export function NetworkTab({ results, phase }: TabProps) {
  const { nics, wifi } = results;
  const isRunning = phase === "running_nic" || phase === "running_wifi";

  if (!nics && !wifi && !isRunning) {
    return (
      <div className="placeholder-view">
        <div>
          <div className="ico"><Icon.Wifi /></div>
          <h2>Ağ verisi yok</h2>
          <p>Yukarıdaki <span className="kbd">Run Diagnostics</span> ile testi başlat.</p>
        </div>
      </div>
    );
  }

  if (isRunning) {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {[0, 1, 2].map(i => (
          <div
            key={i}
            style={{
              height: 84,
              borderRadius: 14,
              background: "rgba(255,255,255,0.02)",
              border: "1px solid var(--border)",
            }}
          />
        ))}
      </div>
    );
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {wifi && (
        <div className="card" style={{ padding: 24 }}>
          <div className="card-head">
            <div className="ico-wrap"><Icon.Wifi /></div>
            <h3>Wi-Fi Kalitesi</h3>
            <span className="head-sub">{wifi.connected ? "Connected" : "Disconnected"}</span>
          </div>

          {!wifi.connected ? (
            <p style={{ color: "var(--text-muted)", fontSize: 13, margin: 0 }}>
              Wi-Fi bağlantısı yok — Ethernet üzerinden bağlısın ya da adaptör kapalı.
            </p>
          ) : (
            <>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 14 }}>
                <div>
                  <p style={{ fontSize: 18, fontWeight: 700, color: "var(--text)", margin: 0 }}>{wifi.ssid}</p>
                  <p className="mono" style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>{wifi.bssid}</p>
                </div>
                <div style={{ textAlign: "right" }}>
                  <p
                    className="mono"
                    style={{
                      fontSize: 28,
                      fontWeight: 700,
                      color: signalColor(wifi.signal_percent),
                      margin: 0,
                    }}
                  >
                    {wifi.signal_percent}%
                  </p>
                  <p style={{ fontSize: 11, color: "var(--text-muted)" }}>{wifi.signal_dbm} dBm</p>
                </div>
              </div>

              <div
                style={{
                  height: 8,
                  borderRadius: 999,
                  background: "rgba(255,255,255,0.04)",
                  overflow: "hidden",
                  border: "1px solid rgba(255,255,255,0.03)",
                  marginBottom: 16,
                }}
              >
                <div
                  style={{
                    width: `${wifi.signal_percent}%`,
                    height: "100%",
                    borderRadius: 999,
                    background: `linear-gradient(90deg, ${signalColor(wifi.signal_percent)}, color-mix(in oklab, ${signalColor(wifi.signal_percent)} 60%, white))`,
                    boxShadow: `0 0 14px ${signalColor(wifi.signal_percent)}80`,
                    transition: "width 800ms cubic-bezier(0.22,1,0.36,1)",
                  }}
                />
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10 }}>
                {[
                  ["Bant", wifi.band],
                  ["Kanal", wifi.channel > 0 ? String(wifi.channel) : "—"],
                  ["Protokol", wifi.phy_type],
                  ["Güvenlik", wifi.auth || "—"],
                  ["TX Hızı", wifi.tx_rate || "—"],
                  ["RX Hızı", wifi.rx_rate || "—"],
                ].map(([label, val]) => (
                  <div
                    key={label}
                    style={{
                      padding: "10px 12px",
                      borderRadius: 10,
                      background: "rgba(10,10,15,0.5)",
                      border: "1px solid var(--border)",
                    }}
                  >
                    <p style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.1em", margin: 0 }}>
                      {label}
                    </p>
                    <p className="mono" style={{ fontSize: 13, fontWeight: 500, color: "var(--text)", marginTop: 4, marginBottom: 0 }}>
                      {val}
                    </p>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {nics && (
        <div className="card" style={{ padding: 0, overflow: "hidden" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              padding: "12px 18px",
              borderBottom: "1px solid var(--border)",
              background: "rgba(10,10,15,0.4)",
            }}
          >
            <div className="ico-wrap"><Icon.Server /></div>
            <h3 style={{ margin: 0, fontSize: 13, fontWeight: 600, letterSpacing: "0.02em", textTransform: "uppercase" }}>
              Ağ Adaptörleri
            </h3>
            <span style={{ marginLeft: "auto", fontFamily: "var(--mono)", fontSize: 11, color: "var(--text-muted)" }}>
              {nics.length}
            </span>
          </div>

          <div>
            {nics.map((nic, i) => (
              <div
                key={i}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  padding: "14px 18px",
                  borderBottom: i < nics.length - 1 ? "1px solid rgba(26,26,46,0.7)" : "none",
                }}
              >
                <span style={{ fontSize: 22 }}>{TYPE_ICONS[nic.adapter_type] ?? "📡"}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                    <span style={{ fontSize: 13, fontWeight: 500, color: "var(--text)" }}>{nic.name}</span>
                    <span
                      style={{
                        fontFamily: "var(--mono)",
                        fontSize: 10,
                        padding: "2px 7px",
                        borderRadius: 4,
                        background: "var(--border)",
                        color: "var(--text-muted)",
                      }}
                    >
                      {nic.adapter_type}
                    </span>
                    {nic.is_active && (
                      <span
                        className="grade-badge A"
                        style={{ fontSize: 10, padding: "1px 8px" }}
                      >
                        Aktif
                      </span>
                    )}
                  </div>
                  <div style={{ display: "flex", gap: 16, marginTop: 4, flexWrap: "wrap" }}>
                    <span className="mono" style={{ fontSize: 11, color: "var(--text-muted)" }}>MAC: {nic.mac}</span>
                    {nic.ip_addresses.slice(0, 2).map((ip, j) => (
                      <span key={j} className="mono" style={{ fontSize: 11, color: "var(--text-dim)" }}>
                        {ip}
                      </span>
                    ))}
                  </div>
                </div>
                {nic.is_active && (
                  <div style={{ textAlign: "right" }}>
                    <p className="mono" style={{ fontSize: 11, color: "var(--text-muted)", margin: 0 }}>
                      ↓ {fmtBytes(nic.received_bytes)}
                    </p>
                    <p className="mono" style={{ fontSize: 11, color: "var(--text-muted)", margin: 0 }}>
                      ↑ {fmtBytes(nic.transmitted_bytes)}
                    </p>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
