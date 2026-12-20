use crate::core::audio_controller;
use crate::core::dnd_controller;
use crate::core::profile_manager::{is_protected_process, normalize_process_name, Profile};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::path::Path;
use std::process::Command;
use std::time::{Duration, Instant};
use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};
use tauri::AppHandle;
use tauri_plugin_opener::OpenerExt;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RunningApp {
    pub name: String,
    pub exe_path: String,
    pub pid: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SwitchResult {
    pub profile_id: String,
    pub profile_name: String,
    pub apps_launched: Vec<String>,
    pub apps_skipped: Vec<String>,
    pub apps_closed: Vec<String>,
    pub urls_opened: usize,
    pub audio_switched_to: Option<String>,
    pub volume_set_to: Option<u8>,
    pub dnd_status: Option<String>,
    pub warnings: Vec<String>,
}

/// Lists currently running non-system applications that have a valid executable path.
pub fn list_running_apps() -> Vec<RunningApp> {
    let mut sys = System::new();
    sys.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing().with_exe(UpdateKind::OnlyIfNotSet),
    );

    let mut seen: HashMap<String, RunningApp> = HashMap::new();

    for (pid, proc_) in sys.processes() {
        let name = proc_.name().to_string_lossy().to_string();
        if name.is_empty() || is_protected_process(&name) {
            continue;
        }

        let Some(exe) = proc_.exe() else {
            continue;
        };
        let exe_path = exe.to_string_lossy().to_string();
        if exe_path.is_empty() {
            continue;
        }

        // Skip Windows system directory executables to keep list clean and safe
        let lower_path = exe_path.to_lowercase();
        if lower_path.starts_with("c:\\windows\\system32\\")
            || lower_path.starts_with("c:\\windows\\syswow64\\")
        {
            continue;
        }

        let key = normalize_process_name(&name);
        seen.entry(key).or_insert_with(|| RunningApp {
            name,
            exe_path,
            pid: pid.as_u32(),
        });
    }

    let mut apps: Vec<RunningApp> = seen.into_values().collect();
    apps.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    apps
}

#[cfg(windows)]
mod win_proc {
    use std::collections::HashSet;
    use windows::Win32::Foundation::{CloseHandle, BOOL, HWND, LPARAM, WPARAM};
    use windows::Win32::System::Threading::{OpenProcess, TerminateProcess, PROCESS_TERMINATE};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetWindowThreadProcessId, PostMessageW, WM_CLOSE,
    };

    struct EnumContext {
        target_pids: HashSet<u32>,
        sent_count: usize,
    }

    unsafe extern "system" fn enum_window_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let ctx = &mut *(lparam.0 as *mut EnumContext);
        let mut window_pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, Some(&mut window_pid));

        if ctx.target_pids.contains(&window_pid) {
            if PostMessageW(hwnd, WM_CLOSE, WPARAM(0), LPARAM(0)).is_ok() {
                ctx.sent_count += 1;
            }
        }
        BOOL(1)
    }

    /// Sends WM_CLOSE to all windows owned by the given PIDs (graceful close).
    pub fn send_wm_close(pids: &[u32]) -> usize {
        if pids.is_empty() {
            return 0;
        }
        let mut ctx = EnumContext {
            target_pids: pids.iter().copied().collect(),
            sent_count: 0,
        };
        unsafe {
            let _ = EnumWindows(
                Some(enum_window_proc),
                LPARAM(&mut ctx as *mut EnumContext as isize),
            );
        }
        ctx.sent_count
    }

    /// Forcefully terminates a process by PID if graceful WM_CLOSE did not succeed and user opted in.
    pub fn force_terminate_pid(pid: u32) -> bool {
        unsafe {
            let Ok(handle) = OpenProcess(PROCESS_TERMINATE, false, pid) else {
                return false;
            };
            let ok = TerminateProcess(handle, 1).is_ok();
            let _ = CloseHandle(handle);
            ok
        }
    }
}

#[cfg(not(windows))]
mod win_proc {
    pub fn send_wm_close(_pids: &[u32]) -> usize {
        0
    }
    pub fn force_terminate_pid(_pid: u32) -> bool {
        false
    }
}

/// Safely closes target processes: WM_CLOSE first, optional force termination only if unresponsive.
fn close_target_apps(profile: &Profile, warnings: &mut Vec<String>) -> Vec<String> {
    if profile.close_apps.is_empty() {
        return vec![];
    }

    let mut sys = System::new();
    sys.refresh_processes(ProcessesToUpdate::All, true);

    struct PendingClose {
        display_name: String,
        pids: Vec<u32>,
        force_if_unresponsive: bool,
    }

    let mut pending: Vec<PendingClose> = Vec::new();
    let mut all_target_pids: Vec<u32> = Vec::new();

    for item in &profile.close_apps {
        if is_protected_process(&item.process_name) {
            warnings.push(format!(
                "Protected system process '{}' was skipped for safety.",
                item.process_name
            ));
            continue;
        }

        let target_norm = normalize_process_name(&item.process_name);
        let matching_pids: Vec<u32> = sys
            .processes()
            .iter()
            .filter_map(|(pid, proc_)| {
                let proc_norm = normalize_process_name(&proc_.name().to_string_lossy());
                if proc_norm == target_norm {
                    Some(pid.as_u32())
                } else {
                    None
                }
            })
            .collect();

        if !matching_pids.is_empty() {
            all_target_pids.extend(&matching_pids);
            pending.push(PendingClose {
                display_name: item.process_name.clone(),
                pids: matching_pids,
                force_if_unresponsive: item.force_if_unresponsive,
            });
        }
    }

    if pending.is_empty() {
        return vec![];
    }

    // 1. Graceful close via WM_CLOSE
    win_proc::send_wm_close(&all_target_pids);

    // 2. Wait up to 2.4s for processes to exit cleanly
    let deadline = Instant::now() + Duration::from_millis(2400);
    while Instant::now() < deadline {
        std::thread::sleep(Duration::from_millis(200));
        sys.refresh_processes(ProcessesToUpdate::All, true);

        let any_alive = all_target_pids
            .iter()
            .any(|&pid| sys.process(Pid::from_u32(pid)).is_some());
        if !any_alive {
            break;
        }
    }

    // 3. Verify results; optionally force-close unresponsive apps if allowed by user
    sys.refresh_processes(ProcessesToUpdate::All, true);
    let mut closed_names = Vec::new();

    for entry in pending {
        let still_alive: Vec<u32> = entry
            .pids
            .iter()
            .copied()
            .filter(|&pid| sys.process(Pid::from_u32(pid)).is_some())
            .collect();

        if still_alive.is_empty() {
            closed_names.push(entry.display_name);
        } else if entry.force_if_unresponsive {
            let mut forced_ok = true;
            for pid in still_alive {
                if !win_proc::force_terminate_pid(pid) {
                    if let Some(proc_) = sys.process(Pid::from_u32(pid)) {
                        if !proc_.kill() {
                            forced_ok = false;
                        }
                    }
                }
            }
            if forced_ok {
                closed_names.push(entry.display_name);
            } else {
                warnings.push(format!(
                    "Could not terminate '{}' (insufficient permissions).",
                    entry.display_name
                ));
            }
        } else {
            warnings.push(format!(
                "'{}' did not respond to graceful close (force close disabled).",
                entry.display_name
            ));
        }
    }

    closed_names
}

/// Launches profile executables and shortcuts (.exe, .lnk, .bat, .cmd) in parallel (non-blocking)
/// and optionally skips already running apps.
fn launch_target_apps(
    app: &AppHandle,
    profile: &Profile,
    warnings: &mut Vec<String>,
) -> (Vec<String>, Vec<String>) {
    if profile.launch_apps.is_empty() {
        return (vec![], vec![]);
    }

    let mut running_names: HashSet<String> = HashSet::new();
    let mut running_paths: HashSet<String> = HashSet::new();

    if profile.launch_apps.iter().any(|item| item.skip_if_running) {
        let mut sys = System::new();
        sys.refresh_processes_specifics(
            ProcessesToUpdate::All,
            true,
            ProcessRefreshKind::nothing().with_exe(UpdateKind::OnlyIfNotSet),
        );
        for proc_ in sys.processes().values() {
            running_names.insert(normalize_process_name(&proc_.name().to_string_lossy()));
            if let Some(exe) = proc_.exe() {
                running_paths.insert(exe.to_string_lossy().to_lowercase());
            }
        }
    }

    let mut launched = Vec::new();
    let mut skipped = Vec::new();

    // Launch all apps concurrently without blocking.
    for item in &profile.launch_apps {
        let exe_path = Path::new(&item.path);
        if !exe_path.exists() {
            warnings.push(format!(
                "App '{}' not found at '{}'.",
                item.name, item.path
            ));
            continue;
        }

        let ext = exe_path
            .extension()
            .and_then(|e| e.to_str())
            .map(|e| e.to_lowercase())
            .unwrap_or_default();

        if item.skip_if_running {
            let path_lower = item.path.to_lowercase();
            let file_name_norm = exe_path
                .file_name()
                .and_then(|n| n.to_str())
                .map(normalize_process_name)
                .unwrap_or_default();
            let stem_norm = exe_path
                .file_stem()
                .and_then(|n| n.to_str())
                .map(normalize_process_name)
                .unwrap_or_default();

            if running_paths.contains(&path_lower)
                || (!file_name_norm.is_empty() && running_names.contains(&file_name_norm))
                || (ext == "lnk" && !stem_norm.is_empty() && running_names.contains(&stem_norm))
            {
                skipped.push(item.name.clone());
                continue;
            }
        }

        // Windows shortcuts (.lnk), scripts (.bat/.cmd), or non-exe files must be launched
        // via ShellExecute (opener::open_path) instead of CreateProcess (Command::spawn).
        if ext != "exe" {
            match app.opener().open_path(&item.path, None::<&str>) {
                Ok(()) => launched.push(item.name.clone()),
                Err(err) => warnings.push(format!("Failed to launch '{}': {err}", item.name)),
            }
            continue;
        }

        let mut cmd = Command::new(exe_path);
        if !item.args.is_empty() {
            cmd.args(&item.args);
        }
        if let Some(parent_dir) = exe_path.parent() {
            if parent_dir.exists() {
                cmd.current_dir(parent_dir);
            }
        }

        match cmd.spawn() {
            Ok(_) => launched.push(item.name.clone()),
            Err(err) => {
                // Fallback to ShellExecute on os error 193 (non-Win32) or 740 (elevation required)
                let code = err.raw_os_error();
                if matches!(code, Some(193) | Some(740)) {
                    match app.opener().open_path(&item.path, None::<&str>) {
                        Ok(()) => launched.push(item.name.clone()),
                        Err(open_err) => {
                            warnings.push(format!("Failed to launch '{}': {open_err}", item.name))
                        }
                    }
                } else {
                    warnings.push(format!("Failed to launch '{}': {err}", item.name));
                }
            }
        }
    }

    (launched, skipped)
}

/// Executes all actions configured in a profile and returns a detailed activity summary.
pub fn execute_profile(app: &AppHandle, profile: &Profile) -> SwitchResult {
    let mut warnings: Vec<String> = Vec::new();

    // 1. Safely close unwanted apps
    let apps_closed = close_target_apps(profile, &mut warnings);

    // 2. Launch target apps in parallel (non-blocking)
    let (apps_launched, apps_skipped) = launch_target_apps(app, profile, &mut warnings);

    // 3. Open URLs in default browser
    let mut urls_opened: usize = 0;
    for url in &profile.urls {
        let trimmed = url.trim();
        if trimmed.is_empty() {
            continue;
        }
        match app.opener().open_url(trimmed, None::<&str>) {
            Ok(()) => urls_opened += 1,
            Err(err) => warnings.push(format!("Failed to open URL '{trimmed}': {err}")),
        }
    }

    // 4. Switch default audio output device
    let mut audio_switched_to: Option<String> = None;
    if let Some(ref device_id) = profile.audio_device_id {
        if !device_id.trim().is_empty() {
            match audio_controller::set_default_audio_device(device_id) {
                Ok(()) => {
                    audio_switched_to = profile
                        .audio_device_name
                        .clone()
                        .or_else(|| Some("Audio Device".to_string()));
                }
                Err(err) => warnings.push(err),
            }
        }
    }

    // 5. Adjust master volume if configured
    let mut volume_set_to: Option<u8> = None;
    if let Some(vol) = profile.volume {
        let target_dev = profile.audio_device_id.as_deref();
        match audio_controller::set_volume(target_dev, vol) {
            Ok(()) => volume_set_to = Some(vol.min(100)),
            Err(err) => warnings.push(err),
        }
    }

    // 6. Toggle Focus Assist / Do Not Disturb if configured
    let dnd_status = match dnd_controller::set_focus_assist(&profile.dnd_mode) {
        Ok(status) => status,
        Err(err) => {
            warnings.push(err);
            None
        }
    };

    SwitchResult {
        profile_id: profile.id.clone(),
        profile_name: profile.name.clone(),
        apps_launched,
        apps_skipped,
        apps_closed,
        urls_opened,
        audio_switched_to,
        volume_set_to,
        dnd_status,
        warnings,
    }
}
