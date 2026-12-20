pub mod commands;
pub mod core;

use commands::{register_profile_shortcuts, AppState};
use core::profile_manager;
use core::tray::{self, EXPLICIT_QUIT};
use std::sync::atomic::Ordering;
use std::sync::Mutex;
use tauri::{Manager, RunEvent, WindowEvent};

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let initial_config = profile_manager::load_config().unwrap_or_else(|_| {
        profile_manager::default_config()
    });

    let app = tauri::Builder::default()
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
        .on_window_event(|_window, event| {
            // Let the WebView2 window actually destroy on close so all WebView2 RAM (~55 MB)
            // is freed while SwitchMode continues running in the System Tray (~3-5 MB).
            if let WindowEvent::Destroyed = event {
                std::thread::spawn(|| {
                    std::thread::sleep(std::time::Duration::from_millis(250));
                    tray::trim_process_memory();
                });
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
        .build(tauri::generate_context!());

    match app {
        Ok(app) => {
            app.run(|app_handle, event| {
                if let RunEvent::ExitRequested { api, code, .. } = event {
                    if EXPLICIT_QUIT.load(Ordering::SeqCst) || code.is_some() {
                        return;
                    }

                    let minimize_to_tray = app_handle
                        .try_state::<AppState>()
                        .and_then(|state| {
                            state
                                .config
                                .lock()
                                .ok()
                                .map(|cfg| cfg.settings.minimize_to_tray)
                        })
                        .unwrap_or(true);

                    if minimize_to_tray {
                        api.prevent_exit();
                        tray::trim_process_memory();
                    }
                }
            });
        }
        Err(err) => {
            eprintln!("[SwitchMode] Fatal runtime error: {err}");
        }
    }
}
