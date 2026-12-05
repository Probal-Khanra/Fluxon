use crate::engine::pio;
use crate::error::FluxonError;
use crate::logger;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, State};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DataFileEntry {
    pub name: String,
    pub relative_path: String,
    pub path: String,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FilesystemInfo {
    pub data_exists: bool,
    pub data_path: String,
    pub filesystem_type: String,
    pub total_bytes: u64,
    pub files: Vec<DataFileEntry>,
}

fn collect_data_files(base: &Path, dir: &Path, out: &mut Vec<DataFileEntry>, total: &mut u64) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_dir() {
            collect_data_files(base, &p, out, total);
        } else if let Ok(meta) = entry.metadata() {
            let size = meta.len();
            *total += size;
            let rel = p
                .strip_prefix(base)
                .unwrap_or(&p)
                .to_string_lossy()
                .replace('\\', "/");
            let name = p
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("")
                .to_string();
            out.push(DataFileEntry {
                name,
                relative_path: rel,
                path: p.to_string_lossy().to_string(),
                size_bytes: size,
            });
        }
    }
}

fn detect_filesystem_type(ini_path: &Path) -> String {
    if let Ok(raw) = std::fs::read_to_string(ini_path) {
        for line in raw.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with("board_build.filesystem") {
                if let Some((_, val)) = trimmed.split_once('=') {
                    let v = val.trim().to_lowercase();
                    if v == "spiffs" || v == "littlefs" {
                        return v;
                    }
                }
            }
        }
    }
    "littlefs".to_string()
}

fn set_filesystem_in_ini(ini_path: &Path, fs_type: &str) -> Result<(), FluxonError> {
    if !ini_path.exists() {
        return Ok(());
    }
    let raw = std::fs::read_to_string(ini_path).map_err(|e| {
        FluxonError::io("commands::pio_cmd", "Failed to read platformio.ini", e)
    })?;

    let mut found = false;
    let mut lines: Vec<String> = raw
        .lines()
        .map(|line| {
            if line.trim().starts_with("board_build.filesystem") {
                found = true;
                format!("board_build.filesystem = {fs_type}")
            } else {
                line.to_string()
            }
        })
        .collect();

    if !found {
        lines.push(format!("board_build.filesystem = {fs_type}"));
    }

    let mut updated = lines.join("\n");
    if raw.ends_with('\n') || !updated.ends_with('\n') {
        updated.push('\n');
    }

    std::fs::write(ini_path, updated).map_err(|e| {
        FluxonError::io("commands::pio_cmd", "Failed to update platformio.ini", e)
    })
}

fn build_fs_info(project_dir: &Path) -> FilesystemInfo {
    let data_dir = project_dir.join("data");
    let ini_path = project_dir.join("platformio.ini");
    let filesystem_type = detect_filesystem_type(&ini_path);
    let data_exists = data_dir.exists() && data_dir.is_dir();

    let mut files = Vec::new();
    let mut total_bytes = 0;
    if data_exists {
        collect_data_files(&data_dir, &data_dir, &mut files, &mut total_bytes);
        files.sort_by(|a, b| a.relative_path.cmp(&b.relative_path));
    }

    FilesystemInfo {
        data_exists,
        data_path: data_dir.to_string_lossy().to_string(),
        filesystem_type,
        total_bytes,
        files,
    }
}

#[tauri::command]
pub async fn inspect_filesystem(project_path: String) -> Result<FilesystemInfo, FluxonError> {
    Ok(build_fs_info(&PathBuf::from(project_path)))
}

#[tauri::command]
pub async fn init_filesystem_data(
    project_path: String,
    fs_type: String,
) -> Result<FilesystemInfo, FluxonError> {
    let project_dir = PathBuf::from(&project_path);
    let data_dir = project_dir.join("data");
    std::fs::create_dir_all(&data_dir).map_err(|e| {
        FluxonError::io("commands::pio_cmd", "Failed to create data/ directory", e)
    })?;

    let clean_fs = if fs_type.trim().eq_ignore_ascii_case("spiffs") {
        "spiffs"
    } else {
        "littlefs"
    };
    set_filesystem_in_ini(&project_dir.join("platformio.ini"), clean_fs)?;

    Ok(build_fs_info(&project_dir))
}

#[tauri::command]
pub async fn build_filesystem(
    project_path: String,
    environment: Option<String>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<bool, FluxonError> {
    match pio::run_pio_target(&app, &state, project_path, "buildfs", environment, None).await {
        Ok(success) => Ok(success),
        Err(err) => {
            logger::log_error(&state.app_data_dir, &err);
            Err(err)
        }
    }
}

#[tauri::command]
pub async fn upload_filesystem(
    project_path: String,
    port: String,
    environment: Option<String>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<bool, FluxonError> {
    if port.trim().is_empty() {
        return Err(FluxonError::new(
            "NO_SERIAL_PORT",
            "commands::pio_cmd",
            "Select a COM port or OTA IP before uploading the filesystem.",
        ));
    }
    match pio::run_pio_target(
        &app,
        &state,
        project_path,
        "uploadfs",
        environment,
        Some(port),
    )
    .await
    {
        Ok(success) => Ok(success),
        Err(err) => {
            logger::log_error(&state.app_data_dir, &err);
            Err(err)
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PioPlatformInfo {
    pub name: String,
    pub title: String,
    pub version: String,
}

#[tauri::command]
pub async fn list_pio_platforms(
    state: State<'_, AppState>,
) -> Result<Vec<PioPlatformInfo>, FluxonError> {
    let pio_bin = state.env_binary_path("pio");
    if !pio_bin.exists() {
        return Ok(Vec::new());
    }

    let mut cmd = tokio::process::Command::new(&pio_bin);
    cmd.args(["platform", "list", "--json-output"]);
    crate::os::apply_no_window_tokio(&mut cmd);

    let output = cmd.output().await.map_err(|e| {
        FluxonError::io("commands::pio_cmd", "Failed to run pio platform list", e)
    })?;

    if !output.status.success() {
        return Ok(Vec::new());
    }

    let raw = String::from_utf8_lossy(&output.stdout);
    let parsed: Vec<serde_json::Value> = serde_json::from_str(&raw).unwrap_or_default();

    let mut platforms = Vec::new();
    for item in parsed {
        let name = item
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        if name.is_empty() {
            continue;
        }
        let title = item
            .get("title")
            .and_then(|v| v.as_str())
            .unwrap_or(&name)
            .to_string();
        let version = item
            .get("version")
            .and_then(|v| v.as_str())
            .unwrap_or("")
            .to_string();
        platforms.push(PioPlatformInfo {
            name,
            title,
            version,
        });
    }
    Ok(platforms)
}

#[tauri::command]
pub async fn install_pio_platform(
    platform: String,
    state: State<'_, AppState>,
) -> Result<bool, FluxonError> {
    let pio_bin = state.env_binary_path("pio");
    if !pio_bin.exists() {
        return Err(FluxonError::new(
            "ENGINE_NOT_INSTALLED",
            "commands::pio_cmd",
            "PlatformIO is not installed yet.",
        ));
    }
    let clean = platform.trim();
    if clean.is_empty() {
        return Err(FluxonError::new(
            "INVALID_INPUT",
            "commands::pio_cmd",
            "Platform name cannot be empty.",
        ));
    }

    let mut cmd = tokio::process::Command::new(&pio_bin);
    cmd.args(["pkg", "install", "-g", "-p", clean]);
    crate::os::apply_no_window_tokio(&mut cmd);

    let output = cmd.output().await.map_err(|e| {
        FluxonError::io("commands::pio_cmd", "Failed to install PlatformIO platform", e)
    })?;

    if !output.status.success() {
        let detail = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(
            FluxonError::new(
                "PIO_PLATFORM_INSTALL_FAILED",
                "commands::pio_cmd",
                format!("Failed to install platform '{clean}'"),
            )
            .with_details(detail),
        );
    }

    Ok(true)
}

#[tauri::command]
pub async fn update_pio_platforms(state: State<'_, AppState>) -> Result<bool, FluxonError> {
    let pio_bin = state.env_binary_path("pio");
    if !pio_bin.exists() {
        return Err(FluxonError::new(
            "ENGINE_NOT_INSTALLED",
            "commands::pio_cmd",
            "PlatformIO is not installed yet.",
        ));
    }

    let mut cmd = tokio::process::Command::new(&pio_bin);
    cmd.args(["pkg", "update", "-g"]);
    crate::os::apply_no_window_tokio(&mut cmd);

    let output = cmd.output().await.map_err(|e| {
        FluxonError::io("commands::pio_cmd", "Failed to update PlatformIO platforms", e)
    })?;

    Ok(output.status.success())
}
