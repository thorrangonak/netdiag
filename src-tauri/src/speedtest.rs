use serde::{Deserialize, Serialize};
use std::net::IpAddr;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};
use surge_ping::{Client, Config, IcmpPacket, PingIdentifier, PingSequence, ICMP};
use tauri::{AppHandle, Emitter};
use tokio::time::timeout;

/// Frontend'e gönderilen anlık hız güncellemesi.
#[derive(Debug, Serialize, Clone)]
pub struct SpeedProgress {
    pub phase: String, // "download" | "upload" | "ping"
    pub mbps: f64,
    pub elapsed_ms: u64,
}

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct SpeedTestResult {
    pub download_mbps: f64,
    pub upload_mbps: f64,
    pub ping_ms: f64,
    pub jitter_ms: f64,
    pub server: String,
    pub download_peak_mbps: f64,
    pub upload_peak_mbps: f64,
}

// ----- Test parametreleri -----
//
// Cloudflare speed.cloudflare.com — edge CDN, her bölgede yakın PoP var.
// fast.com (Netflix) ve nperf gibi servisler resmi public API vermiyor;
// Cloudflare endpoint'i documented değil ama yıllardır stabil ve kendi
// speed.cloudflare.com sitesi de bunu kullanıyor.

const DL_URL_TPL: &str = "https://speed.cloudflare.com/__down?bytes=";
const UL_URL: &str = "https://speed.cloudflare.com/__up";
const META_URL: &str = "https://speed.cloudflare.com/meta";
const PING_TARGET: &str = "1.1.1.1";

// Multi-connection sayıları — tek TCP cap'i aşıp gerçek hat hızını yakalamak için
const DL_PARALLEL: usize = 8;
// Upload küçük chunk'lar (256KB) ile gider — büyük chunk'larda counter
// POST bitene kadar 0 kalıp sonra sıçrıyor, bar dalgalanıyordu. Küçük chunk
// + fazla paralel = düzgün akış.
const UL_PARALLEL: usize = 8;

// Süre pencereleri
const WARMUP_SECS: u64 = 2;
const DL_DURATION_SECS: u64 = 12; // 2sn warm-up + 10sn ölçüm
const UL_DURATION_SECS: u64 = 12;
const PING_COUNT: usize = 15;

// Cloudflare'in /__down endpoint'i ~95MB cap'li (üstüne 403 atıyor).
// 64MB güvenli sınır; worker connection bitince yenisini açar, akış sürer.
const DL_BYTES_PER_CONN: u64 = 67_108_864;

#[tauri::command]
pub async fn run_speed_test(app: AppHandle) -> Result<SpeedTestResult, String> {
    crate::dlog!("[speedtest] BAŞLADI");

    // ---- 1. Sunucu meta (hangi Cloudflare PoP'a bağlandık?) ----
    let server = fetch_server_location().await;
    crate::dlog!("[speedtest] sunucu: {}", server);

    // ---- 2. Ping & jitter (Cloudflare DNS) ----
    let (ping_ms, jitter_ms) = measure_ping_jitter().await;
    crate::dlog!("[speedtest] ping: {:.1}ms / jitter: {:.1}ms", ping_ms, jitter_ms);

    // ---- 3. Download testi ----
    crate::dlog!("[speedtest] download başlıyor...");
    let (download_mbps, download_peak_mbps) = run_download_test(&app).await;
    crate::dlog!("[speedtest] download bitti: {:.1} Mbps (peak {:.1})", download_mbps, download_peak_mbps);

    // ---- 4. Upload testi ----
    crate::dlog!("[speedtest] upload başlıyor...");
    let (upload_mbps, upload_peak_mbps) = run_upload_test(&app).await;
    crate::dlog!("[speedtest] upload bitti: {:.1} Mbps (peak {:.1})", upload_mbps, upload_peak_mbps);

    Ok(SpeedTestResult {
        download_mbps: round2(download_mbps),
        upload_mbps: round2(upload_mbps),
        ping_ms: round2(ping_ms),
        jitter_ms: round2(jitter_ms),
        server,
        download_peak_mbps: round2(download_peak_mbps),
        upload_peak_mbps: round2(upload_peak_mbps),
    })
}

/// Cloudflare'in /meta endpoint'i bağlandığımız edge PoP'u söyler.
async fn fetch_server_location() -> String {
    let client = match reqwest::Client::builder().timeout(Duration::from_secs(5)).build() {
        Ok(c) => c,
        Err(_) => return "Cloudflare".to_string(),
    };

    let resp = match client.get(META_URL).send().await {
        Ok(r) => r,
        Err(_) => return "Cloudflare".to_string(),
    };

    let json: serde_json::Value = match resp.json().await {
        Ok(v) => v,
        Err(_) => return "Cloudflare".to_string(),
    };

    // {"city":"Istanbul","country":"TR","colo":"IST",...}
    let city = json.get("city").and_then(|v| v.as_str()).unwrap_or("");
    let colo = json.get("colo").and_then(|v| v.as_str()).unwrap_or("");
    if !city.is_empty() && !colo.is_empty() {
        format!("Cloudflare {} ({})", city, colo)
    } else if !colo.is_empty() {
        format!("Cloudflare {}", colo)
    } else {
        "Cloudflare".to_string()
    }
}

/// ICMP ping ile latency + jitter (σ). speedtest.net mantığı.
async fn measure_ping_jitter() -> (f64, f64) {
    let ip: IpAddr = match PING_TARGET.parse() {
        Ok(i) => i,
        Err(_) => return (0.0, 0.0),
    };
    let config = Config::builder().kind(ICMP::V4).build();
    let client = match Client::new(&config) {
        Ok(c) => c,
        Err(_) => return tcp_ping_fallback(ip).await,
    };

    let mut latencies: Vec<f64> = Vec::new();
    let payload = [0u8; 32];

    // Warm-up + 1 (ARP cache)
    for seq in 0..(PING_COUNT + 1) {
        let is_warmup = seq == 0;
        let mut pinger = client.pinger(ip, PingIdentifier(rand_id())).await;
        pinger.timeout(Duration::from_secs(2));

        let t0 = Instant::now();
        let res = timeout(
            Duration::from_secs(2),
            pinger.ping(PingSequence((seq % 65535) as u16), &payload),
        )
        .await;

        if !is_warmup {
            if let Ok(Ok((IcmpPacket::V4(_), _))) | Ok(Ok((IcmpPacket::V6(_), _))) = res {
                latencies.push(t0.elapsed().as_secs_f64() * 1000.0);
            }
        }

        tokio::time::sleep(Duration::from_millis(100)).await;
    }

    if latencies.is_empty() {
        return (0.0, 0.0);
    }

    let avg = latencies.iter().sum::<f64>() / latencies.len() as f64;
    let jitter = if latencies.len() > 1 {
        let var = latencies.iter().map(|x| (x - avg).powi(2)).sum::<f64>() / latencies.len() as f64;
        var.sqrt()
    } else {
        0.0
    };

    (avg, jitter)
}

async fn tcp_ping_fallback(ip: IpAddr) -> (f64, f64) {
    use tokio::net::TcpStream;
    let mut lats = Vec::new();
    for _ in 0..PING_COUNT {
        let t0 = Instant::now();
        let addr = format!("{}:443", ip);
        if let Ok(Ok(_)) = timeout(Duration::from_secs(2), TcpStream::connect(&addr)).await {
            lats.push(t0.elapsed().as_secs_f64() * 1000.0);
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
    if lats.is_empty() {
        return (0.0, 0.0);
    }
    let avg = lats.iter().sum::<f64>() / lats.len() as f64;
    let var = lats.iter().map(|x| (x - avg).powi(2)).sum::<f64>() / lats.len() as f64;
    (avg, var.sqrt())
}

/// Download — 8 paralel connection, warm-up sonrası ölçüm.
/// Sliding window peak (en yüksek 1sn'lik throughput) da hesaplanır.
async fn run_download_test(app: &AppHandle) -> (f64, f64) {
    let client = match reqwest::Client::builder()
        .timeout(Duration::from_secs(DL_DURATION_SECS + 10))
        .build()
    {
        Ok(c) => c,
        Err(_) => return (0.0, 0.0),
    };

    // Atomic counter — sample'lar zamanla sliding window peak için
    let total_bytes = Arc::new(AtomicU64::new(0));
    let test_start = Instant::now();
    let warmup_deadline = test_start + Duration::from_secs(WARMUP_SECS);
    let deadline = test_start + Duration::from_secs(DL_DURATION_SECS);

    // Worker'ları başlat
    let mut handles = Vec::new();
    for _ in 0..DL_PARALLEL {
        let c = client.clone();
        let counter = total_bytes.clone();
        let url = format!("{}{}", DL_URL_TPL, DL_BYTES_PER_CONN);
        handles.push(tokio::spawn(async move {
            while Instant::now() < deadline {
                match c.get(&url).send().await {
                    Ok(mut resp) => {
                        while let Ok(Some(chunk)) = resp.chunk().await {
                            counter.fetch_add(chunk.len() as u64, Ordering::Relaxed);
                            if Instant::now() >= deadline {
                                break;
                            }
                        }
                    }
                    Err(_) => tokio::time::sleep(Duration::from_millis(100)).await,
                }
            }
        }));
    }

    // Sampler task — 200ms aralıklarla snapshot al + frontend'e emit et
    let samples_counter = total_bytes.clone();
    let app_for_sampler = app.clone();
    let sampler = tokio::spawn(async move {
        let mut samples: Vec<(Instant, u64)> = Vec::new();
        samples.push((Instant::now(), 0));
        while Instant::now() < deadline {
            tokio::time::sleep(Duration::from_millis(200)).await;
            let now = Instant::now();
            let cur = samples_counter.load(Ordering::Relaxed);
            samples.push((now, cur));

            // ~1sn'lik pencere (5 sample geriye bak) — smooth okuma, ani
            // sıçramalar yumuşar, bar dalga gibi değil akıcı hareket eder.
            let window_start_idx = samples.len().saturating_sub(6);
            let (t0, b0) = samples[window_start_idx];
            let dt = now.duration_since(t0).as_secs_f64();
            if dt > 0.0 {
                let db = cur.saturating_sub(b0);
                let mbps = (db as f64 * 8.0) / (dt * 1_000_000.0);
                let payload = SpeedProgress {
                    phase: "download".to_string(),
                    mbps: round2(mbps),
                    elapsed_ms: now.duration_since(test_start).as_millis() as u64,
                };
                match app_for_sampler.emit("speedtest:progress", &payload) {
                    Ok(_) => {}
                    Err(_e) => {
                        crate::dlog!("[speedtest] DL emit HATA: {:?}", _e);
                    }
                }
                if payload.elapsed_ms % 1000 < 250 {
                    crate::dlog!("[speedtest] DL @{}ms = {:.1} Mbps", payload.elapsed_ms, payload.mbps);
                }
            }
        }
        samples
    });

    for h in handles {
        let _ = h.await;
    }
    let samples = sampler.await.unwrap_or_default();

    // Warm-up sonrası ortalama
    let warmup_bytes = samples
        .iter()
        .rev()
        .find(|(t, _)| *t <= warmup_deadline)
        .map(|(_, b)| *b)
        .unwrap_or(0);

    let final_bytes = total_bytes.load(Ordering::Relaxed);
    let measure_bytes = final_bytes.saturating_sub(warmup_bytes);
    let measure_secs = (DL_DURATION_SECS - WARMUP_SECS) as f64;

    let avg_mbps = if measure_secs > 0.0 {
        (measure_bytes as f64 * 8.0) / (measure_secs * 1_000_000.0)
    } else {
        0.0
    };

    // Sliding window peak — 1sn pencere içinde en yüksek throughput
    let peak_mbps = sliding_peak_mbps(&samples, Duration::from_secs(1));

    (avg_mbps, peak_mbps)
}

/// Upload — 4 paralel POST, chunk'lı stream.
async fn run_upload_test(app: &AppHandle) -> (f64, f64) {
    let client = match reqwest::Client::builder()
        .timeout(Duration::from_secs(UL_DURATION_SECS + 10))
        .build()
    {
        Ok(c) => c,
        Err(_) => return (0.0, 0.0),
    };

    // 256KB chunk — her POST kısa sürer, counter düzenli artar,
    // sampler bar'ı oynamadan smooth okur.
    let chunk: Arc<Vec<u8>> = Arc::new(vec![0u8; 262_144]);
    let total_bytes = Arc::new(AtomicU64::new(0));
    let test_start = Instant::now();
    let warmup_deadline = test_start + Duration::from_secs(WARMUP_SECS);
    let deadline = test_start + Duration::from_secs(UL_DURATION_SECS);

    let mut handles = Vec::new();
    for _ in 0..UL_PARALLEL {
        let c = client.clone();
        let counter = total_bytes.clone();
        let chunk = chunk.clone();
        handles.push(tokio::spawn(async move {
            while Instant::now() < deadline {
                let body = (*chunk).clone();
                let len = body.len() as u64;
                match c.post(UL_URL).body(body).send().await {
                    Ok(_) => {
                        counter.fetch_add(len, Ordering::Relaxed);
                    }
                    Err(_) => tokio::time::sleep(Duration::from_millis(100)).await,
                }
            }
        }));
    }

    let samples_counter = total_bytes.clone();
    let app_for_sampler = app.clone();
    let sampler = tokio::spawn(async move {
        let mut samples: Vec<(Instant, u64)> = Vec::new();
        samples.push((Instant::now(), 0));
        while Instant::now() < deadline {
            tokio::time::sleep(Duration::from_millis(200)).await;
            let now = Instant::now();
            let cur = samples_counter.load(Ordering::Relaxed);
            samples.push((now, cur));

            // ~1sn pencere smooth okuma
            let window_start_idx = samples.len().saturating_sub(6);
            let (t0, b0) = samples[window_start_idx];
            let dt = now.duration_since(t0).as_secs_f64();
            if dt > 0.0 {
                let db = cur.saturating_sub(b0);
                let mbps = (db as f64 * 8.0) / (dt * 1_000_000.0);
                let _ = app_for_sampler.emit(
                    "speedtest:progress",
                    SpeedProgress {
                        phase: "upload".to_string(),
                        mbps: round2(mbps),
                        elapsed_ms: now.duration_since(test_start).as_millis() as u64,
                    },
                );
            }
        }
        samples
    });

    for h in handles {
        let _ = h.await;
    }
    let samples = sampler.await.unwrap_or_default();

    let warmup_bytes = samples
        .iter()
        .rev()
        .find(|(t, _)| *t <= warmup_deadline)
        .map(|(_, b)| *b)
        .unwrap_or(0);

    let final_bytes = total_bytes.load(Ordering::Relaxed);
    let measure_bytes = final_bytes.saturating_sub(warmup_bytes);
    let measure_secs = (UL_DURATION_SECS - WARMUP_SECS) as f64;

    let avg_mbps = if measure_secs > 0.0 {
        (measure_bytes as f64 * 8.0) / (measure_secs * 1_000_000.0)
    } else {
        0.0
    };

    let peak_mbps = sliding_peak_mbps(&samples, Duration::from_secs(1));

    (avg_mbps, peak_mbps)
}

/// Sliding window içinde en yüksek throughput'u (Mbps) bul.
fn sliding_peak_mbps(samples: &[(Instant, u64)], window: Duration) -> f64 {
    if samples.len() < 2 {
        return 0.0;
    }
    let mut peak = 0.0f64;
    for i in 0..samples.len() {
        let (t_end, b_end) = samples[i];
        // Window'un başlangıcına en yakın sample'ı ara
        let t_start_target = t_end.checked_sub(window);
        if t_start_target.is_none() {
            continue;
        }
        let target = t_start_target.unwrap();
        // En küçük t >= target olan sample (lineer tara, sample küçük)
        let mut start_idx = i;
        for j in (0..=i).rev() {
            if samples[j].0 <= target {
                start_idx = j;
                break;
            }
            start_idx = j;
        }
        let (t_start, b_start) = samples[start_idx];
        let dt = t_end.duration_since(t_start).as_secs_f64();
        if dt < 0.3 {
            continue;
        }
        let db = b_end.saturating_sub(b_start);
        let mbps = (db as f64 * 8.0) / (dt * 1_000_000.0);
        if mbps > peak {
            peak = mbps;
        }
    }
    peak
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
