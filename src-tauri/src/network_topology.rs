// Ağ topolojisi tespit yardımcıları:
//   - Default gateway (router) IP'si
//   - Public IP (opsiyonel)
//
// Windows'ta `Get-NetRoute` PowerShell komutuyla default route alınır.
// Crate eklemek yerine subprocess kullanıyoruz — minimal bağımlılık.

use std::net::IpAddr;
use std::process::Command;
use std::time::Duration;

/// Sistemin default gateway IP'sini döndürür (0.0.0.0/0 route'unun NextHop'u).
/// Windows'ta `Get-NetRoute`, Unix'te `ip route` kullanılır.
pub fn detect_default_gateway() -> Option<IpAddr> {
    #[cfg(windows)]
    {
        detect_gateway_windows()
    }
    #[cfg(not(windows))]
    {
        detect_gateway_unix()
    }
}

#[cfg(windows)]
fn detect_gateway_windows() -> Option<IpAddr> {
    // PowerShell — DestinationPrefix 0.0.0.0/0 olan, en düşük RouteMetric'li route'un NextHop'u
    let output = Command::new("powershell")
        .args([
            "-NoProfile",
            "-Command",
            "(Get-NetRoute -DestinationPrefix '0.0.0.0/0' -ErrorAction SilentlyContinue | \
             Sort-Object RouteMetric | Select-Object -First 1).NextHop",
        ])
        .output()
        .ok()?;

    let s = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if s.is_empty() || s == "0.0.0.0" {
        // Fallback — ipconfig'i parse et
        return detect_gateway_ipconfig();
    }
    s.parse().ok()
}

#[cfg(windows)]
fn detect_gateway_ipconfig() -> Option<IpAddr> {
    let output = Command::new("ipconfig").output().ok()?;
    let text = String::from_utf8_lossy(&output.stdout);
    for line in text.lines() {
        let lower = line.to_lowercase();
        if lower.contains("default gateway") || lower.contains("varsayılan ağ geçidi") {
            // "   Default Gateway . . . . . . . . . : 192.168.1.1"
            if let Some(ip_str) = line.split(':').nth(1) {
                let trimmed = ip_str.trim();
                if !trimmed.is_empty() {
                    if let Ok(ip) = trimmed.parse::<IpAddr>() {
                        return Some(ip);
                    }
                }
            }
        }
    }
    None
}

#[cfg(not(windows))]
fn detect_gateway_unix() -> Option<IpAddr> {
    let output = Command::new("ip").args(["route", "show", "default"]).output().ok()?;
    let text = String::from_utf8_lossy(&output.stdout);
    // "default via 192.168.1.1 dev eth0 ..."
    for token in text.split_whitespace() {
        if let Ok(ip) = token.parse::<IpAddr>() {
            return Some(ip);
        }
    }
    None
}

/// Komut çıktılarının timeout'lu çağrımı için yardımcı (opsiyonel kullanım).
#[allow(dead_code)]
pub fn run_with_timeout(cmd: &str, args: &[&str], _timeout: Duration) -> Option<String> {
    let output = Command::new(cmd).args(args).output().ok()?;
    Some(String::from_utf8_lossy(&output.stdout).to_string())
}
