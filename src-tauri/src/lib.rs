mod proxy;

use std::io::Read;
use std::path::Path;
use std::process::Command;

/// Uygulama durumu: yerel stream proxy'sinin portu.
struct AppState {
    proxy_port: u16,
}

/// IPTV sunucusuna CORS'a takılmadan GET isteği atar ve gövdeyi metin olarak döndürür.
/// Xtream film listeleri 30-50 MB olabildiği için boyut sınırı yok.
#[tauri::command]
async fn http_get(url: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        check_scheme(&url)?;
        let resp = proxy::api_agent()
            .get(&url)
            .call()
            .map_err(|e| match e {
                ureq::Error::Status(code, _) => format!("Sunucu {} hatası döndürdü", code),
                other => format!("Bağlantı hatası: {}", other),
            })?;
        let mut body = String::new();
        resp.into_reader()
            .read_to_string(&mut body)
            .map_err(|e| format!("Yanıt okunamadı: {}", e))?;
        Ok(body)
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Arayüzün stream'leri yerel proxy üzerinden oynatabilmesi için portu verir.
#[tauri::command]
fn proxy_port(state: tauri::State<AppState>) -> u16 {
    state.proxy_port
}

/// Yayını VLC'de (yoksa mpv'de) açar. `player` verilirse önce o yol denenir.
#[tauri::command]
fn open_external(url: String, player: Option<String>) -> Result<String, String> {
    check_scheme(&url)?;
    let mut candidates: Vec<String> = Vec::new();
    if let Some(p) = player.filter(|p| !p.trim().is_empty()) {
        candidates.push(p.trim().to_string());
    }
    #[cfg(target_os = "windows")]
    {
        for base in ["ProgramFiles", "ProgramFiles(x86)"] {
            if let Ok(dir) = std::env::var(base) {
                candidates.push(format!("{}\\VideoLAN\\VLC\\vlc.exe", dir));
            }
        }
        candidates.push(r"C:\Program Files\VideoLAN\VLC\vlc.exe".into());
    }
    #[cfg(target_os = "macos")]
    {
        candidates.push("/Applications/VLC.app/Contents/MacOS/VLC".into());
        candidates.push("/Applications/IINA.app/Contents/MacOS/iina-cli".into());
    }
    candidates.push("vlc".into());
    candidates.push("mpv".into());

    for c in &candidates {
        let looks_like_path = c.contains('/') || c.contains('\\');
        if looks_like_path && !Path::new(c).exists() {
            continue;
        }
        let mut cmd = Command::new(c);
        if c.to_lowercase().contains("vlc") {
            cmd.arg(format!(":http-user-agent={}", proxy::USER_AGENT));
        }
        cmd.arg(&url);
        if cmd.spawn().is_ok() {
            return Ok(c.clone());
        }
    }
    Err("VLC bulunamadı. VLC'yi kurun ya da Ayarlar'dan oynatıcı yolunu girin.".into())
}

/// Linki varsayılan tarayıcıda açar (fragmanlar için).
#[tauri::command]
fn open_url(url: String) -> Result<(), String> {
    check_scheme(&url)?;
    #[cfg(target_os = "windows")]
    let r = Command::new("rundll32").args(["url.dll,FileProtocolHandler", &url]).spawn();
    #[cfg(target_os = "macos")]
    let r = Command::new("open").arg(&url).spawn();
    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    let r = Command::new("xdg-open").arg(&url).spawn();
    r.map(|_| ()).map_err(|e| e.to_string())
}

fn check_scheme(url: &str) -> Result<(), String> {
    let lower = url.to_ascii_lowercase();
    if lower.starts_with("http://") || lower.starts_with("https://") {
        Ok(())
    } else {
        Err("Sadece http/https linkleri destekleniyor".into())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let port = proxy::start().expect("yerel proxy başlatılamadı");
    tauri::Builder::default()
        .manage(AppState { proxy_port: port })
        .invoke_handler(tauri::generate_handler![
            http_get,
            proxy_port,
            open_external,
            open_url
        ])
        .run(tauri::generate_context!())
        .expect("uygulama başlatılamadı");
}
