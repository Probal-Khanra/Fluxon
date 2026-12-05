# Fluxon Development Roadmap & Live Status

> Permanent tracker for shipped features, local uncommitted work, and upcoming milestones.

---

## Release Status Overview

| Milestone | Status | Target / Notes |
| :--- | :--- | :--- |
| **v1.0.0 — Core IDE & Pro Suite** | ![Shipped](https://img.shields.io/badge/status-shipped-22c55e?style=flat-square) | Windows `.exe` / `.msi`, `uv` toolchain, Monaco + `clangd`, Serial Monitor & Plotter, In-App Updater |
| **v1.1.0 — Workspace & Ergonomics** | ![Shipped](https://img.shields.io/badge/status-shipped-22c55e?style=flat-square) | Half-screen responsive layout, Resizable Right Tool Dock, Pinout Zoom/Pan, Concurrent Library Manager |
| **v1.2.0 — Hardware Power-Ups** | ![Shipped](https://img.shields.io/badge/status-shipped-22c55e?style=flat-square) | Visual Custom Board Builder GUI, LittleFS/SPIFFS Uploader, Wireless OTA (mDNS), `SHA256SUMS` |
| **v1.3.0 — Cross-Distro Linux** | ![Shipped](https://img.shields.io/badge/status-shipped-22c55e?style=flat-square) | `.deb`, `.rpm`, `.AppImage`, Wayland/NVIDIA guard, Linux `dialout`/`uucp` doctor, AUR `PKGBUILD` |
| **v1.5.0 — Pro Workbench, macOS & Tools** | ![Shipped](https://img.shields.io/badge/status-shipped-22c55e?style=flat-square) | 22 Boards, 18 Pinouts, Universal macOS `.dmg`, Examples, Sensor Gen, Conflict Checker, Dual Serial, Git & Diff, Size Diff, Multi-Flash, 2-Tab Ribbon & Faded Light Themes |

---

## Shipped in v1.5.0

- [x] **22 Searchable Boards in New Project Wizard** (`src/components/hub/NewProjectModal.tsx`)
  - Added ESP32-C6, Seeed XIAO ESP32S3, Arduino Nano ESP32, Raspberry Pi Pico W, Pico 2 W (`RP2350`), Arduino Uno R4 WiFi, Mega 2560, Nano, Giga R1 WiFi, WeAct STM32F411 Black Pill, STM32F103 Blue Pill, Teensy 4.1, Adafruit Feather M4 Express, and BBC micro:bit V2.
- [x] **Framework & MicroPython Starter Templates** (`src-tauri/src/commands/project_cmd.rs`)
  - Per-board valid framework filtering (`arduino`, `espidf`, `stm32cube`).
  - Tailored starters: ESP-IDF `app_main`, STM32Cube `main`, Arduino `setup`/`loop`, and MicroPython `Blink` vs `Wi-Fi + JSON Telemetry`.
- [x] **11 New Interactive Pinout Diagrams** (`src/data/pinouts/` & `src/components/tools/PinoutViewerPanel.tsx`)
  - `raspberry-pi-pico.json`, `stm32-blackpill-f411.json`, `esp32-c6-devkit.json`, `arduino-mega-2560.json`, `teensy-41.json`, `arduino-uno-r4-wifi.json`, `arduino-giga-r1-wifi.json`, `arduino-nano-esp32.json`, `adafruit-feather-m4.json`, `xiao-esp32s3.json`, `bbc-microbit-v2.json`.
- [x] **Universal macOS (`.dmg`) Release Pipeline** (`.github/workflows/release.yml` & `src-tauri/tauri.conf.json`)
  - Added `macos-latest` CI job building `--target universal-apple-darwin` with `uv-aarch64-apple-darwin` & `uv-x86_64-apple-darwin` sidecars and `SHA256SUMS-macos.txt`.
- [x] **Built-in Examples Browser** (`src/data/examples.ts` & `src/components/tools/ExamplesModal.tsx`)
  - 10 curated C++ & MicroPython examples (Blink, I2C Scanner, PWM Fade, ESP32 Wi-Fi WebServer, ESP-NOW, Deep Sleep, BLE Beacon, MicroPython Blink/I2C/Wi-Fi) accessible via `File > Examples...` and `Ctrl+K`.
- [x] **Platform / Core Manager** (`src-tauri/src/commands/pio_cmd.rs` & `src/components/tools/PlatformManagerPanel.tsx`)
  - List, install, and update PlatformIO MCU platforms (`espressif32`, `ststm32`, `raspberrypi`, `atmelavr`, `teensy`, `nordicnrf52`, `atmelsam`, `renesas-ra`) in the Right Tool Dock.
- [x] **Pin Conflict & Boot Hazard Checker** (`src/services/pinConflictChecker.ts` & `src/components/tools/PinConflictModal.tsx`)
  - Scans C++/MicroPython files against the active board pinout JSON to flag pin collisions, strapping/boot hazards, and input-only `OUTPUT` errors with clickable Monaco jumps.
- [x] **Dual Serial Monitor (Side-by-Side)** (`src-tauri/src/engine/serial.rs` & `src/components/workspace/SerialTerminal.tsx`)
  - Secondary serial port slot (`serial-data-2`) + `Dual` split-pane toggle to monitor and send commands to two COM ports simultaneously.
- [x] **Sensor & Peripheral Code Generator** (`src/data/sensorRecipes.ts` & `src/components/tools/SensorWizardModal.tsx`)
  - 12 board-agnostic sensor/peripheral recipes (BME280, SSD1306, MPU6050, DHT22, HC-SR04, WS2812B, DS18B20, BH1750, INA219, VL53L0X, Servo, Rotary Encoder) auto-filled from board pinouts with optional `lib_deps` install.
- [x] **Built-In Git Panel & Diff Viewer** (`src-tauri/src/commands/git_cmd.rs`, `src/components/tools/GitPanel.tsx`, `src/components/workspace/FileTree.tsx`)
  - Explorer `M`/`U`/`A`/`D` status badges, Monaco side-by-side DiffEditor, stage/unstage, commit, push, and `git init`.
- [x] **Firmware Size Diff** (`src/components/tools/MemoryMapPanel.tsx`)
  - Pin any build as a baseline and view `+Δ / -Δ` byte deltas for Flash, RAM, and top ELF symbols.
- [x] **Multi-Board Synced Flashing** (`src-tauri/src/commands/build_cmd.rs` & `src/components/tools/MultiFlashModal.tsx`)
  - Compiles once and flashes 2+ selected COM ports concurrently in parallel.
- [x] **In-App Documentation & Help Guide** (`docs/USER_GUIDE.md` & `src/components/tools/DocsModal.tsx`)
  - Searchable guide for every Fluxon tool wired into `Help > Fluxon Documentation & Tools Guide` and `Ctrl+K`.
- [x] **2-Tab Ribbon, Per-Part Theme Customizer & 6 New Themes** (`src/components/workspace/TopToolbar.tsx`, `src/components/tools/SettingsModal.tsx`, `src/styles/themes.ts`)
  - Condensed 2-tab Ribbon (`WORKBENCH` + `DEBUG & RELEASE`) with Classic fallback in Settings, 3 eye-friendly faded light themes (*Warm Paper*, *Soft Mist*, *Sage Daylight*), 3 dark themes (*Tokyo Night*, *Catppuccin Mocha*, *Forest Pine*), full per-token color picker customization, and auto-synced light/dark Monaco editor.

---

## Upcoming / Planned (`v1.6.0+`)

- [ ] **Phase 2 — SWD / JTAG Hardware Debugger (OpenOCD + GDB):** Step-by-step breakpoints, call stack, and live variable watch over ST-Link, J-Link, or ESP32-S3 built-in USB-JTAG
- [ ] **Serial Plotter Export & Alerts:** Export telemetry charts to CSV/PNG + configurable threshold triggers
- [ ] **Publish `fluxon-bin` to Arch AUR:** Push `packaging/aur/PKGBUILD` + `.SRCINFO` to `aur.archlinux.org`

---

## Potential Ideas & Future Exploration

- [ ] **ESPHome YAML Visual Builder & Live Logs:** Visual component editor for ESPHome nodes, Wi-Fi adoption, and OTA log streaming
- [ ] **Browser / QEMU Hardware Simulator (Wokwi-style):** Simulate ESP32/RP2040/AVR LEDs, I2C OLEDs, and serial output offline without physical hardware
- [ ] **ESP32 Partition Table Visual Editor:** Drag-and-drop `partitions.csv` designer for OTA slots, LittleFS/SPIFFS, and NVS sizes
- [ ] **BLE GATT & Wi-Fi Packet Explorer:** Built-in BLE service/characteristic inspector and mDNS/MQTT topic monitor
- [ ] **Logic Analyzer / Sigrok PulseView Bridge:** Trigger and view digital SPI/I2C/UART waveforms directly beside the Serial Monitor
- [ ] **Multi-Board Synced Flashing:** Flash and monitor 2+ identical boards in parallel for fleet/classroom deployments
- [ ] **Battery & Power Budget Estimator:** Estimate deep-sleep + active Wi-Fi/BLE runtime from board and sensor current profiles
- [ ] **Firmware Size Diff & CI Regression Gate:** Compare Flash/RAM delta between builds and snapshots to catch bloat early
