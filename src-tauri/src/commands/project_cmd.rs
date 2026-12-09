use crate::error::FluxonError;
use crate::logger;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, State};
use tokio::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum ProjectKind {
    Cpp,
    Micropython,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProjectSummary {
    pub name: String,
    pub path: String,
    pub kind: ProjectKind,
    pub board: String,
    pub framework: Option<String>,
    pub last_opened: i64,
    #[serde(default)]
    pub pinned: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CreateProjectRequest {
    pub name: String,
    pub parent_dir: String,
    pub kind: ProjectKind,
    pub board: String,
    pub framework: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileNode {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub children: Option<Vec<FileNode>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SerialMacro {
    pub label: String,
    pub command: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceConfig {
    pub selected_port: Option<String>,
    #[serde(default)]
    pub selected_port_vid: Option<u16>,
    #[serde(default)]
    pub selected_port_pid: Option<u16>,
    pub baud_rate: u32,
    pub board_env: Option<String>,
    #[serde(default)]
    pub serial_macros: Vec<SerialMacro>,
    #[serde(default)]
    pub ota_password: Option<String>,
    #[serde(default)]
    pub manual_ota_ips: Vec<String>,
}

impl Default for WorkspaceConfig {
    fn default() -> Self {
        Self {
            selected_port: None,
            selected_port_vid: None,
            selected_port_pid: None,
            baud_rate: 115200,
            board_env: None,
            serial_macros: Vec::new(),
            ota_password: None,
            manual_ota_ips: Vec::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct FluxonProjectMeta {
    kind: ProjectKind,
    board: String,
    framework: Option<String>,
}

fn now_unix_secs() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

fn read_recent_projects_file(file_path: &Path) -> Result<Vec<ProjectSummary>, FluxonError> {
    if !file_path.exists() {
        return Ok(Vec::new());
    }
    let raw = std::fs::read_to_string(file_path)
        .map_err(|e| FluxonError::io("commands::project_cmd", "Failed to read recent.json", e))?;
    if raw.trim().is_empty() {
        return Ok(Vec::new());
    }
    let mut projects: Vec<ProjectSummary> = serde_json::from_str(&raw).map_err(|e| {
        FluxonError::new(
            "RECENT_PARSE_ERROR",
            "commands::project_cmd",
            "Failed to parse recent.json",
        )
        .with_details(e.to_string())
    })?;
    projects.sort_by(|a, b| {
        b.pinned
            .cmp(&a.pinned)
            .then_with(|| b.last_opened.cmp(&a.last_opened))
    });
    Ok(projects)
}

fn write_recent_projects_file(
    state: &AppState,
    projects: &[ProjectSummary],
) -> Result<(), FluxonError> {
    std::fs::create_dir_all(&state.app_data_dir)
        .map_err(|e| FluxonError::io("commands::project_cmd", "Failed to create app data dir", e))?;

    let json = serde_json::to_string_pretty(projects).map_err(|e| {
        FluxonError::new(
            "RECENT_SERIALIZE_ERROR",
            "commands::project_cmd",
            "Failed to serialize recent.json",
        )
        .with_details(e.to_string())
    })?;
    std::fs::write(state.recent_projects_file(), json)
        .map_err(|e| FluxonError::io("commands::project_cmd", "Failed to write recent.json", e))?;
    Ok(())
}

fn upsert_recent_project(state: &AppState, summary: &ProjectSummary) -> Result<(), FluxonError> {
    let recent_file = state.recent_projects_file();
    let mut projects = read_recent_projects_file(&recent_file).unwrap_or_default();

    let normalized_target = summary.path.to_lowercase();
    let was_pinned = projects
        .iter()
        .find(|p| p.path.to_lowercase() == normalized_target)
        .map(|p| p.pinned)
        .unwrap_or(false);

    projects.retain(|p| p.path.to_lowercase() != normalized_target);
    let mut updated = summary.clone();
    updated.pinned = was_pinned || summary.pinned;
    projects.insert(0, updated);
    projects.sort_by(|a, b| {
        b.pinned
            .cmp(&a.pinned)
            .then_with(|| b.last_opened.cmp(&a.last_opened))
    });
    projects.truncate(20);

    write_recent_projects_file(state, &projects)?;

    if let Ok(mut active) = state.active_project.lock() {
        *active = Some(summary.path.clone());
    }

    Ok(())
}

pub const TOOLCHAIN_SYNC_EVENT: &str = "toolchain-sync-status";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ToolchainSyncEvent {
    pub status: String,
    pub message: String,
}

fn cleanup_pio_boilerplate_readmes(project_dir: &Path) {
    for rel in ["include/README", "lib/README", "test/README"] {
        let p = project_dir.join(rel);
        if p.exists() {
            let _ = std::fs::remove_file(p);
        }
    }
}

fn infer_pio_platform(board: &str, framework: Option<&str>) -> Option<&'static str> {
    let b = board.trim().to_ascii_lowercase();
    if b.contains("esp32")
        || b.starts_with("esp-")
        || b.contains("m5stack")
        || b.contains("lolin_s")
        || b.contains("ttgo")
        || b.contains("xiao_esp32")
    {
        return Some("espressif32");
    }
    if b.contains("esp8266") || b.contains("nodemcu") || b.contains("d1_mini") {
        return Some("espressif8266");
    }
    if b.contains("stm32")
        || b.contains("bluepill")
        || b.contains("blackpill")
        || b.contains("nucleo")
    {
        return Some("ststm32");
    }
    if b.contains("pico") || b.contains("rp2040") {
        return Some("raspberrypi");
    }
    if b.contains("teensy") {
        return Some("teensy");
    }
    if b.contains("nrf52") {
        return Some("nordicnrf52");
    }
    if b == "uno"
        || b.contains("nanoatmega")
        || b.contains("megaatmega")
        || b.contains("leonardo")
        || b.contains("attiny")
        || b.contains("pro16mhz")
        || b.contains("pro8mhz")
    {
        return Some("atmelavr");
    }
    if let Some(fw) = framework {
        let f = fw.trim().to_ascii_lowercase();
        if f == "espidf" {
            return Some("espressif32");
        }
        if f == "stm32cube" {
            return Some("ststm32");
        }
    }
    None
}

fn scaffold_cpp_project_instant(
    project_dir: &Path,
    board: &str,
    framework: Option<&str>,
) -> Result<bool, FluxonError> {
    for sub in ["src", "include", "lib", "test"] {
        std::fs::create_dir_all(project_dir.join(sub)).map_err(|e| {
            FluxonError::io(
                "commands::project_cmd",
                format!("Failed to create {sub} directory"),
                e,
            )
        })?;
    }

    let fw = framework
        .map(str::trim)
        .filter(|f| !f.is_empty())
        .unwrap_or("arduino");
    let env_name: String = board
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '_' || c == '-' { c } else { '_' })
        .collect();
    let safe_env = if env_name.is_empty() { "default" } else { &env_name };

    let inferred_platform = infer_pio_platform(board, Some(fw));
    let ini_content = if let Some(platform) = inferred_platform {
        format!(
            "; PlatformIO Project Configuration File\n[env:{safe_env}]\nplatform = {platform}\nboard = {board}\nframework = {fw}\nmonitor_speed = 115200\n"
        )
    } else {
        format!(
            "; PlatformIO Project Configuration File\n[env:{safe_env}]\nboard = {board}\nframework = {fw}\nmonitor_speed = 115200\n"
        )
    };

    let ini_path = project_dir.join("platformio.ini");
    if !ini_path.exists() {
        std::fs::write(&ini_path, ini_content).map_err(|e| {
            FluxonError::io("commands::project_cmd", "Failed to write platformio.ini", e)
        })?;
    }

    cleanup_pio_boilerplate_readmes(project_dir);
    Ok(inferred_platform.is_some())
}

async fn run_pio_init(
    state: &AppState,
    project_dir: &Path,
    board: &str,
    framework: Option<&str>,
) -> Result<(), FluxonError> {
    let pio_bin = state.env_binary_path("pio");
    if !pio_bin.exists() {
        return Err(FluxonError::new(
            "ENGINE_NOT_INSTALLED",
            "commands::project_cmd",
            "PlatformIO is not installed yet. Please install the Fluxon engine first.",
        ));
    }

    let mut cmd = Command::new(&pio_bin);
    cmd.current_dir(project_dir)
        .arg("project")
        .arg("init")
        .arg("--board")
        .arg(board);

    if let Some(fw) = framework.filter(|f| !f.trim().is_empty()) {
        cmd.arg("--project-option")
            .arg(format!("framework={fw}"));
    }

    crate::os::apply_no_window_tokio(&mut cmd);

    logger::log_info(
        &state.app_data_dir,
        "commands::project_cmd",
        &format!("Running pio project init --board {board} in {}", project_dir.display()),
    );

    let output = cmd.output().await.map_err(|e| {
        FluxonError::io("commands::project_cmd", "Failed to execute pio project init", e)
    })?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr);
        let stdout = String::from_utf8_lossy(&output.stdout);
        let detail = if !stderr.trim().is_empty() {
            stderr.trim().to_string()
        } else {
            stdout.trim().to_string()
        };
        return Err(FluxonError::new(
            "PIO_INIT_FAILED",
            "commands::project_cmd",
            format!("PlatformIO project init failed for board '{board}'"),
        )
        .with_details(detail));
    }

    cleanup_pio_boilerplate_readmes(project_dir);
    Ok(())
}

fn parse_platformio_ini(ini_path: &Path) -> (String, Option<String>) {
    let mut board = "unknown".to_string();
    let mut framework = None;

    if let Ok(content) = std::fs::read_to_string(ini_path) {
        for line in content.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with(';') || trimmed.starts_with('#') {
                continue;
            }
            if let Some((key, val)) = trimmed.split_once('=') {
                let k = key.trim().to_ascii_lowercase();
                let v = val.trim().to_string();
                if k == "board" && !v.is_empty() {
                    board = v;
                } else if k == "framework" && !v.is_empty() {
                    framework = Some(v);
                }
            }
        }
    }

    (board, framework)
}

#[tauri::command]
pub async fn get_recent_projects(
    state: State<'_, AppState>,
) -> Result<Vec<ProjectSummary>, FluxonError> {
    read_recent_projects_file(&state.recent_projects_file())
}

#[tauri::command]
pub async fn toggle_pin_recent_project(
    path: String,
    state: State<'_, AppState>,
) -> Result<Vec<ProjectSummary>, FluxonError> {
    let mut projects = read_recent_projects_file(&state.recent_projects_file())?;
    let target = path.to_lowercase();
    for p in &mut projects {
        if p.path.to_lowercase() == target {
            p.pinned = !p.pinned;
        }
    }
    projects.sort_by(|a, b| {
        b.pinned
            .cmp(&a.pinned)
            .then_with(|| b.last_opened.cmp(&a.last_opened))
    });
    write_recent_projects_file(&state, &projects)?;
    Ok(projects)
}

#[tauri::command]
pub async fn remove_recent_project(
    path: String,
    state: State<'_, AppState>,
) -> Result<Vec<ProjectSummary>, FluxonError> {
    let mut projects = read_recent_projects_file(&state.recent_projects_file())?;
    let target = path.to_lowercase();
    projects.retain(|p| p.path.to_lowercase() != target);
    write_recent_projects_file(&state, &projects)?;
    Ok(projects)
}

#[tauri::command]
pub async fn create_project(
    request: CreateProjectRequest,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<ProjectSummary, FluxonError> {
    let name = request.name.trim();
    if name.is_empty() {
        return Err(FluxonError::new(
            "INVALID_INPUT",
            "commands::project_cmd",
            "Project name cannot be empty.",
        ));
    }

    let project_dir = PathBuf::from(&request.parent_dir).join(name);
    if project_dir.exists()
        && project_dir
            .read_dir()
            .map(|mut d| d.next().is_some())
            .unwrap_or(false)
    {
        return Err(FluxonError::new(
            "DIR_NOT_EMPTY",
            "commands::project_cmd",
            format!(
                "Target directory already exists and is not empty: {}",
                project_dir.display()
            ),
        ));
    }

    std::fs::create_dir_all(&project_dir).map_err(|e| {
        FluxonError::io("commands::project_cmd", "Failed to create project directory", e)
    })?;

    let mut should_bg_sync_cpp = false;
    let mut bg_needs_pio_init = false;

    match request.kind {
        ProjectKind::Cpp => {
            let has_platform =
                scaffold_cpp_project_instant(&project_dir, &request.board, request.framework.as_deref())?;
            should_bg_sync_cpp = true;
            bg_needs_pio_init = !has_platform;

            let src_dir = project_dir.join("src");
            let main_cpp = src_dir.join("main.cpp");
            if !main_cpp.exists() {
                let fw = request.framework.as_deref().unwrap_or("arduino");
                let starter = if fw.eq_ignore_ascii_case("espidf") {
                    "#include <stdio.h>\n#include \"freertos/FreeRTOS.h\"\n#include \"freertos/task.h\"\n\nextern \"C\" void app_main(void) {\n    printf(\"Fluxon ESP-IDF ready\\n\");\n    while (1) {\n        vTaskDelay(pdMS_TO_TICKS(1000));\n    }\n}\n"
                } else if fw.eq_ignore_ascii_case("stm32cube") {
                    "#include <stdint.h>\n\nint main(void) {\n    while (1) {\n    }\n    return 0;\n}\n"
                } else {
                    "#include <Arduino.h>\n\nvoid setup() {\n    Serial.begin(115200);\n    Serial.println(\"Fluxon ready\");\n}\n\nvoid loop() {\n    delay(1000);\n}\n"
                };

                std::fs::write(&main_cpp, starter).map_err(|e| {
                    FluxonError::io("commands::project_cmd", "Failed to write src/main.cpp", e)
                })?;
            }
        }
        ProjectKind::Micropython => {
            let boot_py = "# boot.py -- run on boot-up\n";
            let is_wifi = request
                .framework
                .as_deref()
                .map(|f| f.eq_ignore_ascii_case("micropython-wifi"))
                .unwrap_or(false);

            let main_py = if is_wifi {
                "import json\nimport time\nimport network\n\nSSID = \"YOUR_WIFI_SSID\"\nPASSWORD = \"YOUR_WIFI_PASSWORD\"\n\nwlan = network.WLAN(network.STA_IF)\nwlan.active(True)\nif not wlan.isconnected():\n    wlan.connect(SSID, PASSWORD)\n\ntick = 0\nwhile True:\n    tick += 1\n    rssi = wlan.status(\"rssi\") if wlan.isconnected() else -100\n    print(json.dumps({\"tick\": tick, \"rssi\": rssi}))\n    time.sleep(1)\n"
            } else {
                "import time\n\nprint(\"Fluxon MicroPython ready\")\n\nwhile True:\n    time.sleep(1)\n"
            };

            std::fs::write(project_dir.join("boot.py"), boot_py).map_err(|e| {
                FluxonError::io("commands::project_cmd", "Failed to write boot.py", e)
            })?;
            std::fs::write(project_dir.join("main.py"), main_py).map_err(|e| {
                FluxonError::io("commands::project_cmd", "Failed to write main.py", e)
            })?;

            let meta = FluxonProjectMeta {
                kind: ProjectKind::Micropython,
                board: request.board.clone(),
                framework: Some("micropython".to_string()),
            };
            if let Ok(meta_json) = serde_json::to_string_pretty(&meta) {
                let _ = std::fs::write(project_dir.join(".fluxon.json"), meta_json);
            }
        }
    }

    let summary = ProjectSummary {
        name: name.to_string(),
        path: project_dir.to_string_lossy().to_string(),
        kind: request.kind,
        board: request.board.clone(),
        framework: request.framework.clone(),
        last_opened: now_unix_secs(),
        pinned: false,
    };

    upsert_recent_project(&state, &summary)?;
    logger::log_info(
        &state.app_data_dir,
        "commands::project_cmd",
        &format!("Created project '{}' ({}) at {}", summary.name, summary.board, summary.path),
    );

    if should_bg_sync_cpp {
        let pio_bin = state.env_binary_path("pio");
        let bg_dir = project_dir.clone();
        let bg_board = request.board;
        let bg_fw = request.framework;
        let bg_app = app.clone();

        tokio::spawn(async move {
            if !pio_bin.exists() {
                return;
            }
            let _ = bg_app.emit(
                TOOLCHAIN_SYNC_EVENT,
                ToolchainSyncEvent {
                    status: "syncing".to_string(),
                    message: "Syncing toolchain...".to_string(),
                },
            );

            if bg_needs_pio_init {
                let mut init_cmd = Command::new(&pio_bin);
                init_cmd
                    .current_dir(&bg_dir)
                    .arg("project")
                    .arg("init")
                    .arg("--board")
                    .arg(&bg_board);
                if let Some(fw) = bg_fw.as_deref().filter(|f| !f.trim().is_empty()) {
                    init_cmd
                        .arg("--project-option")
                        .arg(format!("framework={fw}"));
                }
                crate::os::apply_no_window_tokio(&mut init_cmd);
                let _ = init_cmd.output().await;
                cleanup_pio_boilerplate_readmes(&bg_dir);
            }

            let mut pkg_cmd = Command::new(&pio_bin);
            pkg_cmd.current_dir(&bg_dir).args(["pkg", "install"]);
            crate::os::apply_no_window_tokio(&mut pkg_cmd);
            let pkg_ok = pkg_cmd
                .output()
                .await
                .map(|o| o.status.success())
                .unwrap_or(false);

            let mut db_cmd = Command::new(&pio_bin);
            db_cmd.current_dir(&bg_dir).args(["run", "-t", "compiledb"]);
            crate::os::apply_no_window_tokio(&mut db_cmd);
            let _ = db_cmd.output().await;

            let _ = bg_app.emit(
                TOOLCHAIN_SYNC_EVENT,
                ToolchainSyncEvent {
                    status: if pkg_ok { "ready" } else { "error" }.to_string(),
                    message: if pkg_ok {
                        "Ready".to_string()
                    } else {
                        "Toolchain sync deferred".to_string()
                    },
                },
            );
        });
    }

    Ok(summary)
}

#[tauri::command]
pub async fn import_ino_sketch(
    ino_path: String,
    target_dir: String,
    board: String,
    state: State<'_, AppState>,
) -> Result<ProjectSummary, FluxonError> {
    let ino = PathBuf::from(&ino_path);
    if !ino.exists() || !ino.is_file() {
        return Err(FluxonError::new(
            "SKETCH_NOT_FOUND",
            "commands::project_cmd",
            format!("Sketch file not found: {ino_path}"),
        ));
    }

    let project_name = ino
        .file_stem()
        .and_then(|s| s.to_str())
        .filter(|s| !s.trim().is_empty())
        .unwrap_or("imported_sketch")
        .to_string();

    let project_dir = PathBuf::from(&target_dir).join(&project_name);
    if project_dir.exists()
        && project_dir
            .read_dir()
            .map(|mut d| d.next().is_some())
            .unwrap_or(false)
    {
        return Err(FluxonError::new(
            "DIR_NOT_EMPTY",
            "commands::project_cmd",
            format!(
                "Target directory already exists and is not empty: {}",
                project_dir.display()
            ),
        ));
    }

    std::fs::create_dir_all(&project_dir).map_err(|e| {
        FluxonError::io("commands::project_cmd", "Failed to create project directory", e)
    })?;

    if let Err(err) = run_pio_init(&state, &project_dir, &board, Some("arduino")).await {
        logger::log_error(&state.app_data_dir, &err);
        return Err(err);
    }

    let ino_content = std::fs::read_to_string(&ino)
        .map_err(|e| FluxonError::io("commands::project_cmd", "Failed to read .ino sketch", e))?;

    let has_arduino_include = ino_content.contains("#include <Arduino.h>")
        || ino_content.contains("#include \"Arduino.h\"");

    let cpp_content = if has_arduino_include {
        ino_content
    } else {
        format!("#include <Arduino.h>\n\n{ino_content}")
    };

    let src_dir = project_dir.join("src");
    std::fs::create_dir_all(&src_dir).map_err(|e| {
        FluxonError::io("commands::project_cmd", "Failed to create src directory", e)
    })?;
    std::fs::write(src_dir.join("main.cpp"), cpp_content).map_err(|e| {
        FluxonError::io("commands::project_cmd", "Failed to write src/main.cpp", e)
    })?;

    let summary = ProjectSummary {
        name: project_name,
        path: project_dir.to_string_lossy().to_string(),
        kind: ProjectKind::Cpp,
        board,
        framework: Some("arduino".to_string()),
        last_opened: now_unix_secs(),
        pinned: false,
    };

    upsert_recent_project(&state, &summary)?;
    logger::log_info(
        &state.app_data_dir,
        "commands::project_cmd",
        &format!("Imported .ino sketch '{}' to {}", ino_path, summary.path),
    );
    Ok(summary)
}

#[tauri::command]
pub async fn open_project(
    path: String,
    state: State<'_, AppState>,
) -> Result<ProjectSummary, FluxonError> {
    let dir = PathBuf::from(&path);
    if !dir.exists() || !dir.is_dir() {
        return Err(FluxonError::new(
            "PROJECT_NOT_FOUND",
            "commands::project_cmd",
            format!("Project folder does not exist: {path}"),
        ));
    }

    let name = dir
        .file_name()
        .and_then(|s| s.to_str())
        .unwrap_or("project")
        .to_string();

    let ini_path = dir.join("platformio.ini");
    let meta_path = dir.join(".fluxon.json");

    let (kind, board, framework) = if ini_path.exists() {
        let (b, fw) = parse_platformio_ini(&ini_path);
        (ProjectKind::Cpp, b, fw)
    } else if meta_path.exists() {
        if let Ok(raw) = std::fs::read_to_string(&meta_path) {
            if let Ok(meta) = serde_json::from_str::<FluxonProjectMeta>(&raw) {
                (meta.kind, meta.board, meta.framework)
            } else {
                (
                    ProjectKind::Micropython,
                    "esp32".to_string(),
                    Some("micropython".to_string()),
                )
            }
        } else {
            (
                ProjectKind::Micropython,
                "esp32".to_string(),
                Some("micropython".to_string()),
            )
        }
    } else if dir.join("main.py").exists() || dir.join("boot.py").exists() {
        (
            ProjectKind::Micropython,
            "esp32".to_string(),
            Some("micropython".to_string()),
        )
    } else {
        (ProjectKind::Cpp, "unknown".to_string(), None)
    };

    let summary = ProjectSummary {
        name,
        path: dir.to_string_lossy().to_string(),
        kind,
        board,
        framework,
        last_opened: now_unix_secs(),
        pinned: false,
    };

    upsert_recent_project(&state, &summary)?;
    logger::log_info(
        &state.app_data_dir,
        "commands::project_cmd",
        &format!("Opened project '{}' ({})", summary.name, summary.path),
    );
    Ok(summary)
}

const IGNORED_DIRS: &[&str] = &[".pio", ".git", "node_modules", "__pycache__"];

fn build_file_tree(dir: &Path) -> Result<Vec<FileNode>, FluxonError> {
    let entries = std::fs::read_dir(dir).map_err(|e| {
        FluxonError::io(
            "commands::project_cmd",
            format!("Failed to read directory {}", dir.display()),
            e,
        )
    })?;

    let mut nodes = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();
        let is_dir = path.is_dir();

        if is_dir && IGNORED_DIRS.contains(&name.as_str()) {
            continue;
        }

        let children = if is_dir {
            Some(build_file_tree(&path)?)
        } else {
            None
        };

        nodes.push(FileNode {
            name,
            path: path.to_string_lossy().to_string(),
            is_dir,
            children,
        });
    }

    nodes.sort_by(|a, b| match (a.is_dir, b.is_dir) {
        (true, false) => std::cmp::Ordering::Less,
        (false, true) => std::cmp::Ordering::Greater,
        _ => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
    });

    Ok(nodes)
}

#[tauri::command]
pub async fn read_project_tree(project_path: String) -> Result<Vec<FileNode>, FluxonError> {
    let root = PathBuf::from(&project_path);
    if !root.exists() || !root.is_dir() {
        return Err(FluxonError::new(
            "PROJECT_NOT_FOUND",
            "commands::project_cmd",
            format!("Project directory does not exist: {project_path}"),
        ));
    }
    build_file_tree(&root)
}

#[tauri::command]
pub async fn read_file(path: String) -> Result<String, FluxonError> {
    std::fs::read_to_string(&path)
        .map_err(|e| FluxonError::io("commands::project_cmd", format!("Failed to read {path}"), e))
}

#[tauri::command]
pub async fn write_file(path: String, content: String) -> Result<(), FluxonError> {
    if let Some(parent) = Path::new(&path).parent() {
        std::fs::create_dir_all(parent).map_err(|e| {
            FluxonError::io("commands::project_cmd", "Failed to create parent directory", e)
        })?;
    }
    std::fs::write(&path, content)
        .map_err(|e| FluxonError::io("commands::project_cmd", format!("Failed to write {path}"), e))
}

#[tauri::command]
pub async fn create_file(path: String) -> Result<(), FluxonError> {
    let target = PathBuf::from(&path);
    if target.exists() {
        return Err(FluxonError::new(
            "FILE_EXISTS",
            "commands::project_cmd",
            format!("File already exists: {path}"),
        ));
    }
    if let Some(parent) = target.parent() {
        std::fs::create_dir_all(parent).map_err(|e| {
            FluxonError::io("commands::project_cmd", "Failed to create parent directory", e)
        })?;
    }
    std::fs::write(&target, "")
        .map_err(|e| FluxonError::io("commands::project_cmd", format!("Failed to create {path}"), e))
}

#[tauri::command]
pub async fn delete_file(path: String) -> Result<(), FluxonError> {
    let target = PathBuf::from(&path);
    if !target.exists() {
        return Err(FluxonError::new(
            "FILE_NOT_FOUND",
            "commands::project_cmd",
            format!("Path does not exist: {path}"),
        ));
    }
    if target.is_dir() {
        std::fs::remove_dir_all(&target).map_err(|e| {
            FluxonError::io("commands::project_cmd", format!("Failed to delete folder {path}"), e)
        })
    } else {
        std::fs::remove_file(&target).map_err(|e| {
            FluxonError::io("commands::project_cmd", format!("Failed to delete file {path}"), e)
        })
    }
}

#[tauri::command]
pub async fn create_folder(path: String) -> Result<(), FluxonError> {
    let target = PathBuf::from(&path);
    if target.exists() {
        return Err(FluxonError::new(
            "DIR_EXISTS",
            "commands::project_cmd",
            format!("Folder already exists: {path}"),
        ));
    }
    std::fs::create_dir_all(&target).map_err(|e| {
        FluxonError::io("commands::project_cmd", format!("Failed to create folder {path}"), e)
    })
}

#[tauri::command]
pub async fn rename_file(old_path: String, new_path: String) -> Result<(), FluxonError> {
    let src = PathBuf::from(&old_path);
    let dst = PathBuf::from(&new_path);
    if !src.exists() {
        return Err(FluxonError::new(
            "FILE_NOT_FOUND",
            "commands::project_cmd",
            format!("Path does not exist: {old_path}"),
        ));
    }
    if dst.exists() {
        return Err(FluxonError::new(
            "FILE_EXISTS",
            "commands::project_cmd",
            format!("Target already exists: {new_path}"),
        ));
    }
    std::fs::rename(&src, &dst).map_err(|e| {
        FluxonError::io(
            "commands::project_cmd",
            format!("Failed to rename {old_path} to {new_path}"),
            e,
        )
    })
}

#[tauri::command]
pub async fn move_workspace_entry(
    source_path: String,
    target_dir: String,
) -> Result<String, String> {
    let src = PathBuf::from(&source_path);
    let dst_dir = PathBuf::from(&target_dir);

    if !src.exists() {
        return Err(format!("Source path does not exist: {source_path}"));
    }
    if !dst_dir.is_dir() {
        return Err(format!("Target directory does not exist: {target_dir}"));
    }

    let file_name = src
        .file_name()
        .ok_or_else(|| format!("Invalid source file name: {source_path}"))?;
    let dst = dst_dir.join(file_name);

    let canonical_src = std::fs::canonicalize(&src).unwrap_or_else(|_| src.clone());
    let canonical_dst_dir = std::fs::canonicalize(&dst_dir).unwrap_or_else(|_| dst_dir.clone());

    if src.is_dir() && canonical_dst_dir.starts_with(&canonical_src) {
        return Err("Cannot move a folder into itself or its own subfolder.".to_string());
    }

    if canonical_src == canonical_dst_dir.join(file_name) {
        let clean = canonical_src
            .to_string_lossy()
            .trim_start_matches("\\\\?\\")
            .to_string();
        return Ok(clean);
    }

    if dst.exists() {
        return Err(format!(
            "An entry named '{}' already exists in target folder.",
            file_name.to_string_lossy()
        ));
    }

    std::fs::rename(&src, &dst).map_err(|e| {
        format!("Failed to move '{}' to '{}': {e}", source_path, target_dir)
    })?;

    let canonical_dst = std::fs::canonicalize(&dst).unwrap_or(dst);
    Ok(canonical_dst
        .to_string_lossy()
        .trim_start_matches("\\\\?\\")
        .to_string())
}

#[tauri::command]
pub async fn reveal_in_explorer(path: String) -> Result<(), FluxonError> {
    let target = PathBuf::from(&path);
    if !target.exists() {
        return Err(FluxonError::new(
            "FILE_NOT_FOUND",
            "commands::project_cmd",
            format!("Path does not exist: {path}"),
        ));
    }

    #[cfg(target_os = "windows")]
    {
        let mut cmd = std::process::Command::new("explorer.exe");
        if target.is_dir() {
            cmd.arg(&target);
        } else {
            cmd.arg(format!("/select,{}", target.display()));
        }
        crate::os::apply_no_window_std(&mut cmd);
        cmd.spawn().map_err(|e| {
            FluxonError::io("commands::project_cmd", "Failed to open Windows Explorer", e)
        })?;
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg("-R")
            .arg(&target)
            .spawn()
            .map_err(|e| FluxonError::io("commands::project_cmd", "Failed to reveal in Finder", e))?;
    }

    #[cfg(all(not(target_os = "windows"), not(target_os = "macos")))]
    {
        let dir = if target.is_dir() {
            target
        } else {
            target.parent().unwrap_or(&target).to_path_buf()
        };
        std::process::Command::new("xdg-open")
            .arg(&dir)
            .spawn()
            .map_err(|e| FluxonError::io("commands::project_cmd", "Failed to open file manager", e))?;
    }

    Ok(())
}

#[tauri::command]
pub async fn load_workspace_config(project_path: String) -> Result<WorkspaceConfig, FluxonError> {
    let config_path = PathBuf::from(&project_path).join(".fluxon").join("workspace.json");
    if !config_path.exists() {
        return Ok(WorkspaceConfig::default());
    }
    let raw = std::fs::read_to_string(&config_path).map_err(|e| {
        FluxonError::io("commands::project_cmd", "Failed to read workspace.json", e)
    })?;
    if raw.trim().is_empty() {
        return Ok(WorkspaceConfig::default());
    }
    serde_json::from_str::<WorkspaceConfig>(&raw).map_err(|e| {
        FluxonError::new(
            "WORKSPACE_CONFIG_PARSE_ERROR",
            "commands::project_cmd",
            "Failed to parse .fluxon/workspace.json",
        )
        .with_details(e.to_string())
    })
}

#[tauri::command]
pub async fn save_workspace_config(
    project_path: String,
    config: WorkspaceConfig,
) -> Result<(), FluxonError> {
    let fluxon_dir = PathBuf::from(&project_path).join(".fluxon");
    std::fs::create_dir_all(&fluxon_dir).map_err(|e| {
        FluxonError::io("commands::project_cmd", "Failed to create .fluxon directory", e)
    })?;
    let json = serde_json::to_string_pretty(&config).map_err(|e| {
        FluxonError::new(
            "WORKSPACE_CONFIG_SERIALIZE_ERROR",
            "commands::project_cmd",
            "Failed to serialize workspace.json",
        )
        .with_details(e.to_string())
    })?;
    std::fs::write(fluxon_dir.join("workspace.json"), json).map_err(|e| {
        FluxonError::io("commands::project_cmd", "Failed to write workspace.json", e)
    })
}

fn add_dir_to_zip(
    zip: &mut zip::ZipWriter<std::fs::File>,
    root: &Path,
    current: &Path,
    exclude_fluxon_subdirs: &[&str],
) -> Result<(), FluxonError> {
    use std::io::Write;
    let options = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated);

    let entries = std::fs::read_dir(current).map_err(|e| {
        FluxonError::io("commands::project_cmd", "Failed to read directory for zip", e)
    })?;

    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();

        if path.is_dir() {
            if IGNORED_DIRS.contains(&name.as_str()) {
                continue;
            }
            if let Ok(rel) = path.strip_prefix(root) {
                let rel_str = rel.to_string_lossy().replace('\\', "/");
                if exclude_fluxon_subdirs.iter().any(|ex| rel_str == *ex) {
                    continue;
                }
            }
            add_dir_to_zip(zip, root, &path, exclude_fluxon_subdirs)?;
        } else if path.is_file() {
            let rel = path
                .strip_prefix(root)
                .map(|p| p.to_string_lossy().replace('\\', "/"))
                .unwrap_or(name);

            zip.start_file(&rel, options).map_err(|e| {
                FluxonError::new("ZIP_ERROR", "commands::project_cmd", "Failed to start zip entry")
                    .with_details(e.to_string())
            })?;

            let bytes = std::fs::read(&path).map_err(|e| {
                FluxonError::io("commands::project_cmd", format!("Failed to read {rel}"), e)
            })?;
            zip.write_all(&bytes).map_err(|e| {
                FluxonError::io("commands::project_cmd", format!("Failed to write zip entry {rel}"), e)
            })?;
        }
    }

    Ok(())
}

#[tauri::command]
pub async fn export_clean_project_zip(
    project_path: String,
    dest_zip_path: String,
    state: State<'_, AppState>,
) -> Result<String, FluxonError> {
    let root = PathBuf::from(&project_path);
    if !root.exists() || !root.is_dir() {
        return Err(FluxonError::new(
            "PROJECT_NOT_FOUND",
            "commands::project_cmd",
            format!("Project directory does not exist: {project_path}"),
        ));
    }

    let file = std::fs::File::create(&dest_zip_path).map_err(|e| {
        FluxonError::io("commands::project_cmd", "Failed to create destination ZIP file", e)
    })?;

    let mut zip = zip::ZipWriter::new(file);
    add_dir_to_zip(&mut zip, &root, &root, &[".fluxon/logs"])?;
    zip.finish().map_err(|e| {
        FluxonError::new("ZIP_ERROR", "commands::project_cmd", "Failed to finalize ZIP archive")
            .with_details(e.to_string())
    })?;

    logger::log_info(
        &state.app_data_dir,
        "commands::project_cmd",
        &format!("Exported clean project ZIP to {dest_zip_path}"),
    );
    Ok(dest_zip_path)
}
