pub mod commands;
pub mod core;

use commands::{register_profile_shortcuts, AppState};
use core::profile_manager;
use core::tray;
use std::sync::Mutex;
use tauri::{Manager, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let initial_config = profile_manager::load_config().unwrap_or_else(|_| {
        profile_manager::default_config()
    });

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(AppState {
            config: Mutex::new(initial_config.clone()),
        })
        .setup(move |app| {
            let handle = app.handle();
            if let Err(err) = tray::setup_tray(handle, &initial_config) {
                eprintln!("[SwitchMode] System tray setup warning: {err}");
            }

            let shortcut_warnings = register_profile_shortcuts(handle, &initial_config);
            for w in shortcut_warnings {
                eprintln!("[SwitchMode] Shortcut warning: {w}");
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let minimize_to_tray = window
                    .app_handle()
                    .try_state::<AppState>()
                    .and_then(|state| state.config.lock().ok().map(|cfg| cfg.settings.minimize_to_tray))
                    .unwrap_or(true);

                if minimize_to_tray {
                    api.prevent_close();
                    let _ = window.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_config,
            commands::save_profile,
            commands::delete_profile,
            commands::update_settings,
            commands::activate_profile,
            commands::get_audio_devices,
            commands::get_running_apps,
            commands::get_protected_processes,
            commands::sync_shortcuts,
        ])
        .run(tauri::generate_context!())
        .unwrap_or_else(|err| {
            eprintln!("[SwitchMode] Fatal runtime error: {err}");
        });
}
