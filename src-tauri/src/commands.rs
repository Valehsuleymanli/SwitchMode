use crate::core::audio_controller::{self, AudioDevice};
use crate::core::profile_manager::{
    self, AppConfig, AppSettings, Profile,
};
use crate::core::switcher::{self, RunningApp, SwitchResult};
use crate::core::tray;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, State};
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};

pub struct AppState {
    pub config: Mutex<AppConfig>,
}

/// Registers global shortcuts for all profiles that define one.
/// Returns a list of non-fatal warnings if any shortcut could not be registered.
pub fn register_profile_shortcuts(app: &AppHandle, config: &AppConfig) -> Vec<String> {
    let mut warnings = Vec::new();
    let manager = app.global_shortcut();

    let _ = manager.unregister_all();

    for profile in &config.profiles {
        let Some(ref shortcut_str) = profile.shortcut else {
            continue;
        };
        let trimmed = shortcut_str.trim();
        if trimmed.is_empty() {
            continue;
        }

        let profile_id = profile.id.clone();
        let profile_name = profile.name.clone();
        let sc_label = trimmed.to_string();

        let register_res = manager.on_shortcut(trimmed, move |app_handle, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                let handle = app_handle.clone();
                let pid = profile_id.clone();
                tauri::async_runtime::spawn(async move {
                    let _ = activate_profile_internal(&handle, &pid).await;
                });
            }
        });

        if let Err(err) = register_res {
            warnings.push(format!(
                "Could not register shortcut '{sc_label}' for '{profile_name}': {err}"
            ));
        }
    }

    warnings
}

/// Shared activation helper invoked from UI command, Tray menu, or Global Shortcut.
pub async fn activate_profile_internal(
    app: &AppHandle,
    profile_id: &str,
) -> Result<SwitchResult, String> {
    let profile = {
        let state = app
            .try_state::<AppState>()
            .ok_or_else(|| "Application state is not initialized.".to_string())?;
        let guard = state
            .config
            .lock()
            .map_err(|_| "Failed to lock application configuration.".to_string())?;
        guard
            .profiles
            .iter()
            .find(|p| p.id == profile_id)
            .cloned()
            .ok_or_else(|| format!("Profile '{profile_id}' not found."))?
    };

    let app_clone = app.clone();
    let profile_clone = profile.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        switcher::execute_profile(&app_clone, &profile_clone)
    })
    .await
    .map_err(|e| format!("Profile execution task failed: {e}"))?;

    // Persist active profile id and refresh tray
    if let Some(state) = app.try_state::<AppState>() {
        if let Ok(mut guard) = state.config.lock() {
            guard.settings.active_profile_id = Some(profile.id.clone());
            let _ = profile_manager::save_config(&guard);
            let _ = tray::refresh_tray_menu(app, &guard);
        }
    }

    // Notify frontend so UI & Toast update even if triggered from Tray or Global Shortcut
    let _ = app.emit("profile-activated", &result);

    Ok(result)
}

#[tauri::command]
pub fn get_config(state: State<'_, AppState>) -> Result<AppConfig, String> {
    let guard = state
        .config
        .lock()
        .map_err(|_| "Failed to lock application configuration.".to_string())?;
    Ok(guard.clone())
}

#[tauri::command]
pub fn save_profile(
    app: AppHandle,
    state: State<'_, AppState>,
    mut profile: Profile,
) -> Result<AppConfig, String> {
    profile_manager::validate_and_sanitize_profile(&mut profile)?;

    let updated = {
        let mut guard = state
            .config
            .lock()
            .map_err(|_| "Failed to lock application configuration.".to_string())?;

        if let Some(existing) = guard.profiles.iter_mut().find(|p| p.id == profile.id) {
            *existing = profile;
        } else {
            guard.profiles.push(profile);
        }

        profile_manager::save_config(&guard)?;
        guard.clone()
    };

    let _ = tray::refresh_tray_menu(&app, &updated);
    let _ = register_profile_shortcuts(&app, &updated);

    Ok(updated)
}

#[tauri::command]
pub fn delete_profile(
    app: AppHandle,
    state: State<'_, AppState>,
    profile_id: String,
) -> Result<AppConfig, String> {
    let updated = {
        let mut guard = state
            .config
            .lock()
            .map_err(|_| "Failed to lock application configuration.".to_string())?;

        guard.profiles.retain(|p| p.id != profile_id);

        if guard.settings.active_profile_id.as_deref() == Some(profile_id.as_str()) {
            guard.settings.active_profile_id = None;
        }

        profile_manager::save_config(&guard)?;
        guard.clone()
    };

    let _ = tray::refresh_tray_menu(&app, &updated);
    let _ = register_profile_shortcuts(&app, &updated);

    Ok(updated)
}

#[tauri::command]
pub fn update_settings(
    app: AppHandle,
    state: State<'_, AppState>,
    settings: AppSettings,
) -> Result<AppConfig, String> {
    let updated = {
        let mut guard = state
            .config
            .lock()
            .map_err(|_| "Failed to lock application configuration.".to_string())?;
        guard.settings = settings;
        profile_manager::save_config(&guard)?;
        guard.clone()
    };

    let _ = tray::refresh_tray_menu(&app, &updated);
    Ok(updated)
}

#[tauri::command]
pub async fn activate_profile(
    app: AppHandle,
    profile_id: String,
) -> Result<SwitchResult, String> {
    activate_profile_internal(&app, &profile_id).await
}

#[tauri::command]
pub async fn get_audio_devices() -> Result<Vec<AudioDevice>, String> {
    tauri::async_runtime::spawn_blocking(audio_controller::list_audio_devices)
        .await
        .map_err(|e| format!("Failed to query audio devices: {e}"))?
}

#[tauri::command]
pub async fn get_running_apps() -> Result<Vec<RunningApp>, String> {
    tauri::async_runtime::spawn_blocking(switcher::list_running_apps)
        .await
        .map_err(|e| format!("Failed to enumerate running apps: {e}"))
}

#[tauri::command]
pub fn get_protected_processes() -> Vec<String> {
    profile_manager::protected_process_list()
}

#[tauri::command]
pub fn sync_shortcuts(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<String>, String> {
    let cfg = {
        let guard = state
            .config
            .lock()
            .map_err(|_| "Failed to lock application configuration.".to_string())?;
        guard.clone()
    };
    Ok(register_profile_shortcuts(&app, &cfg))
}
