import { useEffect, useState } from "react";
import { Icon, type IconKey } from "../lib/icons";
import type { TestPhase } from "../types";

interface Step {
  phase: TestPhase;
  label: string;
  sub: string;
  iconKey: IconKey;
}

const STEPS: Step[] = [
  { phase: "running_nic",         label: "Ağ Adaptörleri", sub: "NIC keşfi + IP tablosu",       iconKey: "Server" },
  { phase: "running_wifi",        label: "Wi-Fi Analizi",  sub: "SSID, sinyal, kanal, protokol", iconKey: "Wifi"   },
  { phase: "running_ping",        label: "Sunucu Ping",    sub: "CS2 SDR relay'leri",            iconKey: "Ping"   },
  { phase: "running_speedtest",   label: "Hız Testi",       sub: "Cloudflare 8x DL + 4x UL",      iconKey: "Bolt"   },
  { phase: "running_bufferbloat", label: "Bufferbloat",    sub: "5sn idle + 10sn DL + 10sn UL (p95 delta)", iconKey: "Buffer" },
  { phase: "running_ai",          label: "AI Analiz",      sub: "Sonuçların yorumlanması",       iconKey: "Brain"  },
];

type Status = "pending" | "active" | "done";

function statusOf(stepIndex: number, currentIndex: number, phase: TestPhase): Status {
  if (phase === "done") return "done";
  if (stepIndex < currentIndex) return "done";
  if (stepIndex === currentIndex) return "active";
  return "pending";
}

/** Aktif adım için ne kadar süredir çalıştığını göster. */
function useStepTimer(phase: TestPhase): number {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    setMs(0);
    if (!phase.startsWith("running_")) return;
    const t0 = Date.now();
    const id = setInterval(() => setMs(Date.now() - t0), 100);
    return () => clearInterval(id);
  }, [phase]);
  return ms;
}

interface Props {
  phase: TestPhase;
}

export function DiagnosticProgress({ phase }: Props) {
  const currentIndex = STEPS.findIndex(s => s.phase === phase);
  const isDone = phase === "done";
  const completedSteps = isDone ? STEPS.length : Math.max(0, currentIndex);
  const overallPct = (completedSteps / STEPS.length) * 100;
  const elapsedMs = useStepTimer(phase);
  const elapsedSec = (elapsedMs / 1000).toFixed(1);

  return (
    <div
      className="card"
      style={{
        padding: 22,
        marginBottom: 20,
        background:
          "radial-gradient(ellipse at 0% 50%, rgba(99,102,241,0.10), transparent 55%), var(--bg-card-soft)",
        borderColor: "rgba(99,102,241,0.25)",
      }}
    >
      {/* Header */}
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 18 }}>
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            display: "grid",
            placeItems: "center",
            background: "linear-gradient(135deg, var(--accent), var(--accent-2))",
            color: "white",
            boxShadow: "0 8px 22px -6px rgba(99,102,241,0.55)",
          }}
        >
          {isDone ? (
            <Icon.Bolt style={{ width: 18, height: 18 }} />
          ) : (
            <Icon.Refresh style={{ width: 18, height: 18, animation: "spin 1s linear infinite" }} />
          )}
        </div>
        <div style={{ flex: 1 }}>
          <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600 }}>
            {isDone ? "Tüm testler tamamlandı" : "Tanılama çalışıyor"}
          </h3>
          <p style={{ margin: "2px 0 0", fontSize: 12, color: "var(--text-muted)" }}>
            {isDone
              ? `${STEPS.length}/${STEPS.length} adım · sonuçlar aşağıda`
              : `${Math.max(0, currentIndex)}/${STEPS.length} adım · ${elapsedSec}s`}
          </p>
        </div>
        <div
          className="mono"
          style={{
            fontSize: 22,
            fontWeight: 700,
            color: "var(--accent)",
            filter: "drop-shadow(0 0 12px rgba(99,102,241,0.4))",
          }}
        >
          {Math.round(overallPct)}%
        </div>
      </div>

      {/* Genel progress bar */}
      <div
        style={{
          height: 6,
          borderRadius: 999,
          background: "rgba(255,255,255,0.04)",
          overflow: "hidden",
          border: "1px solid rgba(255,255,255,0.03)",
          marginBottom: 18,
        }}
      >
        <div
          style={{
            width: `${overallPct}%`,
            height: "100%",
            borderRadius: 999,
            background: "linear-gradient(90deg, var(--accent), var(--accent-2))",
            boxShadow: "0 0 14px rgba(99,102,241,0.6)",
            transition: "width 600ms cubic-bezier(0.22,1,0.36,1)",
          }}
        />
      </div>

      {/* Adımlar listesi */}
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {STEPS.map((step, i) => {
          const status = statusOf(i, currentIndex, phase);
          const Ico = Icon[step.iconKey];
          const isActive = status === "active";
          const isDoneStep = status === "done";

          const iconColor = isDoneStep
            ? "var(--success)"
            : isActive
              ? "#c7d2fe"
              : "var(--text-muted)";
          const iconBg = isDoneStep
            ? "rgba(34,197,94,0.14)"
            : isActive
              ? "rgba(99,102,241,0.18)"
              : "rgba(255,255,255,0.03)";
          const iconBorder = isDoneStep
            ? "rgba(34,197,94,0.4)"
            : isActive
              ? "rgba(99,102,241,0.45)"
              : "var(--border)";

          return (
            <div
              key={step.phase}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                padding: "10px 12px",
                borderRadius: 10,
                background: isActive ? "rgba(99,102,241,0.06)" : "transparent",
                border: `1px solid ${isActive ? "rgba(99,102,241,0.2)" : "transparent"}`,
                transition: "all 300ms ease",
                opacity: status === "pending" ? 0.55 : 1,
              }}
            >
              {/* Icon kutusu */}
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: 8,
                  display: "grid",
                  placeItems: "center",
                  background: iconBg,
                  border: `1px solid ${iconBorder}`,
                  color: iconColor,
                  position: "relative",
                  flexShrink: 0,
                  transition: "all 300ms ease",
                  boxShadow: isActive ? "0 0 16px rgba(99,102,241,0.35)" : "none",
                }}
              >
                {isDoneStep ? (
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <Ico style={{ width: 14, height: 14 }} />
                )}
                {/* Active pulse ring */}
                {isActive && (
                  <span
                    style={{
                      position: "absolute",
                      inset: -3,
                      borderRadius: 11,
                      border: "1.5px solid rgba(99,102,241,0.55)",
                      animation: "pulse-ring 1.4s ease-in-out infinite",
                    }}
                  />
                )}
              </div>

              {/* Label */}
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 13,
                    fontWeight: 500,
                    color: isActive ? "var(--text)" : isDoneStep ? "var(--text-dim)" : "var(--text-muted)",
                  }}
                >
                  {step.label}
                </div>
                <div style={{ fontSize: 11, color: "var(--text-muted)", marginTop: 2 }}>
                  {step.sub}
                </div>
              </div>

              {/* Status badge */}
              <div
                className="mono"
                style={{
                  fontSize: 10,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  padding: "3px 9px",
                  borderRadius: 999,
                  background: isDoneStep
                    ? "rgba(34,197,94,0.1)"
                    : isActive
                      ? "rgba(99,102,241,0.15)"
                      : "rgba(255,255,255,0.03)",
                  color: isDoneStep
                    ? "#86efac"
                    : isActive
                      ? "#c7d2fe"
                      : "var(--text-muted)",
                  border: `1px solid ${
                    isDoneStep
                      ? "rgba(34,197,94,0.3)"
                      : isActive
                        ? "rgba(99,102,241,0.3)"
                        : "var(--border)"
                  }`,
                  whiteSpace: "nowrap",
                }}
              >
                {isDoneStep ? "Tamam" : isActive ? `${elapsedSec}s` : "Bekliyor"}
              </div>

              {/* Per-step mini bar (sadece active için) */}
              {isActive && (
                <div
                  style={{
                    position: "absolute",
                    bottom: 0,
                    left: 12,
                    right: 12,
                    height: 2,
                    overflow: "hidden",
                    borderRadius: 2,
                    pointerEvents: "none",
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
