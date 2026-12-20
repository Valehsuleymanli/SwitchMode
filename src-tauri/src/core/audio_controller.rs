use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioDevice {
    pub id: String,
    pub name: String,
    pub is_default: bool,
}

#[cfg(windows)]
mod win_audio {
    use super::AudioDevice;
    use std::ffi::c_void;
    use std::os::windows::process::CommandExt;
    use std::process::Command;
    use windows::core::{GUID, HRESULT, PCWSTR, PWSTR};
    use windows::Win32::Devices::FunctionDiscovery::PKEY_Device_FriendlyName;
    use windows::Win32::Foundation::RPC_E_CHANGED_MODE;
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{
        eCommunications, eConsole, eMultimedia, eRender, ERole, IMMDevice, IMMDeviceEnumerator,
        MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
    };
    use windows::Win32::System::Com::StructuredStorage::PropVariantClear;
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CoUninitialize, CLSCTX_ALL,
        CLSCTX_INPROC_SERVER, COINIT_MULTITHREADED, STGM_READ,
    };
    use windows::Win32::System::Threading::CREATE_NO_WINDOW;

    /// CLSID_CPolicyConfigClient: {870AF99C-171D-4F9E-AF0D-E63DF40C2BC9}
    const CLSID_POLICY_CONFIG_CLIENT: GUID =
        GUID::from_u128(0x870af99c_171d_4f9e_af0d_e63df40c2bc9);

    /// IID_IPolicyConfig (Windows 7/8/10/11): {F8679F50-850A-41CF-9C72-430F290290C8}
    const IID_IPOLICY_CONFIG: GUID = GUID::from_u128(0xf8679f50_850a_41cf_9c72_430f290290c8);

    /// RAII guard for COM initialization on the current thread.
    struct ComGuard {
        should_uninit: bool,
    }

    impl ComGuard {
        fn init() -> Result<Self, String> {
            unsafe {
                let hr = CoInitializeEx(None, COINIT_MULTITHREADED);
                if hr.is_ok() {
                    Ok(Self {
                        should_uninit: true,
                    })
                } else if hr == RPC_E_CHANGED_MODE {
                    // COM is already initialized on this thread in another apartment model; safe to proceed.
                    Ok(Self {
                        should_uninit: false,
                    })
                } else {
                    Err(format!("COM initialization failed: {hr:?}"))
                }
            }
        }
    }

    impl Drop for ComGuard {
        fn drop(&mut self) {
            if self.should_uninit {
                unsafe {
                    CoUninitialize();
                }
            }
        }
    }

    unsafe fn pwstr_to_string_and_free(ptr: PWSTR) -> String {
        if ptr.is_null() {
            return String::new();
        }
        let s = ptr.to_string().unwrap_or_default();
        CoTaskMemFree(Some(ptr.0 as *const c_void));
        s
    }

    unsafe fn get_device_friendly_name(device: &IMMDevice) -> String {
        let store = match device.OpenPropertyStore(STGM_READ) {
            Ok(s) => s,
            Err(_) => return "Audio Output Device".to_string(),
        };

        let mut prop = match store.GetValue(&PKEY_Device_FriendlyName) {
            Ok(v) => v,
            Err(_) => return "Audio Output Device".to_string(),
        };

        let name = prop.to_string();
        let _ = PropVariantClear(&mut prop);

        if name.trim().is_empty() {
            "Audio Output Device".to_string()
        } else {
            name
        }
    }

    pub fn list_audio_devices() -> Result<Vec<AudioDevice>, String> {
        let _com = ComGuard::init()?;

        unsafe {
            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                    .map_err(|e| format!("Failed to create IMMDeviceEnumerator: {e}"))?;

            let default_id = enumerator
                .GetDefaultAudioEndpoint(eRender, eConsole)
                .ok()
                .and_then(|dev| dev.GetId().ok())
                .map(|pw| pwstr_to_string_and_free(pw))
                .unwrap_or_default();

            let collection = enumerator
                .EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)
                .map_err(|e| format!("Failed to enumerate audio endpoints: {e}"))?;

            let count = collection
                .GetCount()
                .map_err(|e| format!("Failed to get audio device count: {e}"))?;

            let mut devices = Vec::with_capacity(count as usize);

            for i in 0..count {
                if let Ok(device) = collection.Item(i) {
                    let id = match device.GetId() {
                        Ok(pw) => pwstr_to_string_and_free(pw),
                        Err(_) => continue,
                    };
                    let name = get_device_friendly_name(&device);
                    let is_default = !default_id.is_empty() && id == default_id;
                    devices.push(AudioDevice {
                        id,
                        name,
                        is_default,
                    });
                }
            }

            devices.sort_by(|a, b| b.is_default.cmp(&a.is_default).then_with(|| a.name.cmp(&b.name)));
            Ok(devices)
        }
    }

    /// Switches the default Windows audio render endpoint using the IPolicyConfig COM vtable.
    fn set_default_via_policy_config(device_id: &str) -> Result<(), String> {
        let _com = ComGuard::init()?;
        let wide_id: Vec<u16> = device_id.encode_utf16().chain(std::iter::once(0)).collect();

        unsafe {
            // Obtain IUnknown from CPolicyConfigClient, then QueryInterface for IPolicyConfig
            let unk: windows::core::IUnknown =
                CoCreateInstance(&CLSID_POLICY_CONFIG_CLIENT, None, CLSCTX_INPROC_SERVER)
                    .map_err(|e| format!("Failed to instantiate PolicyConfigClient: {e}"))?;

            let mut policy_ptr: *mut c_void = std::ptr::null_mut();
            let raw_unk = windows::core::Interface::as_raw(&unk);
            let unk_vtable = *(raw_unk as *const *const usize);
            type QueryInterfaceFn =
                unsafe extern "system" fn(*mut c_void, *const GUID, *mut *mut c_void) -> HRESULT;
            let qi: QueryInterfaceFn = std::mem::transmute(*unk_vtable);
            let hr = qi(raw_unk, &IID_IPOLICY_CONFIG, &mut policy_ptr);

            if hr.is_err() || policy_ptr.is_null() {
                return Err(format!("QueryInterface(IPolicyConfig) failed: {hr:?}"));
            }

            // IPolicyConfig vtable layout:
            // 0: QueryInterface, 1: AddRef, 2: Release,
            // 3..12: GetMixFormat..SetPropertyValue (10 methods),
            // 13: SetDefaultEndpoint(PCWSTR wszDeviceId, ERole eRole) -> HRESULT
            let vtable = *(policy_ptr as *const *const usize);
            type ReleaseFn = unsafe extern "system" fn(*mut c_void) -> u32;
            type SetDefaultEndpointFn =
                unsafe extern "system" fn(*mut c_void, PCWSTR, ERole) -> HRESULT;

            let release: ReleaseFn = std::mem::transmute(*vtable.add(2));
            let set_default: SetDefaultEndpointFn = std::mem::transmute(*vtable.add(13));

            let mut last_err: Option<HRESULT> = None;
            for role in [eConsole, eMultimedia, eCommunications] {
                let res = set_default(policy_ptr, PCWSTR(wide_id.as_ptr()), role);
                if res.is_err() {
                    last_err = Some(res);
                }
            }

            release(policy_ptr);

            if let Some(err_hr) = last_err {
                Err(format!("SetDefaultEndpoint failed: {err_hr:?}"))
            } else {
                Ok(())
            }
        }
    }

    /// Fallback via PowerShell (AudioDeviceCmdlets if installed on user's machine).
    fn set_default_via_powershell(device_id: &str) -> Result<(), String> {
        let escaped_id = device_id.replace('\'', "''");
        let script = format!(
            "if (Get-Command Set-AudioDevice -ErrorAction SilentlyContinue) {{ \
                Set-AudioDevice -ID '{escaped_id}' | Out-Null; exit 0 \
            }} else {{ exit 2 }}"
        );

        let output = Command::new("powershell.exe")
            .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", &script])
            .creation_flags(CREATE_NO_WINDOW.0)
            .output()
            .map_err(|e| format!("PowerShell audio fallback could not run: {e}"))?;

        if output.status.success() {
            Ok(())
        } else {
            Err("PowerShell fallback unavailable (AudioDeviceCmdlets not installed).".to_string())
        }
    }

    pub fn set_default_audio_device(device_id: &str) -> Result<(), String> {
        if device_id.trim().is_empty() {
            return Err("Audio device ID is empty.".to_string());
        }

        // Verify device is still active/connected before attempting switch
        let active_devices = list_audio_devices()?;
        if !active_devices.iter().any(|d| d.id == device_id) {
            return Err("Selected audio device is not currently connected or active.".to_string());
        }

        match set_default_via_policy_config(device_id) {
            Ok(()) => Ok(()),
            Err(com_err) => match set_default_via_powershell(device_id) {
                Ok(()) => Ok(()),
                Err(ps_err) => Err(format!(
                    "Could not switch audio device (CoreAudio: {com_err}; Fallback: {ps_err})"
                )),
            },
        }
    }

    pub fn set_volume(device_id: Option<&str>, volume_percent: u8) -> Result<(), String> {
        let _com = ComGuard::init()?;
        let scalar = (volume_percent.min(100) as f32) / 100.0;

        unsafe {
            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                    .map_err(|e| format!("Failed to create IMMDeviceEnumerator: {e}"))?;

            let device: IMMDevice = if let Some(id) = device_id.filter(|s| !s.trim().is_empty()) {
                let wide: Vec<u16> = id.encode_utf16().chain(std::iter::once(0)).collect();
                match enumerator.GetDevice(PCWSTR(wide.as_ptr())) {
                    Ok(dev) => dev,
                    Err(_) => enumerator
                        .GetDefaultAudioEndpoint(eRender, eConsole)
                        .map_err(|e| format!("Failed to get default audio endpoint: {e}"))?,
                }
            } else {
                enumerator
                    .GetDefaultAudioEndpoint(eRender, eConsole)
                    .map_err(|e| format!("Failed to get default audio endpoint: {e}"))?
            };

            let endpoint_volume: IAudioEndpointVolume = device
                .Activate(CLSCTX_ALL, None)
                .map_err(|e| format!("Failed to activate IAudioEndpointVolume: {e}"))?;

            if volume_percent > 0 {
                let _ = endpoint_volume.SetMute(false, std::ptr::null());
            }

            endpoint_volume
                .SetMasterVolumeLevelScalar(scalar, std::ptr::null())
                .map_err(|e| format!("Failed to set master volume: {e}"))?;

            Ok(())
        }
    }
}

#[cfg(windows)]
pub use win_audio::{list_audio_devices, set_default_audio_device, set_volume};

#[cfg(not(windows))]
pub fn list_audio_devices() -> Result<Vec<AudioDevice>, String> {
    Ok(vec![])
}

#[cfg(not(windows))]
pub fn set_default_audio_device(_device_id: &str) -> Result<(), String> {
    Err("Audio device switching is supported on Windows 10/11 only.".to_string())
}

#[cfg(not(windows))]
pub fn set_volume(_device_id: Option<&str>, _volume_percent: u8) -> Result<(), String> {
    Err("Volume control is supported on Windows 10/11 only.".to_string())
}
