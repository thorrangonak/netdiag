import { Icon } from "../lib/icons";
import { useClock, formatDate, formatTime } from "../lib/helpers";
import type { TestPhase } from "../types";

interface Props {
  title: string;
  subtitle: string;
  phase: TestPhase;
  onRun: () => void;
}

export function TopBar({ title, subtitle, phase, onRun }: Props) {
  const now = useClock();
  const running = phase.startsWith("running_");

  return (
    <div className="topbar">
      <div className="topbar-title">
        <h1>{title}</h1>
        <p>{subtitle}</p>
      </div>
      <div className="topbar-actions">
        <div className="clock">
          <span className="dot" />
          <span>
            {formatDate(now)} · {formatTime(now)}
          </span>
        </div>
        <button className="icon-btn" title="Notifications" type="button">
          <Icon.Bell />
        </button>
        <button className="icon-btn" title="Settings" type="button">
          <Icon.Settings />
        </button>
        <button className="btn" onClick={onRun} disabled={running} type="button">
          {running ? (
            <Icon.Refresh style={{ animation: "spin 1s linear infinite" }} />
          ) : (
            <Icon.Play />
          )}
          {running ? "Running…" : "Run Diagnostics"}
        </button>
      </div>
    </div>
  );
}
