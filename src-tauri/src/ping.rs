use serde::{Deserialize, Serialize};
use std::net::IpAddr;
use std::time::{Duration, Instant};
use surge_ping::{Client, Config, IcmpPacket, PingIdentifier, PingSequence, ICMP};
use tokio::time::timeout;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct ServerPingResult {
    pub game: String,
    pub region: String,
    pub host: String,
    pub ip: String,
    pub avg_ms: f64,
    pub min_ms: f64,
    pub max_ms: f64,
    pub jitter_ms: f64,
    pub packet_loss: f64,
    pub grade: String,
    pub reachable: bool,
}

#[derive(Debug, Clone)]
struct GameServer {
    game: &'static str,
    region: &'static str,
    host: &'static str,
}

// Bilinen CS2 (Valve SDR) sunucuları — güncel relay IP'leri
const GAME_SERVERS: &[GameServer] = &[
    // CS2 - Valve SDR relay IP'leri
    GameServer { game: "CS2", region: "Viyana",     host: "146.66.155.66"  },
    GameServer { game: "CS2", region: "Frankfurt",  host: "155.133.226.86" },
    GameServer { game: "CS2", region: "Varşova",    host: "155.133.230.102"},
    GameServer { game: "CS2", region: "Madrid",     host: "155.133.246.34" },
    GameServer { game: "CS2", region: "Amsterdam",  host: "155.133.248.41" },
    GameServer { game: "CS2", region: "Stockholm",  host: "155.133.252.38" },
    GameServer { game: "CS2", region: "Londra",     host: "162.254.196.66" },
    GameServer { game: "CS2", region: "Paris",      host: "185.25.182.51"  },
    // Genel referans noktaları (ping sağlığı için)
    GameServer { game: "Referans", region: "Cloudflare", host: "1.1.1.1" },
    GameServer { game: "Referans", region: "Google",     host: "8.8.8.8" },
];

#[tauri::command]
pub async fn ping_game_servers() -> Result<Vec<ServerPingResult>, String> {
    let mut results = Vec::new();

    for server in GAME_SERVERS {
        let result = ping_server(server).await;
        results.push(result);
    }

    Ok(results)
}

async fn ping_server(server: &GameServer) -> ServerPingResult {
    // Host'u IP'ye çöz
    let ip_str = match resolve_host(server.host).await {
        Some(ip) => ip,
        None => {
            return ServerPingResult {
                game: server.game.to_string(),
                region: server.region.to_string(),
                host: server.host.to_string(),
                ip: "Çözümlenemedi".to_string(),
                avg_ms: 0.0,
                min_ms: 0.0,
                max_ms: 0.0,
                jitter_ms: 0.0,
                packet_loss: 100.0,
                grade: "F".to_string(),
                reachable: false,
            };
        }
    };

    let ip: IpAddr = match ip_str.parse() {
        Ok(ip) => ip,
        Err(_) => {
            return ServerPingResult {
                game: server.game.to_string(),
                region: server.region.to_string(),
                host: server.host.to_string(),
                ip: ip_str,
                avg_ms: 0.0,
                min_ms: 0.0,
                max_ms: 0.0,
                jitter_ms: 0.0,
                packet_loss: 100.0,
                grade: "F".to_string(),
                reachable: false,
            };
        }
    };

    // 10 ping + 1 warm-up = 11 toplam. Warm-up atılır (ARP/route cache için).
    const PING_COUNT: usize = 10;
    const WARMUP_COUNT: usize = 1;
    const TOTAL_PINGS: usize = PING_COUNT + WARMUP_COUNT;
    let mut latencies: Vec<f64> = Vec::new();
    let mut lost = 0usize;

    let config = Config::builder()
        .kind(match ip {
            IpAddr::V4(_) => ICMP::V4,
            IpAddr::V6(_) => ICMP::V6,
        })
        .build();

    let client = match Client::new(&config) {
        Ok(c) => c,
        Err(_) => {
            // ICMP izin yoksa TCP fallback ile basit ölçüm yap
            return tcp_fallback_ping(server, &ip_str).await;
        }
    };

    let payload = [0u8; 32];

    for seq in 0..TOTAL_PINGS {
        let is_warmup = seq < WARMUP_COUNT;
        let mut pinger = client
            .pinger(ip, PingIdentifier(rand_id()))
            .await;
        pinger.timeout(Duration::from_secs(3));

        let start = Instant::now();
        let result = timeout(
            Duration::from_secs(3),
            pinger.ping(PingSequence(seq as u16), &payload),
        )
        .await;

        // Warm-up ping'leri istatistige dahil etme — sadece ARP/route
        // cache'i sıcaklandırmak için atılıyor.
        if !is_warmup {
            match result {
                Ok(Ok((IcmpPacket::V4(_), _))) | Ok(Ok((IcmpPacket::V6(_), _))) => {
                    latencies.push(start.elapsed().as_secs_f64() * 1000.0);
                }
                _ => {
                    lost += 1;
                }
            }
        }

        tokio::time::sleep(Duration::from_millis(200)).await;
    }

    compute_result(server, &ip_str, latencies, lost, PING_COUNT)
}

async fn tcp_fallback_ping(server: &GameServer, ip: &str) -> ServerPingResult {
    // ICMP engelliyse TCP 80/443 ile basit RTT ölç
    use tokio::net::TcpStream;

    // ICMP'ye paralel — 8 sample + 1 warm-up
    const COUNT: usize = 8;
    const WARMUP_COUNT: usize = 1;
    const TOTAL: usize = COUNT + WARMUP_COUNT;
    let mut latencies = Vec::new();
    let mut lost = 0;

    for i in 0..TOTAL {
        let is_warmup = i < WARMUP_COUNT;
        let addr = format!("{}:443", ip);
        let start = Instant::now();
        let outcome: Option<f64> = match timeout(Duration::from_secs(3), TcpStream::connect(&addr)).await {
            Ok(Ok(_)) => Some(start.elapsed().as_secs_f64() * 1000.0),
            _ => {
                // 80 dene
                let addr80 = format!("{}:80", ip);
                let start2 = Instant::now();
                match timeout(Duration::from_secs(3), TcpStream::connect(&addr80)).await {
                    Ok(Ok(_)) => Some(start2.elapsed().as_secs_f64() * 1000.0),
                    _ => None,
                }
            }
        };

        if !is_warmup {
            match outcome {
                Some(ms) => latencies.push(ms),
                None => lost += 1,
            }
        }
        tokio::time::sleep(Duration::from_millis(200)).await;
    }

    compute_result(server, ip, latencies, lost, COUNT)
}

fn compute_result(
    server: &GameServer,
    ip: &str,
    latencies: Vec<f64>,
    lost: usize,
    total: usize,
) -> ServerPingResult {
    if latencies.is_empty() {
        return ServerPingResult {
            game: server.game.to_string(),
            region: server.region.to_string(),
            host: server.host.to_string(),
            ip: ip.to_string(),
            avg_ms: 0.0,
            min_ms: 0.0,
            max_ms: 0.0,
            jitter_ms: 0.0,
            packet_loss: 100.0,
            grade: "F".to_string(),
            reachable: false,
        };
    }

    let avg = latencies.iter().sum::<f64>() / latencies.len() as f64;
    let min = latencies.iter().cloned().fold(f64::MAX, f64::min);
    let max = latencies.iter().cloned().fold(f64::MIN, f64::max);

    // Jitter = standard deviation (σ) — RFC 3550 EWMA'dan daha kararlı ve
    // tek bir spike'ın ortalamayı bozmasına karşı sağlam.
    //   σ = sqrt( sum( (xi - mean)² ) / N )
    // mean absolute pairwise difference'den (eski formul) daha standart
    // ve oyun/network arşivlerinde kabul gören tanım.
    let jitter = if latencies.len() > 1 {
        let variance: f64 = latencies
            .iter()
            .map(|x| (x - avg).powi(2))
            .sum::<f64>()
            / latencies.len() as f64;
        variance.sqrt()
    } else {
        0.0
    };

    let packet_loss = (lost as f64 / total as f64) * 100.0;
    let grade = ping_grade(avg, jitter, packet_loss);

    ServerPingResult {
        game: server.game.to_string(),
        region: server.region.to_string(),
        host: server.host.to_string(),
        ip: ip.to_string(),
        avg_ms: round2(avg),
        min_ms: round2(min),
        max_ms: round2(max),
        jitter_ms: round2(jitter),
        packet_loss: round2(packet_loss),
        grade,
        reachable: true,
    }
}

fn ping_grade(avg_ms: f64, jitter_ms: f64, loss_pct: f64) -> String {
    if loss_pct > 5.0 {
        return "F".to_string();
    }
    if avg_ms < 20.0 && jitter_ms < 3.0 {
        "S".to_string()
    } else if avg_ms < 40.0 && jitter_ms < 5.0 {
        "A".to_string()
    } else if avg_ms < 60.0 && jitter_ms < 10.0 {
        "B".to_string()
    } else if avg_ms < 100.0 && jitter_ms < 20.0 {
        "C".to_string()
    } else if avg_ms < 150.0 {
        "D".to_string()
    } else {
        "F".to_string()
    }
}

async fn resolve_host(host: &str) -> Option<String> {
    // Zaten IP ise direkt dön
    if host.parse::<IpAddr>().is_ok() {
        return Some(host.to_string());
    }

    // DNS çözümleme
    use dns_lookup::lookup_host;
    match tokio::task::spawn_blocking({
        let host = host.to_string();
        move || lookup_host(&host)
    })
    .await
    {
        Ok(Ok(ips)) => ips.first().map(|ip| ip.to_string()),
        _ => None,
    }
}

fn rand_id() -> u16 {
    use std::time::{SystemTime, UNIX_EPOCH};
    (SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .subsec_nanos()
        % 65535) as u16
}

fn round2(v: f64) -> f64 {
    (v * 100.0).round() / 100.0
}
