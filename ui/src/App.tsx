import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";

interface SpeedProgress {
  phase: "download" | "upload" | "ping";
  mbps: number;
  elapsed_ms: number;
}
import type {
  NicInfo, WifiInfo, ServerPingResult,
  BufferbloatResult, SpeedTestResult, AiAnalysis, TestPhase,
} from "./types";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import { DashboardTab } from "./components/tabs/DashboardTab";
import { SpeedTestTab } from "./components/tabs/SpeedTestTab";
import { PingTab } from "./components/tabs/PingTab";
import { BufferbloatTab } from "./components/tabs/BufferbloatTab";
import { NetworkTab } from "./components/tabs/NetworkTab";
import { AiTab } from "./components/tabs/AiTab";

export type TabId = "dashboard" | "speedtest" | "ping" | "bufferbloat" | "network" | "ai";

export interface TestResults {
  nics: NicInfo[] | null;
  wifi: WifiInfo | null;
  pings: ServerPingResult[] | null;
  bufferbloat: BufferbloatResult | null;
  ai: AiAnalysis | null;
  lastRunAt: Date | null;
}

const TAB_HEADERS: Record<TabId, { title: string; subtitle: string }> = {
  dashboard:   { title: "Dashboard",          subtitle: "Overview of your network health for gaming" },
  speedtest:   { title: "Speed Test",         subtitle: "Real-time bandwidth measurement and detailed analysis" },
  ping:        { title: "Ping / Game Servers", subtitle: "Latency to popular game server regions" },
  bufferbloat: { title: "Bufferbloat",        subtitle: "Latency under load — the FPS killer" },
  network:     { title: "Network / Wi-Fi",    subtitle: "Wireless quality, channels, and interference" },
  ai:          { title: "AI Analysis",        subtitle: "Deep diagnostic insights powered by Claude" },
};

export default function App() {
  const [activeTab, setActiveTab] = useState<TabId>("dashboard");
  const [phase, setPhase] = useState<TestPhase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [openaiKey, setOpenaiKey] = useState("");
  const [results, setResults] = useState<TestResults>({
    nics: null, wifi: null, pings: null, bufferbloat: null, ai: null, lastRunAt: null,
  });
  const [liveDl, setLiveDl] = useState(0);
  const [liveUl, setLiveUl] = useState(0);
  const [liveSpeedPhase, setLiveSpeedPhase] = useState<"download" | "upload" | null>(null);

  // Global event listener — hangi tab'da olursak olalım anlık hızı yakala.
  // Daha önce SpeedTestTab içindeydi, ama tab mount olmazsa event kaçıyordu.
  useEffect(() => {
    console.log("[App] Subscribing to speedtest:progress events");
    const unlisten = listen<SpeedProgress>("speedtest:progress", (event) => {
      const p = event.payload;
      console.log("[speedtest:progress]", p);
      if (p.phase === "download") {
        setLiveDl(p.mbps);
        setLiveSpeedPhase("download");
      } else if (p.phase === "upload") {
        setLiveUl(p.mbps);
        setLiveSpeedPhase("upload");
      }
    });
    return () => {
      void unlisten.then(fn => fn());
    };
  }, []);

  const runAllTests = async () => {
    setError(null);
    setResults({ nics: null, wifi: null, pings: null, bufferbloat: null, ai: null, lastRunAt: null });

    try {
      setPhase("running_nic");
      const nics = await invoke<NicInfo[]>("get_nic_info");
      setResults(r => ({ ...r, nics }));

      setPhase("running_wifi");
      const wifi = await invoke<WifiInfo>("get_wifi_info");
      setResults(r => ({ ...r, wifi }));

      setPhase("running_ping");
      const pings = await invoke<ServerPingResult[]>("ping_game_servers");
      setResults(r => ({ ...r, pings }));

      setPhase("running_speedtest");
      setLiveDl(0);
      setLiveUl(0);
      setLiveSpeedPhase("download");
      const speed = await invoke<SpeedTestResult>("run_speed_test");
      setLiveSpeedPhase(null);

      setPhase("running_bufferbloat");
      const rawBuffer = await invoke<BufferbloatResult>("run_bufferbloat_test");
      // Speed test'ten gelen gerçek dl/ul'yi bufferbloat sonucuna inject et —
      // UI'da SpeedTestTab ve diğerleri zaten bufferbloat.download_mbps okuyor,
      // tek dokunulması gereken yer burası. Bufferbloat'ın kendi ölçtüğü
      // dl/ul satürasyon hedefliydi, gerçek bandwidth bu değil.
      const bufferbloat: BufferbloatResult = {
        ...rawBuffer,
        download_mbps: speed.download_mbps,
        upload_mbps: speed.upload_mbps,
      };
      setResults(r => ({ ...r, bufferbloat }));

      setPhase("running_ai");
      const ai = await invoke<AiAnalysis>("analyze_results", {
        input: {
          nic: nics,
          wifi,
          ping_results: pings,
          bufferbloat,
          openai_key: openaiKey || null,
        },
      });
      setResults(r => ({ ...r, ai, lastRunAt: new Date() }));
      setPhase("done");
    } catch (e: unknown) {
      setError(String(e));
      setPhase("error");
    }
  };

  const tabProps = {
    results, phase, error, runAllTests, openaiKey, setOpenaiKey,
    liveDl, liveUl, liveSpeedPhase,
  };

  // Sidebar status'ü için en iyi ping
  const bestPing = useMemo<number | null>(() => {
    const ps = results.pings;
    if (!ps) return null;
    const reachable = ps.filter(p => p.reachable);
    if (reachable.length === 0) return null;
    return reachable.reduce((min, p) => (p.avg_ms < min ? p.avg_ms : min), Number.POSITIVE_INFINITY);
  }, [results.pings]);

  const head = TAB_HEADERS[activeTab];

  return (
    <div className="app">
      <Sidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        connected={phase === "done" || results.nics !== null}
        pingMs={bestPing}
      />

      <main className="main">
        <TopBar
          title={head.title}
          subtitle={head.subtitle}
          phase={phase}
          onRun={runAllTests}
        />

        {error && (
          <div
            className="card"
            style={{
              padding: "12px 16px",
              marginBottom: 16,
              background: "rgba(239,68,68,0.08)",
              borderColor: "rgba(239,68,68,0.3)",
              color: "#fca5a5",
              fontSize: 13,
            }}
          >
            <strong>Hata:</strong> {error}
          </div>
        )}

        {activeTab === "dashboard"   && <DashboardTab   {...tabProps} />}
        {activeTab === "speedtest"   && <SpeedTestTab   {...tabProps} />}
        {activeTab === "ping"        && <PingTab        {...tabProps} />}
        {activeTab === "bufferbloat" && <BufferbloatTab {...tabProps} />}
        {activeTab === "network"     && <NetworkTab     {...tabProps} />}
        {activeTab === "ai"          && <AiTab          {...tabProps} />}
      </main>
    </div>
  );
}
