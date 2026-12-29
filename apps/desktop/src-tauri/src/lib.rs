use serde::Serialize;
use std::env;
use std::fs;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpStream;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, Stdio};
use std::sync::{mpsc, Mutex};
use std::thread;
use std::time::{Duration, Instant};
use tauri::path::BaseDirectory;
use tauri::{Manager, RunEvent, State};

#[derive(Default)]
struct ServerState {
    api_base_url: Mutex<String>,
    child: Mutex<Option<Child>>,
}

impl ServerState {
    fn shutdown(&self) {
        if let Ok(mut guard) = self.child.lock() {
            if let Some(mut child) = guard.take() {
                let _ = child.kill();
                let _ = child.wait();
            }
        }
    }
}

impl Drop for ServerState {
    fn drop(&mut self) {
        self.shutdown();
    }
}

#[derive(Serialize)]
struct AppMeta {
    name: &'static str,
    version: &'static str,
    platform: &'static str,
}

fn enriched_path() -> String {
    let home = env::var("HOME").unwrap_or_default();
    let mut parts: Vec<String> = vec![
        "/opt/homebrew/bin".to_string(),
        "/usr/local/bin".to_string(),
    ];
    if !home.is_empty() {
        parts.push(format!("{}/.local/bin", home));
        parts.push(format!("{}/.volta/bin", home));
    }
    if let Ok(current) = env::var("PATH") {
        for p in current.split(':') {
            if !p.is_empty() && !parts.iter().any(|x| x == p) {
                parts.push(p.to_string());
            }
        }
    }
    parts.join(":")
}

fn resolve_node_binary() -> Result<PathBuf, String> {
    if let Ok(custom) = env::var("GPRO_HUB_NODE_BIN") {
        let p = PathBuf::from(custom);
        if p.exists() {
            return Ok(p);
        }
    }

    let home = env::var("HOME").unwrap_or_default();
    let mut candidates = vec![
        PathBuf::from("/opt/homebrew/bin/node"),
        PathBuf::from("/usr/local/bin/node"),
    ];
    if !home.is_empty() {
        candidates.push(PathBuf::from(format!("{}/.volta/bin/node", home)));
        let nvm_dir = PathBuf::from(format!("{}/.nvm/versions/node", home));
        if let Ok(entries) = fs::read_dir(nvm_dir) {
            let mut versions: Vec<PathBuf> = entries
                .filter_map(|e| e.ok().map(|v| v.path().join("bin/node")))
                .filter(|p| p.exists())
                .collect();
            versions.sort();
            if let Some(latest) = versions.pop() {
                candidates.push(latest);
            }
        }
    }

    for candidate in candidates {
        if candidate.exists() {
            return Ok(candidate);
        }
    }

    if let Ok(out) = Command::new("/bin/zsh")
        .args(["-lc", "command -v node"])
        .output()
    {
        if out.status.success() {
            let resolved = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if !resolved.is_empty() && Path::new(&resolved).exists() {
                return Ok(PathBuf::from(resolved));
            }
        }
    }

    Err("Could not locate a Node.js binary (>=20). Install Node via Homebrew or set GPRO_HUB_NODE_BIN.".to_string())
}

fn resolve_server_script(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    for rel in ["resources/gpro-hub-server.cjs", "gpro-hub-server.cjs"] {
        if let Ok(path) = app.path().resolve(rel, BaseDirectory::Resource) {
            if path.exists() {
                return Ok(path);
            }
        }
    }
    let dev_fallback = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("resources/gpro-hub-server.cjs");
    if dev_fallback.exists() {
        return Ok(dev_fallback);
    }
    Err("Bundled sidecar script gpro-hub-server.cjs was not found in app resources.".to_string())
}

fn verify_health(port: u16) -> Result<(), String> {
    let deadline = Instant::now() + Duration::from_secs(6);
    while Instant::now() < deadline {
        if let Ok(mut stream) = TcpStream::connect(("127.0.0.1", port)) {
            let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
            let req = format!(
                "GET /api/health HTTP/1.1\r\nHost: 127.0.0.1:{}\r\nConnection: close\r\n\r\n",
                port
            );
            if stream.write_all(req.as_bytes()).is_ok() {
                let mut resp = String::new();
                if stream.read_to_string(&mut resp).is_ok() && resp.contains("200") {
                    return Ok(());
                }
            }
        }
        thread::sleep(Duration::from_millis(120));
    }
    Err(format!("Local sidecar failed /api/health check on 127.0.0.1:{}", port))
}

fn start_sidecar_server(app: &tauri::AppHandle) -> Result<(String, Child), String> {
    let node_bin = resolve_node_binary()?;
    let script_path = resolve_server_script(app)?;

    let mut child = Command::new(&node_bin)
        .arg(&script_path)
        .arg("--port")
        .arg("0")
        .arg("--sidecar")
        .env("PATH", enriched_path())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to spawn sidecar ({}): {}", node_bin.display(), e))?;

    let stdout = child
        .stdout
        .take()
        .ok_or_else(|| "Failed to capture sidecar stdout".to_string())?;
    let stderr = child
        .stderr
        .take()
        .ok_or_else(|| "Failed to capture sidecar stderr".to_string())?;

    let (tx, rx) = mpsc::channel::<(String, u16)>();
    thread::spawn(move || {
        let reader = BufReader::new(stdout);
        let mut sent = false;
        for line in reader.lines().map_while(Result::ok) {
            if !sent {
                if let Ok(val) = serde_json::from_str::<serde_json::Value>(&line) {
                    if val.get("event").and_then(|v| v.as_str()) == Some("ready") {
                        if let (Some(url), Some(port)) = (
                            val.get("url").and_then(|v| v.as_str()),
                            val.get("port").and_then(|v| v.as_u64()),
                        ) {
                            let _ = tx.send((url.to_string(), port as u16));
                            sent = true;
                        }
                    }
                }
            }
        }
    });

    // Drain stderr continuously to prevent pipe backpressure deadlocks.
    thread::spawn(move || {
        let reader = BufReader::new(stderr);
        for line in reader.lines().map_while(Result::ok) {
            eprintln!("[gpro-hub-sidecar] {}", line);
        }
    });

    let (url, port) = rx
        .recv_timeout(Duration::from_secs(15))
        .map_err(|_| {
            let _ = child.kill();
            let _ = child.wait();
            "Timed out waiting for local sidecar server ready event.".to_string()
        })?;

    if let Err(err) = verify_health(port) {
        let _ = child.kill();
        let _ = child.wait();
        return Err(err);
    }

    Ok((url, child))
}

#[tauri::command]
fn get_api_base_url(state: State<'_, ServerState>) -> Result<String, String> {
    let guard = state
        .api_base_url
        .lock()
        .map_err(|_| "Failed to lock server state".to_string())?;
    if guard.is_empty() {
        Err("Local server is not ready yet.".to_string())
    } else {
        Ok(guard.clone())
    }
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    let allowed = trimmed.starts_with("https://")
        || trimmed.starts_with("http://127.0.0.1")
        || trimmed.starts_with("http://localhost");
    if !allowed {
        return Err("Refusing to open non-HTTPS/non-loopback URL.".to_string());
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("Failed to open URL: {}", e))?;
    }
    #[cfg(not(target_os = "macos"))]
    {
        Command::new("xdg-open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("Failed to open URL: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
fn open_local_folder(path: Option<String>) -> Result<String, String> {
    let target = match path {
        Some(p) if !p.trim().is_empty() => PathBuf::from(p),
        _ => {
            let home = env::var("HOME").map_err(|_| "HOME environment variable missing".to_string())?;
            PathBuf::from(home).join(".gpro-hub").join("flow-hotfolder")
        }
    };
    for sub in ["prompts", "references", "outputs"] {
        let _ = fs::create_dir_all(target.join(sub));
    }
    #[cfg(target_os = "macos")]
    {
        Command::new("open")
            .arg(&target)
            .spawn()
            .map_err(|e| format!("Failed to reveal folder in Finder: {}", e))?;
    }
    #[cfg(not(target_os = "macos"))]
    {
        Command::new("xdg-open")
            .arg(&target)
            .spawn()
            .map_err(|e| format!("Failed to open folder: {}", e))?;
    }
    Ok(target.to_string_lossy().to_string())
}

#[tauri::command]
fn get_app_meta() -> AppMeta {
    AppMeta {
        name: "gpro-hub",
        version: "0.1.0",
        platform: std::env::consts::OS,
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .manage(ServerState::default())
        .setup(|app| {
            let (url, child) = start_sidecar_server(app.handle())?;
            let state = app.state::<ServerState>();
            *state.api_base_url.lock().unwrap() = url;
            *state.child.lock().unwrap() = Some(child);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            get_api_base_url,
            open_external_url,
            open_local_folder,
            get_app_meta
        ])
        .build(tauri::generate_context!())
        .expect("error while building gpro-hub desktop application");

    app.run(|handle, event| {
        if matches!(event, RunEvent::Exit | RunEvent::ExitRequested { .. }) {
            let state = handle.state::<ServerState>();
            state.shutdown();
        }
    });
}
