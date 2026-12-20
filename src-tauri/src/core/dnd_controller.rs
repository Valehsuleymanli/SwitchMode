use crate::core::profile_manager::DndMode;

#[cfg(windows)]
mod win_dnd {
    use super::DndMode;
    use std::ffi::c_void;
    use windows::core::{PCSTR, PCWSTR};
    use windows::Win32::System::LibraryLoader::{GetModuleHandleW, GetProcAddress};
    use windows::Win32::System::Registry::{
        RegCloseKey, RegCreateKeyExW, RegSetValueExW, HKEY, HKEY_CURRENT_USER, KEY_WRITE,
        REG_DWORD, REG_OPTION_NON_VOLATILE,
    };

    /// WNF_SHEL_QUIETHOURS_ACTIVE_PROFILE_CHANGED state name (Windows 10/11 Focus Assist)
    const WNF_SHEL_QUIETHOURS_ACTIVE_PROFILE_CHANGED: [u32; 2] = [0xA3BF1C75, 0x0D83063E];

    type NtUpdateWnfStateDataFn = unsafe extern "system" fn(
        state_name: *const [u32; 2],
        buffer: *const c_void,
        length: u32,
        type_id: *const c_void,
        explicit_scope: *const c_void,
        matching_change_stamp: u32,
        check_stamp: u32,
    ) -> i32;

    /// Attempts to switch Windows Focus Assist profile via WNF state notification.
    /// Value: 0 = Off, 1 = Priority Only, 2 = Alarms Only.
    fn update_wnf_focus_assist(level: u32) -> Result<(), String> {
        unsafe {
            let ntdll_name: Vec<u16> = "ntdll.dll\0".encode_utf16().collect();
            let hmod = GetModuleHandleW(PCWSTR(ntdll_name.as_ptr()))
                .map_err(|e| format!("Could not locate ntdll.dll: {e}"))?;

            let proc_addr = GetProcAddress(hmod, PCSTR(b"NtUpdateWnfStateData\0".as_ptr()));
            let Some(func_ptr) = proc_addr else {
                return Err("NtUpdateWnfStateData is unavailable on this Windows version.".to_string());
            };

            let update_fn: NtUpdateWnfStateDataFn = std::mem::transmute(func_ptr);
            let status = update_fn(
                &WNF_SHEL_QUIETHOURS_ACTIVE_PROFILE_CHANGED,
                &level as *const u32 as *const c_void,
                std::mem::size_of::<u32>() as u32,
                std::ptr::null(),
                std::ptr::null(),
                0,
                0,
            );

            if status >= 0 {
                Ok(())
            } else {
                Err(format!("Windows Focus Assist WNF returned status 0x{:08X}", status as u32))
            }
        }
    }

    /// Updates the per-user Windows toast notification global toggle in Registry as a safe companion.
    fn update_toast_registry(enable_toasts: bool) -> Result<(), String> {
        let subkey: Vec<u16> =
            "Software\\Microsoft\\Windows\\CurrentVersion\\Notifications\\Settings\0"
                .encode_utf16()
                .collect();
        let value_name: Vec<u16> = "NOC_GLOBAL_SETTING_TOASTS_ENABLED\0"
            .encode_utf16()
            .collect();
        let dword_val: u32 = if enable_toasts { 1 } else { 0 };
        let bytes = dword_val.to_le_bytes();

        unsafe {
            let mut hkey = HKEY::default();
            let open_res = RegCreateKeyExW(
                HKEY_CURRENT_USER,
                PCWSTR(subkey.as_ptr()),
                0,
                None,
                REG_OPTION_NON_VOLATILE,
                KEY_WRITE,
                None,
                &mut hkey,
                None,
            );

            if open_res.is_err() {
                return Err(format!("Registry access denied for Notifications\\Settings: {open_res:?}"));
            }

            let set_res = RegSetValueExW(
                hkey,
                PCWSTR(value_name.as_ptr()),
                0,
                REG_DWORD,
                Some(&bytes),
            );
            let _ = RegCloseKey(hkey);

            if set_res.is_err() {
                Err(format!("Failed to write notification setting to Registry: {set_res:?}"))
            } else {
                Ok(())
            }
        }
    }

    /// Applies the requested Focus Assist / Do Not Disturb mode.
    /// Never panics; returns a clear human-readable status or error message.
    pub fn set_focus_assist(mode: &DndMode) -> Result<Option<String>, String> {
        match mode {
            DndMode::Unchanged => Ok(None),
            DndMode::Enable => {
                let wnf_res = update_wnf_focus_assist(1); // Priority Only
                let reg_res = update_toast_registry(false);

                match (wnf_res, reg_res) {
                    (Ok(()), _) => Ok(Some("enabled".to_string())),
                    (Err(_), Ok(())) => Ok(Some("enabled_registry".to_string())),
                    (Err(wnf_err), Err(reg_err)) => Err(format!(
                        "Windows blocked Do Not Disturb change ({wnf_err}; {reg_err})"
                    )),
                }
            }
            DndMode::Disable => {
                let wnf_res = update_wnf_focus_assist(0); // Off
                let reg_res = update_toast_registry(true);

                match (wnf_res, reg_res) {
                    (Ok(()), _) => Ok(Some("disabled".to_string())),
                    (Err(_), Ok(())) => Ok(Some("disabled_registry".to_string())),
                    (Err(wnf_err), Err(reg_err)) => Err(format!(
                        "Windows blocked Do Not Disturb change ({wnf_err}; {reg_err})"
                    )),
                }
            }
        }
    }
}

#[cfg(windows)]
pub use win_dnd::set_focus_assist;

#[cfg(not(windows))]
pub fn set_focus_assist(mode: &DndMode) -> Result<Option<String>, String> {
    match mode {
        DndMode::Unchanged => Ok(None),
        _ => Err("Focus Assist / Do Not Disturb is supported on Windows 10/11 only.".to_string()),
    }
}
