interface Props {
  value: number;
  max?: number;
}

/**
 * 0-N Mbps gauge — 240° arc, gradient stroke, ticks, needle.
 */
export function SpeedGauge({ value, max = 1000 }: Props) {
  const cx = 190;
  const cy = 180;
  const r = 140;
  const startA = -120;
  const endA = 120;
  const span = endA - startA; // 240°
  const pct = Math.max(0, Math.min(1, value / max));
  const valueA = startA + span * pct;

  const polar = (a: number) => {
    const t = (a * Math.PI) / 180;
    return { x: cx + r * Math.sin(t), y: cy - r * Math.cos(t) };
  };
  const polarR = (a: number, rr: number) => {
    const t = (a * Math.PI) / 180;
    return { x: cx + rr * Math.sin(t), y: cy - rr * Math.cos(t) };
  };

  const s = polar(startA);
  const e = polar(endA);
  const v = polar(valueA);

  const trackPath = `M ${s.x} ${s.y} A ${r} ${r} 0 1 1 ${e.x} ${e.y}`;
  const sweep = valueA - startA;
  const largeArc = sweep > 180 ? 1 : 0;
  const valuePath = `M ${s.x} ${s.y} A ${r} ${r} 0 ${largeArc} 1 ${v.x} ${v.y}`;

  const ticks: { a: number; long: boolean; p1: { x: number; y: number }; p2: { x: number; y: number }; lblPos: { x: number; y: number }; label: number }[] = [];
  for (let i = 0; i <= 10; i++) {
    const a = startA + (i / 10) * span;
    const long = i % 2 === 0;
    const r1 = r + 8;
    const r2 = r + (long ? 18 : 13);
    ticks.push({
      a,
      long,
      p1: polarR(a, r1),
      p2: polarR(a, r2),
      lblPos: polarR(a, r + 32),
      label: i * (max / 10),
    });
  }

  return (
    <svg className="gauge-svg" viewBox="0 0 380 230" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="gaugeGrad" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#22c55e" />
          <stop offset="45%" stopColor="#6366f1" />
          <stop offset="75%" stopColor="#8b5cf6" />
          <stop offset="100%" stopColor="#ec4899" />
        </linearGradient>
        <filter id="glow">
          <feGaussianBlur stdDeviation="4" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
        <radialGradient id="hubGrad" cx="0.5" cy="0.5" r="0.5">
          <stop offset="0%" stopColor="#a5b4fc" />
          <stop offset="100%" stopColor="#4f46e5" />
        </radialGradient>
      </defs>

      <path d={trackPath} fill="none" stroke="#1a1a2e" strokeWidth="14" strokeLinecap="round" />
      <path
        d={trackPath}
        fill="none"
        stroke="url(#gaugeGrad)"
        strokeOpacity="0.08"
        strokeWidth="14"
        strokeLinecap="round"
      />

      <path
        d={valuePath}
        fill="none"
        stroke="url(#gaugeGrad)"
        strokeWidth="14"
        strokeLinecap="round"
        filter="url(#glow)"
        style={{ transition: "all 0.5s cubic-bezier(0.22,1,0.36,1)" }}
      />

      {ticks.map((t, i) => (
        <g key={i}>
          <line
            x1={t.p1.x}
            y1={t.p1.y}
            x2={t.p2.x}
            y2={t.p2.y}
            stroke={t.long ? "#4b5563" : "#2a2a45"}
            strokeWidth={t.long ? 1.5 : 1}
            strokeLinecap="round"
          />
          {t.long && (
            <text
              x={t.lblPos.x}
              y={t.lblPos.y + 3}
              textAnchor="middle"
              fontSize="9.5"
              fontFamily="JetBrains Mono, ui-monospace, monospace"
              fill="#6b7280"
            >
              {t.label}
            </text>
          )}
        </g>
      ))}

      <g
        style={{
          transform: `rotate(${valueA}deg)`,
          transformOrigin: `${cx}px ${cy}px`,
          transition: "transform 0.5s cubic-bezier(0.22,1,0.36,1)",
        }}
      >
        <line x1={cx} y1={cy} x2={cx} y2={cy - r + 22} stroke="#c7d2fe" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx={cx} cy={cy - r + 22} r="4" fill="#a5b4fc" filter="url(#glow)" />
      </g>

      <circle cx={cx} cy={cy} r="14" fill="url(#hubGrad)" />
      <circle cx={cx} cy={cy} r="14" fill="none" stroke="rgba(255,255,255,0.2)" />
      <circle cx={cx} cy={cy} r="5" fill="#0a0a0f" />
    </svg>
  );
}
