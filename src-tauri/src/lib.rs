/// Debug log macro — sadece debug build'de çalışır, release'de no-op olur.
/// Portable .exe çıktısı sessiz olsun, console penceresi açılmasın.
#[cfg(debug_assertions)]
#[macro_export]
macro_rules! dlog {
    ($($arg:tt)*) => { println!($($arg)*) };
}

#[cfg(not(debug_assertions))]
#[macro_export]
macro_rules! dlog {
    ($($arg:tt)*) => {};
}

mod nic;
mod wifi;
mod ping;
mod bufferbloat;
mod speedtest;
mod network_topology;
mod ai;


#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_shell::init())
        .invoke_handler(tauri::generate_handler![
            nic::get_nic_info,
            wifi::get_wifi_info,
            ping::ping_game_servers,
            bufferbloat::run_bufferbloat_test,
            speedtest::run_speed_test,
            ai::analyze_results,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
