use serde::{Deserialize, Serialize};
use sysinfo::Networks;

#[derive(Debug, Serialize, Deserialize, Clone)]
pub struct NicInfo {
    pub name: String,
    pub mac: String,
    pub ip_addresses: Vec<String>,
    pub adapter_type: String,
    pub is_active: bool,
    pub received_bytes: u64,
    pub transmitted_bytes: u64,
}

#[tauri::command]
pub async fn get_nic_info() -> Result<Vec<NicInfo>, String> {
    let networks = Networks::new_with_refreshed_list();
    let mut adapters: Vec<NicInfo> = Vec::new();

    for (name, data) in &networks {
        let mac = data.mac_address().to_string();
        let ip_addresses: Vec<String> = data
            .ip_networks()
            .iter()
            .map(|ip| ip.addr.to_string())
            .collect();

        let adapter_type = detect_adapter_type(name);
        let is_active = data.received() > 0 || data.transmitted() > 0;

        // MAC 00:00:00 olanları atla (loopback vb.)
        if mac == "00:00:00:00:00:00" && name.to_lowercase().contains("loopback") {
            continue;
        }

        adapters.push(NicInfo {
            name: name.clone(),
            mac,
            ip_addresses,
            adapter_type,
            is_active,
            received_bytes: data.received(),
            transmitted_bytes: data.transmitted(),
        });
    }

    // Aktif olanlar önce
    adapters.sort_by(|a, b| b.is_active.cmp(&a.is_active));

    Ok(adapters)
}

fn detect_adapter_type(name: &str) -> String {
    let lower = name.to_lowercase();
    if lower.contains("wi-fi")
        || lower.contains("wifi")
        || lower.contains("wireless")
        || lower.contains("wlan")
        || lower.contains("802.11")
    {
        "Wi-Fi".to_string()
    } else if lower.contains("vpn")
        || lower.contains("tun")
        || lower.contains("tap")
        || lower.contains("nordvpn")
        || lower.contains("expressvpn")
        || lower.contains("proton")
    {
        "VPN".to_string()
    } else if lower.contains("loopback") || lower.contains("lo") {
        "Loopback".to_string()
    } else if lower.contains("vmware")
        || lower.contains("virtualbox")
        || lower.contains("hyper-v")
        || lower.contains("vethernet")
    {
        "Virtual".to_string()
    } else if lower.contains("bluetooth") {
        "Bluetooth".to_string()
    } else {
        "Ethernet".to_string()
    }
}
