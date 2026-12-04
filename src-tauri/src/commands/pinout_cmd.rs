use crate::error::FluxonError;
use crate::logger;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::State;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CustomPinoutEntry {
    pub id: String,
    pub json_content: String,
}

fn sanitize_id(raw: &str) -> String {
    raw.trim()
        .to_lowercase()
        .chars()
        .map(|c| {
            if c.is_ascii_alphanumeric() || c == '-' || c == '_' {
                c
            } else {
                '-'
            }
        })
        .collect()
}

fn home_custom_boards_file() -> Option<PathBuf> {
    let home = std::env::var_os("USERPROFILE").or_else(|| std::env::var_os("HOME"))?;
    Some(PathBuf::from(home).join(".fluxon").join("custom-boards.json"))
}

fn read_home_boards() -> Vec<serde_json::Value> {
    let Some(path) = home_custom_boards_file() else {
        return Vec::new();
    };
    if !path.exists() {
        return Vec::new();
    }
    let Ok(raw) = std::fs::read_to_string(&path) else {
        return Vec::new();
    };
    serde_json::from_str::<Vec<serde_json::Value>>(&raw).unwrap_or_default()
}

fn write_home_boards(boards: &[serde_json::Value]) -> Result<(), FluxonError> {
    let Some(path) = home_custom_boards_file() else {
        return Ok(());
    };
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| {
            FluxonError::io("commands::pinout_cmd", "Failed to create ~/.fluxon directory", e)
        })?;
    }
    let json = serde_json::to_string_pretty(boards).map_err(|e| {
        FluxonError::new(
            "PINOUT_SERIALIZE_ERROR",
            "commands::pinout_cmd",
            "Failed to serialize custom-boards.json",
        )
        .with_details(e.to_string())
    })?;
    std::fs::write(&path, json).map_err(|e| {
        FluxonError::io("commands::pinout_cmd", "Failed to write custom-boards.json", e)
    })
}

#[tauri::command]
pub async fn list_custom_pinouts(
    state: State<'_, AppState>,
) -> Result<Vec<CustomPinoutEntry>, FluxonError> {
    let mut result = Vec::new();

    for val in read_home_boards() {
        let id = val
            .get("id")
            .and_then(|v| v.as_str())
            .unwrap_or("custom")
            .to_string();
        if let Ok(json_content) = serde_json::to_string_pretty(&val) {
            result.push(CustomPinoutEntry { id, json_content });
        }
    }

    // Also include any legacy <app_data_dir>/pinouts/*.json not already in ~/.fluxon/custom-boards.json
    let legacy_dir = state.app_data_dir.join("pinouts");
    if legacy_dir.exists() {
        if let Ok(entries) = std::fs::read_dir(&legacy_dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.extension().and_then(|e| e.to_str()) == Some("json") {
                    let id = path
                        .file_stem()
                        .and_then(|s| s.to_str())
                        .unwrap_or("custom")
                        .to_string();
                    if !result.iter().any(|r| r.id.eq_ignore_ascii_case(&id)) {
                        if let Ok(json_content) = std::fs::read_to_string(&path) {
                            result.push(CustomPinoutEntry { id, json_content });
                        }
                    }
                }
            }
        }
    }

    result.sort_by(|a, b| a.id.cmp(&b.id));
    Ok(result)
}

#[tauri::command]
pub async fn save_custom_pinout(
    id: String,
    json_content: String,
    state: State<'_, AppState>,
) -> Result<(), FluxonError> {
    let safe_id = sanitize_id(&id);
    if safe_id.is_empty() {
        return Err(FluxonError::new(
            "INVALID_INPUT",
            "commands::pinout_cmd",
            "Pinout board ID cannot be empty.",
        ));
    }

    let mut parsed: serde_json::Value = serde_json::from_str(&json_content).map_err(|e| {
        FluxonError::new(
            "INVALID_PINOUT_JSON",
            "commands::pinout_cmd",
            "Pinout JSON is not valid",
        )
        .with_details(e.to_string())
    })?;

    if let Some(obj) = parsed.as_object_mut() {
        obj.insert("id".to_string(), serde_json::Value::String(safe_id.clone()));
    }

    let mut boards = read_home_boards();
    boards.retain(|b| {
        b.get("id")
            .and_then(|v| v.as_str())
            .map(|existing| !existing.eq_ignore_ascii_case(&safe_id))
            .unwrap_or(true)
    });
    boards.push(parsed);
    write_home_boards(&boards)?;

    logger::log_info(
        &state.app_data_dir,
        "commands::pinout_cmd",
        &format!("Saved custom pinout '{safe_id}' to ~/.fluxon/custom-boards.json"),
    );
    Ok(())
}

#[tauri::command]
pub async fn delete_custom_pinout(
    id: String,
    state: State<'_, AppState>,
) -> Result<(), FluxonError> {
    let safe_id = sanitize_id(&id);
    let mut boards = read_home_boards();
    boards.retain(|b| {
        b.get("id")
            .and_then(|v| v.as_str())
            .map(|existing| !existing.eq_ignore_ascii_case(&safe_id))
            .unwrap_or(true)
    });
    write_home_boards(&boards)?;

    let legacy_target = state
        .app_data_dir
        .join("pinouts")
        .join(format!("{safe_id}.json"));
    if legacy_target.exists() {
        let _ = std::fs::remove_file(&legacy_target);
    }

    Ok(())
}
