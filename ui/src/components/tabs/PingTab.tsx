import { useMemo, useState } from "react";
import type { TabProps } from "./types";
import type { ServerPingResult } from "../../types";
import { Icon } from "../../lib/icons";
import { gradeColor } from "../../lib/helpers";

type SortKey = "region" | "avg" | "min" | "max" | "jitter" | "loss" | "grade";
type SortDir = "asc" | "desc";

interface SortState {
  key: SortKey;
  dir: SortDir;
}

const GRADE_ORDER: Record<string, number> = {
  S: 0, "A+": 1, A: 2, B: 3, C: 4, D: 5, F: 6,
};

function compareRows(a: ServerPingResult, b: ServerPingResult, key: SortKey, dir: SortDir): number {
  // Unreachable her zaman aşağıda kalsın
  if (a.reachable !== b.reachable) return a.reachable ? -1 : 1;

  let cmp = 0;
  switch (key) {
    case "region": cmp = a.region.localeCompare(b.region, "tr"); break;
    case "avg":    cmp = a.avg_ms - b.avg_ms;                    break;
    case "min":    cmp = a.min_ms - b.min_ms;                    break;
    case "max":    cmp = a.max_ms - b.max_ms;                    break;
    case "jitter": cmp = a.jitter_ms - b.jitter_ms;              break;
    case "loss":   cmp = a.packet_loss - b.packet_loss;          break;
    case "grade": {
      const ao = GRADE_ORDER[a.grade] ?? 99;
      const bo = GRADE_ORDER[b.grade] ?? 99;
      cmp = ao - bo;
      break;
    }
  }
  return dir === "asc" ? cmp : -cmp;
}

function PingBar({ ms }: { ms: number }) {
  const max = 150;
  const pct = Math.min((ms / max) * 100, 100);
  const color = ms < 30 ? "#22c55e" : ms < 60 ? "#f59e0b" : ms < 100 ? "#f97316" : "#ef4444";
  return (
    <span className="mini-bar">
      <span
        className="fill"
        style={{ width: pct + "%", background: color, boxShadow: `0 0 8px ${color}99` }}
      />
    </span>
  );
}

const FLAGS: Record<string, string> = {
  Istanbul: "🇹🇷", Frankfurt: "🇩🇪", Warsaw: "🇵🇱", Varşova: "🇵🇱",
  London: "🇬🇧", Londra: "🇬🇧", Paris: "🇫🇷", Amsterdam: "🇳🇱",
  Stockholm: "🇸🇪", Madrid: "🇪🇸", Viyana: "🇦🇹", Vienna: "🇦🇹",
};
function flagFor(region: string): string {
  for (const key of Object.keys(FLAGS)) {
    if (region.toLowerCase().includes(key.toLowerCase())) return FLAGS[key];
  }
  return "🌐";
}

/** Sortable column header. */
function SortHeader({
  label, sortKey, current, onSort, align = "left", style,
}: {
  label: string;
  sortKey: SortKey;
  current: SortState;
  onSort: (k: SortKey) => void;
  align?: "left" | "right";
  style?: React.CSSProperties;
}) {
  const active = current.key === sortKey;
  const arrow = active ? (current.dir === "asc" ? "▲" : "▼") : "↕";
  return (
    <th
      onClick={() => onSort(sortKey)}
      style={{
        cursor: "pointer",
        userSelect: "none",
        color: active ? "#c7d2fe" : undefined,
        transition: "color 120ms",
        ...style,
      }}
      onMouseEnter={(e) => {
        if (!active) (e.currentTarget as HTMLElement).style.color = "var(--text-dim)";
      }}
      onMouseLeave={(e) => {
        if (!active) (e.currentTarget as HTMLElement).style.color = "";
      }}
    >
      <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
        {align === "right" && (
          <span
            className="mono"
            style={{
              fontSize: 9,
              opacity: active ? 1 : 0.45,
              color: active ? "var(--accent)" : undefined,
            }}
          >
            {arrow}
          </span>
        )}
        {label}
        {align === "left" && (
          <span
            className="mono"
            style={{
              fontSize: 9,
              opacity: active ? 1 : 0.45,
              color: active ? "var(--accent)" : undefined,
            }}
          >
            {arrow}
          </span>
        )}
      </span>
    </th>
  );
}

/** Tek bir oyun grubu — kendi sort state'i ile. */
function GameTable({ game, rows }: { game: string; rows: ServerPingResult[] }) {
  const [sort, setSort] = useState<SortState>({ key: "avg", dir: "asc" });

  const handleSort = (key: SortKey) => {
    setSort(prev => {
      if (prev.key === key) {
        return { key, dir: prev.dir === "asc" ? "desc" : "asc" };
      }
      // Yeni kolon: numeric değerler için varsayılan asc (düşük=iyi),
      // grade için asc (S önce), region için asc
      return { key, dir: "asc" };
    });
  };

  const sortedRows = useMemo(
    () => [...rows].sort((a, b) => compareRows(a, b, sort.key, sort.dir)),
    [rows, sort]
  );

  return (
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
        <div className="ico-wrap"><Icon.Ping /></div>
        <h3
          style={{
            margin: 0,
            fontSize: 13,
            fontWeight: 600,
            letterSpacing: "0.02em",
            textTransform: "uppercase",
          }}
        >
          {game}
        </h3>
        <span
          style={{
            marginLeft: "auto",
            fontFamily: "var(--mono)",
            fontSize: 11,
            color: "var(--text-muted)",
          }}
        >
          {rows.length} servers · sorted by {sort.key} {sort.dir === "asc" ? "↑" : "↓"}
        </span>
      </div>

      <table className="servers-table" style={{ padding: "0 8px" }}>
        <thead>
          <tr>
            <SortHeader label="Region" sortKey="region" current={sort} onSort={handleSort} style={{ paddingLeft: 18 }} />
            <SortHeader label="Avg"    sortKey="avg"    current={sort} onSort={handleSort} />
            <SortHeader label="Min"    sortKey="min"    current={sort} onSort={handleSort} />
            <SortHeader label="Max"    sortKey="max"    current={sort} onSort={handleSort} />
            <SortHeader label="Jitter" sortKey="jitter" current={sort} onSort={handleSort} />
            <SortHeader label="Loss"   sortKey="loss"   current={sort} onSort={handleSort} />
            <SortHeader label="Grade"  sortKey="grade"  current={sort} onSort={handleSort} align="right" style={{ paddingRight: 18 }} />
          </tr>
        </thead>
        <tbody>
          {sortedRows.map((r, i) => {
            const g = gradeColor(r.grade);
            return (
              <tr key={i}>
                <td style={{ paddingLeft: 18 }}>
                  <div className="server-cell">
                    <div className="flag">{flagFor(r.region)}</div>
                    <div>
                      <div className="region-name">{r.region}</div>
                      <div className="region-city">{r.host}</div>
                    </div>
                  </div>
                </td>
                {r.reachable ? (
                  <>
                    <td>
                      <PingBar ms={r.avg_ms} />
                      <span className="mono">
                        {r.avg_ms.toFixed(0)}
                        <span style={{ color: "var(--text-muted)" }}>ms</span>
                      </span>
                    </td>
                    <td>
                      <span className="mono" style={{ color: "var(--text-dim)" }}>
                        {r.min_ms.toFixed(0)}ms
                      </span>
                    </td>
                    <td>
                      <span className="mono" style={{ color: "var(--text-dim)" }}>
                        {r.max_ms.toFixed(0)}ms
                      </span>
                    </td>
                    <td>
                      <span className="mono" style={{ color: "var(--text-dim)" }}>
                        {r.jitter_ms.toFixed(1)}ms
                      </span>
                    </td>
                    <td>
                      <span
                        className="mono"
                        style={{ color: r.packet_loss > 0 ? "var(--danger)" : "var(--text-muted)" }}
                      >
                        {r.packet_loss > 0 ? `${r.packet_loss.toFixed(1)}%` : "—"}
                      </span>
                    </td>
                    <td style={{ paddingRight: 18 }}>
                      <span className={"grade-badge " + r.grade} style={{ borderColor: `${g}66` }}>
                        {r.grade}
                      </span>
                    </td>
                  </>
                ) : (
                  <td
                    colSpan={6}
                    style={{ textAlign: "center", color: "var(--text-muted)", fontSize: 12, paddingRight: 18 }}
                  >
                    unreachable
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function PingTab({ results, phase }: TabProps) {
  const { pings } = results;
  const isRunning = phase === "running_ping";

  if (!pings && !isRunning) {
    return (
      <div className="placeholder-view">
        <div>
          <div className="ico"><Icon.Ping /></div>
          <h2>Ping verisi yok</h2>
          <p>
            Yukarıdaki <span className="kbd">Run Diagnostics</span> ile testi başlat.
          </p>
        </div>
      </div>
    );
  }

  if (isRunning) {
    return (
      <div className="card" style={{ padding: 28 }}>
        <div className="card-head">
          <div className="ico-wrap"><Icon.Refresh /></div>
          <h3>Ping testi çalışıyor</h3>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {[0, 1, 2, 3, 4].map(i => (
            <div
              key={i}
              style={{
                height: 36,
                borderRadius: 10,
                background: "rgba(255,255,255,0.03)",
                border: "1px solid var(--border)",
              }}
            />
          ))}
        </div>
      </div>
    );
  }

  if (!pings) return null;

  const games = Array.from(new Set(pings.map(p => p.game)));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      {games.map(game => {
        const rows = pings.filter(p => p.game === game);
        if (rows.length === 0) return null;
        return <GameTable key={game} game={game} rows={rows} />;
      })}
    </div>
  );
}
