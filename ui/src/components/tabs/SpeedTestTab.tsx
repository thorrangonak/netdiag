import { useEffect, useMemo, useState } from "react";
import type { TabProps } from "./types";
import { Icon, type IconKey } from "../../lib/icons";
import { SpeedGauge } from "../SpeedGauge";

type Phase = "ping" | "download" | "upload";

function MiniMetric({
  iconKey, label, value, unit, sub, color,
}: {
  iconKey: IconKey;
  label: string;
  value: string;
  unit?: string;
  sub?: string;
  color: string;
}) {
  const Ico = Icon[iconKey];
  return (
    <div className="card" style={{ padding: "16px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
        <div
          style={{
            width: 26,
            height: 26,
            borderRadius: 7,
            background: `color-mix(in oklab, ${color} 15%, transparent)`,
            color,
            display: "grid",
            placeItems: "center",
            border: `1px solid color-mix(in oklab, ${color} 35%, transparent)`,
          }}
        >
          <Ico style={{ width: 13, height: 13 }} />
        </div>
        <span
          style={{
            fontSize: 11,
            textTransform: "uppercase",
            letterSpacing: "0.14em",
            color: "var(--text-muted)",
          }}
        >
          {label}
        </span>
      </div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 5 }}>
        <span
          style={{
            fontFamily: "var(--mono)",
            fontSize: 26,
            fontWeight: 700,
            letterSpacing: "-0.02em",
            color: "var(--text)",
          }}
        >
          {value}
        </span>
        {unit && (
          <span style={{ fontFamily: "var(--mono)", fontSize: 12, color: "var(--text-muted)" }}>
            {unit}
          </span>
        )}
      </div>
      {sub && (
        <div style={{ marginTop: 4, fontSize: 11, color: "var(--text-muted)", fontFamily: "var(--mono)" }}>
          {sub}
        </div>
      )}
    </div>
  );
}

export function SpeedTestTab({ results, phase, liveDl, liveUl, liveSpeedPhase }: TabProps) {
  const [activePhase, setActivePhase] = useState<Phase>("download");
  const { bufferbloat, wifi } = results;

  const isRunning = phase === "running_speedtest" || phase === "running_bufferbloat";

  // Live phase parent'tan geliyor — ona göre gauge'ı senkronla
  useEffect(() => {
    if (liveSpeedPhase) setActivePhase(liveSpeedPhase);
  }, [liveSpeedPhase]);

  // Test bittiyse final değerleri kullan, çalışırken live (parent'tan gelir).
  // Hem speedtest hem bufferbloat fazlarında live göstergeler aktif olsun.
  const isLive = phase === "running_speedtest" || phase === "running_bufferbloat";
  const dl = isLive ? (liveDl || bufferbloat?.download_mbps || 0) : (bufferbloat?.download_mbps ?? 0);
  const ul = isLive ? (liveUl || bufferbloat?.upload_mbps || 0) : (bufferbloat?.upload_mbps ?? 0);
  const idleLat = bufferbloat?.idle_latency_ms ?? 0;

  const max = useMemo(() => {
    const v = Math.max(dl, ul);
    if (v > 750) return 1500;
    if (v > 400) return 1000;
    if (v > 200) return 500;
    return 250;
  }, [dl, ul]);

  const gaugeValue = activePhase === "upload" ? ul : activePhase === "ping" ? idleLat : dl;
  const gaugeMax = activePhase === "ping" ? 200 : max;

  const statusText = isRunning ? "Testing" : phase === "done" ? "Complete" : "Idle";

  return (
    <div className="speed-wrap">
      <div className="gauge-card">
        <div className="gauge-status">
          <span className="pulse" /> {statusText} · {activePhase}
        </div>

        <SpeedGauge value={gaugeValue} max={gaugeMax} />

        <div className="gauge-readout">
          <div className="gauge-value">{gaugeValue.toFixed(1)}</div>
          <div className="gauge-unit">
            {activePhase === "ping" ? "ms · ping" : `Mbps · ${activePhase}`}
          </div>
        </div>

        <div className="gauge-phase">
          <span
            className={"chip " + (activePhase === "ping" ? "active" : "")}
            onClick={() => setActivePhase("ping")}
          >
            Ping
          </span>
          <span
            className={"chip " + (activePhase === "download" ? "active" : "")}
            onClick={() => setActivePhase("download")}
          >
            Download
          </span>
          <span
            className={"chip " + (activePhase === "upload" ? "active" : "")}
            onClick={() => setActivePhase("upload")}
          >
            Upload
          </span>
        </div>
      </div>

      <div className="speed-stats">
        <MiniMetric
          iconKey="Up"
          label="Upload"
          value={ul.toFixed(1)}
          unit="Mbps"
          color="#a78bfa"
        />
        <MiniMetric
          iconKey="Bolt"
          label="Ping"
          value={idleLat.toFixed(0)}
          unit="ms"
          color="#22c55e"
        />
        <MiniMetric
          iconKey="Globe"
          label="Server"
          value={wifi?.ssid ? wifi.ssid : "—"}
          sub={wifi ? `${wifi.band} · ch ${wifi.channel}` : "Wi-Fi bilgisi yok"}
          color="#22d3ee"
        />
      </div>

      {bufferbloat && (
        <div className="card" style={{ width: "100%", maxWidth: 980 }}>
          <div className="card-head">
            <div className="ico-wrap"><Icon.Buffer2 /></div>
            <h3>Bufferbloat Detayı</h3>
            <span className="head-sub">{bufferbloat.grade_description}</span>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 14 }}>
            <div>
              <div style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: 6 }}>
                Idle p50
              </div>
              <div style={{ fontFamily: "var(--mono)", fontSize: 22, fontWeight: 700 }}>
                {bufferbloat.idle_latency_ms.toFixed(1)}
                <span style={{ fontSize: 12, color: "var(--text-muted)", marginLeft: 4 }}>ms</span>
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: 6 }}>
                Loaded p95
              </div>
              <div style={{ fontFamily: "var(--mono)", fontSize: 22, fontWeight: 700 }}>
                {bufferbloat.loaded_latency_ms.toFixed(1)}
                <span style={{ fontSize: 12, color: "var(--text-muted)", marginLeft: 4 }}>ms</span>
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.12em", marginBottom: 6 }}>
                Delta
              </div>
              <div style={{ fontFamily: "var(--mono)", fontSize: 22, fontWeight: 700, color: bufferbloat.latency_delta_ms > 30 ? "var(--warning)" : "var(--success)" }}>
                +{bufferbloat.latency_delta_ms.toFixed(1)}
                <span style={{ fontSize: 12, color: "var(--text-muted)", marginLeft: 4 }}>ms</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {!bufferbloat && (
        <div className="card" style={{ width: "100%", maxWidth: 980, padding: 28, textAlign: "center" }}>
          <p style={{ color: "var(--text-muted)", fontSize: 13, margin: 0 }}>
            Hız ölçümü için <span className="kbd">Run Diagnostics</span> butonuna bas.
          </p>
        </div>
      )}
    </div>
  );
}
