import { useEffect, useState } from "react";

/** 0-100 ölçeğinde değer → CSS rengi (yüksek = iyi). */
export function colorForValue(v: number): string {
  if (v >= 80) return "var(--success)";
  if (v >= 60) return "var(--warning)";
  return "var(--danger)";
}

/** Gerçek zamanlı saat hook'u. */
export function useClock(): Date {
  const [now, setNow] = useState<Date>(() => new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function formatTime(d: Date): string {
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function formatDate(d: Date): string {
  return d.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

const GRADE_COLORS: Record<string, string> = {
  S: "#a78bfa",
  "A+": "#86efac",
  A: "#86efac",
  B: "#93c5fd",
  C: "#fde047",
  D: "#fdba74",
  F: "#fca5a5",
};

export function gradeColor(grade: string): string {
  return GRADE_COLORS[grade] ?? "#9ca3af";
}

/** ms cinsinden latency için heuristic grade. */
export function gradeFromPing(avgMs: number): string {
  if (avgMs < 25) return "S";
  if (avgMs < 40) return "A";
  if (avgMs < 60) return "B";
  if (avgMs < 90) return "C";
  if (avgMs < 130) return "D";
  return "F";
}

/** Saniye/ago format (örn. "18s ago"). */
export function formatAgo(date: Date | null, now: Date = new Date()): string {
  if (!date) return "—";
  const diff = Math.max(0, Math.floor((now.getTime() - date.getTime()) / 1000));
  if (diff < 60) return `${diff}s ago`;
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  return `${Math.floor(diff / 3600)}h ago`;
}
