use crate::commands::{activate_profile_internal, AppState};
use crate::core::profile_manager::AppConfig;
use std::sync::atomic::{AtomicBool, Ordering};
use tauri::menu::{Menu, MenuItem, PredefinedMenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, WebviewWindowBuilder, Wry};

pub const TRAY_ID: &str = "switchmode-tray";
const PROFILE_MENU_PREFIX: &str = "profile:";
const MENU_SHOW_ID: &str = "tray_show";
const MENU_QUIT_ID: &str = "tray_quit";

/// Flag indicating an intentional quit from the System Tray menu.
pub static EXPLICIT_QUIT: AtomicBool = AtomicBool::new(false);

pub fn build_tray_menu(app: &AppHandle, config: &AppConfig) -> Result<Menu<Wry>, String> {
    let menu = Menu::new(app).map_err(|e| format!("Failed to create tray menu: {e}"))?;
    let is_az = config.settings.language == "az";

    for profile in &config.profiles {
        let is_active = config
            .settings
            .active_profile_id
            .as_deref()
            .map(|id| id == profile.id)
            .unwrap_or(false);

        let prefix = if is_active { "● " } else { "○ " };
        let shortcut_hint = profile
            .shortcut
            .as_deref()
            .filter(|s| !s.is_empty())
            .map(|s| format!("  [{s}]"))
            .unwrap_or_default();

        let label = format!("{prefix}{}{shortcut_hint}", profile.name);
        let item_id = format!("{PROFILE_MENU_PREFIX}{}", profile.id);

        let item = MenuItem::with_id(app, item_id, label, true, None::<&str>)
            .map_err(|e| format!("Failed to create tray profile item: {e}"))?;
        menu.append(&item)
            .map_err(|e| format!("Failed to append tray profile item: {e}"))?;
    }

    if !config.profiles.is_empty() {
        let separator = PredefinedMenuItem::separator(app)
            .map_err(|e| format!("Failed to create tray separator: {e}"))?;
        menu.append(&separator)
            .map_err(|e| format!("Failed to append tray separator: {e}"))?;
    }

    let show_label = if is_az {
        "Pəncərəni aç"
    } else {
        "Show SwitchMode"
    };
    let quit_label = if is_az { "Çıxış" } else { "Quit" };

    let show_item = MenuItem::with_id(app, MENU_SHOW_ID, show_label, true, None::<&str>)
        .map_err(|e| format!("Failed to create Show item: {e}"))?;
    let quit_item = MenuItem::with_id(app, MENU_QUIT_ID, quit_label, true, None::<&str>)
        .map_err(|e| format!("Failed to create Quit item: {e}"))?;

    menu.append(&show_item)
        .map_err(|e| format!("Failed to append Show item: {e}"))?;
    menu.append(&quit_item)
        .map_err(|e| format!("Failed to append Quit item: {e}"))?;

    Ok(menu)
}

pub fn show_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
        return;
    }

    // Window was destroyed on tray minimize to free WebView2 RAM (~55 MB); recreate it on demand.
    if let Some(win_cfg) = app.config().app.windows.first() {
        if let Ok(builder) = WebviewWindowBuilder::from_config(app, win_cfg) {
            if let Ok(window) = builder.build() {
                let _ = window.show();
                let _ = window.set_focus();
            }
        }
    }
}

/// Trims unused memory pages from the Rust host process when idling in the System Tray.
#[cfg(windows)]
pub fn trim_process_memory() {
    use windows::Win32::System::ProcessStatus::K32EmptyWorkingSet;
    use windows::Win32::System::Threading::GetCurrentProcess;

    unsafe {
        let _ = K32EmptyWorkingSet(GetCurrentProcess());
    }
}

#[cfg(not(windows))]
pub fn trim_process_memory() {}

pub fn refresh_tray_menu(app: &AppHandle, config: &AppConfig) -> Result<(), String> {
    if let Some(tray) = app.tray_by_id(TRAY_ID) {
        let menu = build_tray_menu(app, config)?;
        tray.set_menu(Some(menu))
            .map_err(|e| format!("Failed to update tray menu: {e}"))?;
    }
    Ok(())
}

pub fn setup_tray(app: &AppHandle, config: &AppConfig) -> Result<(), String> {
    let menu = build_tray_menu(app, config)?;

    let mut builder = TrayIconBuilder::with_id(TRAY_ID)
        .tooltip("SwitchMode — Workspace Switcher")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app_handle, event| {
            let id = event.id.as_ref();
            if id == MENU_SHOW_ID {
                show_main_window(app_handle);
            } else if id == MENU_QUIT_ID {
                EXPLICIT_QUIT.store(true, Ordering::SeqCst);
                app_handle.exit(0);
            } else if let Some(profile_id) = id.strip_prefix(PROFILE_MENU_PREFIX) {
                let handle = app_handle.clone();
                let pid = profile_id.to_string();
                tauri::async_runtime::spawn(async move {
                    let _ = activate_profile_internal(&handle, &pid).await;
                });
            }
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(tray.app_handle());
            }
        });

    if let Some(icon) = app.default_window_icon().cloned() {
        builder = builder.icon(icon);
    }

    builder
        .build(app)
        .map_err(|e| format!("Failed to build system tray icon: {e}"))?;

    // Keep state reference check valid at compile time
    let _ = app.try_state::<AppState>();

    Ok(())
}
