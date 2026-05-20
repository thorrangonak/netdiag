import type { TabProps } from "./types";
import { Icon } from "../../lib/icons";
import { colorForValue, gradeColor } from "../../lib/helpers";

const SOURCE_LABELS: Record<string, string> = {
  openai: "GPT-4o Mini",
  ollama: "Ollama (Yerel LLM)",
  local: "Yerel Kural Motoru",
  claude: "Claude",
};

export function AiTab({ results, phase }: TabProps) {
  const { ai } = results;
  const isRunning = phase === "running_ai";

  if (!ai && !isRunning) {
    return (
      <div className="placeholder-view">
        <div>
          <div className="ico"><Icon.Brain /></div>
          <h2>AI analiz yok</h2>
          <p>
            Yukarıdaki <span className="kbd">Run Diagnostics</span> ile testi başlat — sonra
            tüm sonuçlar burada yorumlanır.
          </p>
        </div>
      </div>
    );
  }

  if (isRunning) {
    return (
      <div className="card" style={{ padding: 32, textAlign: "center" }}>
        <div
          style={{
            width: 56,
            height: 56,
            margin: "0 auto 16px",
            borderRadius: "50%",
            border: "2px solid var(--border)",
            borderTopColor: "var(--accent)",
            animation: "spin 1s linear infinite",
          }}
        />
        <p style={{ fontSize: 14, fontWeight: 600, margin: 0 }}>AI analiz yapıyor…</p>
        <p style={{ fontSize: 12, color: "var(--text-muted)", marginTop: 6 }}>
          Tüm test sonuçları yorumlanıyor
        </p>
      </div>
    );
  }

  if (!ai) return null;

  const sourceLabel = SOURCE_LABELS[ai.source] ?? ai.source;
  const gColor = gradeColor(ai.gaming_score.grade);

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="card ai-card">
        <div className="card-head" style={{ marginBottom: 10 }}>
          <div className="ai-avatar"><Icon.Robot /></div>
          <div style={{ flex: 1 }}>
            <div className="ai-title">Genel Değerlendirme</div>
            <div className="ai-sub">{sourceLabel} · model bağımsız</div>
          </div>
        </div>
        <p className="ai-summary">{ai.summary}</p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        {ai.issues.length > 0 && (
          <div className="card ai-card">
            <div className="card-head">
              <div className="ico-wrap" style={{ background: "rgba(239,68,68,0.14)", borderColor: "rgba(239,68,68,0.3)", color: "#fca5a5" }}>
                <Icon.Drop />
              </div>
              <h3>Sorunlar</h3>
              <span className="head-sub">{ai.issues.length}</span>
            </div>
            <div className="ai-section issues" style={{ marginTop: 0 }}>
              <ul className="ai-list">
                {ai.issues.map((issue, i) => (
                  <li key={i}>{issue}</li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {ai.suggestions.length > 0 && (
          <div className="card ai-card">
            <div className="card-head">
              <div className="ico-wrap" style={{ background: "rgba(34,197,94,0.14)", borderColor: "rgba(34,197,94,0.3)", color: "#86efac" }}>
                <Icon.Bolt />
              </div>
              <h3>Öneriler</h3>
              <span className="head-sub">{ai.suggestions.length}</span>
            </div>
            <div className="ai-section suggest" style={{ marginTop: 0 }}>
              <ul className="ai-list">
                {ai.suggestions.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>

      <div className="card">
        <div className="card-head">
          <div className="ico-wrap"><Icon.Dashboard /></div>
          <h3>Gaming Skoru Detayı</h3>
          <span className="head-sub" style={{ color: gColor }}>
            {ai.gaming_score.total}/100 · {ai.gaming_score.grade}
          </span>
        </div>

        <div className="bars">
          {[
            { label: "Latency", value: ai.gaming_score.latency },
            { label: "Jitter", value: ai.gaming_score.jitter },
            { label: "Bufferbloat", value: ai.gaming_score.bufferbloat },
            { label: "Wi-Fi Quality", value: ai.gaming_score.wifi_quality },
            { label: "Packet Loss", value: ai.gaming_score.packet_loss },
          ].map(b => {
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
