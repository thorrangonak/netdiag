use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
pub struct DiagnosticInput {
    pub nic: serde_json::Value,
    pub wifi: serde_json::Value,
    pub ping_results: serde_json::Value,
    pub bufferbloat: serde_json::Value,
    pub openai_key: Option<String>,
}

#[derive(Debug, Serialize, Deserialize)]
pub struct AiAnalysis {
    pub summary: String,
    pub issues: Vec<String>,
    pub suggestions: Vec<String>,
    pub gaming_score: GamingScore,
    pub source: String, // "openai" | "ollama" | "local"
}

#[derive(Debug, Serialize, Deserialize)]
pub struct GamingScore {
    pub latency: u32,
    pub jitter: u32,
    pub bufferbloat: u32,
    pub wifi_quality: u32,
    pub packet_loss: u32,
    pub total: u32,
    pub grade: String,
}

#[tauri::command]
pub async fn analyze_results(input: DiagnosticInput) -> Result<AiAnalysis, String> {
    // Gaming skorunu deterministik hesapla (LLM'e bırakma)
    let gaming_score = compute_gaming_score(&input);

    // LLM analizi dene
    let (summary, issues, suggestions, source) = if let Some(key) = &input.openai_key {
        if !key.is_empty() {
            match openai_analyze(&input, &gaming_score, key).await {
                Ok(result) => result,
                Err(_) => local_analyze(&input, &gaming_score),
            }
        } else {
            // Ollama dene
            match ollama_analyze(&input, &gaming_score).await {
                Ok(result) => result,
                Err(_) => local_analyze(&input, &gaming_score),
            }
        }
    } else {
        match ollama_analyze(&input, &gaming_score).await {
            Ok(result) => result,
            Err(_) => local_analyze(&input, &gaming_score),
        }
    };

    Ok(AiAnalysis {
        summary,
        issues,
        suggestions,
        gaming_score,
        source,
    })
}

fn compute_gaming_score(input: &DiagnosticInput) -> GamingScore {
    // Ping skoru — en iyi CS2/Valorant ping'ini baz al
    let best_ping = extract_best_ping(&input.ping_results);
    let latency_score = match best_ping as u64 {
        0..=20 => 100,
        21..=40 => 90,
        41..=60 => 75,
        61..=80 => 60,
        81..=120 => 40,
        _ => 20,
    };

    // Jitter skoru
    let avg_jitter = extract_avg_jitter(&input.ping_results);
    let jitter_score = match avg_jitter as u64 {
        0..=2 => 100,
        3..=5 => 85,
        6..=10 => 70,
        11..=20 => 50,
        _ => 25,
    };

    // Bufferbloat skoru
    let bloat_grade = input.bufferbloat
        .get("grade")
        .and_then(|v| v.as_str())
        .unwrap_or("F");
    let bufferbloat_score = match bloat_grade {
        "A+" => 100,
        "A" => 90,
        "B" => 70,
        "C" => 50,
        "D" => 30,
        _ => 10,
    };

    // Wi-Fi skoru
    let wifi_signal = input.wifi
        .get("signal_percent")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);
    let wifi_connected = input.wifi
        .get("connected")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let wifi_score = if !wifi_connected {
        100 // Ethernet → tam puan
    } else {
        match wifi_signal {
            80..=100 => 95,
            60..=79 => 80,
            40..=59 => 60,
            20..=39 => 35,
            _ => 15,
        }
    };

    // Packet loss skoru
    let avg_loss = extract_avg_loss(&input.ping_results);
    let loss_score = match (avg_loss * 10.0) as u64 {
        0 => 100,
        1..=2 => 90,
        3..=10 => 70,
        11..=30 => 40,
        _ => 10,
    };

    // Ağırlıklı toplam (oyun için ping > jitter > bufferbloat > loss > wifi)
    let total = (latency_score * 30
        + jitter_score * 25
        + bufferbloat_score * 20
        + loss_score * 15
        + wifi_score * 10)
        / 100;

    let grade = score_to_grade(total);

    GamingScore {
        latency: latency_score,
        jitter: jitter_score,
        bufferbloat: bufferbloat_score,
        wifi_quality: wifi_score,
        packet_loss: loss_score,
        total,
        grade,
    }
}

async fn openai_analyze(
    input: &DiagnosticInput,
    score: &GamingScore,
    api_key: &str,
) -> Result<(String, Vec<String>, Vec<String>, String), String> {
    let client = reqwest::Client::new();
    let prompt = build_prompt(input, score);

    let body = serde_json::json!({
        "model": "gpt-4o-mini",
        "messages": [
            {
                "role": "system",
                "content": "Sen uzman bir network mühendisisin. Kullanıcıya Türkçe, kısa ve anlaşılır network analizi yapıyorsun. Teknik ama sade konuş."
            },
            {
                "role": "user",
                "content": prompt
            }
        ],
        "max_tokens": 600,
        "temperature": 0.3
    });

    let resp = client
        .post("https://api.openai.com/v1/chat/completions")
        .header("Authorization", format!("Bearer {}", api_key))
        .header("Content-Type", "application/json")
        .json(&body)
        .send()
        .await
        .map_err(|e| e.to_string())?;

    let json: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
    let content = json["choices"][0]["message"]["content"]
        .as_str()
        .unwrap_or("")
        .to_string();

    parse_llm_response(&content, "openai")
}

async fn ollama_analyze(
    input: &DiagnosticInput,
    score: &GamingScore,
) -> Result<(String, Vec<String>, Vec<String>, String), String> {
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| e.to_string())?;

    let prompt = build_prompt(input, score);

    let body = serde_json::json!({
        "model": "llama3",
        "prompt": format!("Sen uzman bir network mühendisisin. Türkçe kısa analiz yap.\n\n{}", prompt),
        "stream": false
    });

    let resp = client
        .post("http://localhost:11434/api/generate")
        .json(&body)
        .send()
        .await
        .map_err(|e| e.to_string())?;

    let json: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
    let content = json["response"].as_str().unwrap_or("").to_string();

    parse_llm_response(&content, "ollama")
}

fn local_analyze(
    input: &DiagnosticInput,
    score: &GamingScore,
) -> (String, Vec<String>, Vec<String>, String) {
    let mut issues = Vec::new();
    let mut suggestions = Vec::new();

    // Rule engine — deterministik kurallar
    let best_ping = extract_best_ping(&input.ping_results);
    let avg_jitter = extract_avg_jitter(&input.ping_results);
    let avg_loss = extract_avg_loss(&input.ping_results);
    let bloat_grade = input.bufferbloat
        .get("grade")
        .and_then(|v| v.as_str())
        .unwrap_or("F");
    let wifi_connected = input.wifi
        .get("connected")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let wifi_signal = input.wifi
        .get("signal_percent")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);

    if best_ping > 80.0 {
        issues.push(format!("Sunucu gecikmesi yüksek ({:.0}ms)", best_ping));
        suggestions.push("Daha yakın sunucu bölgesi seçin veya ISS'inizi değiştirmeyi düşünün.".to_string());
    }

    if avg_jitter > 10.0 {
        issues.push(format!("Jitter yüksek ({:.1}ms) — oyunda lag spike yaşarsınız", avg_jitter));
        if wifi_connected {
            suggestions.push("Ethernet kablosuna geçin, Wi-Fi jitter'ı artırır.".to_string());
        } else {
            suggestions.push("QoS ayarlarını kontrol edin, başka cihazlar bant genişliğini tüketiyor olabilir.".to_string());
        }
    }

    if avg_loss > 1.0 {
        issues.push(format!("Paket kaybı var (%{:.1}) — oyunda disconnect/teleport yaşarsınız", avg_loss));
        suggestions.push("Router'ı yeniden başlatın. Sorun devam ederse ISS'inizi arayın.".to_string());
    }

    if matches!(bloat_grade, "C" | "D" | "F") {
        let delta = input.bufferbloat
            .get("latency_delta_ms")
            .and_then(|v| v.as_f64())
            .unwrap_or(0.0);
        issues.push(format!("Bufferbloat sorunu ({}ms gecikme artışı) — indirirken/yüklerken oyun lag yapar", delta as u32));
        suggestions.push("Router'da QoS veya SQM (Smart Queue Management) aktif edin.".to_string());
        suggestions.push("Oyun oynarken aynı ağda video izleme/torrent'ten kaçının.".to_string());
    }

    if wifi_connected && wifi_signal < 50 {
        issues.push(format!("Wi-Fi sinyal zayıf (%{})", wifi_signal));
        suggestions.push("Router'a daha yakın konumlanın veya Wi-Fi repeater kullanın.".to_string());
    }

    let summary = if issues.is_empty() {
        format!(
            "Ağ bağlantınız oyun için uygun görünüyor. Gaming skoru: {}/100 ({})",
            score.total, score.grade
        )
    } else {
        format!(
            "Gaming skoru: {}/100 ({}). {} sorun tespit edildi.",
            score.total,
            score.grade,
            issues.len()
        )
    };

    (summary, issues, suggestions, "local".to_string())
}

fn build_prompt(input: &DiagnosticInput, score: &GamingScore) -> String {
    let best_ping = extract_best_ping(&input.ping_results);
    let avg_jitter = extract_avg_jitter(&input.ping_results);
    let avg_loss = extract_avg_loss(&input.ping_results);
    let bloat = input.bufferbloat
        .get("grade")
        .and_then(|v| v.as_str())
        .unwrap_or("?");
    let bloat_delta = input.bufferbloat
        .get("latency_delta_ms")
        .and_then(|v| v.as_f64())
        .unwrap_or(0.0);
    let wifi = input.wifi
        .get("connected")
        .and_then(|v| v.as_bool())
        .unwrap_or(false);
    let wifi_signal = input.wifi
        .get("signal_percent")
        .and_then(|v| v.as_u64())
        .unwrap_or(0);

    format!(
        r#"Network test sonuçları:
- En iyi ping (CS2/Valorant): {:.0}ms
- Ortalama jitter: {:.1}ms  
- Paket kaybı: %{:.1}
- Bufferbloat notu: {} ({:.0}ms yük altı gecikme artışı)
- Bağlantı tipi: {}
- Gaming skoru: {}/100 ({})

Lütfen şunları yaz:
1. ÖZET: 2 cümle genel değerlendirme
2. SORUNLAR: Varsa sorunları listele
3. ÖNERİLER: Pratik çözüm önerileri"#,
        best_ping,
        avg_jitter,
        avg_loss,
        bloat,
        bloat_delta,
        if wifi { format!("Wi-Fi (%{} sinyal)", wifi_signal) } else { "Ethernet".to_string() },
        score.total,
        score.grade
    )
}

fn parse_llm_response(
    content: &str,
    source: &str,
) -> Result<(String, Vec<String>, Vec<String>, String), String> {
    // Basit parse — satırları böl
    let mut summary = String::new();
    let mut issues = Vec::new();
    let mut suggestions = Vec::new();
    let mut current_section = "";

    for line in content.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }
        if trimmed.to_uppercase().contains("ÖZET") || trimmed.to_uppercase().contains("OZET") {
            current_section = "summary";
        } else if trimmed.to_uppercase().contains("SORUN") {
            current_section = "issues";
        } else if trimmed.to_uppercase().contains("ÖNERİ") || trimmed.to_uppercase().contains("ONERI") {
            current_section = "suggestions";
        } else {
            match current_section {
                "summary" => {
                    if !summary.is_empty() {
                        summary.push(' ');
                    }
                    summary.push_str(trimmed);
                }
                "issues" => {
                    let clean = trimmed.trim_start_matches(|c: char| c == '-' || c == '*' || c == '•' || c.is_numeric() || c == '.');
                    if !clean.trim().is_empty() {
                        issues.push(clean.trim().to_string());
                    }
                }
                "suggestions" => {
                    let clean = trimmed.trim_start_matches(|c: char| c == '-' || c == '*' || c == '•' || c.is_numeric() || c == '.');
                    if !clean.trim().is_empty() {
                        suggestions.push(clean.trim().to_string());
                    }
                }
                _ => {
                    if summary.is_empty() {
                        summary.push_str(trimmed);
                    }
                }
            }
        }
    }

    if summary.is_empty() {
        summary = content.lines().take(2).collect::<Vec<_>>().join(" ");
    }

    Ok((summary, issues, suggestions, source.to_string()))
}

fn extract_best_ping(ping_results: &serde_json::Value) -> f64 {
    let arr = match ping_results.as_array() {
        Some(a) => a,
        None => return 999.0,
    };

    arr.iter()
        .filter(|r| {
            r.get("reachable").and_then(|v| v.as_bool()).unwrap_or(false)
                && matches!(
                    r.get("game").and_then(|v| v.as_str()),
                    Some("CS2") | Some("Valorant")
                )
        })
        .filter_map(|r| r.get("avg_ms").and_then(|v| v.as_f64()))
        .fold(f64::MAX, f64::min)
        .min(999.0)
}

/// En iyi pingli reachable sunucunun jitter'ı.
/// Mantık: oyuncu en yakın sunucuya bağlanır — uzak Madrid sunucusunun
/// jitter'ı senin Frankfurt'taki oyun deneyimini etkilemez.
fn extract_avg_jitter(ping_results: &serde_json::Value) -> f64 {
    let arr = match ping_results.as_array() {
        Some(a) => a,
        None => return 0.0,
    };

    // Reachable sunucuları (avg_ms, jitter_ms) olarak topla
    let reachable: Vec<(f64, f64)> = arr
        .iter()
        .filter(|r| r.get("reachable").and_then(|v| v.as_bool()).unwrap_or(false))
        .filter_map(|r| {
            let avg = r.get("avg_ms").and_then(|v| v.as_f64())?;
            let jitter = r.get("jitter_ms").and_then(|v| v.as_f64())?;
            Some((avg, jitter))
        })
        .collect();

    if reachable.is_empty() {
        return 0.0;
    }

    // En düşük avg_ms'ye sahip sunucunun jitter'ını döndür
    reachable
        .iter()
        .min_by(|a, b| a.0.partial_cmp(&b.0).unwrap_or(std::cmp::Ordering::Equal))
        .map(|(_, j)| *j)
        .unwrap_or(0.0)
}

/// En düşük paket kaybı (reachable sunucular arasında).
/// Mantık: Hatın sağlığını en yakın/sağlıklı rota belirler. Uzak veya sorunlu
/// bir sunucunun yüksek loss'u senin baglantını kotu yapmaz — oyuncu en iyi
/// rotaya bağlanır. ICMP'yi bloklayan host'lar zaten reachable=false olduğu için
/// elenir.
fn extract_avg_loss(ping_results: &serde_json::Value) -> f64 {
    let arr = match ping_results.as_array() {
        Some(a) => a,
        None => return 0.0,
    };

    let losses: Vec<f64> = arr
        .iter()
        .filter(|r| r.get("reachable").and_then(|v| v.as_bool()).unwrap_or(false))
        .filter_map(|r| r.get("packet_loss").and_then(|v| v.as_f64()))
        .collect();

    if losses.is_empty() {
        return 0.0;
    }
    losses.iter().cloned().fold(f64::MAX, f64::min)
}

fn score_to_grade(score: u32) -> String {
    match score {
        90..=100 => "S".to_string(),
        80..=89 => "A".to_string(),
        70..=79 => "B".to_string(),
        60..=69 => "C".to_string(),
        50..=59 => "D".to_string(),
        _ => "F".to_string(),
    }
}
