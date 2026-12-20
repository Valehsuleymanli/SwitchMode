# Contributing to SwitchMode

Thank you for your interest in contributing to **SwitchMode**!

## Development Setup

1. Fork the repository and clone it locally.
2. Install frontend dependencies:
   ```powershell
   npm install
   ```
3. Run the application in development mode:
   ```powershell
   npm run tauri dev
   ```

## Before Submitting a Pull Request

- Ensure TypeScript and Vite build cleanly:
  ```powershell
  npm run build
  ```
- Ensure Rust tests pass with zero warnings:
  ```powershell
  cargo test --manifest-path src-tauri/Cargo.toml
  ```
- Never use `unwrap()` or `panic!()` on runtime OS operations (process, audio, registry, filesystem). Always return `Result<T, String>`.
- Keep both `src/locales/az.json` and `src/locales/en.json` updated when adding UI strings.
