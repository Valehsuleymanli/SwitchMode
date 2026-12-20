<div align="center">
  <img src="src-tauri/icons/128x128@2x.png" alt="SwitchMode Logo" width="96" height="96" />

  <h1>SwitchMode</h1>

  <p>
    <strong>⚡ 1-Click Workspace Switcher for Windows 10/11</strong><br />
    Fast, ultra-lightweight (<strong>~3–5 MB RAM in System Tray</strong>), 100% offline desktop utility built with Rust &amp; Tauri v2.
  </p>

  <p>
    <a href="https://github.com/Valehsuleymanli/SwitchMode/releases">
      <img src="https://img.shields.io/github/v/release/Valehsuleymanli/SwitchMode?include_prereleases&style=for-the-badge&color=0067C0&label=Download" alt="Download" />
    </a>
    <img src="https://img.shields.io/badge/Windows-10%20%2F%2011-0078D6?style=for-the-badge&logo=windows&logoColor=white" alt="Windows 10/11" />
    <img src="https://img.shields.io/badge/Tauri-v2-FFC131?style=for-the-badge&logo=tauri&logoColor=black" alt="Tauri v2" />
    <img src="https://img.shields.io/badge/Rust-2021-DEA584?style=for-the-badge&logo=rust&logoColor=black" alt="Rust" />
    <img src="https://img.shields.io/badge/React-TypeScript-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React + TypeScript" />
    <img src="https://img.shields.io/badge/Built%20with-Vibe%20Coding-8B5CF6?style=for-the-badge&logo=sparkles&logoColor=white" alt="Built with Vibe Coding" />
    <a href="LICENSE">
      <img src="https://img.shields.io/badge/License-MIT-10B981?style=for-the-badge" alt="MIT License" />
    </a>
  </p>

  <p>
    <a href="#-download">Download</a> &nbsp;•&nbsp;
    <a href="#-features">Features</a> &nbsp;•&nbsp;
    <a href="#-why-switchmode">Why SwitchMode?</a> &nbsp;•&nbsp;
    <a href="#-architecture">Architecture</a> &nbsp;•&nbsp;
    <a href="#-build-from-source">Build from Source</a> &nbsp;•&nbsp;
    <a href="CONTRIBUTING.md">Contributing</a>
  </p>
</div>

---

## ✨ Overview

**SwitchMode** lets you create custom workspace profiles — **Work**, **Gaming**, **Study**, **Streaming**, or anything you need — and switch your entire Windows environment in **1 click**, from the **System Tray**, or via **global keyboard shortcuts**.

Launch apps in parallel, gracefully close distracting software, open browser tabs, switch your Windows audio output & volume, and toggle Focus Assist — all locally with zero cloud dependencies.

---

## 🚀 Features

| Feature | Description |
| :--- | :--- |
| **🎨 Custom Profiles** | Starts clean — create unlimited profiles with custom names, icons, accent colors, and global shortcuts. |
| **⚡ Parallel App Launcher** | Launches `.exe`, `.lnk` shortcuts, `.bat`, and `.cmd` files concurrently (non-blocking) with optional *"Skip if already running"* detection and a 1-click running-apps picker. |
| **🛡️ Safe Process Closer** | Sends a graceful `WM_CLOSE` first and only force-terminates unresponsive apps if explicitly enabled. Critical Windows processes (`explorer.exe`, `svchost.exe`, `csrss.exe`, `dwm.exe`, `winlogon.exe`, etc.) are protected by a hard-coded safelist. |
| **🌐 Browser URL Launcher** | Opens all profile links (GitHub, Notion, LMS, YouTube, etc.) as new tabs in your default browser. |
| **🔊 Windows Core Audio** | Automatically enumerates active playback devices via `IMMDeviceEnumerator`, switches the default audio output (`IPolicyConfig` + PowerShell fallback), and sets master volume (0–100%). |
| **🔕 Do Not Disturb** | Manages Windows Focus Assist / notification suppression gracefully without crashing if OS permissions restrict changes. |
| **📌 Ultra-Low-RAM Tray** | Closing the window destroys the WebView2 UI process and trims working memory (`~3–5 MB` in background) while keeping the System Tray menu and global hotkeys active. |
| **🌍 Bilingual Fluent UI** | Compact (`880×580`) Windows 11 Fluent Dark/Light UI with **Azerbaijani (AZ)** and **English (EN)** localization. |

---

## 💡 Why SwitchMode?

- **Minimal Footprint:** ~1.4 MB installer, ~3–5 MB background RAM in System Tray (WebView2 is destroyed on close and recreated on demand).
- **100% Offline & Private:** Zero telemetry, zero accounts. Everything is stored locally in `%APPDATA%\SwitchMode\profiles.json`.
- **Crash-Resistant Rust Core:** Every OS call (`CreateProcess`, `ShellExecute`, Core Audio COM, Registry, WNF) is handled safely with `Result<T, String>` — no `unwrap()` or panics on missing apps or disconnected audio devices.

---

## 📦 Download

Grab the latest Windows installer from the [**Releases**](https://github.com/Valehsuleymanli/SwitchMode/releases) page:

- **NSIS Installer (Recommended):** `SwitchMode_x.x.x_x64-setup.exe` (~1.44 MB)
- **MSI Installer:** `SwitchMode_x.x.x_x64_en-US.msi` (~2.12 MB)

---

## 🏗️ Architecture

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
    │   │   └── tray.rs                # Dynamic System Tray menu & memory trim
    │   ├── commands.rs                # Frontend <-> Rust #[tauri::command] handlers
    │   ├── lib.rs                     # Tauri app, tray lifecycle & plugin setup
    │   └── main.rs                    # Windows entry point
    ├── Cargo.toml
    └── tauri.conf.json
```

---

## 🛠️ Build from Source

### Prerequisites

- **Windows 10 / 11** (64-bit)
- **Rust** (1.77+, 2021 edition) & Cargo
- **Node.js** (18+) & `npm`
- **C++ Toolchain:** Microsoft Visual Studio C++ Build Tools *or* LLVM-MinGW (`x86_64-pc-windows-gnullvm`)
- **WebView2 Runtime** (pre-installed on Windows 11 and modern Windows 10)

### Commands

```powershell
# 1. Clone the repository
git clone https://github.com/Valehsuleymanli/SwitchMode.git
cd SwitchMode

# 2. Install frontend dependencies
npm install

# 3. Run in development mode
npm run tauri dev

# 4. Build production installers (NSIS .exe, .msi, and portable .exe)
npm run tauri build
```

---

## 🤝 Contributing

Contributions, bug reports, and feature ideas are welcome! See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines.

## 📄 License

Licensed under the [MIT License](LICENSE).

---

<div align="center">
  <sub>✨ Crafted with <strong>Vibe Coding</strong> — fast iteration, clean Rust + React architecture, and zero bloat.</sub>
</div>
