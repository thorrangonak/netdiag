import { useMemo } from "react";
import type { TabProps } from "./types";
import type { ServerPingResult, GamingScore, AiAnalysis } from "../../types";
import { Icon, type IconKey } from "../../lib/icons";
import { Sparkline } from "../../lib/sparkline";
import { colorForValue, formatAgo, gradeColor } from "../../lib/helpers";
import { DiagnosticProgress } from "../DiagnosticProgress";

const FLAGS: Record<string, string> = {
  Istanbul: "🇹🇷", Frankfurt: "🇩🇪", Warsaw: "🇵🇱",
  London: "🇬🇧", Paris: "🇫🇷", Amsterdam: "🇳🇱",
  Stockholm: "🇸🇪", Madrid: "🇪🇸",
};

function flagFor(region: string): string {
  for (const key of Object.keys(FLAGS)) {
    if (region.toLowerCase().includes(key.toLowerCase())) return FLAGS[key];
  }
  return "🌐";
}

/* ============================================================
   ScoreCard
   ============================================================ */
interface BarSpec { label: string; value: number }

function ScoreCard({
  bars, score, grade, lastRunAgo, headline,
}: {
  bars: BarSpec[];
  score: number;
  grade: string;
  lastRunAgo: string;
  headline: string;
}) {
  return (
    <div className="card score-card">
      <div className="grade-block">
        <div className="grade-letter">{grade}</div>
        <div className="grade-score">
          {score}
          <span>/100</span>
        </div>
        <div className="grade-label">Gaming Score</div>
      </div>

      <div>
        <div className="score-meta">
          <h2>{headline}</h2>
          <span className="pill">
            <span className="dot" /> {score >= 80 ? "Excellent" : score >= 60 ? "Good" : "Needs work"}
          </span>
          <span className="ago">last run · {lastRunAgo}</span>
        </div>

        <div className="bars">
          {bars.map((b) => {
            const color = colorForValue(b.value);
            return (
              <div className="bar-row" key={b.label}>
                <div className="bar-label">{b.label}</div>
                <div className="bar-track">
                  <div
                    className="bar-fill"
                    style={{
                      width: b.value + "%",
                      background: `linear-gradient(90deg, ${color}, color-mix(in oklab, ${color} 60%, white))`,
                      boxShadow: `0 0 14px ${color}80`,
                    }}
                  />
                </div>
                <div className="bar-value" style={{ color }}>
                  {b.value}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   StatCard
   ============================================================ */
type TrendDir = "up" | "down" | "";

function StatCard({
  iconKey, label, value, unit, accent, trend, trendDir, spark,
}: {
  iconKey: IconKey;
  label: string;
  value: string;
  unit?: string;
  accent: string;
  trend?: string;
  trendDir?: TrendDir;
  spark?: number[];
}) {
  const Ico = Icon[iconKey];
  return (
    <div className="stat-card" style={{ ["--accent-color" as string]: accent }}>
      <div className="stat-head">
        <div className="ico"><Ico /></div>
        <span>{label}</span>
        {trend && (
          <span className={"trend " + (trendDir || "")}>
            {trendDir === "up" ? "▲" : trendDir === "down" ? "▼" : "·"} {trend}
          </span>
        )}
      </div>
      <div className="stat-value">
        {value}
        {unit && <span className="unit">{unit}</span>}
      </div>
      <div className="stat-label">
        {trendDir === "up" ? "Higher than baseline" : trendDir === "down" ? "Lower than baseline" : "Within baseline"}
      </div>
      {spark && spark.length > 1 && (
        <div className="stat-spark">
          <Sparkline data={spark} color={accent} />
        </div>
      )}
    </div>
  );
}

/* ============================================================
   ServerTable
   ============================================================ */
function ServerTable({ pings }: { pings: ServerPingResult[] }) {
  const max = Math.max(80, ...pings.map(p => p.avg_ms));
  const reachable = pings.filter(p => p.reachable).slice(0, 6);

  return (
    <div className="card">
      <div className="card-head">
        <div className="ico-wrap"><Icon.Server /></div>
        <h3>Game Server Ping</h3>
        <span className="head-sub">
          {pings.length} servers · {new Set(pings.map(p => p.game)).size} titles · just now
        </span>
      </div>

      <table className="servers-table">
        <thead>
          <tr>
            <th style={{ width: "32%" }}>Region</th>
            <th>Avg</th>
            <th>Min</th>
            <th>Jitter</th>
            <th>Grade</th>
          </tr>
        </thead>
        <tbody>
          {reachable.map((s, i) => {
            const pct = Math.min(100, (s.avg_ms / max) * 100);
            const gColor = gradeColor(s.grade);
            const gameClass = s.game.toLowerCase().replace(/[^a-z0-9]/g, "");
            return (
              <tr key={i}>
                <td>
                  <div className="server-cell">
                    <div className="flag">{flagFor(s.region)}</div>
                    <div>
                      <div className={"game-tag " + gameClass}>{s.game}</div>
                      <div className="region-name">{s.region}</div>
                    </div>
                  </div>
                </td>
                <td>
                  <span className="mini-bar">
                    <span
                      className="fill"
                      style={{
                        width: pct + "%",
                        background: gColor,
                        boxShadow: `0 0 8px ${gColor}99`,
                      }}
                    />
                  </span>
                  <span className="mono">
                    {s.avg_ms.toFixed(0)}
                    <span style={{ color: "var(--text-muted)" }}>ms</span>
                  </span>
                </td>
                <td>
                  <span className="mono" style={{ color: "var(--text-dim)" }}>
                    {s.min_ms.toFixed(0)}ms
                  </span>
                </td>
                <td>
                  <span className="mono" style={{ color: "var(--text-dim)" }}>
                    {s.jitter_ms.toFixed(1)}ms
                  </span>
                </td>
                <td>
                  <span className={"grade-badge " + s.grade}>{s.grade}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/* ============================================================
   AIAnalysis card
   ============================================================ */
function AIAnalysisCard({ ai, lastRunAgo }: { ai: AiAnalysis; lastRunAgo: string }) {
  return (
    <div className="card ai-card">
      <div className="card-head" style={{ marginBottom: 6 }}>
        <div className="ai-avatar"><Icon.Robot /></div>
        <div style={{ flex: 1 }}>
          <div className="ai-title">AI Analysis</div>
          <div className="ai-sub">{ai.source} · ran {lastRunAgo}</div>
        </div>
        <button className="icon-btn" title="Re-run analysis" type="button">
          <Icon.Refresh />
        </button>
      </div>

      <p className="ai-summary">{ai.summary}</p>

      {ai.issues.length > 0 && (
        <div className="ai-section issues">
          <div className="ai-section-h">
            <span className="dot" /> Issues detected
          </div>
          <ul className="ai-list">
            {ai.issues.map((issue, i) => (
              <li key={i}>{issue}</li>
            ))}
          </ul>
        </div>
      )}

      {ai.suggestions.length > 0 && (
        <div className="ai-section suggest">
          <div className="ai-section-h">
            <span className="dot" /> Suggestions
          </div>
          <ul className="ai-list">
            {ai.suggestions.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   Empty state
   ============================================================ */
function EmptyState({ onRun }: { onRun: () => void }) {
  return (
    <div className="placeholder-view">
      <div>
        <div className="ico"><Icon.Dashboard /></div>
        <h2>Hazır</h2>
        <p>
          Yukarıdaki <span className="kbd">Run Diagnostics</span> ile NIC, Wi-Fi, ping ve
          bufferbloat testleri başlar.
        </p>
        <div style={{ marginTop: 18 }}>
          <button className="btn" onClick={onRun} type="button">
            <Icon.Play /> Run Diagnostics
          </button>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   Dashboard view
   ============================================================ */
export function DashboardTab({ results, phase, runAllTests }: TabProps) {
  const { ai, pings, bufferbloat, lastRunAt } = results;
  const isRunning = phase.startsWith("running_");

  const score: GamingScore | null = ai?.gaming_score ?? null;

  const bars: BarSpec[] = useMemo(() => {
    if (!score) return [];
    return [
      { label: "Latency",       value: score.latency },
      { label: "Jitter",        value: score.jitter },
      { label: "Bufferbloat",   value: score.bufferbloat },
      { label: "Wi-Fi Quality", value: score.wifi_quality },
      { label: "Packet Loss",   value: score.packet_loss },
    ];
  }, [score]);

  // En iyi CS2/Valorant ping
  const bestPing = useMemo(() => {
    const ps = pings?.filter(p => p.reachable);
    if (!ps || ps.length === 0) return null;
    return ps.reduce((min, p) => (p.avg_ms < min ? p.avg_ms : min), Number.POSITIVE_INFINITY);
  }, [pings]);

  // En iyi pingli sunucunun jitter'ı — oyuncu zaten en yakın sunucuya
  // bağlanır, uzak sunucuların jitterı ortalamaya karışmamalı.
  const avgJitter = useMemo(() => {
    const ps = pings?.filter(p => p.reachable);
    if (!ps || ps.length === 0) return null;
    const best = ps.reduce((b, p) => (p.avg_ms < b.avg_ms ? p : b), ps[0]);
    return best.jitter_ms;
  }, [pings]);

  // En düşük paket kaybı (reachable sunucular arasında).
  // Mantık: oyuncu en iyi rotaya bağlanır — uzak/sorunlu sunucu kendi
  // bağlantını kotulestirmez. ICMP bloklayan host'lar reachable=false olduğu
  // için zaten elenir.
  const avgLoss = useMemo(() => {
    const reachable = pings?.filter(p => p.reachable);
    if (!reachable || reachable.length === 0) return null;
    return reachable.reduce((min, p) => (p.packet_loss < min ? p.packet_loss : min), Number.POSITIVE_INFINITY);
  }, [pings]);

  const lastRunAgo = formatAgo(lastRunAt);

  // Idle state — sadece empty state
  if (phase === "idle" && !ai && !pings) {
    return <EmptyState onRun={runAllTests} />;
  }

  return (
    <div>
      {/* Animasyonlu adim adim progress kartı — test devam ederken */}
      {isRunning && <DiagnosticProgress phase={phase} />}

      {score && (
        <ScoreCard
          bars={bars}
          score={score.total}
          grade={score.grade}
          lastRunAgo={lastRunAgo}
          headline={
            score.total >= 80
              ? "Your network is ready for competitive play"
              : score.total >= 60
                ? "Network is OK but has room to improve"
                : "Your network needs attention before competitive play"
          }
        />
      )}

      <div className="stats-grid">
        <StatCard
          iconKey="Bolt"
          label="Ping"
          value={bestPing !== null && bestPing !== Number.POSITIVE_INFINITY ? bestPing.toFixed(0) : "—"}
          unit={bestPing !== null ? "ms" : undefined}
          accent={bestPing !== null && bestPing < 40 ? "#22c55e" : "#f59e0b"}
        />
        <StatCard
          iconKey="Wave"
          label="Jitter"
          value={avgJitter !== null ? avgJitter.toFixed(1) : "—"}
          unit={avgJitter !== null ? "ms" : undefined}
          accent={avgJitter !== null && avgJitter < 5 ? "#22c55e" : "#f59e0b"}
        />
        <StatCard
          iconKey="Buffer2"
          label="Bufferbloat"
          value={bufferbloat?.grade ?? "—"}
          accent={
            bufferbloat?.grade === "A+" || bufferbloat?.grade === "A"
              ? "#22c55e"
              : bufferbloat?.grade === "B"
                ? "#3b82f6"
                : "#f59e0b"
          }
          trend={bufferbloat ? `+${bufferbloat.latency_delta_ms.toFixed(0)} ms` : undefined}
          trendDir={bufferbloat && bufferbloat.latency_delta_ms > 30 ? "up" : ""}
        />
        <StatCard
          iconKey="Drop"
          label="Packet Loss"
          value={avgLoss !== null ? avgLoss.toFixed(1) : "—"}
          unit={avgLoss !== null ? "%" : undefined}
          accent={avgLoss !== null && avgLoss === 0 ? "#22c55e" : "#ef4444"}
        />
      </div>

      <div className="two-col">
        {pings && pings.length > 0 ? (
          <ServerTable pings={pings} />
        ) : (
          <div className="card" style={{ padding: 20 }}>
            <p style={{ color: "var(--text-muted)", fontSize: 13, margin: 0 }}>
              Henüz sunucu ping verisi yok.
            </p>
          </div>
        )}
        {ai ? (
          <AIAnalysisCard ai={ai} lastRunAgo={lastRunAgo} />
        ) : (
          <div className="card" style={{ padding: 20 }}>
            <p style={{ color: "var(--text-muted)", fontSize: 13, margin: 0 }}>
              AI analizi bekleniyor.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
