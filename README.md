<div align="center">

<img src="./src-tauri/icons/128x128.png" alt="Fluxon Logo" width="64" />

# Fluxon

**Zero-bloat, native embedded systems IDE for ESP32, STM32, Arduino & MicroPython — built with Rust & Tauri v2.**

[![Release](https://img.shields.io/badge/release-v1.6.5-ef4444?style=flat-square)](https://github.com/Probal-Khanra/Fluxon/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-22c55e?style=flat-square)](LICENSE)
[![Platform](https://img.shields.io/badge/platform-Windows%2010%2F11%20%C2%B7%20macOS%20(Universal)%20%C2%B7%20Linux%20(deb%20%2F%20AppImage%20%2F%20rpm)-181b22?style=flat-square&labelColor=0c0d10)](https://github.com/Probal-Khanra/Fluxon/releases/latest)
[![Stack](https://img.shields.io/badge/stack-Rust%20%2B%20Tauri%20v2-181b22?style=flat-square&labelColor=0c0d10)](#build-from-source--project-architecture)

[Website](https://fluxon.probal.dpdns.org) · [Download](#download--installation-guide) · [Visual Guide](https://fluxon.probal.dpdns.org/guide.html) · [Docs](docs/USER_GUIDE.md) · [Features](#complete-feature-showcase) · [Why Fluxon?](#why-fluxon) · [Roadmap](ROADMAP.md) · [Build from Source](#build-from-source--project-architecture)

<br />

<img src="./docs/screenshots/workspace.png" alt="Fluxon IDE Workspace — Monaco Editor, Build Output, and Interactive ESP32 Pinout Viewer" width="100%" />

</div>

---

## Quick Start in 60 Seconds

1. **Download & Run:** Grab the Windows installer (`.exe` / `.msi`) or Linux package (`.deb` / `.rpm` / `.AppImage`) from [Releases](https://github.com/Probal-Khanra/Fluxon/releases/latest).
2. **Open or Scaffold:** Create an ESP32, STM32, Arduino, or MicroPython project instantly with native Rust scaffolding—Fluxon syncs isolated Python 3.12 + PlatformIO in the background via bundled `uv`.
3. **Compile & Flash:** Plug in your board (remembered per editor tab via COM port binding), and click **Flash**—Fluxon auto-releases held serial ports, streams live unbuffered `esptool` progress with `BOOT` button prompts, or pushes wirelessly over Wi-Fi OTA.

> [!TIP]
> Press `Ctrl+K` (`⌘K` on macOS) anywhere in Fluxon to open the Command Palette for instant access to boards, snapshots, snippets, and tools.

---

## Why Fluxon?

Embedded developers shouldn't have to choose between gigabyte-heavy Electron editors or fragile manual Python `PATH` setups. **Fluxon** combines a native **Rust + Tauri v2** backend with a hardware-first workspace that stays fast even on low-end laptops.

| Capability | Fluxon | VS Code + PlatformIO | Arduino IDE 2.x |
| :--- | :--- | :--- | :--- |
| **RAM & Startup Footprint** | Lightweight native WebView2 + Rust backend + **Lite Mode** for low-end laptops | Heavy Electron runtime + multiple extension hosts | Electron / Theia runtime |
| **Toolchain Setup** | Zero-config isolated Python 3.12 via bundled `uv` + automatic PlatformIO Core & `mpremote` | Manual Python / extension setup; frequent `PATH` conflicts | Board Manager downloads, no native PlatformIO / MicroPython |
| **Built-In Hardware Tooling** | Zoomable/pannable Pinout Viewer + **Visual Custom Board Builder**, LittleFS/SPIFFS Uploader, Wireless OTA (mDNS), Crash Decoder, Memory Map & Calculators | Requires separate third-party extensions or CLI scripts | Basic Board/Library Manager only |
| **Debugging & Telemetry** | Unified bottom drawer: **Build Output** (unbuffered `esptool` progress + `BOOT` prompt), **Dual Serial Monitor** (60 FPS buffered, `Ctrl+C` copy, ASCII/HEX, `.log`, DTR/RTS, Macros), and **Split Dual Serial Plotter** | Separate terminal tabs; no built-in dual-port plotter | Basic Serial Monitor + simple Plotter |
| **Workspace & Ribbon** | **Fusion-inspired CAD Top Ribbon** with shortcut tooltips, **Explorer drag-and-drop** file/folder moving, and **per-tab COM port & environment memory** | Cluttered sidebars; no per-file COM port memory | Minimal toolbar |

---

## Complete Feature Showcase

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>Native Rust + Tauri v2 Engine</strong><br />
      <sub>Instant startup, zero Electron bloat, and a dedicated <strong>Lite Mode</strong> that suspends heavy background services on low-end laptops.</sub>
    </td>
    <td width="50%" valign="top">
      <strong>22 Boards, Examples &amp; Sensor Generator</strong><br />
      <sub>Searchable wizard for ESP32/S3/C3/C6, RP2040/RP2350, STM32, Teensy, Uno R4 &amp; micro:bit V2, plus 10 built-in Examples and a 12-module Sensor Code Generator.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Interactive Pinouts &amp; Conflict Checker</strong><br />
      <sub>18 built-in zoomable board diagrams + Visual Custom Board Builder, plus automated Pin Conflict &amp; Boot Strapping Hazard scanning.</sub>
    </td>
    <td width="50%" valign="top">
      <strong>Wireless OTA, LittleFS &amp; Multi-Board Flash</strong><br />
      <sub>mDNS <code>_arduino._tcp.local</code> OTA discovery, 1-click <code>data/</code> LittleFS upload, and concurrent Multi-Board Synced Flashing across 2+ COM ports.</sub>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>Dual Serial Monitor &amp; Live Plotter</strong><br />
      <sub>Side-by-side Dual COM port monitoring, timestamps, ASCII/HEX, <code>.log</code> capture, Quick-Send Macros, and multi-channel real-time graphing.</sub>
    </td>
    <td width="50%" valign="top">
      <strong>Git &amp; Diff, Size Diff &amp; Diagnostics</strong><br />
      <sub>Built-in Git panel with side-by-side Monaco DiffEditor, ELF Flash/RAM Firmware Size Diff, ESP32 Crash Decoder, Platform Manager, and Eye-Friendly Light/Dark Themes.</sub>
    </td>
  </tr>
</table>

<br />

<table>
  <tr>
    <td width="50%" align="center">
      <img src="./docs/screenshots/start-screen.png" alt="Fluxon Start Screen" width="100%" /><br />
      <sub><em>Distraction-free Start Screen with pinned recent projects, compact paths, and one-click project scaffolding.</em></sub>
    </td>
    <td width="50%" align="center">
      <img src="./docs/screenshots/workspace.png" alt="Fluxon Active Workspace" width="100%" /><br />
      <sub><em>Unified Workspace: Monaco Editor, clickable Build Output with RAM/Flash pills, and zoomable ESP32 Pinout Viewer.</em></sub>
    </td>
  </tr>
</table>

---

## Serial Monitor & Quick-Send Macros Guide

| Control | Function |
| :--- | :--- |
| **Baud Rate (`115200 ▾`)** | Sets serial communication speed in bits/sec (must match `Serial.begin(...)`). |
| **Timestamps (`Clock`)** | Prepends `[HH:MM:SS.mmm]` arrival timestamps to each incoming serial line. |
| **ASCII / HEX** | Switches between plain text (ASCII) and raw hexadecimal byte view. |
| **Record `.log` (`Log`)** | Streams all incoming serial traffic live to `<project>/.fluxon/logs/serial-<timestamp>.log`. |
| **DTR / RTS & Reset** | Manually toggle DTR/RTS control lines or send a hardware reset pulse to reboot the MCU. |
| **Line Endings (`\n` / `\r\n`)** | Appends `NL`, `CR`, `CRLF`, or no ending when sending commands from the input bar or macros. |
| **Quick-Send Macros (`⚡`)** | Save up to 5 one-click command buttons per project in `.fluxon/workspace.json` (click the pencil icon or right-click to edit). |

---

## Download & Installation Guide

### Platform Support

- **Windows (x64):** Tested and verified on hardware.
- **Linux (x64 / ARM64) & macOS (Apple Silicon / Intel) — Beta:** Built via cross-platform Tauri/Rust CI, not yet hand-tested on physical hardware; bug reports and feedback welcome.

### Windows Installation

Download the latest standalone Windows `.exe` (NSIS) or `.msi` installer from **[Fluxon Releases](https://github.com/Probal-Khanra/Fluxon/releases/latest)**.

> [!NOTE]
> **Windows SmartScreen:** Fluxon is a free, open-source project without a commercial EV code-signing certificate yet, so Windows Defender SmartScreen may display *"Windows protected your PC"*. Click **More info → Run anyway** to proceed.

To verify your download against the `SHA256SUMS.txt` file attached to each release:

```powershell
certutil -hashfile Fluxon_1.6.5_x64-setup.exe SHA256
```

### macOS Installation (Universal Apple Silicon + Intel — Beta)

Download the universal `.dmg` (`Fluxon_1.6.5_universal.dmg`) from **[Fluxon Releases](https://github.com/Probal-Khanra/Fluxon/releases/latest)** (checksums in `SHA256SUMS-macos.txt`). Drag **Fluxon.app** into **Applications**.

> [!NOTE]
> **macOS Gatekeeper:** Because Fluxon is an open-source release without a paid Apple Developer ID signature yet, run `xattr -cr /Applications/Fluxon.app` in Terminal if macOS warns on first launch.

### Linux Installation

**Recommended (One-command setup — any x64 distro):**

```bash
curl -fsSL https://raw.githubusercontent.com/Probal-Khanra/Fluxon/main/install.sh | bash
```

This single command automatically:
- Downloads the latest `.AppImage` and verifies its SHA256 checksum
- Installs to `~/.local/bin/fluxon.AppImage` (symlinked as `fluxon`) so **built-in auto-updates work without `sudo`**
- Adds Fluxon to your **app launcher**, installs its **icon**, and creates a **Desktop shortcut** (if `~/Desktop` exists)
- Adds `~/.local/bin` to your `PATH` (in `~/.bashrc` / `~/.zshrc` if present)
- Configures **USB serial port access** (`dialout` or `uucp` group + instant `udev` `uaccess` rules for CP210x, CH340, FTDI, ESP32, Pico, Arduino, STM32 & Teensy — unplug/replug if already connected)
- Launches Fluxon immediately

Optional flags: `--no-launch`, `--no-desktop`, `--skip-serial` (e.g. `curl -fsSL https://raw.githubusercontent.com/Probal-Khanra/Fluxon/main/install.sh | bash -s -- --no-desktop`).

<details>
<summary><strong>Alternative: Native packages (.deb / .rpm / Arch PKGBUILD)</strong></summary>

Checksums are listed in `SHA256SUMS-linux.txt` on **[Fluxon Releases](https://github.com/Probal-Khanra/Fluxon/releases/latest)**:

- **Ubuntu / Linux Mint / Debian (`.deb`):**
  ```bash
  curl -fsSL "$(curl -fsSL https://api.github.com/repos/Probal-Khanra/Fluxon/releases/latest | grep -oE 'https://[^"]+\.deb"' | tr -d '"' | head -n1)" -o /tmp/fluxon.deb && sudo apt install -y /tmp/fluxon.deb && (nohup fluxon >/dev/null 2>&1 &)
  ```
- **Fedora / RHEL (`.rpm`):**
  ```bash
  curl -fsSL "$(curl -fsSL https://api.github.com/repos/Probal-Khanra/Fluxon/releases/latest | grep -oE 'https://[^"]+\.rpm"' | tr -d '"' | head -n1)" -o /tmp/fluxon.rpm && sudo dnf install -y /tmp/fluxon.rpm && (nohup fluxon >/dev/null 2>&1 &)
  ```
- **Arch Linux / EndeavourOS / CachyOS / Artix (native `pacman` package):**
  ```bash
  rm -rf /tmp/fluxon-aur && mkdir -p /tmp/fluxon-aur && (cd /tmp/fluxon-aur && curl -fsSL https://raw.githubusercontent.com/Probal-Khanra/Fluxon/main/packaging/aur/PKGBUILD -o PKGBUILD && makepkg -si --noconfirm) && (nohup fluxon >/dev/null 2>&1 &)
  ```

> **Serial permissions (native packages):** Add your user to `dialout` (Debian/Ubuntu/Mint/Fedora) or `uucp` (Arch/EndeavourOS/CachyOS/Artix), then log out and back in:
> ```bash
> sudo usermod -aG dialout $USER   # Debian / Ubuntu / Mint / Fedora
> sudo usermod -aG uucp $USER      # Arch / EndeavourOS / CachyOS / Artix
> ```

</details>

---

## Build from Source & Project Architecture

**Prerequisites:** Node.js 20+, Rust (stable), plus Microsoft C++ Build Tools (Windows) or `libwebkit2gtk-4.1-dev` + `libudev-dev` (Linux).

```powershell
# 1. Clone the repository
git clone https://github.com/Probal-Khanra/Fluxon.git
cd Fluxon

# 2. Install frontend dependencies
npm install

# 3. Launch in development mode
npm run tauri dev
```

### Technology Stack, Registries & Toolchain

Fluxon builds on battle-tested open-source embedded tooling rather than reinventing compilers or package registries:

| Area | What Fluxon Uses | Details & Source |
| :--- | :--- | :--- |
| **Desktop & Backend** | **Tauri v2**, **Rust**, `tokio`, `serialport`, `mdns-sd`, `reqwest` | Native OS WebView (WebView2 / WebKit / WebKitGTK 4.1), USB-UART I/O, `_arduino._tcp.local.` mDNS OTA discovery, and `clangd` stdio JSON-RPC proxy (`src-tauri/`). |
| **Frontend & Editor** | **React 18**, **TypeScript**, **Vite 6**, **Tailwind CSS**, **Zustand**, **Dockview**, **Monaco Editor**, **xterm.js**, **Lucide** | Dockable IDE layout, code editor, interactive serial terminal/plotter, and offline MicroPython stubs (`src/`). |
| **Where Libraries & Boards Come From** | **PlatformIO Registry** (`api.registry.platformio.org/v3`), **Community `https://` Registries**, **Google Fonts API** | C/C++ libraries are searched via the PlatformIO Registry API and installed into `platformio.ini` (`lib_deps`). Themes & JSON Hardware Packs can be loaded from `https://` community registries or local JSON. |
| **Where Code Is Compiled & Flashed** | **100% Local** in `<app_data_dir>/fluxon-env/` via **Astral `uv`** + **PlatformIO Core (`pio`)**, **`mpremote`**, **`esptool`** | No cloud builds. Fluxon uses bundled `uv` to isolate Python 3.12 + `platformio` + `mpremote` + `esptool`. PlatformIO runs vendor GCC toolchains from `~/.platformio/packages/` (Xtensa/RISC-V ESP32, ARM STM32, AVR) and builds LittleFS/SPIFFS images locally. |
| **Language Intelligence & Distribution** | **LLVM `clangd`**, **GitHub Actions & GitHub Releases** | `clangd` powers C/C++ IntelliSense from PlatformIO's `compile_commands.json`. Cross-platform installers, checksums, and in-app `tauri-plugin-updater` releases are served via GitHub Releases. |

See [ARCHITECTURE.md](ARCHITECTURE.md) for the full folder, command, and IPC blueprint.

---

## Acknowledgements, Trademarks & License

Fluxon is powered by open-source software including **Tauri**, **Monaco Editor**, **xterm.js**, **PlatformIO Core**, **MicroPython / `mpremote`**, **Astral (`uv`)**, **LLVM `clangd`**, and **Lucide Icons**. See [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for full license attributions.

PlatformIO, Arduino, Espressif / ESP32, and STMicroelectronics / STM32 are trademarks of their respective owners and are referenced solely for hardware compatibility identification.

The Fluxon source code is licensed under the [MIT License](LICENSE) (`Copyright (c) 2026 Probal Khanra`). The **Fluxon** name and application logo are reserved for official releases distributed from this repository.

<div align="center">
  <sub>Built by <strong>Probal Khanra</strong></sub>
</div>
