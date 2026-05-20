import type { TabProps } from "./types";
import type { LatencySample } from "../../types";
import { Icon } from "../../lib/icons";
import { gradeColor } from "../../lib/helpers";

const GRADE_LABEL: Record<string, string> = {
  "A+": "Mükemmel",
  A: "Çok İyi",
  B: "İyi",
  C: "Orta",
  D: "Kötü",
  F: "Çok Kötü",
};

export function BufferbloatTab({ results, phase }: TabProps) {
  const { bufferbloat } = results;
  const isRunning = phase === "running_bufferbloat";

  if (!bufferbloat && !isRunning) {
    return (
      <div className="placeholder-view">
        <div>
          <div className="ico"><Icon.Buffer /></div>
          <h2>Bufferbloat verisi yok</h2>
          <p>Yukarıdaki <span className="kbd">Run Diagnostics</span> ile testi başlat.</p>
        </div>
      </div>
    );
  }

  if (isRunning) {
    return (
      <div className="card" style={{ padding: 28, textAlign: "center" }}>
        <div style={{ width: 56, height: 56, margin: "0 auto 16px", borderRadius: 16, border: "2px solid var(--border)", borderTopColor: "var(--accent)", animation: "spin 1s linear infinite" }} />
        <p style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>Bağlantı satüre ediliyor…</p>
        <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 6 }}>~15-20 saniye sürer</p>
      </div>
    );
  }

  if (!bufferbloat) return null;

  const gColor = gradeColor(bufferbloat.grade);
  const label = GRADE_LABEL[bufferbloat.grade] ?? "—";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div
        className="card"
        style={{
          padding: 24,
          background: `radial-gradient(ellipse at 0% 50%, ${gColor}22, transparent 55%), var(--bg-card-soft)`,
          borderColor: `${gColor}55`,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div
            style={{
              width: 96,
              height: 96,
              borderRadius: 20,
              display: "grid",
              placeItems: "center",
              background: `${gColor}1f`,
              border: `2px solid ${gColor}80`,
              boxShadow: `0 0 30px ${gColor}33`,
            }}
          >
            <span
              style={{
                fontFamily: "var(--mono)",
                fontSize: 48,
                fontWeight: 700,
                color: gColor,
                letterSpacing: "-0.04em",
              }}
            >
              {bufferbloat.grade}
            </span>
          </div>
          <div style={{ flex: 1 }}>
            <h2 style={{ margin: 0, fontSize: 20, fontWeight: 600, color: gColor }}>{label}</h2>
            <p style={{ marginTop: 6, fontSize: 13, color: "var(--text-dim)" }}>
              {bufferbloat.grade_description}
            </p>
            <p style={{ marginTop: 8, fontSize: 12, color: "var(--text-muted)" }}>
              Gecikme artışı:{" "}
              <span className="mono" style={{ color: "var(--text)", fontWeight: 600 }}>
                +{bufferbloat.latency_delta_ms.toFixed(1)}ms
              </span>
            </p>
          </div>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 14 }}>
        {[
          { label: "Idle p50",         value: bufferbloat.idle_latency_ms.toFixed(1),     unit: "ms",   accent: "#6366f1" },
          { label: "Loaded p95",       value: bufferbloat.loaded_latency_ms.toFixed(1),   unit: "ms",   accent: "#f97316" },
          { label: "Gecikme Artışı",   value: "+" + bufferbloat.latency_delta_ms.toFixed(1), unit: "ms", accent: gColor },
          { label: "İndirme Hızı",     value: bufferbloat.download_mbps.toFixed(0),       unit: "Mbps", accent: "#22d3ee" },
        ].map(m => (
          <div key={m.label} className="stat-card" style={{ ["--accent-color" as string]: m.accent }}>
            <div className="stat-head">
              <span>{m.label}</span>
            </div>
            <div className="stat-value">
              {m.value}
              <span className="unit">{m.unit}</span>
            </div>
          </div>
        ))}
      </div>

      {bufferbloat.segments && bufferbloat.segments.length > 0 && (
        <SegmentsCard
          segments={bufferbloat.segments}
          diagnosis={bufferbloat.diagnosis}
        />
      )}

      {bufferbloat.samples.length > 0 && (
        <div className="card">
          <div className="card-head">
            <div className="ico-wrap"><Icon.Wave /></div>
            <h3>Gecikme Grafiği</h3>
            <span className="head-sub">{bufferbloat.samples.length} sample</span>
          </div>
          <Chart samples={bufferbloat.samples} />
          <div style={{ display: "flex", gap: 16, marginTop: 12 }}>
            {[
              { color: "#6366f1", label: "Idle" },
              { color: "#f97316", label: "Download" },
              { color: "#ec4899", label: "Upload" },
            ].map(({ color, label }) => (
              <div key={label} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ width: 8, height: 8, borderRadius: "50%", background: color, boxShadow: `0 0 6px ${color}` }} />
                <span style={{ fontSize: 11, color: "var(--text-muted)", fontFamily: "var(--mono)" }}>{label}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function SegmentsCard({
  segments,
  diagnosis,
}: {
  segments: import("../../types").SegmentStats[];
  diagnosis: string;
}) {
  const labelFor = (t: string) =>
    t === "gateway" ? "PC ↔ Router" : t === "wan" ? "Router ↔ WAN" : t;
  const subFor = (t: string) =>
    t === "gateway" ? "LAN segmentı (Wi-Fi / Ethernet)" : "İnternet segmentı (ISP / modem)";

  return (
    <div className="card" style={{ padding: 22 }}>
      <div className="card-head" style={{ marginBottom: 14 }}>
        <div className="ico-wrap"><Icon.Server /></div>
        <h3>Segment Teşhisi</h3>
        <span className="head-sub">Suçlu segment tespiti</span>
      </div>

      <div
        style={{
          padding: "12px 14px",
          marginBottom: 16,
          background: "rgba(99,102,241,0.08)",
          border: "1px solid rgba(99,102,241,0.25)",
          borderRadius: 10,
          fontSize: 13,
          lineHeight: 1.55,
          color: "var(--text-dim)",
        }}
      >
        {diagnosis}
      </div>

      <div style={{ display: "grid", gridTemplateColumns: `repeat(${segments.length}, 1fr)`, gap: 14 }}>
        {segments.map(s => {
          const c = gradeColor(s.grade);
          return (
            <div
              key={s.target}
              className="stat-card"
              style={{ ["--accent-color" as string]: c, padding: 16 }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                <span
                  style={{
                    fontFamily: "var(--mono)",
                    fontSize: 16,
                    fontWeight: 700,
                    color: c,
                    padding: "2px 8px",
                    border: `1px solid ${c}66`,
                    borderRadius: 6,
                    background: `${c}1a`,
                  }}
                >
                  {s.grade}
                </span>
                <span style={{ fontSize: 13, fontWeight: 600 }}>{labelFor(s.target)}</span>
              </div>
              <div style={{ fontSize: 11, color: "var(--text-muted)", marginBottom: 10 }}>
                {subFor(s.target)} · <span className="mono">{s.target_ip}</span>
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 10 }}>
                <Metric label="Idle p50" value={s.idle_p50_ms.toFixed(1)} unit="ms" />
                <Metric label="Loaded p95" value={s.loaded_p95_ms.toFixed(1)} unit="ms" />
                <Metric label="Δ" value={"+" + s.delta_ms.toFixed(1)} unit="ms" color={c} />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Metric({ label, value, unit, color }: { label: string; value: string; unit: string; color?: string }) {
  return (
    <div>
      <div style={{ fontSize: 10, color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.1em" }}>
        {label}
      </div>
      <div style={{ fontFamily: "var(--mono)", fontSize: 16, fontWeight: 700, color: color || "var(--text)", marginTop: 2 }}>
        {value}
        <span style={{ fontSize: 10, color: "var(--text-muted)", marginLeft: 3 }}>{unit}</span>
      </div>
    </div>
  );
}

function Chart({ samples }: { samples: LatencySample[] }) {
  const W = 760;
  const H = 160;
  const PAD = 14;
  const maxMs = Math.max(...samples.map(s => s.latency_ms), 1);
  const phaseColor = (p: string) =>
    p === "idle" ? "#6366f1" : p === "download" ? "#f97316" : "#ec4899";

  const pts = samples.map((s, i) => {
    const x = PAD + (i / Math.max(1, samples.length - 1)) * (W - PAD * 2);
    const y = PAD + (1 - s.latency_ms / maxMs) * (H - PAD * 2);
    return { x, y, phase: s.phase };
  });

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      preserveAspectRatio="none"
      style={{ width: "100%", height: 160, background: "rgba(10,10,15,0.4)", borderRadius: 10 }}
    >
      {[0.25, 0.5, 0.75].map(f => (
        <line
          key={f}
          x1={PAD}
          x2={W - PAD}
          y1={PAD + f * (H - PAD * 2)}
          y2={PAD + f * (H - PAD * 2)}
          stroke="#1a1a2e"
          strokeWidth="1"
        />
      ))}
      {["idle", "download", "upload"].map(p => {
        const phPts = pts.filter(pt => pt.phase === p);
        if (phPts.length === 0) return null;
        const x1 = phPts[0].x;
        const x2 = phPts[phPts.length - 1].x;
        return (
          <rect
            key={p}
            x={x1}
            y={PAD}
            width={Math.max(1, x2 - x1)}
            height={H - PAD * 2}
            fill={phaseColor(p)}
            opacity={0.08}
          />
        );
      })}
      <polyline
        points={pts.map(p => `${p.x},${p.y}`).join(" ")}
        fill="none"
        stroke="#a5b4fc"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      {pts.filter((_, i) => i % 3 === 0).map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r={2.5} fill={phaseColor(p.phase)} />
      ))}
      <text x={W - PAD - 4} y={PAD + 10} fontSize={9} textAnchor="end" fontFamily="JetBrains Mono, monospace" fill="#6b7280">
        {maxMs.toFixed(0)}ms
      </text>
    </svg>
  );
}
