#[cfg(windows)]
use {
    crate::app_monitor,
    crate::legendary,
    crate::types::{AppState, CommandOutput, DiskSpace, LaunchData, TrackedApp},
    fs2, shlex,
    std::path::Path,
    tauri::AppHandle,
    tauri_plugin_shell::ShellExt,
};

#[cfg(desktop)]
use {
    crate::discord_rpc,
    crate::system_tray,
};

use tauri::command;

/// Every place the Epic Games Launcher (stable or beta) may keep its install manifests.
/// The registry wins because a moved/reinstalled launcher updates it; ProgramData is the default.
#[cfg(windows)]
fn epic_manifest_dirs() -> Vec<std::path::PathBuf> {
    use std::path::PathBuf;
    use windows::Win32::System::Registry::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE};

    let mut dirs: Vec<PathBuf> = Vec::new();
    for key in ["SOFTWARE\\WOW6432Node\\Epic Games\\EpicGamesLauncher", "SOFTWARE\\Epic Games\\EpicGamesLauncher"] {
        if let Some(data) = read_reg_string(HKEY_LOCAL_MACHINE, key, Some("AppDataPath")) {
            dirs.push(PathBuf::from(data.trim()).join("Manifests"));
        }
    }
    if let Some(dir) = read_reg_string(HKEY_CURRENT_USER, "SOFTWARE\\Epic Games\\EOS", Some("ModSdkMetadataDir")) {
        dirs.push(PathBuf::from(dir.trim()));
    }
    if let Some(program_data) = std::env::var_os("PROGRAMDATA") {
        dirs.push(PathBuf::from(program_data).join("Epic\\EpicGamesLauncher\\Data\\Manifests"));
    }

    let mut seen = std::collections::HashSet::new();
    dirs.retain(|dir| seen.insert(dir.to_string_lossy().replace('/', "\\").trim_end_matches('\\').to_lowercase()));
    dirs
}

#[cfg(windows)]
fn read_fortnite_manifests(dir: &std::path::Path) -> Vec<serde_json::Value> {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return Vec::new();
    };
    entries
        .flatten()
        .map(|entry| entry.path())
        .filter(|path| path.extension().and_then(|ext| ext.to_str()) == Some("item"))
        .filter_map(|path| match std::fs::read_to_string(&path).map(|c| serde_json::from_str::<serde_json::Value>(&c)) {
            Ok(Ok(manifest)) => Some(manifest),
            Ok(Err(error)) => {
                eprintln!("Invalid Epic manifest {}: {error}", path.display());
                None
            }
            Err(error) => {
                eprintln!("Cannot read Epic manifest {}: {error}", path.display());
                None
            }
        })
        .filter(is_fortnite_manifest)
        .collect()
}

/// `LauncherInstalled.dat` survives when the `.item` files are missing (e.g. after a launcher reset).
/// Shaped like a manifest so the frontend reads it the same way.
#[cfg(windows)]
fn read_launcher_installed() -> Vec<serde_json::Value> {
    let Some(program_data) = std::env::var_os("PROGRAMDATA") else {
        return Vec::new();
    };
    let path = std::path::PathBuf::from(program_data).join("Epic\\UnrealEngineLauncher\\LauncherInstalled.dat");
    let Some(data) = std::fs::read_to_string(path).ok().and_then(|c| serde_json::from_str::<serde_json::Value>(&c).ok()) else {
        return Vec::new();
    };
    data.get("InstallationList")
        .and_then(|list| list.as_array())
        .into_iter()
        .flatten()
        .map(|entry| {
            serde_json::json!({
                "AppName": entry.get("AppName").cloned().unwrap_or_default(),
                "DisplayName": entry.get("AppName").cloned().unwrap_or_default(),
                "InstallLocation": entry.get("InstallLocation").cloned().unwrap_or_default(),
                "AppVersionString": entry.get("AppVersion").cloned().unwrap_or_default(),
                "CatalogNamespace": "fn",
                "LaunchCommand": "",
                "LaunchExecutable": "FortniteGame/Binaries/Win64/FortniteLauncher.exe"
            })
        })
        .filter(is_fortnite_manifest)
        .collect()
}

/// The new Epic launcher (eglv2) keeps no `.item` files: it appends to `installations.jsonl`
/// under its AppDataPath (HKCU, default `%LOCALAPPDATA%\com.epicgames.eglv2`).
#[cfg(windows)]
fn eglv2_installations_path() -> Option<std::path::PathBuf> {
    use windows::Win32::System::Registry::HKEY_CURRENT_USER;
    read_reg_string(HKEY_CURRENT_USER, "SOFTWARE\\Epic Games\\EpicGamesLauncher", Some("AppDataPath"))
        .map(|dir| std::path::PathBuf::from(dir.trim()))
        .or_else(|| std::env::var_os("LOCALAPPDATA").map(|p| std::path::PathBuf::from(p).join("com.epicgames.eglv2")))
        .map(|dir| dir.join("installations.jsonl"))
}

#[cfg(windows)]
fn read_eglv2_installations() -> Vec<serde_json::Value> {
    eglv2_installations_path()
        .and_then(|path| std::fs::read_to_string(path).ok())
        .map(|content| parse_eglv2_installations(&content))
        .unwrap_or_default()
}

/// Journal: one JSON object per line, later lines replace earlier ones with the same installationId.
fn parse_eglv2_installations(content: &str) -> Vec<serde_json::Value> {
    let mut latest: Vec<(String, serde_json::Value)> = Vec::new();
    for entry in content.lines().filter_map(|line| serde_json::from_str::<serde_json::Value>(line).ok()) {
        let Some(id) = entry.get("installationId").and_then(|v| v.as_str()).map(str::to_string) else { continue };
        latest.retain(|(seen, _)| *seen != id);
        latest.push((id, entry));
    }
    latest
        .into_iter()
        .map(|(_, e)| e)
        .filter(|e| e.get("namespace").and_then(|v| v.as_str()) == Some("fn")
            && e.get("artifactId").and_then(|v| v.as_str()) == Some("Fortnite"))
        .map(|e| {
            let dir = e.get("dir").and_then(|v| v.as_str()).unwrap_or("").trim_end_matches(['/', '\\']).to_string();
            serde_json::json!({
                "AppName": "Fortnite",
                "DisplayName": "Fortnite",
                "InstallLocation": dir,
                "AppVersionString": e.get("version").cloned().unwrap_or_default(),
                "CatalogNamespace": "fn",
                "LaunchCommand": "",
                "LaunchExecutable": "FortniteGame/Binaries/Win64/FortniteLauncher.exe",
                "bIsIncompleteInstall": !e.get("complete").and_then(|v| v.as_bool()).unwrap_or(true)
            })
        })
        .filter(is_fortnite_manifest)
        .collect()
}

/// Last resort when no launcher data names the install: the usual folders on every drive.
#[cfg(windows)]
fn guess_fortnite_folders() -> Vec<serde_json::Value> {
    ('C'..='Z')
        .flat_map(|d| ["Epic Games\\Fortnite", "Program Files\\Epic Games\\Fortnite", "Games\\Fortnite", "Fortnite"]
            .map(|sub| format!("{d}:\\{sub}")))
        .filter(|location| std::path::Path::new(location).join(FORTNITE_CLIENT_EXE).is_file())
        .map(|location| serde_json::json!({
            "AppName": "Fortnite", "DisplayName": "Fortnite", "InstallLocation": location,
            "AppVersionString": "", "CatalogNamespace": "fn", "LaunchCommand": "",
            "LaunchExecutable": "FortniteGame/Binaries/Win64/FortniteLauncher.exe"
        }))
        .collect()
}

#[cfg(windows)]
const FORTNITE_CLIENT_EXE: &str = "FortniteGame\\Binaries\\Win64\\FortniteClient-Win64-Shipping.exe";

/// Several manifests can claim Fortnite (stale ones from an old drive or a reinstall).
/// Prefer one whose game files exist and that Epic marks complete; then any with files.
/// None when no candidate has the game on disk, so auto-detect reports "not found" instead of a dead path.
fn pick_fortnite_manifest(
    candidates: Vec<serde_json::Value>,
    has_client: impl Fn(&str) -> bool,
) -> Option<serde_json::Value> {
    let location = |m: &serde_json::Value| m.get("InstallLocation").and_then(|v| v.as_str()).unwrap_or("").to_string();
    let complete = |m: &serde_json::Value| !m.get("bIsIncompleteInstall").and_then(|v| v.as_bool()).unwrap_or(false);

    candidates
        .into_iter()
        .filter(|m| has_client(&location(m)))
        .max_by_key(|m| complete(m))
}

#[cfg(windows)]
#[command]
pub fn get_fortnite_manifest() -> Result<Option<serde_json::Value>, String> {
    let mut candidates: Vec<serde_json::Value> =
        epic_manifest_dirs().iter().flat_map(|dir| read_fortnite_manifests(dir)).collect();
    candidates.extend(read_eglv2_installations());
    candidates.extend(read_launcher_installed());
    let has_client = |location: &str| std::path::Path::new(location).join(FORTNITE_CLIENT_EXE).is_file();
    Ok(pick_fortnite_manifest(candidates, has_client)
        .or_else(|| pick_fortnite_manifest(guess_fortnite_folders(), has_client)))
}

/// What auto-detect looked at, for the "copy diagnostics" button when it finds nothing.
#[cfg(windows)]
#[command]
pub fn get_fortnite_detection_report() -> serde_json::Value {
    let describe = |found: &[serde_json::Value]| -> Vec<serde_json::Value> {
        found.iter().map(|m| {
            let location = m.get("InstallLocation").and_then(|v| v.as_str()).unwrap_or("");
            serde_json::json!({
                "location": location,
                "clientExists": std::path::Path::new(location).join(FORTNITE_CLIENT_EXE).is_file(),
                "incomplete": m.get("bIsIncompleteInstall").and_then(|v| v.as_bool()).unwrap_or(false)
            })
        }).collect()
    };
    let mut sources: Vec<serde_json::Value> = epic_manifest_dirs().iter().map(|dir| {
        serde_json::json!({ "path": dir.display().to_string(), "exists": dir.is_dir(), "fortnite": describe(&read_fortnite_manifests(dir)) })
    }).collect();
    let installed_dat = std::env::var_os("PROGRAMDATA")
        .map(|p| std::path::PathBuf::from(p).join("Epic\\UnrealEngineLauncher\\LauncherInstalled.dat"));
    sources.push(serde_json::json!({
        "path": installed_dat.as_ref().map(|p| p.display().to_string()),
        "exists": installed_dat.as_ref().is_some_and(|p| p.is_file()),
        "fortnite": describe(&read_launcher_installed())
    }));
    let eglv2 = eglv2_installations_path();
    sources.push(serde_json::json!({
        "path": eglv2.as_ref().map(|p| p.display().to_string()),
        "exists": eglv2.as_ref().is_some_and(|p| p.is_file()),
        "fortnite": describe(&read_eglv2_installations())
    }));
    let picked = get_fortnite_manifest().ok().flatten()
        .and_then(|m| m.get("InstallLocation").cloned());
    serde_json::json!({ "sources": sources, "picked": picked })
}

fn is_fortnite_manifest(manifest: &serde_json::Value) -> bool {
    ["AppName", "DisplayName"].iter().any(|key| {
        manifest.get(key).and_then(|value| value.as_str())
            .is_some_and(|name| name.eq_ignore_ascii_case("Fortnite"))
    }) && manifest.get("InstallLocation").and_then(|value| value.as_str())
        .is_some_and(|location| !location.trim().is_empty())
}

#[cfg(test)]
mod manifest_tests {
    use super::{is_fortnite_manifest, parse_eglv2_installations, pick_fortnite_manifest};
    use serde_json::json;

    #[test]
    fn reads_the_latest_fortnite_entry_from_the_eglv2_journal() {
        let journal = r#"{"version":1,"entries":3}
{"installationId":"A","complete":true,"dir":"C:\\Old","namespace":"fn","artifactId":"Fortnite","version":"44.00"}
{"installationId":"S","complete":true,"dir":"C:/Epic Games/Fortnite/","namespace":"fn","artifactId":"aa31f9e9"}
{"installationId":"A","complete":false,"dir":"C:\\Epic Games\\Fortnite","namespace":"fn","artifactId":"Fortnite","version":"44.10"}"#;
        let found = parse_eglv2_installations(journal);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0]["InstallLocation"], "C:\\Epic Games\\Fortnite");
        assert_eq!(found[0]["AppVersionString"], "44.10");
        assert_eq!(found[0]["bIsIncompleteInstall"], true);
    }

    #[test]
    fn prefers_a_complete_install_whose_files_exist() {
        let stale = json!({"AppName": "Fortnite", "InstallLocation": "C:\\Old\\Fortnite"});
        let partial = json!({"AppName": "Fortnite", "InstallLocation": "E:\\Fortnite", "bIsIncompleteInstall": true});
        let good = json!({"AppName": "Fortnite", "InstallLocation": "D:\\Games\\Fortnite"});
        let exists = |loc: &str| loc != "C:\\Old\\Fortnite";

        let picked = pick_fortnite_manifest(vec![stale.clone(), partial.clone(), good.clone()], exists);
        assert_eq!(picked, Some(good));
        // Only incomplete installs on disk: still better than a stale path.
        assert_eq!(pick_fortnite_manifest(vec![stale.clone(), partial.clone()], exists), Some(partial));
        // Nothing on disk: report not found rather than a path without the game.
        assert_eq!(pick_fortnite_manifest(vec![stale.clone()], |_| false), None);
        assert_eq!(pick_fortnite_manifest(vec![], |_| true), None);
    }

    #[test]
    fn launcher_installed_entries_of_other_games_are_not_fortnite() {
        // Shape read_launcher_installed builds: DisplayName mirrors AppName.
        assert!(!is_fortnite_manifest(&json!({"AppName": "Sugar", "DisplayName": "Sugar", "InstallLocation": "D:/Games/rocketleague"})));
        assert!(is_fortnite_manifest(&json!({"AppName": "Fortnite", "DisplayName": "Fortnite", "InstallLocation": "D:/Games/Fortnite"})));
    }

    #[test]
    fn identifies_fortnite_without_relying_on_its_display_name() {
        assert!(is_fortnite_manifest(&json!({"AppName": "Fortnite", "DisplayName": "Changed", "InstallLocation": "D:\\Games\\Fortnite"})));
        assert!(is_fortnite_manifest(&json!({"DisplayName": "FORTNITE", "InstallLocation": "D:\\Games\\Fortnite"})));
        assert!(!is_fortnite_manifest(&json!({"AppName": "Fortnite", "InstallLocation": ""})));
        assert!(!is_fortnite_manifest(&json!({"AppName": "AnotherGame", "InstallLocation": "D:\\Games"})));
    }
}

#[command]
pub fn get_locale() -> String {
    sys_locale::get_locale()
        .and_then(|locale| locale.split(['_', '-']).next().map(|s| s.to_string()))
        .unwrap_or_else(|| "".to_string())
}

#[cfg(windows)]
#[command]
pub fn get_disk_space(dir: String) -> Result<DiskSpace, String> {
    let path = Path::new(&dir);

    match (fs2::total_space(path), fs2::available_space(path)) {
        (Ok(total), Ok(available)) => {
            let disk_space = DiskSpace { total, available };

            Ok(disk_space)
        }
        (Err(e), _) | (_, Err(e)) => Err(e.to_string()),
    }
}

/// True when Windows autostart launched the app (the autostart entry passes `--minimized`).
#[cfg(desktop)]
#[command]
pub fn launched_by_autostart() -> bool {
    std::env::args().any(|arg| arg == "--minimized")
}

#[cfg(desktop)]
#[command]
pub fn set_tray_visibility(app: AppHandle, visible: bool) -> bool {
    system_tray::set_visibility(app, visible)
}

#[cfg(windows)]
#[command]
pub fn get_tracked_apps() -> Result<Vec<TrackedApp>, String> {
    app_monitor::get_tracked_apps()
}

#[cfg(windows)]
#[command]
pub async fn launch_app(app: AppHandle, launch_data: LaunchData) -> Result<u32, String> {
    if !launch_data.pre_launch_command.is_empty() {
        let pre_launch_result = execute_pre_launch_command(&app, &launch_data).await;
        if let Err(e) = pre_launch_result {
            return Err(format!("Pre-launch command failed: {}", e));
        }
    }

    let pid = launch_application(&app, &launch_data).await?;

    app_monitor::track_app(pid, &launch_data.game_id);
    app_monitor::emit_app_state_changed(&app, pid, &launch_data.game_id, AppState::Running);

    Ok(pid)
}

#[cfg(windows)]
#[command]
pub async fn stop_app(_app: AppHandle, app_id: String) -> Result<bool, String> {
    app_monitor::stop_app(&app_id)
}

#[cfg(desktop)]
#[command]
pub async fn connect_discord_rpc() {
    discord_rpc::connect("1579283591983145062");
}

#[cfg(desktop)]
#[command]
pub async fn update_discord_rpc(details: Option<String>, state: Option<String>) {
    discord_rpc::update_activity(details.as_deref(), state.as_deref())
}

#[cfg(desktop)]
#[command]
pub async fn disconnect_discord_rpc() {
    discord_rpc::disconnect()
}

#[cfg(windows)]
#[command]
pub async fn run_legendary(
    app: AppHandle,
    config_path: String,
    args: Vec<String>,
) -> Result<CommandOutput, String> {
    legendary::run_legendary(&app, &config_path, &args).await
}

#[cfg(windows)]
#[command]
pub async fn start_legendary_stream(
    app: AppHandle,
    config_path: String,
    stream_id: String,
    args: Vec<String>,
) -> Result<String, String> {
    legendary::start_legendary_stream(&app, &config_path, &stream_id, &args).await
}

#[cfg(windows)]
#[command]
pub async fn stop_legendary_stream(
    stream_id: String,
    force_kill_all: bool,
) -> Result<bool, String> {
    legendary::stop_legendary_stream(&stream_id, force_kill_all).await
}

#[cfg(windows)]
async fn execute_pre_launch_command(
    app: &AppHandle,
    launch_data: &LaunchData,
) -> Result<(), String> {
    let shell = app.shell();

    let command_parts = shlex::split(&launch_data.pre_launch_command)
        .ok_or_else(|| "Invalid command format".to_string())?;

    if command_parts.is_empty() {
        return Ok(());
    }

    let program = &command_parts[0];
    let args = if command_parts.len() > 1 {
        command_parts[1..].to_vec()
    } else {
        vec![]
    };

    let mut command = shell.command(program).args(args);

    if !launch_data.working_directory.is_empty()
        && Path::new(&launch_data.working_directory).exists()
    {
        command = command.current_dir(&launch_data.working_directory);
    }

    for (key, value) in &launch_data.environment {
        command = command.env(key, value);
    }

    if launch_data.pre_launch_wait {
        let (mut rx, _child) = command.spawn().map_err(|e| e.to_string())?;

        while let Some(event) = rx.recv().await {
            match event {
                tauri_plugin_shell::process::CommandEvent::Terminated(payload) => {
                    if payload.code.unwrap_or(1) != 0 {
                        return Err(format!(
                            "Pre-launch command exited with code: {:?}",
                            payload.code
                        ));
                    }
                    return Ok(());
                }
                tauri_plugin_shell::process::CommandEvent::Error(error) => {
                    return Err(format!("Pre-launch command error: {}", error));
                }
                _ => continue,
            }
        }
    } else {
        let (_rx, _child) = command.spawn().map_err(|e| e.to_string())?;
    }

    Ok(())
}

#[cfg(windows)]
async fn launch_application(app: &AppHandle, launch_data: &LaunchData) -> Result<u32, String> {
    let shell = app.shell();

    let executable_path = Path::new(&launch_data.game_directory).join(&launch_data.game_executable);

    if !executable_path.exists() {
        return Err(format!(
            "App executable not found: {}",
            executable_path.display()
        ));
    }

    let mut command = shell
        .command(executable_path.to_string_lossy().to_string())
        .args(&launch_data.game_parameters)
        .args(&launch_data.user_parameters)
        .args(&launch_data.egl_parameters);

    if !launch_data.working_directory.is_empty()
        && Path::new(&launch_data.working_directory).exists()
    {
        command = command.current_dir(&launch_data.working_directory);
    }

    for (key, value) in &launch_data.environment {
        command = command.env(key, value);
    }

    let (_rx, child) = command.spawn().map_err(|e| e.to_string())?;

    let pid = child.pid();

    Ok(pid)
}

#[cfg(windows)]
#[command]
pub fn send_native_notification(app: AppHandle, title: String, body: String) -> Result<(), String> {
    crate::windows_notifications::show(&app, &title, &body)
}

#[cfg(windows)]
fn epic_launcher_candidates() -> Vec<std::path::PathBuf> {
    use std::path::PathBuf;

    let mut paths = Vec::new();

    // Protocol handler: "C:\...\EpicGamesLauncher.exe" %1
    if let Some(exe) = read_epic_protocol_exe() {
        paths.push(exe);
    }

    let program_files = std::env::var_os("ProgramFiles").map(PathBuf::from);
    let program_files_x86 = std::env::var_os("ProgramFiles(x86)").map(PathBuf::from);
    for root in [program_files_x86, program_files].into_iter().flatten() {
        paths.push(
            root.join("Epic Games\\Launcher\\Portal\\Binaries\\Win64\\EpicGamesLauncher.exe"),
        );
        paths.push(
            root.join("Epic Games\\Launcher\\Portal\\Binaries\\Win32\\EpicGamesLauncher.exe"),
        );
    }

    paths
}

/// Reads a REG_SZ value (`None` name = the key's default value).
#[cfg(windows)]
fn read_reg_string(
    root: windows::Win32::System::Registry::HKEY,
    subkey: &str,
    name: Option<&str>,
) -> Option<String> {
    use std::os::windows::ffi::OsStringExt;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::ERROR_SUCCESS;
    use windows::Win32::System::Registry::{RegCloseKey, RegOpenKeyExW, RegQueryValueExW, KEY_READ, REG_VALUE_TYPE};

    let subkey: Vec<u16> = subkey.encode_utf16().chain(Some(0)).collect();
    let name: Option<Vec<u16>> = name.map(|n| n.encode_utf16().chain(Some(0)).collect());
    let name_ptr = name.as_ref().map_or(PCWSTR::null(), |n| PCWSTR(n.as_ptr()));

    unsafe {
        let mut hkey = std::mem::zeroed();
        if RegOpenKeyExW(root, PCWSTR(subkey.as_ptr()), Some(0), KEY_READ, &mut hkey) != ERROR_SUCCESS {
            return None;
        }

        let mut kind = REG_VALUE_TYPE::default();
        let mut size = 0u32;
        let _ = RegQueryValueExW(hkey, name_ptr, None, Some(&mut kind), None, Some(&mut size));
        if size == 0 {
            let _ = RegCloseKey(hkey);
            return None;
        }

        let mut buf = vec![0u8; size as usize];
        let status = RegQueryValueExW(hkey, name_ptr, None, Some(&mut kind), Some(buf.as_mut_ptr()), Some(&mut size));
        let _ = RegCloseKey(hkey);
        if status != ERROR_SUCCESS {
            return None;
        }

        let wide: Vec<u16> = buf
            .chunks_exact(2)
            .map(|c| u16::from_le_bytes([c[0], c[1]]))
            .take_while(|c| *c != 0)
            .collect();
        Some(std::ffi::OsString::from_wide(&wide).to_string_lossy().to_string())
    }
}

#[cfg(windows)]
fn read_epic_protocol_exe() -> Option<std::path::PathBuf> {
    use windows::Win32::System::Registry::HKEY_CLASSES_ROOT;

    let value = read_reg_string(HKEY_CLASSES_ROOT, "com.epicgames.launcher\\shell\\open\\command", None)?;

    // "D:\Epic Games\...\EpicGamesLauncher.exe" %1
    let trimmed = value.trim();
    let exe = if let Some(rest) = trimmed.strip_prefix('"') {
        rest.split('"').next().unwrap_or("").to_string()
    } else {
        trimmed.split_whitespace().next().unwrap_or("").to_string()
    };

    let path = std::path::PathBuf::from(exe);
    path.is_file().then_some(path)
}

/// Opens a custom URL protocol via the OS (e.g. Epic Games Launcher deep links).
/// When Epic is closed, protocol-only opens often no-op — launch the exe with the URI.
#[cfg(windows)]
#[command]
pub fn open_protocol_url(url: String) -> Result<(), String> {
    use std::os::windows::ffi::OsStrExt;
    use windows::core::PCWSTR;
    use windows::Win32::Foundation::HWND;
    use windows::Win32::UI::Shell::ShellExecuteW;
    use windows::Win32::UI::WindowsAndMessaging::SW_SHOWNORMAL;

    if !(url.starts_with("com.epicgames.launcher://")
        || url.starts_with("https://")
        || url.starts_with("http://"))
    {
        return Err("unsupported url scheme".into());
    }

    if url.starts_with("com.epicgames.launcher://") {
        for exe in epic_launcher_candidates() {
            if !exe.is_file() {
                continue;
            }
            // Starts Epic if closed, and hands it the deep link when already running.
            match std::process::Command::new(&exe).arg(&url).spawn() {
                Ok(_) => return Ok(()),
                Err(_) => continue,
            }
        }
    }

    let open: Vec<u16> = std::ffi::OsStr::new("open")
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();
    let wide: Vec<u16> = std::ffi::OsStr::new(&url)
        .encode_wide()
        .chain(std::iter::once(0))
        .collect();

    let result = unsafe {
        ShellExecuteW(
            Some(HWND::default()),
            PCWSTR(open.as_ptr()),
            PCWSTR(wide.as_ptr()),
            PCWSTR::null(),
            PCWSTR::null(),
            SW_SHOWNORMAL,
        )
    };

    if (result.0 as usize) <= 32 {
        return Err(format!("failed to open url (ShellExecute={})", result.0 as usize));
    }
    Ok(())
}
