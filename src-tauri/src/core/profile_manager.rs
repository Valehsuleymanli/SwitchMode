use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;

/// Critical Windows system processes that SwitchMode will NEVER close.
pub const PROTECTED_PROCESSES: &[&str] = &[
    "system",
    "registry",
    "memory compression",
    "idle",
    "smss.exe",
    "csrss.exe",
    "wininit.exe",
    "winlogon.exe",
    "services.exe",
    "lsass.exe",
    "svchost.exe",
    "dwm.exe",
    "explorer.exe",
    "fontdrvhost.exe",
    "sihost.exe",
    "taskhostw.exe",
    "ctfmon.exe",
    "runtimebroker.exe",
    "searchhost.exe",
    "searchindexer.exe",
    "startmenuexperiencehost.exe",
    "shellexperiencehost.exe",
    "textinputhost.exe",
    "audiodg.exe",
    "conhost.exe",
    "spoolsv.exe",
    "msmpeng.exe",
    "securityhealthservice.exe",
    "securityhealthsystray.exe",
    "taskmgr.exe",
    "dllhost.exe",
    "lsaiso.exe",
    "wudfhost.exe",
    "switchmode.exe",
];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppLaunchItem {
    pub name: String,
    pub path: String,
    #[serde(default)]
    pub args: Vec<String>,
    #[serde(default = "default_true")]
    pub skip_if_running: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppCloseItem {
    pub process_name: String,
    #[serde(default)]
    pub force_if_unresponsive: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum DndMode {
    Unchanged,
    Enable,
    Disable,
}

impl Default for DndMode {
    fn default() -> Self {
        DndMode::Unchanged
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Profile {
    pub id: String,
    pub name: String,
    pub icon: String,
    pub color: String,
    #[serde(default)]
    pub launch_apps: Vec<AppLaunchItem>,
    #[serde(default)]
    pub close_apps: Vec<AppCloseItem>,
    #[serde(default)]
    pub urls: Vec<String>,
    #[serde(default)]
    pub audio_device_id: Option<String>,
    #[serde(default)]
    pub audio_device_name: Option<String>,
    #[serde(default)]
    pub volume: Option<u8>,
    #[serde(default)]
    pub dnd_mode: DndMode,
    #[serde(default)]
    pub shortcut: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    #[serde(default = "default_language")]
    pub language: String,
    #[serde(default = "default_theme")]
    pub theme: String,
    #[serde(default = "default_true")]
    pub minimize_to_tray: bool,
    #[serde(default)]
    pub active_profile_id: Option<String>,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            language: default_language(),
            theme: default_theme(),
            minimize_to_tray: true,
            active_profile_id: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppConfig {
    #[serde(default = "default_version")]
    pub version: u32,
    #[serde(default)]
    pub settings: AppSettings,
    pub profiles: Vec<Profile>,
}

fn default_true() -> bool {
    true
}

fn default_language() -> String {
    "az".to_string()
}

fn default_theme() -> String {
    "dark".to_string()
}

fn default_version() -> u32 {
    1
}

/// Checks whether a process name is on the hard-coded Windows critical safelist.
pub fn is_protected_process(process_name: &str) -> bool {
    let normalized = normalize_process_name(process_name);
    let without_exe = normalized.strip_suffix(".exe").unwrap_or(&normalized);

    PROTECTED_PROCESSES.iter().any(|&protected| {
        let protected_no_exe = protected.strip_suffix(".exe").unwrap_or(protected);
        normalized == protected || without_exe == protected_no_exe
    })
}

pub fn normalize_process_name(name: &str) -> String {
    let trimmed = name.trim().to_lowercase();
    if trimmed.is_empty() {
        return trimmed;
    }
    if trimmed.ends_with(".exe") {
        trimmed
    } else {
        format!("{trimmed}.exe")
    }
}

pub fn protected_process_list() -> Vec<String> {
    PROTECTED_PROCESSES.iter().map(|s| (*s).to_string()).collect()
}

/// Returns `%APPDATA%\SwitchMode\profiles.json` on Windows.
pub fn config_file_path() -> Result<PathBuf, String> {
    let base_dir = std::env::var("APPDATA")
        .map(PathBuf::from)
        .or_else(|_| std::env::var("USERPROFILE").map(|p| PathBuf::from(p).join(".config")))
        .map_err(|_| "Could not resolve %APPDATA% or %USERPROFILE% directory.".to_string())?;

    let app_dir = base_dir.join("SwitchMode");
    if !app_dir.exists() {
        fs::create_dir_all(&app_dir)
            .map_err(|e| format!("Failed to create config directory '{}': {e}", app_dir.display()))?;
    }

    Ok(app_dir.join("profiles.json"))
}

/// Generates a clean initial configuration with no pre-populated profiles.
pub fn default_config() -> AppConfig {
    AppConfig {
        version: 1,
        settings: AppSettings::default(),
        profiles: vec![],
    }
}

/// Validates and sanitizes a profile before saving.
pub fn validate_and_sanitize_profile(profile: &mut Profile) -> Result<(), String> {
    profile.name = profile.name.trim().to_string();
    if profile.name.is_empty() {
        return Err("Profile name cannot be empty.".to_string());
    }

    if profile.id.trim().is_empty() {
        profile.id = uuid::Uuid::new_v4().to_string();
    }

    if let Some(vol) = profile.volume {
        if vol > 100 {
            profile.volume = Some(100);
        }
    }

    // Sanitize launch apps
    profile.launch_apps.retain(|item| !item.path.trim().is_empty());
    for item in &mut profile.launch_apps {
        item.path = item.path.trim().to_string();
        item.name = item.name.trim().to_string();
        if item.name.is_empty() {
            item.name = PathBuf::from(&item.path)
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("App")
                .to_string();
        }
    }

    // Validate close apps against critical system process safelist
    let mut sanitized_close = Vec::with_capacity(profile.close_apps.len());
    for mut item in profile.close_apps.drain(..) {
        let trimmed = item.process_name.trim().to_string();
        if trimmed.is_empty() {
            continue;
        }
        if is_protected_process(&trimmed) {
            return Err(format!(
                "Protected system process '{}' cannot be added to close list.",
                trimmed
            ));
        }
        item.process_name = normalize_process_name(&trimmed);
        if !sanitized_close
            .iter()
            .any(|existing: &AppCloseItem| existing.process_name == item.process_name)
        {
            sanitized_close.push(item);
        }
    }
    profile.close_apps = sanitized_close;

    // Sanitize URLs
    let mut sanitized_urls = Vec::with_capacity(profile.urls.len());
    for raw in profile.urls.drain(..) {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            continue;
        }
        let normalized = if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
            trimmed.to_string()
        } else {
            format!("https://{trimmed}")
        };
        if !sanitized_urls.contains(&normalized) {
            sanitized_urls.push(normalized);
        }
    }
    profile.urls = sanitized_urls;

    // Normalize optional shortcut
    if let Some(ref sc) = profile.shortcut {
        let trimmed = sc.trim().to_string();
        if trimmed.is_empty() {
            profile.shortcut = None;
        } else {
            profile.shortcut = Some(trimmed);
        }
    }

    Ok(())
}

/// Loads configuration from `%APPDATA%\SwitchMode\profiles.json`, or creates defaults if missing.
pub fn load_config() -> Result<AppConfig, String> {
    let path = config_file_path()?;
    if !path.exists() {
        let cfg = default_config();
        save_config(&cfg)?;
        return Ok(cfg);
    }

    let content = fs::read_to_string(&path)
        .map_err(|e| format!("Failed to read config file '{}': {e}", path.display()))?;

    match serde_json::from_str::<AppConfig>(&content) {
        Ok(cfg) => Ok(cfg),
        Err(_) => {
            // Back up corrupted config and restore defaults safely instead of crashing
            let backup_path = path.with_extension("json.bak");
            let _ = fs::copy(&path, &backup_path);
            let cfg = default_config();
            save_config(&cfg)?;
            Ok(cfg)
        }
    }
}

/// Persists configuration safely using a temporary file and atomic rename.
pub fn save_config(config: &AppConfig) -> Result<(), String> {
    let path = config_file_path()?;
    let json = serde_json::to_string_pretty(config)
        .map_err(|e| format!("Failed to serialize configuration: {e}"))?;

    let tmp_path = path.with_extension("json.tmp");
    fs::write(&tmp_path, &json)
        .map_err(|e| format!("Failed to write temporary config '{}': {e}", tmp_path.display()))?;

    if let Err(rename_err) = fs::rename(&tmp_path, &path) {
        // Fallback for Windows when target exists on certain filesystems
        fs::write(&path, &json).map_err(|write_err| {
            format!("Failed to save config (rename: {rename_err}, write: {write_err})")
        })?;
        let _ = fs::remove_file(&tmp_path);
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn protected_processes_are_blocked() {
        assert!(is_protected_process("explorer.exe"));
        assert!(is_protected_process("EXPLORER"));
        assert!(is_protected_process("svchost.exe"));
        assert!(is_protected_process("dwm.exe"));
        assert!(is_protected_process("csrss.exe"));
        assert!(is_protected_process("winlogon.exe"));
        assert!(!is_protected_process("discord.exe"));
        assert!(!is_protected_process("steam"));
    }

    #[test]
    fn validate_rejects_protected_process() {
        let mut p = Profile {
            id: "test".to_string(),
            name: "Test".to_string(),
            icon: "briefcase".to_string(),
            color: "#0067C0".to_string(),
            launch_apps: vec![],
            close_apps: vec![AppCloseItem {
                process_name: "explorer.exe".to_string(),
                force_if_unresponsive: true,
            }],
            urls: vec![],
            audio_device_id: None,
            audio_device_name: None,
            volume: None,
            dnd_mode: DndMode::Unchanged,
            shortcut: None,
        };
        assert!(validate_and_sanitize_profile(&mut p).is_err());
    }
}
