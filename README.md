# Fluxon

*High-Performance, Lightweight Embedded Systems IDE*

[![Release](https://img.shields.io/badge/release-v1.0.0-ef4444?style=flat-square)](https://github.com/Probal-Khanra/Fluxon/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square)](LICENSE)
[![Platform: Windows](https://img.shields.io/badge/platform-Windows-3b82f6?style=flat-square)](https://github.com/Probal-Khanra/Fluxon/releases)

---

## Why Fluxon?

Traditional embedded toolchains force you to choose between bloated Electron/VS Code extensions that consume gigabytes of RAM or fragile, manual Python and `PATH` setups for PlatformIO.

**Fluxon** is built on a native **Tauri + Rust** backend with a clean, hardware-first workspace. It bootstraps its own isolated Python and PlatformIO toolchain automatically, stays responsive even on low-end laptops via **Lite Mode** (lazy-loaded panels, optional `clangd` suspension, and reduced animation overhead), and puts serial debugging, pinouts, and firmware diagnostics one click away.

---

## Key Features

- **Zero-Config Toolchain:** Automatic, isolated PlatformIO and MicroPython environment provisioning powered by a bundled `uv` sidecar—no system Python or manual `PATH` edits required.
- **Embedded IntelliSense:** Live `clangd` C/C++ language server integration (`compile_commands.json` generation) plus offline MicroPython stubs for instant autocomplete and diagnostics.
- **Interactive Board Pinout Viewer:** Built-in, searchable pinout diagrams for **ESP32**, **ESP32-C3**, **ESP32-S3**, **STM32 Blue Pill**, and **Arduino Uno**.
- **Pro Serial Monitor:** Collapsible Quick-Send Macro Bar (up to 5 per-project macros), `[HH:MM:SS.mmm]` timestamps, ASCII/HEX display toggle, automatic `ERROR`/`WARN`/`Guru Meditation` highlighting, `.log` session recording, and Smart USB Port Memory (VID/PID matching).
- **Hardware & Firmware Suite:** Live multi-channel Serial Telemetry Plotter, One-Click ESP32 Crash Decoder, ELF Flash/RAM Memory Map Analyzer, Hardware Calculators, Offline Hardware Snippet Vault, Clean Project ZIP Export, and Local Firmware Snapshots.
- **Customizable & Self-Updating:** Live Theme Studio, customizable single-row top toolbar, Command Palette (`Ctrl+K`), and non-intrusive signed in-app updates.

### Serial Monitor & Quick-Send Macros

- **Baud Rate & Line Endings:** Match your firmware's `Serial.begin(...)` speed and choose `NL (\n)`, `CR (\r)`, `CRLF (\r\n)`, or `No Line Ending` for outgoing commands.
- **Timestamps & ASCII / HEX:** Toggle `[HH:MM:SS.mmm]` per-line timestamps or switch between ASCII text and raw hexadecimal byte output.
- **Session Recording (`.log`):** Click **Log** to stream incoming serial traffic directly to `<project>/.fluxon/logs/serial-<timestamp>.log`.
- **DTR / RTS & Hard Reset:** Manually toggle DTR/RTS lines or trigger a hardware reset pulse.
- **Quick-Send Macros:** Save up to 5 one-click command buttons per project in `.fluxon/workspace.json` (click the pencil icon or right-click any macro to edit).

---

## Download & Quick Start

### Windows Installer (Recommended)
Download the latest standalone `.exe` (NSIS) or `.msi` installer from the [Fluxon Releases](https://github.com/Probal-Khanra/Fluxon/releases) page.

### Build from Source

**Prerequisites:** Node.js 20+, Rust (stable), and MSVC Build Tools (Windows).

```powershell
# 1. Clone the repository
git clone https://github.com/Probal-Khanra/Fluxon.git
cd Fluxon

# 2. Install frontend dependencies
npm install

# 3. Launch in development mode
npm run tauri dev
```

---

## Acknowledgements & Trademarks

Fluxon is made possible by open-source projects including **PlatformIO**, **Tauri**, **Monaco Editor**, **xterm.js**, **Astral (`uv`)**, and **MicroPython**. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for full license attributions.

PlatformIO, Arduino, Espressif / ESP32, and STMicroelectronics / STM32 are trademarks of their respective owners and are used solely for hardware compatibility identification.

---

## License & Branding

The Fluxon source code is licensed under the [MIT License](LICENSE). The **Fluxon** name and application icon are reserved for official releases distributed from this repository.

Built by **Probal Khanra**
