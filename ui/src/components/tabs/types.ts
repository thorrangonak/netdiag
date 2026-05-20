import type { TestResults, TabId } from "../../App";
import type { TestPhase } from "../../types";

export interface TabProps {
  results: TestResults;
  phase: TestPhase;
  error: string | null;
  runAllTests: () => Promise<void>;
  openaiKey: string;
  setOpenaiKey: (k: string) => void;
  /** Speed test sırasında backend'den gelen anlık download Mbps. */
  liveDl: number;
  /** Speed test sırasında backend'den gelen anlık upload Mbps. */
  liveUl: number;
  /** Anlık olarak hangi faz ölçülüyor (event'ten gelir). */
  liveSpeedPhase: "download" | "upload" | null;
}

export type { TestResults, TabId };
