export interface NicInfo {
  name: string;
  mac: string;
  ip_addresses: string[];
  adapter_type: string;
  is_active: boolean;
  received_bytes: number;
  transmitted_bytes: number;
}

export interface WifiInfo {
  ssid: string;
  bssid: string;
  signal_percent: number;
  signal_dbm: number;
  quality: string;
  channel: number;
  band: string;
  phy_type: string;
  tx_rate: string;
  rx_rate: string;
  auth: string;
  cipher: string;
  connected: boolean;
}

export interface ServerPingResult {
  game: string;
  region: string;
  host: string;
  ip: string;
  avg_ms: number;
  min_ms: number;
  max_ms: number;
  jitter_ms: number;
  packet_loss: number;
  grade: string;
  reachable: boolean;
}

export interface LatencySample {
  time_ms: number;
  latency_ms: number;
  phase: string;
}

export interface SegmentStats {
  target: "gateway" | "wan" | string;
  target_ip: string;
  idle_p50_ms: number;
  idle_p95_ms: number;
  loaded_p95_ms: number;
  delta_ms: number;
  grade: string;
}

export interface BufferbloatResult {
  idle_latency_ms: number;
  loaded_latency_ms: number;
  latency_delta_ms: number;
  grade: string;
  grade_description: string;
  download_mbps: number;
  upload_mbps: number;
  samples: LatencySample[];
  segments: SegmentStats[];
  diagnosis: string;
}

export interface SpeedTestResult {
  download_mbps: number;
  upload_mbps: number;
  ping_ms: number;
  jitter_ms: number;
  server: string;
  download_peak_mbps: number;
  upload_peak_mbps: number;
}

export interface GamingScore {
  latency: number;
  jitter: number;
  bufferbloat: number;
  wifi_quality: number;
  packet_loss: number;
  total: number;
  grade: string;
}

export interface AiAnalysis {
  summary: string;
  issues: string[];
  suggestions: string[];
  gaming_score: GamingScore;
  source: string;
}

export type TestPhase =
  | "idle"
  | "running_nic"
  | "running_wifi"
  | "running_ping"
  | "running_speedtest"
  | "running_bufferbloat"
  | "running_ai"
  | "done"
  | "error";
