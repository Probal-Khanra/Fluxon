use crate::error::FluxonError;
use crate::logger;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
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

#[tauri::command]
pub async fn list_custom_pinouts(
    state: State<'_, AppState>,
) -> Result<Vec<CustomPinoutEntry>, FluxonError> {
    let dir = state.app_data_dir.join("pinouts");
    if !dir.exists() {
        return Ok(Vec::new());
    }

    let entries = std::fs::read_dir(&dir).map_err(|e| {
        FluxonError::io("commands::pinout_cmd", "Failed to read pinouts directory", e)
    })?;

    let mut result = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) == Some("json") {
            let id = path
                .file_stem()
                .and_then(|s| s.to_str())
                .unwrap_or("custom")
                .to_string();
            if let Ok(json_content) = std::fs::read_to_string(&path) {
                result.push(CustomPinoutEntry { id, json_content });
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

    // Validate JSON syntax before writing
    let _: serde_json::Value = serde_json::from_str(&json_content).map_err(|e| {
        FluxonError::new(
            "INVALID_PINOUT_JSON",
            "commands::pinout_cmd",
            "Pinout JSON is not valid",
        )
        .with_details(e.to_string())
    })?;

    let dir = state.app_data_dir.join("pinouts");
    std::fs::create_dir_all(&dir).map_err(|e| {
        FluxonError::io("commands::pinout_cmd", "Failed to create pinouts directory", e)
    })?;

    let target = dir.join(format!("{safe_id}.json"));
    std::fs::write(&target, json_content).map_err(|e| {
        FluxonError::io("commands::pinout_cmd", "Failed to save custom pinout", e)
    })?;

    logger::log_info(
        &state.app_data_dir,
        "commands::pinout_cmd",
        &format!("Saved custom pinout '{safe_id}'"),
    );
    Ok(())
}

#[tauri::command]
pub async fn delete_custom_pinout(
    id: String,
    state: State<'_, AppState>,
) -> Result<(), FluxonError> {
    let safe_id = sanitize_id(&id);
    let target = state.app_data_dir.join("pinouts").join(format!("{safe_id}.json"));
    if target.exists() {
        std::fs::remove_file(&target).map_err(|e| {
            FluxonError::io("commands::pinout_cmd", "Failed to delete custom pinout", e)
        })?;
        logger::log_info(
            &state.app_data_dir,
            "commands::pinout_cmd",
            &format!("Deleted custom pinout '{safe_id}'"),
        );
    }
    Ok(())
}
