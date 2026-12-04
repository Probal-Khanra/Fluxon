<div align="center">

# Fluxon

**Zero-bloat, native embedded systems IDE for ESP32, STM32, Arduino & MicroPython — built with Rust & Tauri v2.**

[![Release](https://img.shields.io/badge/release-v1.2.0-ef4444?style=flat-square)](https://github.com/Probal-Khanra/Fluxon/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%2010%2F11%20x64-3b82f6?style=flat-square)](https://github.com/Probal-Khanra/Fluxon/releases/latest)
[![Stack](https://img.shields.io/badge/stack-Rust%20%C2%B7%20Tauri%20v2%20%C2%B7%20React%20%C2%B7%20TypeScript-a855f7?style=flat-square)](#build-from-source--project-architecture)

[Download](#download--windows-installation-guide) · [Features](#complete-feature-showcase) · [Why Fluxon?](#why-fluxon) · [Serial Monitor Guide](#serial-monitor--quick-send-macros-guide) · [Build from Source](#build-from-source--project-architecture)

<br />

<img src="./docs/screenshots/start-screen.png" alt="Fluxon Start Screen — Recent Projects with Pin/Remove Actions and Quick Actions" width="100%" />

</div>

---

## Why Fluxon?

Embedded developers shouldn't have to choose between gigabyte-heavy Electron editors or fragile manual Python `PATH` setups. **Fluxon** combines a native **Rust + Tauri v2** backend with a hardware-first workspace that stays fast even on low-end laptops.

| Capability | Fluxon | VS Code + PlatformIO | Arduino IDE 2.x |
| :--- | :--- | :--- | :--- |
| **RAM & Startup Footprint** | Lightweight native WebView2 + Rust backend + **Lite Mode** for low-end laptops | Heavy Electron runtime + multiple extension hosts | Electron / Theia runtime |
| **Toolchain Setup** | Zero-config isolated Python 3.12 via bundled `uv` + automatic PlatformIO Core & `mpremote` | Manual Python / extension setup; frequent `PATH` conflicts | Board Manager downloads, no native PlatformIO / MicroPython |
| **Built-In Hardware Tooling** | Zoomable/pannable Pinout Viewer + **Visual Custom Board Builder**, LittleFS/SPIFFS Uploader, Wireless OTA (mDNS), Crash Decoder, Memory Map & Calculators | Requires separate third-party extensions or CLI scripts | Basic Board/Library Manager only |
| **Debugging & Telemetry** | Unified bottom drawer: **Build Output**, **Serial Monitor** (timestamps, ASCII/HEX, `.log`, DTR/RTS, Macros), and real-time **Serial Plotter** | Separate terminal tabs; no built-in multi-channel plotter | Basic Serial Monitor + simple Plotter |

---

## Complete Feature Showcase

### Core Editor & Intelligence
- **Monaco Editor + Embedded IntelliSense:** Live `clangd` C/C++ language server integration (`compile_commands.json` generation) and offline MicroPython stubs.
- **Click-to-Jump Compiler Errors:** GCC/PlatformIO `file:line:col` errors in Build Output are clickable links that jump straight to the exact line and column in Monaco.
- **Hardware Snippet Vault:** Cursor-positioned insertion for I2C scanners, non-blocking `millis()` timers, ESP32 Wi-Fi auto-reconnect, ESP-NOW, deep sleep, and MicroPython IRQs.
- **Project Explorer & Ergonomics:** Active target-folder selection (`+File` / `+Folder` in selected directory), right-click file actions (Rename, Delete, Reveal in Explorer), `.ino` Arduino sketch importer, Firmware Snapshots, clean `.zip` export, and responsive half-screen split layout.

<div align="center">
  <img src="./docs/screenshots/workspace.jpg" alt="Fluxon IDE Workspace — Monaco Editor, Build Output, and Interactive ESP32 Pinout Viewer" width="92%" />
</div>

### Interactive Pinouts & Visual Custom Board Builder (`v1.2.0`)
- **Built-In Board Diagrams:** ESP32 DevKit V1 (30-pin & 38-pin), ESP32-S3, ESP32-C3 SuperMini, Seeed XIAO ESP32C3, STM32 Blue Pill, and Arduino Uno.
- **Pan, Zoom & Interface Filters:** Scroll-wheel zoom, click-and-drag panning, bus filters (`I2C`, `SPI`, `UART`, `ADC`, `PWM`, `Power/GND`, `Strapping/Warn`), and copyable GPIO voltage/warning specs.
- **Visual Custom Board Pinout Builder GUI:** Create, edit, and permanently store custom boards (`~/.fluxon/custom-boards.json`) using a pin-by-pin visual table editor with live miniature SVG preview—plus an optional Import/Export JSON tab for power users.

### Embedded Build, Flash & Wireless OTA (`v1.2.0`)
- **Locked Right-Edge Execution Bar:** `[env ▾]`, `[Port ▾ + Refresh]`, **Compile**, and **Flash ▾** stay pinned at the far right with USB VID/PID smart port memory and post-build `RAM %` / `Flash %` telemetry pills.
- **One-Click Wireless OTA Flasher:** Automatically discovers `_arduino._tcp.local.` mDNS boards right inside the Port Selector, with manual IP support and optional per-project saved OTA passwords.
- **One-Click LittleFS / SPIFFS Filesystem Uploader:** Initialize `<project>/data/`, inspect asset sizes, and run `buildfs` / `uploadfs` in one click.
- **Concurrent Library Manager:** Install multiple PlatformIO libraries simultaneously with collapsible transitive dependency trees (`+N dependencies`).

### Serial Monitor, Live Plotter & Hardware Diagnostics

#### Serial Monitor & Quick-Send Macros Guide

| Control | Function |
| :--- | :--- |
| **Baud Rate (`115200 ▾`)** | Sets serial communication speed in bits/sec (must match `Serial.begin(...)`). |
| **Timestamps (`Clock`)** | Prepends `[HH:MM:SS.mmm]` arrival timestamps to each incoming serial line. |
| **ASCII / HEX** | Switches between plain text (ASCII) and raw hexadecimal byte view. |
| **Record `.log` (`Log`)** | Streams all incoming serial traffic live to `<project>/.fluxon/logs/serial-<timestamp>.log`. |
| **DTR / RTS & Reset** | Manually toggle DTR/RTS control lines or send a hardware reset pulse to reboot the MCU. |
| **Line Endings (`\n` / `\r\n`)** | Appends `NL`, `CR`, `CRLF`, or no ending when sending commands from the input bar or macros. |
| **Quick-Send Macros (`⚡`)** | Save up to 5 one-click command buttons per project in `.fluxon/workspace.json` (click the pencil icon or right-click to edit). |

- **Live Serial Plotter:** Multi-channel real-time graphing for JSON (`{"temp":28.4}`) and `key:value` / CSV streams with pause/resume and auto-scaling.
- **Diagnostic & Engineering Suite:** One-Click ESP32 Crash / Backtrace Decoder, ELF Flash/RAM Memory Map Analyzer, Hardware Calculators, Connection Doctor (USB-UART driver diagnostics), Live Theme Studio, and **Lite Mode**.

---

## Download & Windows Installation Guide

Download the latest standalone Windows `.exe` (NSIS) or `.msi` installer from **[Fluxon Releases](https://github.com/Probal-Khanra/Fluxon/releases/latest)**.

> **Windows Installation Note:** Fluxon is a free, open-source project without a commercial EV code-signing certificate yet, so Windows Defender SmartScreen may display *"Windows protected your PC"*. Click **More info → Run anyway** to proceed.

To verify your download against the `SHA256SUMS.txt` file attached to each release:

```powershell
certutil -hashfile Fluxon_1.2.0_x64-setup.exe SHA256
```

---

## Build from Source & Project Architecture

**Prerequisites:** Node.js 20+, Rust (stable), and Microsoft C++ Build Tools (Windows).

```powershell
# 1. Clone the repository
git clone https://github.com/Probal-Khanra/Fluxon.git
cd Fluxon

# 2. Install frontend dependencies
npm install

# 3. Launch in development mode
npm run tauri dev
```

Fluxon pairs a **Tauri v2 + Rust** backend (`src-tauri/`) for serial I/O, mDNS OTA discovery, `clangd` LSP bridging, and `uv`-isolated PlatformIO/MicroPython execution with a **React + TypeScript + Tailwind + Monaco + xterm.js** frontend (`src/`). See [ARCHITECTURE.md](ARCHITECTURE.md) for the full technical blueprint.

---

## Acknowledgements, Trademarks & License

Fluxon is powered by open-source software including **Tauri**, **Monaco Editor**, **xterm.js**, **PlatformIO Core**, **MicroPython / `mpremote`**, **Astral (`uv`)**, **LLVM `clangd`**, and **Lucide Icons**. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for full license attributions.

PlatformIO, Arduino, Espressif / ESP32, and STMicroelectronics / STM32 are trademarks of their respective owners and are referenced solely for hardware compatibility identification.

The Fluxon source code is licensed under the [MIT License](LICENSE) (`Copyright (c) 2026 Probal Khanra`). The **Fluxon** name and application logo are reserved for official releases distributed from this repository.

<div align="center">
  <sub>Built by <strong>Probal Khanra</strong></sub>
</div>
