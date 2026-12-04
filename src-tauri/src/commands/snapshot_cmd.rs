use crate::error::FluxonError;
use crate::logger;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::State;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SnapshotInfo {
    pub file_name: String,
    pub size_bytes: u64,
    pub created_at: i64,
}

const SNAPSHOT_IGNORED_DIRS: &[&str] = &[".pio", ".git", "node_modules", "__pycache__"];

fn snapshots_dir(project_path: &str) -> PathBuf {
    PathBuf::from(project_path).join(".fluxon").join("snapshots")
}

fn add_snapshot_dir(
    zip: &mut zip::ZipWriter<std::fs::File>,
    root: &Path,
    current: &Path,
) -> Result<(), FluxonError> {
    let options = zip::write::SimpleFileOptions::default()
        .compression_method(zip::CompressionMethod::Deflated);

    let entries = std::fs::read_dir(current).map_err(|e| {
        FluxonError::io("commands::snapshot_cmd", "Failed to read project directory", e)
    })?;

    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().to_string();

        if path.is_dir() {
            if SNAPSHOT_IGNORED_DIRS.contains(&name.as_str()) {
                continue;
            }
            if let Ok(rel) = path.strip_prefix(root) {
                let rel_str = rel.to_string_lossy().replace('\\', "/");
                if rel_str == ".fluxon/snapshots" || rel_str == ".fluxon/logs" {
                    continue;
                }
            }
            add_snapshot_dir(zip, root, &path)?;
        } else if path.is_file() {
            let rel = path
                .strip_prefix(root)
                .map(|p| p.to_string_lossy().replace('\\', "/"))
                .unwrap_or(name);

            zip.start_file(&rel, options).map_err(|e| {
                FluxonError::new(
                    "SNAPSHOT_ZIP_ERROR",
                    "commands::snapshot_cmd",
                    "Failed to add file to snapshot",
                )
                .with_details(e.to_string())
            })?;

            let bytes = std::fs::read(&path).map_err(|e| {
                FluxonError::io("commands::snapshot_cmd", format!("Failed to read {rel}"), e)
            })?;
            zip.write_all(&bytes).map_err(|e| {
                FluxonError::io("commands::snapshot_cmd", format!("Failed to write {rel}"), e)
            })?;
        }
    }

    Ok(())
}

#[tauri::command]
pub async fn save_firmware_snapshot(
    project_path: String,
    label: Option<String>,
    state: State<'_, AppState>,
) -> Result<SnapshotInfo, FluxonError> {
    let root = PathBuf::from(&project_path);
    if !root.exists() || !root.is_dir() {
        return Err(FluxonError::new(
            "PROJECT_NOT_FOUND",
            "commands::snapshot_cmd",
            format!("Project directory does not exist: {project_path}"),
        ));
    }

    let dir = snapshots_dir(&project_path);
    std::fs::create_dir_all(&dir).map_err(|e| {
        FluxonError::io("commands::snapshot_cmd", "Failed to create snapshots directory", e)
    })?;

    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);

    let safe_label: String = label
        .as_deref()
        .unwrap_or("snapshot")
        .trim()
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '-' })
        .collect();
    let label_part = if safe_label.is_empty() {
        "snapshot".to_string()
    } else {
        safe_label
    };

    let file_name = format!("{secs}-{label_part}.zip");
    let target = dir.join(&file_name);

    let file = std::fs::File::create(&target).map_err(|e| {
        FluxonError::io("commands::snapshot_cmd", "Failed to create snapshot archive", e)
    })?;

    let mut zip = zip::ZipWriter::new(file);
    add_snapshot_dir(&mut zip, &root, &root)?;
    zip.finish().map_err(|e| {
        FluxonError::new(
            "SNAPSHOT_ZIP_ERROR",
            "commands::snapshot_cmd",
            "Failed to finalize snapshot archive",
        )
        .with_details(e.to_string())
    })?;

    let size_bytes = std::fs::metadata(&target).map(|m| m.len()).unwrap_or(0);
    logger::log_info(
        &state.app_data_dir,
        "commands::snapshot_cmd",
        &format!("Saved firmware snapshot {file_name} ({size_bytes} bytes)"),
    );

    Ok(SnapshotInfo {
        file_name,
        size_bytes,
        created_at: secs,
    })
}

#[tauri::command]
pub async fn list_firmware_snapshots(
    project_path: String,
) -> Result<Vec<SnapshotInfo>, FluxonError> {
    let dir = snapshots_dir(&project_path);
    if !dir.exists() {
        return Ok(Vec::new());
    }

    let entries = std::fs::read_dir(&dir).map_err(|e| {
        FluxonError::io("commands::snapshot_cmd", "Failed to read snapshots directory", e)
    })?;

    let mut list = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) == Some("zip") {
            let file_name = entry.file_name().to_string_lossy().to_string();
            let meta = entry.metadata().ok();
            let size_bytes = meta.as_ref().map(|m| m.len()).unwrap_or(0);
            let created_at = file_name
                .split('-')
                .next()
                .and_then(|s| s.parse::<i64>().ok())
                .unwrap_or(0);
            list.push(SnapshotInfo {
                file_name,
                size_bytes,
                created_at,
            });
        }
    }

    list.sort_by(|a, b| b.created_at.cmp(&a.created_at));
    Ok(list)
}

#[tauri::command]
pub async fn restore_firmware_snapshot(
    project_path: String,
    snapshot_file: String,
    state: State<'_, AppState>,
) -> Result<(), FluxonError> {
    let root = PathBuf::from(&project_path);
    let safe_file = PathBuf::from(&snapshot_file)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("")
        .to_string();
    let archive_path = snapshots_dir(&project_path).join(&safe_file);

    if !archive_path.exists() {
        return Err(FluxonError::new(
            "SNAPSHOT_NOT_FOUND",
            "commands::snapshot_cmd",
            format!("Snapshot not found: {safe_file}"),
        ));
    }

    let file = std::fs::File::open(&archive_path).map_err(|e| {
        FluxonError::io("commands::snapshot_cmd", "Failed to open snapshot archive", e)
    })?;
    let mut archive = zip::ZipArchive::new(file).map_err(|e| {
        FluxonError::new(
            "SNAPSHOT_READ_ERROR",
            "commands::snapshot_cmd",
            "Failed to read snapshot ZIP archive",
        )
        .with_details(e.to_string())
    })?;

    for i in 0..archive.len() {
        let mut entry = archive.by_index(i).map_err(|e| {
            FluxonError::new(
                "SNAPSHOT_READ_ERROR",
                "commands::snapshot_cmd",
                "Failed to read snapshot entry",
            )
            .with_details(e.to_string())
        })?;

        let Some(rel_path) = entry.enclosed_name().map(PathBuf::from) else {
            continue;
        };

        let out_path = root.join(&rel_path);
        if entry.is_dir() {
            let _ = std::fs::create_dir_all(&out_path);
        } else {
            if let Some(parent) = out_path.parent() {
                std::fs::create_dir_all(parent).map_err(|e| {
                    FluxonError::io("commands::snapshot_cmd", "Failed to create restore dir", e)
                })?;
            }
            let mut out_file = std::fs::File::create(&out_path).map_err(|e| {
                FluxonError::io("commands::snapshot_cmd", "Failed to write restored file", e)
            })?;
            std::io::copy(&mut entry, &mut out_file).map_err(|e| {
                FluxonError::io("commands::snapshot_cmd", "Failed to extract restored file", e)
            })?;
        }
    }

    logger::log_info(
        &state.app_data_dir,
        "commands::snapshot_cmd",
        &format!("Restored firmware snapshot {safe_file} into {project_path}"),
    );
    Ok(())
}
