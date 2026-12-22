# Fluxon Complete Documentation & Tool Guide

Fluxon is a native, zero-bloat embedded systems IDE built with **Rust + Tauri v2** and **React + Monaco**. It supports **C/C++ (PlatformIO)** and **MicroPython (`mpremote`)** with an isolated Python 3.12 toolchain provisioned automatically via `uv`.

---

## Quick Install on Linux (One Command)

For any x64 Linux distro (Ubuntu, Debian, Mint, Fedora, Arch, CachyOS, EndeavourOS, etc.), run:

```bash
curl -fsSL https://raw.githubusercontent.com/Probal-Khanra/Fluxon/main/install.sh | bash
```

This downloads and SHA256-verifies the latest `.AppImage` into `~/.local/bin/`, enables sudo-free built-in auto-updates, adds Fluxon to your app launcher (plus a `~/Desktop` shortcut), updates `PATH`, configures USB serial permissions (`dialout`/`uucp` group + instant `udev` rules for common MCU bridges), and launches Fluxon.

Optional flags: `--no-launch`, `--no-desktop`, `--skip-serial`.

---

## 1. Hub & Project Scaffolding

### Start Screen & Recent Projects
- Open existing PlatformIO (`platformio.ini`) or MicroPython folders, pin favorite projects, or import legacy Arduino `.ino` sketches.
- Access **Connection Doctor**, **Pinout Viewer**, **Hardware Calculators**, **Built-in Examples**, and **Settings** directly from the Hub.

### New Project Wizard (22 Boards & Framework Templates)
- **Supported Boards:** ESP32 DevKit V1/38-pin, ESP32-S3 DevKitC-1, ESP32-C3 SuperMini, ESP32-C6 DevKit, Seeed XIAO ESP32S3 / ESP32C3, Arduino Nano ESP32, Raspberry Pi Pico / Pico W / Pico 2 / Pico 2 W, Arduino Uno R3 / Uno R4 WiFi / Mega 2560 / Nano / Giga R1 WiFi, STM32F103 Blue Pill, WeAct STM32F411 Black Pill, PJRC Teensy 4.1, Adafruit Feather M4 Express, and BBC micro:bit V2.
- **Frameworks:** Automatically filters valid frameworks per board (`arduino`, `espidf`, `stm32cube`) and scaffolds tailored entry files (`app_main` for ESP-IDF, HAL `main()` for STM32Cube, `setup()`/`loop()` for Arduino, or MicroPython Blink / Wi-Fi Telemetry).

### Built-in Examples Browser (`File > Examples...` or `Ctrl+K`)
- Browse curated, ready-to-flash C++ and MicroPython sketches (Blink & Heartbeat, I2C Scanner, Smooth PWM Fade, ESP32 Wi-Fi WebServer, ESP-NOW Sender, Deep Sleep, BLE Beacon, MicroPython Blink/I2C/Wi-Fi).
- Pick a target board, project name, and parent folder to scaffold and open the example immediately.

---

## 2. Code Editor & Code Generation

### Monaco Editor & IntelliSense
- **C/C++ (`clangd` LSP):** Fluxon generates `compile_commands.json` and runs `clangd` for live diagnostics, go-to-definition, and autocomplete.
- **MicroPython Stubs:** Offline `machine`, `network`, `time`, and `neopixel` completions in Python projects.
- **Clickable Compiler Errors:** Click any `file:line:col` link in the **Build Output** tab to jump straight to that line in Monaco.

### Sensor & Peripheral Code Generator (`Edit > Sensor / Peripheral Generator...` or `Ctrl+K`)
- Includes 12 board-agnostic modules: **BME280**, **SSD1306 OLED**, **MPU6050 IMU**, **DHT22/DHT11**, **HC-SR04 Ultrasonic**, **WS2812B NeoPixel**, **DS18B20**, **BH1750**, **INA219**, **VL53L0X**, **Hobby Servo (PWM)**, and **Quadrature Rotary Encoder**.
- Automatically pre-fills default I2C (`SDA`/`SCL`), GPIO, and PWM pins from your active board's pinout JSON, optionally installs the required PlatformIO library (`lib_deps`), and inserts C++ or MicroPython code at the cursor.

### Offline Hardware Snippet Vault (`Edit > Insert Hardware Snippet...`)
- Quick-insert reusable non-blocking `millis()` timers, Wi-Fi reconnect loops, I2C scanners, and interrupt handlers.

---

## 3. Build, Flash, Filesystem & OTA

### Compile, Flash, Multi-Board Flash & OTA
- **Port Selector:** Auto-detects USB-UART chips (CP210x, CH340, FTDI, RP2040/ESP32-S3 native USB) by VID/PID and remembers your preferred port per project.
- **Environment Switcher:** Switch between `platformio.ini` `[env:...]` targets directly in the toolbar.
- **Multi-Board Synced Flashing (`DEBUG & RELEASE > Multi-Flash` or `Ctrl+K`):** Compiles once and flashes 2+ selected COM ports concurrently in parallel.
- **Wireless OTA (mDNS):** Discovers `_arduino._tcp.local` devices on your LAN or accepts a manual IP + OTA password to flash wirelessly.

### PlatformIO Config (`platformio.ini`) & LittleFS Uploader
- **Config Panel:** Edit `board`, `framework`, `monitor_speed`, `upload_speed`, `build_flags`, and `lib_deps` with a GUI form.
- **Filesystem Panel (LittleFS / SPIFFS):** 1-click **Build Filesystem (`buildfs`)** and **Upload Filesystem (`uploadfs`)** for files inside your project's `data/` folder.

### Firmware Snapshots & Clean Export
- **Snapshots (`Project > Restore Snapshot...`):** Save and restore `.bin` + config snapshots before risky refactors.
- **Clean ZIP Export (`File > Export Clean Project ZIP...`):** Packages source and config without `.pio` build caches.

---

## 4. Serial Monitor, Dual Monitor & Plotter

### Serial Monitor Controls
- **Baud Rates:** 9600 to 921600 baud + Line Endings (`\n`, `\r`, `\r\n`, `None`).
- **Timestamps & ASCII/HEX:** Prepend `[HH:MM:SS.mmm]` per line or inspect raw hex bytes.
- **Live `.log` Recording:** Stream incoming serial output to `.fluxon/logs/serial-*.log`.
- **DTR / RTS & Hard Reset:** Toggle control lines or pulse hardware reset.
- **Quick-Send Macros:** Save up to 5 one-click commands per project.

### Dual Serial Monitor (`Dual` Button)
- Toggle **Dual** in the Serial Monitor toolbar to open a side-by-side second COM port terminal with independent port, baud rate, connect/disconnect, clear, and command input bar.

### Real-Time Serial Plotter
- Automatically parses numeric `key:value` or comma-separated telemetry lines from Serial into live multi-channel charts.

---

## 5. Hardware Tools & Diagnostics

| Tool | Where to Open | Purpose |
| :--- | :--- | :--- |
| **Pinout Viewer & Custom Builder** | `Tools > Pinout Viewer` | Zoomable/pannable board pinout diagrams with bus filters (I2C, SPI, UART, ADC, PWM, Strapping) plus a visual custom board creator saved to `~/.fluxon/custom-boards.json`. |
| **Pin Conflict Checker** | `Tools > Check Pin Conflicts` | Scans `.cpp/.c/.h/.ino/.py` files against the active board pinout to catch duplicate pin assignments, strapping/boot hazards, and input-only `OUTPUT` errors. |
| **Platform / Core Manager** | `Tools > Platform / Core Manager` | List, install, and update PlatformIO MCU platforms (`espressif32`, `ststm32`, `raspberrypi`, `atmelavr`, `teensy`, `nordicnrf52`, `atmelsam`, `renesas-ra`). |
| **Library Manager** | `Tools > Library Manager` | Search the PlatformIO registry and install/uninstall libraries into `lib_deps`. |
| **ESP32 Crash Decoder** | `DEBUG & RELEASE > Crash` | Paste Guru Meditation / `Backtrace:` hex addresses to resolve exact function names and `file:line` locations from `firmware.elf`. |
| **Memory Map & Size Diff** | `DEBUG & RELEASE > Memory Diff` | Inspect Flash/RAM section usage, pin any build as a baseline, and view `+Δ / -Δ` byte deltas per symbol. |
| **Git & Diff Viewer** | `DEBUG & RELEASE > Git & Diff` | Explorer `M`/`U`/`A`/`D` status badges, stage/unstage, commit, push, and side-by-side Monaco DiffEditor. |
| **Hardware Calculators** | `DEBUG & RELEASE > Calculators` | Ohm's Law, Voltage Divider, LED Current Resistor, and RC/Timer calculators. |
| **Connection Doctor** | `Tools > Connection Doctor` | Checks USB-UART drivers, `dialout`/`uucp` group permissions on Linux, `uv`/PlatformIO health, and active COM ports. |

---

## 6. Keyboard Shortcuts & Customization

- **`Ctrl+K` (`⌘K`):** Open Command Palette (instant access to every tool, modal, and build action).
- **`Ctrl+S`:** Save active file.
- **`Ctrl+B`:** Toggle File Explorer sidebar.
- **`` Ctrl+` ``:** Toggle Bottom Terminal / Serial / Plotter drawer.
- **`Ctrl+=` / `Ctrl+-` / `Ctrl+0`:** Zoom UI in / out / reset.
- **Settings (`Settings` Gear / `Ctrl+K`):** Switch between **Ribbon** (`WORKBENCH` + `DEBUG & RELEASE`) and **Classic** menu bar, choose dark/faded-light themes (**Warm Paper**, **Soft Mist**, **Sage Daylight**, **Tokyo Night**, **Catppuccin Mocha**, **Forest Pine**, **Fluxon Obsidian**), customize every UI color token individually, and enable **Lite Mode** for older laptops.

---

## 7. Community Themes & JSON Hardware Packs

Fluxon lets you extend the IDE without heavy plugins or security risks using pure **JSON** files.

### Installing Community Themes & Hardware Packs
1. Open **Settings (`⚙`) → Community & Packs**.
2. Click **Apply** on any theme from the live registry (`fluxon.probal.dpdns.org/community/themes.json`) or **Install** on any community Hardware Pack (`packs.json`).
3. To load a local pack from disk, click **Import `.json` Pack** and select your `.json` file (saved to `app_data_dir/packs/`). Installed pack sensors appear immediately inside **Sensor & Peripheral Generator**.

### How to Create & Submit Your Own Theme or Hardware Pack
- **Custom Theme JSON:** Design your colors in **Settings → Theme Studio → Customize Every Part**, click **Export** to save `<name>.json`, and open a Pull Request adding it to `website/community/themes.json`.
- **Custom Hardware Pack JSON (`my-sensor-pack.json`):**
  ```json
  {
    "id": "my-sensor-pack",
    "name": "My Custom Sensor Pack",
    "author": "Your Name",
    "version": "1.0.0",
    "description": "Adds custom sensors to the Sensor Wizard",
    "sensors": [
      {
        "id": "my-sensor",
        "name": "My I2C Sensor",
        "category": "Environmental",
        "bus": "I2C",
        "description": "Reads values over I2C",
        "libDep": "author/LibraryName",
        "params": [
          { "key": "sda", "label": "SDA Pin", "boardDefault": "sda" },
          { "key": "scl", "label": "SCL Pin", "boardDefault": "scl" }
        ],
        "cppTemplate": "#include <Wire.h>\nvoid setupMySensor() { Wire.begin({{sda}}, {{scl}}); }\n",
        "mpyTemplate": "from machine import I2C, Pin\ni2c = I2C(0, scl=Pin({{scl}}), sda=Pin({{sda}}))\n"
      }
    ]
  }
  ```
  Test locally with **Import `.json` Pack**, or submit a Pull Request adding it to `website/community/packs.json`!
