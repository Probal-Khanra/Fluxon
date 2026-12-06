use crate::error::FluxonError;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::State;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PackSensorParam {
    pub key: String,
    pub label: String,
    #[serde(default)]
    pub board_default: Option<String>,
    #[serde(default)]
    pub literal_default: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PackSensorDef {
    pub id: String,
    pub name: String,
    pub category: String,
    pub bus: String,
    pub description: String,
    #[serde(default)]
    pub lib_dep: Option<String>,
    #[serde(default)]
    pub params: Vec<PackSensorParam>,
    pub cpp_template: String,
    #[serde(default)]
    pub mpy_template: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct HardwarePack {
    pub id: String,
    pub name: String,
    #[serde(default)]
    pub author: Option<String>,
    #[serde(default)]
    pub version: Option<String>,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub sensors: Vec<PackSensorDef>,
}

fn packs_dir(state: &AppState) -> PathBuf {
    state.app_data_dir.join("packs")
}

fn sanitize_id(raw: &str) -> String {
    raw.trim()
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '-' })
        .collect()
}

#[tauri::command]
pub async fn list_hardware_packs(
    state: State<'_, AppState>,
) -> Result<Vec<HardwarePack>, FluxonError> {
    let dir = packs_dir(&state);
    if !dir.exists() {
        return Ok(Vec::new());
    }

    let mut packs = Vec::new();
    let entries = std::fs::read_dir(&dir)
        .map_err(|e| FluxonError::io("commands::pack_cmd", "Failed to read packs directory", e))?;

    for entry in entries.flatten() {
        let p = entry.path();
        if p.extension().and_then(|s| s.to_str()) != Some("json") {
            continue;
        }
        if let Ok(raw) = std::fs::read_to_string(&p) {
            if let Ok(pack) = serde_json::from_str::<HardwarePack>(&raw) {
                packs.push(pack);
            }
        }
    }

    packs.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(packs)
}

#[tauri::command]
pub async fn install_hardware_pack(
    pack_json: String,
    state: State<'_, AppState>,
) -> Result<HardwarePack, FluxonError> {
    let pack: HardwarePack = serde_json::from_str(&pack_json).map_err(|e| {
        FluxonError::new(
            "INVALID_PACK_JSON",
            "commands::pack_cmd",
            format!("Invalid hardware pack JSON: {e}"),
        )
    })?;

    let clean_id = sanitize_id(&pack.id);
    if clean_id.is_empty() || pack.name.trim().is_empty() {
        return Err(FluxonError::new(
            "INVALID_PACK_JSON",
            "commands::pack_cmd",
            "Hardware pack must include non-empty 'id' and 'name' fields.",
        ));
    }

    let dir = packs_dir(&state);
    std::fs::create_dir_all(&dir)
        .map_err(|e| FluxonError::io("commands::pack_cmd", "Failed to create packs directory", e))?;

    let dest = dir.join(format!("{clean_id}.json"));
    let pretty = serde_json::to_string_pretty(&pack).map_err(|e| {
        FluxonError::new("SERIALIZE_ERROR", "commands::pack_cmd", e.to_string())
    })?;
    std::fs::write(&dest, pretty)
        .map_err(|e| FluxonError::io("commands::pack_cmd", "Failed to save hardware pack", e))?;

    Ok(pack)
}

#[tauri::command]
pub async fn delete_hardware_pack(
    pack_id: String,
    state: State<'_, AppState>,
) -> Result<(), FluxonError> {
    let clean_id = sanitize_id(&pack_id);
    let path = packs_dir(&state).join(format!("{clean_id}.json"));
    if path.exists() {
        std::fs::remove_file(&path).map_err(|e| {
            FluxonError::io("commands::pack_cmd", "Failed to remove hardware pack", e)
        })?;
    }
    Ok(())
}

#[tauri::command]
pub async fn fetch_community_registry(url: String) -> Result<String, FluxonError> {
    if !url.starts_with("https://") {
        return Err(FluxonError::new(
            "INVALID_URL",
            "commands::pack_cmd",
            "Community registry URL must use https://",
        ));
    }

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| FluxonError::new("HTTP_ERROR", "commands::pack_cmd", e.to_string()))?;

    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| FluxonError::new("NETWORK_ERROR", "commands::pack_cmd", e.to_string()))?;

    if !resp.status().is_success() {
        return Err(FluxonError::new(
            "HTTP_ERROR",
            "commands::pack_cmd",
            format!("Registry returned HTTP {}", resp.status()),
        ));
    }

    resp.text()
        .await
        .map_err(|e| FluxonError::new("NETWORK_ERROR", "commands::pack_cmd", e.to_string()))
}
