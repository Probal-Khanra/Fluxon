# Fluxon Architecture (`v1.0.0`)

Zero-bloat, hardware-first desktop IDE for embedded systems (C++ via PlatformIO Core and MicroPython via `mpremote`/`esptool`), built with Tauri v2, Rust, React, TypeScript, and Tailwind CSS.

> See [ROADMAP.md](./ROADMAP.md) for the complete product & engineering roadmap, completed milestones, and upcoming phases.

## Folder Responsibilities

- `src-tauri/src/`
  - `lib.rs` — Tauri builder, plugin registration (`dialog`, `shell`, `updater`, `process`), logger initialization, and command handler registry.
  - `state.rs` — `AppState` (`env_dir`, `is_bootstrapping`, `mock_hardware`, `serial`, `active_project`, `engine_status`) and `AppSettings`.
  - `error.rs` — Structured, serializable `FluxonError { code, module, message, details }`.
  - `logger.rs` — Rotating file logger writing to `<app_data_dir>/logs/fluxon.log` (capped at 500 lines).
  - `engine/bootstrap.rs` — `uv` sidecar bootstrapper creating `<app_data_dir>/fluxon-env/` (Python 3.12 + `platformio` + `mpremote` + `esptool`).
  - `engine/pio.rs`, `engine/mpremote.rs`, `engine/serial.rs`, `engine/lsp.rs` — PlatformIO runner, MicroPython `mpremote` runner, serial monitor/handoff, and `clangd` LSP stdio proxy.
  - `os/` — Cross-platform OS helpers (`drivers.rs` for Windows USB-UART & Linux `dialout`/`uucp` group diagnostics, `windows_dwm.rs` for Windows DWM caption styling, `apply_no_window_std`/`apply_no_window_tokio`).
  - `commands/` — Thin Tauri IPC command modules (`engine_cmd.rs`, `project_cmd.rs`, `settings_cmd.rs`, `build_cmd.rs`, `serial_cmd.rs`, `config_cmd.rs`, `lib_cmd.rs`, `mpy_cmd.rs`, `doctor_cmd.rs`, `pinout_cmd.rs`, `debug_cmd.rs`, `lsp_cmd.rs`, `snapshot_cmd.rs`).
- `src/`
  - `styles/tokens.css`, `styles/themes.ts` — Semantic CSS custom properties and 5 built-in + community theme presets.
  - `data/pinouts/*.json` — Structured board pinout definitions (`esp32-devkit-v1`, `esp32-c3-supermini`, `stm32-bluepill`, `arduino-uno`, etc.).
  - `data/mpyStubs.ts` — Offline MicroPython embedded module stubs (`machine`, `network`, `time`, `esp`, `esp32`, `neopixel`).
  - `data/hwSnippets.ts` — Offline hardware code snippets (I2C scanner, millis timer, Wi-Fi, ESP-NOW, deep sleep, MicroPython IRQ).
  - `services/lspClient.ts`, `services/updater.ts` — JSON-RPC client for `clangd` and non-intrusive Tauri v2 app updater.
  - `api/tauri.ts` — Sole IPC boundary wrapping `invoke()` and `listen()` with TypeScript types and `formatTauriError()`.
  - `store/useAppStore.ts` — Zustand store for `view`, `engineStatus`, `layoutMode`, `settings`, `activeModal`, `commandPaletteOpen`, `availableUpdate`, `ports`, `recentProjects`, `activeProject`.
  - `store/useProjectStore.ts` — Zustand store for `projectPath`, `projectMode`, `fileTree`, `openTabs` (`isDirty`), `activeTabPath`, `selectedPort`, `selectedPortVid/Pid`, `baudRate`, `serialMacros`, `buildState`.
  - `components/common/` — Shared UI (`EngineStatusBar.tsx`, `ErrorBoundary.tsx`, `CommandPalette.tsx`, `UpdateNotification.tsx`).
  - `components/hub/` — Start Screen (`StartScreen.tsx`, `NewProjectModal.tsx`).
  - `components/tools/` — Dockable tool panels & modals (`PioConfigPanel.tsx`, `LibraryManagerPanel.tsx`, `ConnectionDoctorModal.tsx`, `PinoutViewerPanel.tsx`, `HardwareCalcPanel.tsx`, `SettingsModal.tsx`, `TelemetryPlotterPanel.tsx`, `CrashDecoderPanel.tsx`, `MemoryMapPanel.tsx`, `SnippetModal.tsx`, `SnapshotModal.tsx`).
  - `components/workspace/` — IDE Workspace (`WorkspaceShell.tsx`, `TopToolbar.tsx`, `FileTree.tsx`, `CodeEditor.tsx`, `SerialTerminal.tsx`).

## Tauri Commands & Events

### Commands (`Result<T, FluxonError>`)
- **Engine & Diagnostics (`engine_cmd.rs`)**
  - `check_engine_status()` → `EngineStatus`
  - `start_bootstrap()` → `EngineStatus`
  - `list_serial_ports()` → `SerialPortInfo[]`
  - `get_diagnostic_report()` → `string` (Markdown report with OS, engine, ports, last 40 log lines)
- **Settings, Themes & Fonts (`settings_cmd.rs`)**
  - `get_settings()` / `save_settings(settings)` → `<app_data_dir>/settings.json` (`theme`, `uiFontFamily`, `fontFamily`, `fontSize`, `layoutMode`, `mockHardware`, `liteMode`, `toolbarPinned`, `customAccent`, `surfacePreset`, `borderStrength`, `uiDensity`, `cornerRadius`, `editorTheme`, `editorLineHeight`, `editorLigatures`, `autoCheckUpdates`, `skippedUpdateVersion`, `hasSeenWelcomeCard`)
  - `set_mock_hardware(enabled)` → `bool`
  - `list_saved_themes()` / `save_custom_theme(theme)` (`<app_data_dir>/themes/*.json`)
  - `get_cached_font_css(fontName)` / `download_and_cache_font(fontName)` (`<app_data_dir>/fonts/*.css`)
  - `set_window_caption_color(hex)` → Windows 11 DWM caption bar color (`DWMWA_CAPTION_COLOR`) & dark mode sync
- **Projects & Files (`project_cmd.rs`)**
  - `get_recent_projects()` / `toggle_pin_recent_project(path)` / `remove_recent_project(path)` → `ProjectSummary[]` (`<app_data_dir>/recent.json`, supports `pinned`)
  - `create_project(request)` → `ProjectSummary`
  - `open_project(path)` → `ProjectSummary`
  - `import_ino_sketch(inoPath, targetDir, board)` → `ProjectSummary`
  - `read_project_tree(projectPath)` → `FileNode[]` (ignores `.pio`, `.git`, `node_modules`, `__pycache__`)
  - `read_file(path)`, `write_file(path, content)`, `create_file(path)`, `create_folder(path)`, `rename_file(oldPath, newPath)`, `delete_file(path)`, `reveal_in_explorer(path)`
  - `load_workspace_config(projectPath)` / `save_workspace_config(projectPath, config)` → `<project>/.fluxon/workspace.json` (`selectedPort`, `selectedPortVid`, `selectedPortPid`, `baudRate`, `boardEnv`, `serialMacros`)
  - `export_clean_project_zip(projectPath, destZipPath)` → `string`
- **Firmware Snapshots (`snapshot_cmd.rs`)**
  - `save_firmware_snapshot(projectPath, label?)` → `SnapshotInfo` (`<project>/.fluxon/snapshots/`)
  - `list_firmware_snapshots(projectPath)` → `SnapshotInfo[]`, `restore_firmware_snapshot(projectPath, snapshotFile)`
- **Build & Flash (`build_cmd.rs` / `engine/pio.rs` / `pio_cmd.rs` / `ota_cmd.rs`)**
  - `compile_project(projectPath, environment?)` → `bool` (`pio run` with live streaming)
  - `flash_project(projectPath, port, environment?, otaPassword?)` → `bool` (250ms serial handoff for COM ports, or wireless `--upload-port <ip>` + `--upload-flags=--auth=<password>` for OTA)
  - `erase_flash(projectPath, port, environment?)` → `bool`
  - `inspect_filesystem(projectPath)`, `init_filesystem_data(projectPath, fsType)`, `build_filesystem(projectPath, environment?)`, `upload_filesystem(projectPath, port, environment?)` → LittleFS / SPIFFS `data/` management & `buildfs` / `uploadfs`
  - `discover_ota_devices()` → `OtaDevice[]` (2.5s `_arduino._tcp.local.` mDNS browse via `mdns-sd`) (`pio run -t erase --upload-port <port>`)
- **Serial (`serial_cmd.rs` / `engine/serial.rs`)**
  - `open_serial(port, baud)`, `close_serial()`, `send_serial(data)`
  - `set_dtr_rts(dtr, rts)`, `hard_reset_board()`, `append_serial_log(projectPath, fileName, content)`
- **PlatformIO Config & Libraries (`config_cmd.rs`, `lib_cmd.rs`)**
  - `read_pio_config(projectPath)`, `write_pio_config(projectPath, config)`, `clean_build_cache(projectPath)`, `list_pio_envs(projectPath)`
  - `search_libraries(query)`, `install_library(projectPath, libSpec)`, `uninstall_library(projectPath, libName)`, `list_installed_libraries(projectPath)`, `list_installed_libraries_grouped(projectPath)`
- **MicroPython (`mpy_cmd.rs` / `engine/mpremote.rs`)**
  - `mpy_list_files(port)`, `mpy_upload_file(port, localPath, remotePath)`, `mpy_run_file(port, localPath)`
- **Connection Doctor & Pinouts (`doctor_cmd.rs` / `os/drivers.rs`, `pinout_cmd.rs`)**
  - `run_connection_doctor()` → `ConnectionDoctorReport` (USB bridge ID, port lock check, Windows PnP driver check, Linux `dialout`/`uucp` group check without `systemd` dependency)
  - `list_custom_pinouts()`, `save_custom_pinout(id, jsonContent)`, `delete_custom_pinout(id)` (`~/.fluxon/custom-boards.json`, plus legacy `<app_data_dir>/pinouts/*.json`)
- **Pro Suite Debug & Analysis (`debug_cmd.rs`)**
  - `decode_esp32_backtrace(projectPath, backtraceText)` → `DecodedFrame[]`
  - `analyze_firmware_memory(projectPath)` → `MemoryAnalysis`
- **IntelliSense & LSP (`lsp_cmd.rs` / `engine/lsp.rs`)**
  - `check_clangd_status()` → `ClangdStatus`, `generate_compile_db(projectPath)` → `string`
  - `lsp_start(projectPath)`, `lsp_send(jsonRpcPayload)`, `lsp_stop()`

### Emitted Events
- `engine-bootstrap-progress` → `{ step: string, message: string, percent: number }`
- `build-output` → `{ stream: "stdout" | "stderr" | "system", line: string }`
- `build-finished` → `{ success: boolean, exitCode: number | null }`
- `serial-data` → `{ data: string }`
- `serial-reconnect-request` → `{ portName: string, baudRate: number }`
- `lsp-message` → `string` (JSON-RPC payload from `clangd`)

## Strict Rules

1. **No Emojis in UI:** Use Lucide SVG icons (`lucide-react`) or custom geometric SVGs only.
2. **No Console Flash on Windows:** Every `Command` spawned on Windows must apply `CREATE_NO_WINDOW` (`0x08000000`).
3. **IPC Boundary:** React components must never call `@tauri-apps/api/core` `invoke()` directly—always go through `src/api/tauri.ts`.
4. **Design Tokens Only:** Never hardcode hex colors or font families in components; reference `tokens.css` variables via Tailwind `fluxon-*` classes or CSS `var(--...)`.
5. **Structured Errors:** All Tauri commands must return `Result<T, FluxonError>` and log failures to `fluxon.log`.
6. **Release Bundle Safety, Linux CI & Lite Mode:** All writable state lives in `app_data_dir()` (never CWD), `[profile.release]` uses LTO + strip, installers bundle `binaries/uv` (`uv-x86_64-pc-windows-msvc.exe` on Windows; `uv-x86_64-unknown-linux-gnu` on `ubuntu-22.04` CI with `NO_STRIP=true` and `WEBKIT_DISABLE_DMABUF_RENDERER=1` Wayland+NVIDIA guard in `main.rs`), secondary panels use `React.lazy`, and `liteMode` disables `clangd` + heavy editor/UI effects.

## Future Roadmap Hooks

- **Auto-Save on Compile/Flash:** Flush all dirty editor tabs to disk before invoking `compile_project` or `flash_project`.
- **Per-Project Workspace State:** Persist selected COM port, baud rate, and open tabs in `<project_root>/.fluxon/workspace.json`.
- **DTR / RTS Serial Controls:** Expose DTR/RTS toggle buttons in the serial toolbar for manual ESP32/STM32 reset and bootloader control.
- **Global Command Palette (`Ctrl+K`):** Quick-jump across files, boards, compile/flash actions, and layout mode switching.
- **In-App Theme & Font Store:** Download and apply curated themes and coding fonts directly into `settings.json` + `tokens.css` variables—no manual zip sideloading.
