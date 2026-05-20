use crate::network_topology::detect_default_gateway;
use serde::{Deserialize, Serialize};
use std::net::IpAddr;
use std::sync::Arc;
use std::time::{Duration, Instant};
use surge_ping::{Client, Config, IcmpPacket, PingIdentifier, PingSequence, ICMP};
use tokio::sync::Mutex;
use tokio::time::timeout;

/// Ölçüm hedefi: lokal ağ geçişi (gateway) veya WAN (internet).
#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SegmentStats {
    pub target: String,        // "gateway" | "wan"
    pub target_ip: String,
    pub idle_p50_ms: f64,
    pub idle_p95_ms: f64,
    pub loaded_p95_ms: f64,
    pub delta_ms: f64,
    pub grade: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct BufferbloatResult {
    pub idle_latency_ms: f64,
    pub loaded_latency_ms: f64,
    pub latency_delta_ms: f64,
    pub grade: String,
    pub grade_description: String,
    pub download_mbps: f64,
    pub upload_mbps: f64,
    pub samples: Vec<LatencySample>,
    /// Segment başına detay (gateway = PC-Router, wan = Router-Internet).
    /// Hangi segmentin daha yüksek delta'ya sahip olduğu suçlu tarafı gösterir.
    pub segments: Vec<SegmentStats>,
    /// Teşhis açıklaması — hangi segment problemli, ne yapılmalı.
    pub diagnosis: String,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct LatencySample {
    pub time_ms: u64,
    pub latency_ms: f64,
    pub phase: String, // "idle" | "download" | "upload"
}

// ----- Test parametreleri -----
//
// Waveform Bloat Test / DSLReports standardına yakın bir pencere ile çalışır.
// ICMP ping target Cloudflare 1.1.1.1, satürasyon hedefi de speed.cloudflare.com
// (aynı path → modem'in giden hat'ında oluşan bufferbloat'ı yakalar).

const PING_TARGET: &str = "1.1.1.1";
const PING_INTERVAL_MS: u64 = 100; // 10 ping/sn
const IDLE_DURATION_SECS: u64 = 5;
const LOAD_DURATION_SECS: u64 = 10;

// Cloudflare speed test endpoint — 95MB üstüne 403, 64MB güvenli sınır
const DL_URL: &str = "https://speed.cloudflare.com/__down?bytes=67108864";
const UL_URL: &str = "https://speed.cloudflare.com/__up";

// Paralel bağlantı sayısı — TCP single-connection cap'lenmesin diye birden fazla
const DL_PARALLEL: usize = 4;
const UL_PARALLEL: usize = 4;

#[tauri::command]
pub async fn run_bufferbloat_test() -> Result<BufferbloatResult, String> {
    crate::dlog!("[bufferbloat] BAŞLADI");
    let samples = Arc::new(Mutex::new(Vec::<LatencySample>::new()));
    let start_time = Instant::now();

    // Hedef IP'leri belirle: WAN (Cloudflare) + gateway (varsa)
    let wan_ip: IpAddr = PING_TARGET
        .parse()
        .map_err(|e: std::net::AddrParseError| e.to_string())?;
    let gateway_ip = detect_default_gateway();
    match gateway_ip {
        Some(_g) => {
            crate::dlog!("[bufferbloat] gateway tespit edildi: {}", _g);
        }
        None => {
            crate::dlog!("[bufferbloat] gateway tespit edilemedi, sadece WAN test edilecek");
        }
    }

    let config = Config::builder().kind(ICMP::V4).build();
    let icmp_client = Client::new(&config).ok();

    // ---- 1. IDLE pencere (5 sn) — iki hedefe aynı anda ping ----
    let idle_results = run_idle_phase(&icmp_client, wan_ip, gateway_ip, &samples, &start_time).await;

    // ---- 2. DOWNLOAD pencere (10 sn) ----
    let (download_mbps, dl_results) =
        run_loaded_phase(&icmp_client, wan_ip, gateway_ip, &samples, &start_time, true, idle_results.next_seq).await;

    // ---- 3. UPLOAD pencere (10 sn) ----
    let (upload_mbps, ul_results) =
        run_loaded_phase(&icmp_client, wan_ip, gateway_ip, &samples, &start_time, false, dl_results.next_seq).await;

    // ---- Segment başına hesaplama ----
    let wan_segment = compute_segment(
        "wan",
        &wan_ip.to_string(),
        &idle_results.wan_lats,
        &dl_results.wan_lats,
        &ul_results.wan_lats,
    );

    let gateway_segment = gateway_ip.map(|g| {
        compute_segment(
            "gateway",
            &g.to_string(),
            &idle_results.gw_lats,
            &dl_results.gw_lats,
            &ul_results.gw_lats,
        )
    });

    // Teşhis: hangi segment suçlu?
    let diagnosis = diagnose(&wan_segment, gateway_segment.as_ref());

    // Geriye uyumluluk için: ana metrikler WAN'dan gelir (eski UI uyar)
    let (grade, grade_description) = bloat_grade(wan_segment.delta_ms);

    let mut segments = vec![wan_segment.clone()];
    if let Some(gw) = gateway_segment {
        segments.insert(0, gw); // önce gateway, sonra wan
    }

    let all_samples = samples.lock().await.clone();

    crate::dlog!("[bufferbloat] BITTİ. delta={:.1}ms grade={}", wan_segment.delta_ms, grade);
    crate::dlog!("[bufferbloat] teşhis: {}", diagnosis);

    Ok(BufferbloatResult {
        idle_latency_ms: round2(wan_segment.idle_p50_ms),
        loaded_latency_ms: round2(wan_segment.loaded_p95_ms),
        latency_delta_ms: round2(wan_segment.delta_ms),
        grade,
        grade_description,
        download_mbps: round2(download_mbps),
        upload_mbps: round2(upload_mbps),
        samples: all_samples,
        segments,
        diagnosis,
    })
}

struct PhaseLatencies {
    wan_lats: Vec<f64>,
    gw_lats: Vec<f64>,
    next_seq: usize,
}

async fn run_idle_phase(
    client: &Option<Client>,
    wan: IpAddr,
    gw: Option<IpAddr>,
    samples: &Arc<Mutex<Vec<LatencySample>>>,
    start: &Instant,
) -> PhaseLatencies {
    let (wan_lats, gw_lats) = match gw {
        Some(g) => tokio::join!(
            measure_icmp_window(client, wan, IDLE_DURATION_SECS, "idle", samples, start, 0),
            measure_icmp_window(client, g, IDLE_DURATION_SECS, "idle_gw", samples, start, 100_000),
        ),
        None => (
            measure_icmp_window(client, wan, IDLE_DURATION_SECS, "idle", samples, start, 0).await,
            Vec::new(),
        ),
    };
    PhaseLatencies { next_seq: wan_lats.len(), wan_lats, gw_lats }
}

async fn run_loaded_phase(
    client: &Option<Client>,
    wan: IpAddr,
    gw: Option<IpAddr>,
    samples: &Arc<Mutex<Vec<LatencySample>>>,
    start: &Instant,
    is_download: bool,
    seq_offset: usize,
) -> (f64, PhaseLatencies) {
    let phase_name = if is_download { "download" } else { "upload" };
    let phase_name_gw = if is_download { "download_gw" } else { "upload_gw" };

    // Satürasyon + 2 paralel ping akışı — hepsi aynı pencerede.
    let (mbps, wan_lats, gw_lats) = match gw {
        Some(g) => {
            let (m, w, gw_l) = tokio::join!(
                async {
                    if is_download { saturate_download(LOAD_DURATION_SECS).await }
                    else { saturate_upload(LOAD_DURATION_SECS).await }
                },
                measure_icmp_window(client, wan, LOAD_DURATION_SECS, phase_name, samples, start, seq_offset),
                measure_icmp_window(client, g, LOAD_DURATION_SECS, phase_name_gw, samples, start, seq_offset + 100_000),
            );
            (m, w, gw_l)
        }
        None => {
            let (m, w) = tokio::join!(
                async {
                    if is_download { saturate_download(LOAD_DURATION_SECS).await }
                    else { saturate_upload(LOAD_DURATION_SECS).await }
                },
                measure_icmp_window(client, wan, LOAD_DURATION_SECS, phase_name, samples, start, seq_offset),
            );
            (m, w, Vec::new())
        }
    };

    let next_seq = seq_offset + wan_lats.len();
    (mbps, PhaseLatencies { wan_lats, gw_lats, next_seq })
}

fn compute_segment(
    name: &str,
    target_ip: &str,
    idle: &[f64],
    dl: &[f64],
    ul: &[f64],
) -> SegmentStats {
    let idle_p50 = percentile(idle, 50.0);
    let idle_p95 = percentile(idle, 95.0);
    let loaded_p95 = percentile(dl, 95.0).max(percentile(ul, 95.0));
    let delta = (loaded_p95 - idle_p95).max(0.0);
    let (grade, _) = bloat_grade(delta);
    SegmentStats {
        target: name.to_string(),
        target_ip: target_ip.to_string(),
        idle_p50_ms: round2(idle_p50),
        idle_p95_ms: round2(idle_p95),
        loaded_p95_ms: round2(loaded_p95),
        delta_ms: round2(delta),
        grade,
    }
}

/// Suçlu segmenti tespit et:
///   - WAN delta büyük, gateway delta küçük   → Router-WAN arası (ISP/modem)
///   - WAN delta büyük, gateway delta büyük   → PC-Router arası (Wi-Fi/LAN)
///   - WAN delta küçük, gateway delta küçük  → Sorun yok
///   - Gateway yoksa karar veremiyoruz, sadece WAN raporu
fn diagnose(wan: &SegmentStats, gateway: Option<&SegmentStats>) -> String {
    const THRESHOLD: f64 = 30.0; // 30ms üstü "belirgin bufferbloat"

    let gw = match gateway {
        Some(g) => g,
        None => {
            return format!(
                "Gateway tespit edilemedi. Sadece WAN ölçüldü: Δ{:.0}ms ({}). \
                 Segment ayırımı yapılamadı.",
                wan.delta_ms, wan.grade
            );
        }
    };

    if wan.delta_ms < THRESHOLD && gw.delta_ms < THRESHOLD {
        return format!(
            "✅ Hat sağlıklı. Gateway Δ{:.0}ms, WAN Δ{:.0}ms — her iki segment de iyi.",
            gw.delta_ms, wan.delta_ms
        );
    }

    if gw.delta_ms < THRESHOLD && wan.delta_ms >= THRESHOLD {
        return format!(
            "📡 Suçlu: Router ↔ WAN segmentı (ISP/modem). \
             Gateway Δ{:.0}ms (temiz), WAN Δ{:.0}ms (sorunlu). \
             Öneri: router'da SQM/QoS aç, ISP'ye şikayet et, modem firmware güncelle.",
            gw.delta_ms, wan.delta_ms
        );
    }

    if gw.delta_ms >= THRESHOLD && wan.delta_ms >= THRESHOLD {
        // İkisi de sorunluysa muhtemelen PC-Router arası (gateway zaten sorunluysa WAN da olur)
        return format!(
            "🖥️ Suçlu: PC ↔ Router segmentı (Wi-Fi/Ethernet). \
             Gateway Δ{:.0}ms (sorunlu), WAN Δ{:.0}ms (sorunlu). \
             Öneri: kablolu bağlan, Wi-Fi 5GHz tercih et, router'a yakın dur, NIC driver güncelle.",
            gw.delta_ms, wan.delta_ms
        );
    }

    // gw ≥ threshold ama wan < threshold — garip durum (gateway pinging işini sevmeyebilir)
    format!(
        "⚠️ Gateway ping'i değişken (Δ{:.0}ms) ama WAN temiz (Δ{:.0}ms). \
         Router ICMP'yi de-prioritize ediyor olabilir. Sonuçlar yanıltıcı olabilir.",
        gw.delta_ms, wan.delta_ms
    )
}

/// Belirli süre boyunca ICMP ping atar, gelen latency'leri toplar.
/// `samples`'a anlık olarak da yazar (UI/log için).
async fn measure_icmp_window(
    client: &Option<Client>,
    ip: IpAddr,
    duration_secs: u64,
    phase: &str,
    samples: &Arc<Mutex<Vec<LatencySample>>>,
    start: &Instant,
    seq_offset: usize,
) -> Vec<f64> {
    let mut latencies: Vec<f64> = Vec::new();
    let deadline = Instant::now() + Duration::from_secs(duration_secs);
    let payload = [0u8; 32];
    let mut seq = seq_offset;

    while Instant::now() < deadline {
        let t0 = Instant::now();
        let latency = match client {
            Some(c) => {
                let mut pinger = c.pinger(ip, PingIdentifier(rand_id())).await;
                pinger.timeout(Duration::from_secs(2));
                match timeout(
                    Duration::from_secs(2),
                    pinger.ping(PingSequence((seq % 65535) as u16), &payload),
                )
                .await
                {
                    Ok(Ok((IcmpPacket::V4(_), _))) | Ok(Ok((IcmpPacket::V6(_), _))) => {
                        Some(t0.elapsed().as_secs_f64() * 1000.0)
                    }
                    _ => None,
                }
            }
            None => {
                // ICMP izni yok (admin değil) — TCP fallback
                tcp_rtt(ip).await
            }
        };

        if let Some(ms) = latency {
            latencies.push(ms);
            samples.lock().await.push(LatencySample {
                time_ms: start.elapsed().as_millis() as u64,
                latency_ms: round2(ms),
                phase: phase.to_string(),
            });
        }

        seq += 1;
        tokio::time::sleep(Duration::from_millis(PING_INTERVAL_MS)).await;
    }

    latencies
}

/// ICMP yoksa TCP 443 handshake RTT'si (yaklaşık).
async fn tcp_rtt(ip: IpAddr) -> Option<f64> {
    use tokio::net::TcpStream;
    let addr = format!("{}:443", ip);
    let t0 = Instant::now();
    match timeout(Duration::from_secs(2), TcpStream::connect(&addr)).await {
        Ok(Ok(_)) => Some(t0.elapsed().as_secs_f64() * 1000.0),
        _ => None,
    }
}

/// Belirli süre boyunca Cloudflare'den paralel indirme yapar.
/// Sample sayısı yerine SÜREYİ baz alır → hızlı hatlarda da pencere dolu kalır.
async fn saturate_download(duration_secs: u64) -> f64 {
    let client = match reqwest::Client::builder()
        .timeout(Duration::from_secs(duration_secs + 5))
        .build()
    {
        Ok(c) => c,
        Err(_) => return 0.0,
    };

    let total_bytes = Arc::new(std::sync::atomic::AtomicU64::new(0));
    let deadline = Instant::now() + Duration::from_secs(duration_secs);
    let start = Instant::now();

    let mut handles = Vec::new();
    for _ in 0..DL_PARALLEL {
        let c = client.clone();
        let counter = total_bytes.clone();
        handles.push(tokio::spawn(async move {
            // Pencere bitene kadar tekrar tekrar bağlan
            while Instant::now() < deadline {
                match c.get(DL_URL).send().await {
                    Ok(mut resp) => {
                        while let Ok(Some(chunk)) = resp.chunk().await {
                            counter
                                .fetch_add(chunk.len() as u64, std::sync::atomic::Ordering::Relaxed);
                            if Instant::now() >= deadline {
                                break;
                            }
                        }
                    }
                    Err(_) => {
                        tokio::time::sleep(Duration::from_millis(100)).await;
                    }
                }
            }
        }));
    }

    for h in handles {
        let _ = h.await;
    }

    let elapsed = start.elapsed().as_secs_f64();
    let bytes = total_bytes.load(std::sync::atomic::Ordering::Relaxed);
    if elapsed > 0.0 {
        (bytes as f64 * 8.0) / (elapsed * 1_000_000.0) // Mbps
    } else {
        0.0
    }
}

/// Belirli süre boyunca Cloudflare'e paralel upload yapar.
async fn saturate_upload(duration_secs: u64) -> f64 {
    let client = match reqwest::Client::builder()
        .timeout(Duration::from_secs(duration_secs + 5))
        .build()
    {
        Ok(c) => c,
        Err(_) => return 0.0,
    };

    // 4 MB chunk, her bağlantı pencere bitene kadar üst üste yollar
    let chunk = Arc::new(vec![0u8; 4_000_000]);
    let total_bytes = Arc::new(std::sync::atomic::AtomicU64::new(0));
    let deadline = Instant::now() + Duration::from_secs(duration_secs);
    let start = Instant::now();

    let mut handles = Vec::new();
    for _ in 0..UL_PARALLEL {
        let c = client.clone();
        let chunk = chunk.clone();
        let counter = total_bytes.clone();
        handles.push(tokio::spawn(async move {
            while Instant::now() < deadline {
                let body = (*chunk).clone();
                let len = body.len() as u64;
                match c.post(UL_URL).body(body).send().await {
                    Ok(_) => {
                        counter.fetch_add(len, std::sync::atomic::Ordering::Relaxed);
                    }
                    Err(_) => {
                        tokio::time::sleep(Duration::from_millis(100)).await;
                    }
                }
            }
        }));
    }

    for h in handles {
        let _ = h.await;
    }

    let elapsed = start.elapsed().as_secs_f64();
    let bytes = total_bytes.load(std::sync::atomic::Ordering::Relaxed);
    if elapsed > 0.0 {
        (bytes as f64 * 8.0) / (elapsed * 1_000_000.0) // Mbps
    } else {
        0.0
    }
}

/// Sıralı bir vektörden percentile değeri al (linear interpolation).
fn percentile(values: &[f64], pct: f64) -> f64 {
    if values.is_empty() {
        return 0.0;
    }
    let mut sorted: Vec<f64> = values.to_vec();
    sorted.sort_by(|a, b| a.partial_cmp(b).unwrap_or(std::cmp::Ordering::Equal));
    let rank = (pct / 100.0) * ((sorted.len() - 1) as f64);
    let lo = rank.floor() as usize;
    let hi = rank.ceil() as usize;
    if lo == hi {
        sorted[lo]
    } else {
        let frac = rank - lo as f64;
        sorted[lo] * (1.0 - frac) + sorted[hi] * frac
    }
}

fn bloat_grade(delta_ms: f64) -> (String, String) {
    // DSLReports skalası — p95 delta için ayarlı
    match delta_ms as u64 {
        0..=5 => (
            "A+".to_string(),
            "Mükemmel — Bufferbloat yok, hat profesyonel oyun için ideal".to_string(),
        ),
        6..=30 => (
            "A".to_string(),
            "Çok İyi — Minimal gecikme artışı, rekabetçi oyun için uygun".to_string(),
        ),
        31..=60 => (
            "B".to_string(),
            "İyi — Hafif bufferbloat, çoğu oyunda fark edilmez".to_string(),
        ),
        61..=150 => (
            "C".to_string(),
            "Orta — Belirgin bufferbloat, FPS/MOBA'da hissedilir".to_string(),
        ),
        151..=300 => (
            "D".to_string(),
            "Kötü — Ciddi bufferbloat, lag spike'ları yaşarsın".to_string(),
        ),
        _ => (
            "F".to_string(),
            "Çok Kötü — Hat aşırı dolu, oynanamaz seviye, SQM şart".to_string(),
        ),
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
