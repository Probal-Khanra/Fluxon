# Fluxon — Master Product & Engineering Roadmap

**Tagline:** *Zero-bloat embedded development. C++ and MicroPython, unified.*
**Vision:** A lightweight, hardware-first, AI-debuggable native desktop IDE for embedded systems (ESP32, STM32, Arduino) built on Tauri v2 + Rust + React + PlatformIO Core, designed to feel like precision test equipment rather than a bloated web editor.

## 1. Locked Tech Stack & Core Principles
- **Shell & Backend:** Tauri v2 (Rust), `thiserror` structured errors (`FluxonError`), structured file logging (`app_data_dir()/logs/fluxon.log`), one-click Markdown diagnostic reports.
- **Frontend:** React + TypeScript + Tailwind CSS + Zustand + Lucide SVG icons (strictly NO emojis anywhere in the UI).
- **Workspace:** `dockview` (Fixed & Dockable modes), Monaco Editor, `xterm.js` + `@xterm/addon-fit`.
- **Toolchain Engine:** Bundled `uv` sidecar bootstrapping an isolated Python 3.12 venv (`app_data_dir()/fluxon-env/`) containing PlatformIO Core (`pio`), `mpremote`, and `esptool`.
- **Engineering Rules:**
  - Windows-first, cross-platform ready (`PathBuf`, `#[cfg(target_os = "windows")]` with `CREATE_NO_WINDOW` on all subprocesses).
  - Strict IPC boundary: all Tauri `invoke()` and `listen()` calls live in `src/api/tauri.ts`.
  - Strict design tokens: all colors/fonts live in `src/styles/tokens.css` (`JetBrains Mono` for code/readouts).
  - Serial port handoff: Rust `AppState` owns the active serial handle; flashing or `mpremote` automatically releases the port, waits 250ms, runs, and reconnects.
  - Mock Hardware Mode (`mock_hardware` in `AppState`): allows testing UI/telemetry/crash tools without a physical board plugged in.

## 2. Completed Milestones (Current State)
- **Milestone 1 (Foundation & Hub):** `uv` sidecar bootstrapper, Start Screen, Recent Projects, 1-click `.ino` importer, live COM port detection, `EngineStatusBar`.
- **Hardening Pass:** `FluxonError`, rotating file logs, Copy AI Debug Report button, React `ErrorBoundary`, `tokens.css`, `settings.json`, `ARCHITECTURE.md`.
- **Milestone 2 (Core Workspace):** `dockview` shell (Fixed/Dockable toggle), Monaco multi-file tabs, Auto-Save on Compile/Flash, `xterm.js` Build Output + Serial Monitor (DTR/RTS toggles, Hard Reset, auto-handoff), per-project `.fluxon/workspace.json`.
- **Milestone 3 (Daily Driver Core):** Visual `platformio.ini` editor (Platform Source switcher, LDF mode, Clean Build Cache), In-App Library Manager (PlatformIO Registry v3 API + GitHub URLs), MicroPython `mpremote` workflow + On-Board Files, Board Connection Doctor (`os/drivers_win.rs`).
- **Milestone 4 & UX Upgrade:** Global Command Palette (`Ctrl+K`), Interactive Board Pinout Viewer + Extensible Custom Pinouts (`app_data_dir()/pinouts/`), Hardware Quick-Calc Drawer, In-App Appearance/Theme/Font Store (zero-sideload), Affinity-style two-tier Top Bar, Dockable `dockview` tool panels.
- **Milestone 5 (Pro Suite):** Live Serial Telemetry Plotter (Canvas multi-channel + Mock simulator), One-Click ESP32 Crash Decoder (`addr2line` + Monaco jump-to-line), ELF Flash & RAM Memory Map (`pio run -t size` + `nm` top symbols).
- **Milestone 6 (Embedded IntelliSense):** `clangd` LSP stdio bridge (`compile_commands.json` + autocomplete, hover, go-to-definition, diagnostics) and offline MicroPython embedded stubs.
- **Milestone 7 (Lite Mode & v1.0.0 Release Packaging):** `React.lazy` panel code-splitting, `liteMode` for low-end PCs (disables `clangd`, Monaco visual effects, and CSS blur/transitions), optimized `[profile.release]` (`lto`, `strip`, `opt-level = "s"`), release context-menu/reload guards, and Windows NSIS (`.exe`) + MSI (`.msi`) installer bundling with `uv` sidecar.

## 3. Future Roadmap (Post-v1.0.0 — Do NOT Build Until Requested)
- **ESP32 Partition & Filesystem Manager:** Visual partition table editor + LittleFS / SPIFFS image builder and uploader.
- **Built-in IoT Test Bench:** Dockable MQTT, WebSocket, and HTTP client for testing ESP32/IoT nodes directly inside Fluxon.
- **One-Click ESP32 OTA Flasher:** mDNS device discovery + wireless `.bin` firmware upload.
- **Offline Datasheet & Schematic PDF Vault:** Local per-project or global PDF viewer for keeping MCU/sensor datasheets docked next to code.
- **Hardware Debugging:** OpenOCD + GDB integration (breakpoints, register/variable inspection) for ST-Link and ESP32 USB-JTAG.
- **UI Polish Pass:** Frameless custom native titlebar integration, micro-animations, and layout refinements after all core features stabilize.
- **Cross-Platform Expansion:** Linux (`udev` rules / `dialout` group checks in `os/drivers_linux.rs`) and macOS (`os/drivers_macos.rs`) + target-triple `uv` sidecar bundling.
- **Packaging & Distribution:** Standalone Windows `.msi` / `.exe` installer (`npm run tauri build`), app signing, and Tauri auto-updater.
