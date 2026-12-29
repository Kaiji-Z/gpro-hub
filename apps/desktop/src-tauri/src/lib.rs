use serde::Serialize;
use std::collections::HashSet;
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
use tauri_plugin_dialog::{DialogExt, MessageDialogKind};
use tauri_plugin_opener::OpenerExt;

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

/// Minimum Node.js major version the TypeScript sidecar requires (see root package.json engines).
const MIN_NODE_MAJOR: u32 = 20;

const NODE_EXE_NAME: &str = if cfg!(target_os = "windows") { "node.exe" } else { "node" };

#[derive(Default)]
struct ServerState {
    api_base_url: Mutex<String>,
    child: Mutex<Option<Child>>,
    /// Held open on purpose: the sidecar exits on stdin EOF, which only happens when this
    /// process goes away, so a killed GUI never leaves an orphaned server behind.
    sidecar_stdin: Mutex<Option<std::process::ChildStdin>>,
}

impl ServerState {
    fn shutdown(&self) {
        if let Ok(mut guard) = self.child.lock() {
            if let Some(mut child) = guard.take() {
                kill_process_tree(&mut child);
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

/// Build a `Command` that never pops up a console window on Windows.
///
/// Desktop apps on Windows are built with `windows_subsystem = "windows"`, so every
/// console child (node, where, powershell) would otherwise flash a black window.
fn hidden_command(program: impl AsRef<std::ffi::OsStr>) -> Command {
    #[allow(unused_mut)]
    let mut cmd = Command::new(program);
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

/// Kill a child and, on Windows, its descendants (node may have spawned `agy`).
fn kill_process_tree(child: &mut Child) {
    #[cfg(target_os = "windows")]
    {
        // `Child::id` is `u32` on Windows and `Option<u32>` on Unix.
        let pid = child.id();
        let _ = hidden_command("taskkill")
            .args(["/PID", &pid.to_string(), "/T", "/F"])
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .status();
    }
    let _ = child.kill();
}

fn home_dir() -> Option<PathBuf> {
    env::var_os("HOME")
        .or_else(|| env::var_os("USERPROFILE"))
        .map(PathBuf::from)
        .filter(|p| !p.as_os_str().is_empty())
}

/// PATH handed to the sidecar so it can find user-installed CLIs such as `agy` even when the
/// desktop app was launched from Finder/Explorer with a minimal or stale environment.
fn enriched_path() -> String {
    let mut parts: Vec<PathBuf> = Vec::new();
    let home = home_dir();

    if cfg!(target_os = "windows") {
        for key in ["ProgramFiles", "ProgramFiles(x86)", "ProgramW6432"] {
            if let Some(v) = env::var_os(key) {
                parts.push(PathBuf::from(v).join("nodejs"));
            }
        }
        if let Some(appdata) = env::var_os("APPDATA") {
            parts.push(PathBuf::from(appdata).join("npm"));
        }
        if let Some(local) = env::var_os("LOCALAPPDATA") {
            parts.push(PathBuf::from(&local).join("Programs").join("Antigravity").join("bin"));
            parts.push(PathBuf::from(&local).join("Antigravity").join("bin"));
            parts.push(PathBuf::from(&local).join("Volta").join("bin"));
            parts.push(PathBuf::from(&local).join("Microsoft").join("WinGet").join("Links"));
        }
        if let Some(home) = &home {
            parts.push(home.join(".antigravity").join("bin"));
            parts.push(home.join("scoop").join("shims"));
        }
    } else {
        parts.push(PathBuf::from("/opt/homebrew/bin"));
        parts.push(PathBuf::from("/usr/local/bin"));
        parts.push(PathBuf::from("/snap/bin"));
        if let Some(home) = &home {
            parts.push(home.join(".local").join("bin"));
            parts.push(home.join(".volta").join("bin"));
            parts.push(home.join(".npm-global").join("bin"));
            parts.push(home.join(".local").join("share").join("fnm").join("aliases").join("default").join("bin"));
        }
    }

    if let Some(current) = env::var_os("PATH") {
        for p in env::split_paths(&current) {
            parts.push(p);
        }
    }

    let mut seen: HashSet<PathBuf> = HashSet::new();
    let deduped: Vec<PathBuf> = parts
        .into_iter()
        .filter(|p| !p.as_os_str().is_empty() && seen.insert(p.clone()))
        .collect();
    env::join_paths(deduped)
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_default()
}

/// Sort key for version directories such as nvm's `v20.11.1` so v10 sorts below v9 correctly.
fn version_key(dir: &Path) -> Vec<u64> {
    dir.file_name()
        .and_then(|n| n.to_str())
        .map(|name| {
            name.trim_start_matches('v')
                .split(|c: char| !c.is_ascii_digit())
                .filter(|s| !s.is_empty())
                .filter_map(|s| s.parse::<u64>().ok())
                .collect()
        })
        .unwrap_or_default()
}

/// Highest-versioned child directory of `root` that contains `suffix`.
fn latest_in_dir(root: impl AsRef<Path>, suffix: &str) -> Option<PathBuf> {
    let mut versions: Vec<PathBuf> = fs::read_dir(root.as_ref())
        .ok()?
        .filter_map(|e| e.ok().map(|e| e.path()))
        .filter(|p| p.is_dir() && p.join(suffix).is_file())
        .collect();
    versions.sort_by_key(|p| version_key(p));
    versions.pop()
}

fn bundled_node_runtime(app: &tauri::AppHandle) -> Option<PathBuf> {
    for rel in [
        format!("resources/node-runtime/{NODE_EXE_NAME}"),
        format!("node-runtime/{NODE_EXE_NAME}"),
    ] {
        if let Ok(path) = app.path().resolve(&rel, BaseDirectory::Resource) {
            if path.is_file() {
                return Some(ensure_executable(app, path));
            }
        }
    }
    let dev = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .join("resources")
        .join("node-runtime")
        .join(NODE_EXE_NAME);
    if dev.is_file() {
        return Some(ensure_executable(app, dev));
    }
    None
}

/// Make sure the bundled Node binary is executable. Debian/AppImage packaging can strip the
/// exec bit, and the resource dir may be root-owned, so fall back to a copy in app data.
#[cfg_attr(not(unix), allow(unused_variables))]
fn ensure_executable(app: &tauri::AppHandle, path: PathBuf) -> PathBuf {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        fn is_exec(p: &Path) -> bool {
            fs::metadata(p).map(|m| m.permissions().mode() & 0o111 != 0).unwrap_or(false)
        }
        if is_exec(&path) {
            return path;
        }
        let _ = fs::set_permissions(&path, fs::Permissions::from_mode(0o755));
        if is_exec(&path) {
            return path;
        }
        if let Ok(dir) = app.path().app_data_dir() {
            let copy = dir.join("node-runtime").join(path.file_name().unwrap_or_default());
            if fs::create_dir_all(copy.parent().unwrap_or(&dir)).is_ok() && fs::copy(&path, &copy).is_ok() {
                let _ = fs::set_permissions(&copy, fs::Permissions::from_mode(0o755));
                if is_exec(&copy) {
                    return copy;
                }
            }
        }
    }
    path
}

/// Known install locations for system Node.js beyond whatever PATH currently holds.
fn system_node_candidates() -> Vec<PathBuf> {
    let mut candidates: Vec<PathBuf> = Vec::new();
    if let Some(path) = env::var_os("PATH") {
        for dir in env::split_paths(&path) {
            candidates.push(dir.join(NODE_EXE_NAME));
        }
    }
    let home = home_dir();

    if cfg!(target_os = "windows") {
        for key in ["ProgramFiles", "ProgramFiles(x86)", "ProgramW6432"] {
            if let Some(v) = env::var_os(key) {
                candidates.push(PathBuf::from(v).join("nodejs").join(NODE_EXE_NAME));
            }
        }
        if let Some(appdata) = env::var_os("APPDATA") {
            if let Some(v) = latest_in_dir(PathBuf::from(&appdata).join("nvm"), NODE_EXE_NAME) {
                candidates.push(v.join(NODE_EXE_NAME));
            }
        }
        if let Some(local) = env::var_os("LOCALAPPDATA") {
            candidates.push(PathBuf::from(&local).join("Volta").join("bin").join(NODE_EXE_NAME));
            if let Some(v) = latest_in_dir(PathBuf::from(&local).join("fnm_multishells"), NODE_EXE_NAME) {
                candidates.push(v.join(NODE_EXE_NAME));
            }
        }
        if let Some(home) = &home {
            candidates.push(home.join("scoop").join("apps").join("nodejs").join("current").join(NODE_EXE_NAME));
            candidates.push(home.join("scoop").join("shims").join(NODE_EXE_NAME));
        }
    } else if let Some(home) = &home {
        candidates.push(PathBuf::from("/opt/homebrew/bin").join(NODE_EXE_NAME));
        candidates.push(PathBuf::from("/usr/local/bin").join(NODE_EXE_NAME));
        candidates.push(PathBuf::from("/usr/bin").join(NODE_EXE_NAME));
        candidates.push(PathBuf::from("/snap/bin").join(NODE_EXE_NAME));
        candidates.push(home.join(".volta").join("bin").join(NODE_EXE_NAME));
        candidates.push(home.join(".local").join("bin").join(NODE_EXE_NAME));
        candidates.push(
            home.join(".local").join("share").join("fnm").join("aliases").join("default").join("bin").join(NODE_EXE_NAME),
        );
        if let Some(v) = latest_in_dir(home.join(".nvm").join("versions").join("node"), "bin/node") {
            candidates.push(v.join("bin").join(NODE_EXE_NAME));
        }
    }

    candidates
}

/// Last resort for GUI launches: ask a login shell where node lives (sources the user's profile).
fn shell_lookup_node() -> Option<PathBuf> {
    #[cfg(target_os = "windows")]
    {
        let out = hidden_command("powershell")
            .args(["-NoProfile", "-NonInteractive", "-Command", "(Get-Command node -ErrorAction SilentlyContinue).Source"])
            .output()
            .ok()?;
        if !out.status.success() {
            return None;
        }
        let resolved = String::from_utf8_lossy(&out.stdout).trim().to_string();
        return (!resolved.is_empty() && Path::new(&resolved).is_file()).then(|| PathBuf::from(resolved));
    }
    #[cfg(not(target_os = "windows"))]
    {
        let shell = env::var("SHELL").unwrap_or_else(|_| "/bin/zsh".to_string());
        let out = hidden_command(&shell)
            .args(["-lc", "command -v node"])
            .output()
            .ok()?;
        if !out.status.success() {
            return None;
        }
        let resolved = String::from_utf8_lossy(&out.stdout).trim().to_string();
        return (!resolved.is_empty() && Path::new(&resolved).is_file()).then(|| PathBuf::from(resolved));
    }
}

fn node_major_version(node: &Path) -> Option<u32> {
    let out = hidden_command(node).arg("--version").output().ok()?;
    if !out.status.success() {
        return None;
    }
    let version = String::from_utf8_lossy(&out.stdout).trim().trim_start_matches('v').to_string();
    version.split('.').next()?.parse().ok()
}

/// Resolution order: `GPRO_HUB_NODE_BIN` override → bundled runtime → any system Node >= 20.
fn resolve_node_binary(app: &tauri::AppHandle) -> Result<(PathBuf, &'static str), String> {
    if let Ok(custom) = env::var("GPRO_HUB_NODE_BIN") {
        let p = PathBuf::from(&custom);
        if p.is_file() {
            return Ok((p, "env-override"));
        }
    }

    if let Some(path) = bundled_node_runtime(app) {
        return Ok((path, "bundled"));
    }

    let mut too_old: Option<(PathBuf, u32)> = None;
    let mut candidates = system_node_candidates();
    if let Some(found) = shell_lookup_node() {
        candidates.push(found);
    }
    for candidate in candidates {
        if !candidate.is_file() {
            continue;
        }
        match node_major_version(&candidate) {
            Some(major) if major >= MIN_NODE_MAJOR => return Ok((candidate, "system")),
            Some(major) => {
                if too_old.as_ref().map_or(true, |(_, best)| major > *best) {
                    too_old = Some((candidate, major));
                }
            }
            None => continue,
        }
    }

    match too_old {
        Some((path, major)) => Err(format!(
            "Found Node.js v{major} at {}, but gpro-hub needs Node.js >= {MIN_NODE_MAJOR}. \
             Install a current Node.js from https://nodejs.org or set GPRO_HUB_NODE_BIN to a node executable.",
            path.display()
        )),
        None => Err(format!(
            "Could not locate Node.js (>= {MIN_NODE_MAJOR}). Install Node.js from https://nodejs.org \
             or set GPRO_HUB_NODE_BIN to a node executable."
        )),
    }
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

fn start_sidecar_server(app: &tauri::AppHandle) -> Result<(String, Child, std::process::ChildStdin), String> {
    let (node_bin, node_source) = resolve_node_binary(app)?;
    let script_path = resolve_server_script(app)?;

    eprintln!(
        "[gpro-hub] sidecar runtime: {} ({})",
        node_bin.display(),
        node_source
    );

    let mut child = hidden_command(&node_bin)
        .arg(&script_path)
        .arg("--port")
        .arg("0")
        .arg("--sidecar")
        .env("PATH", enriched_path())
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("Failed to spawn sidecar ({}): {}", node_bin.display(), e))?;

    let stdin = child
        .stdin
        .take()
        .ok_or_else(|| "Failed to capture sidecar stdin".to_string())?;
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
        kill_process_tree(&mut child);
        let _ = child.wait();
        return Err(err);
    }

    Ok((url, child, stdin))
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
fn open_external_url(app: tauri::AppHandle, url: String) -> Result<(), String> {
    let trimmed = url.trim();
    let allowed = trimmed.starts_with("https://")
        || trimmed.starts_with("http://127.0.0.1")
        || trimmed.starts_with("http://localhost");
    if !allowed {
        return Err("Refusing to open non-HTTPS/non-loopback URL.".to_string());
    }
    app.opener()
        .open_url(trimmed, None::<&str>)
        .map_err(|e| format!("Failed to open URL: {}", e))
}

#[tauri::command]
fn open_local_folder(app: tauri::AppHandle, path: Option<String>) -> Result<String, String> {
    let target = match path {
        Some(p) if !p.trim().is_empty() => PathBuf::from(p),
        _ => app
            .path()
            .home_dir()
            .map_err(|e| format!("Could not resolve the home directory: {}", e))?
            .join(".gpro-hub")
            .join("flow-hotfolder"),
    };
    for sub in ["prompts", "references", "outputs"] {
        let _ = fs::create_dir_all(target.join(sub));
    }
    let shown = target.to_string_lossy().to_string();
    app.opener()
        .open_path(shown.clone(), None::<&str>)
        .map_err(|e| format!("Failed to open folder: {}", e))?;
    Ok(shown)
}

#[derive(Serialize)]
struct AppMeta {
    name: &'static str,
    version: &'static str,
    platform: &'static str,
    arch: &'static str,
}

#[tauri::command]
fn get_app_meta() -> AppMeta {
    AppMeta {
        name: "gpro-hub",
        version: env!("CARGO_PKG_VERSION"),
        platform: std::env::consts::OS,
        arch: std::env::consts::ARCH,
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .manage(ServerState::default())
        .setup(|app| {
            match start_sidecar_server(app.handle()) {
                Ok((url, child, stdin)) => {
                    let state = app.state::<ServerState>();
                    *state.api_base_url.lock().unwrap() = url;
                    *state.child.lock().unwrap() = Some(child);
                    *state.sidecar_stdin.lock().unwrap() = Some(stdin);
                }
                Err(message) => {
                    // A GUI app has no console, so surface startup failures (missing Node,
                    // broken bundle) in a native dialog instead of dying silently.
                    eprintln!("[gpro-hub] startup failed: {}", message);
                    let handle = app.handle().clone();
                    thread::spawn(move || {
                        handle
                            .dialog()
                            .message(message)
                            .title("gpro-hub could not start")
                            .kind(MessageDialogKind::Error)
                            .blocking_show();
                        handle.exit(1);
                    });
                }
            }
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
