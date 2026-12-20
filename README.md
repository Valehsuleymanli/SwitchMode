# SwitchMode

[![Windows 10/11](https://img.shields.io/badge/Platform-Windows%2010%2F11-0078D6?logo=windows)](https://github.com)
[![Tauri v2](https://img.shields.io/badge/Tauri-v2-FFC131?logo=tauri&logoColor=black)](https://v2.tauri.app/)
[![Rust](https://img.shields.io/badge/Rust-2021-DEA584?logo=rust&logoColor=black)](https://www.rust-lang.org/)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

**SwitchMode** is a fast, ultra-lightweight, 100% offline **1-click Workspace Switcher** for **Windows 10/11**, built with **Rust + Tauri v2 + React + TypeScript + Tailwind CSS**.

Create your own custom workspace profiles (Work, Gaming, Study, Streaming, etc.) and switch between them in a single click, from the System Tray, or via global keyboard shortcuts.

---

## Features

- **Custom Profiles** — Starts completely clean. Create unlimited profiles with custom names, icons, accent colors, and global shortcuts.
- **Parallel App Launcher** — Launches `.exe` applications concurrently (non-blocking) with an optional *"Skip if already running"* check. Add apps via file picker or 1-click from currently running apps.
- **Safe Process Closer** — Sends a graceful `WM_CLOSE` first and only force-terminates unresponsive apps if explicitly enabled. Critical Windows system processes (`explorer.exe`, `svchost.exe`, `csrss.exe`, `dwm.exe`, `winlogon.exe`, etc.) are protected by a hard-coded safelist.
- **Browser URL Launcher** — Opens all profile links (GitHub, Notion, LMS, YouTube, etc.) as new tabs in your default browser.
- **Windows Core Audio Control** — Automatically enumerates active playback devices (Headphones, Speakers, Monitor Audio) via `IMMDeviceEnumerator`, switches the default audio output device (`IPolicyConfig` with PowerShell fallback), and optionally sets master volume (0–100%).
- **Do Not Disturb (Focus Assist)** — Manages Windows Focus Assist / notification suppression gracefully without crashing if OS permissions restrict changes.
- **System Tray & Global Shortcuts** — Minimizes to System Tray on close with minimal RAM/CPU usage. Right-click tray menu for instant 1-click switching and customizable global hotkeys.
- **Activity Summary Toast** — Instant visual summary of every profile switch (apps launched, apps closed, URLs opened, audio switched, warnings).
- **Windows 11 Fluent UI** — Compact (`880×580`) Dark & Light theme interface with **Azerbaijani (AZ)** and **English (EN)** localization.
- **100% Offline & Local Storage** — Profiles and preferences are saved locally in `%APPDATA%\SwitchMode\profiles.json`.

---

## Architecture

```text
├── .github/workflows/release.yml      # Automated Windows CI & GitHub Release build
├── src/                               # React + TypeScript + Tailwind UI
│   ├── components/
│   │   ├── ProfileEditor.tsx          # Profile detail editor & running apps picker
│   │   ├── ProfileIcon.tsx            # Profile icon & accent color palette
│   │   ├── Sidebar.tsx                # Profile list, theme & language controls
│   │   └── Toast.tsx                  # Activity summary notifications
│   ├── locales/
│   │   ├── az.json                    # Azerbaijani dictionary
│   │   └── en.json                    # English dictionary
│   ├── App.tsx
│   ├── i18n.ts
│   └── types.ts
└── src-tauri/                         # Rust + Tauri v2 Core Engine
    ├── capabilities/default.json      # Tauri v2 IPC permissions
    ├── icons/                         # App & installer icons
    ├── src/
    │   ├── core/
    │   │   ├── audio_controller.rs    # Windows Core Audio API + PowerShell fallback
    │   │   ├── dnd_controller.rs      # Windows Focus Assist / DND controller
    │   │   ├── profile_manager.rs     # JSON persistence, safelist & validation
    │   │   ├── switcher.rs            # Execution engine (WM_CLOSE, parallel spawn, URLs)
    │   │   └── tray.rs                # Dynamic System Tray menu
    │   ├── commands.rs                # Frontend <-> Rust #[tauri::command] handlers
    │   ├── lib.rs                     # Tauri app & plugin initialization
    │   └── main.rs                    # Windows entry point
    ├── Cargo.toml
    └── tauri.conf.json
```

---

## Prerequisites

- **Windows 10 / 11** (64-bit)
- **Rust** (1.77+, 2021 edition) & Cargo (`rustup`)
- **Node.js** (18+) & `npm`
- **C++ Toolchain**: Microsoft Visual Studio C++ Build Tools *or* LLVM-MinGW (`x86_64-pc-windows-gnullvm`)
- **WebView2 Runtime** (pre-installed on Windows 11 and modern Windows 10)

---

## Development & Build

### 1. Install Frontend Dependencies

```powershell
npm install
```

### 2. Run in Development Mode

```powershell
npm run tauri dev
```

### 3. Build Production Installers (NSIS `.exe`, `.msi`, and Portable `.exe`)

```powershell
npm run tauri build
```

Generated artifacts will be located in:
- **Portable executable:** `src-tauri/target/release/switchmode.exe`
- **NSIS installer:** `src-tauri/target/release/bundle/nsis/SwitchMode_1.0.0_x64-setup.exe`
- **MSI installer:** `src-tauri/target/release/bundle/msi/SwitchMode_1.0.0_x64_en-US.msi`

---

## Automated GitHub Releases

Pushing a version tag (e.g. `git tag v1.0.0 && git push origin v1.0.0`) automatically triggers [.github/workflows/release.yml](.github/workflows/release.yml) to build and attach the Windows `.exe` and `.msi` installers to a draft GitHub Release.

---

## Contributing

Contributions, bug reports, and feature ideas are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## License

Licensed under the [MIT License](LICENSE).
