use crate::error::FluxonError;
use crate::logger;
use crate::state::{AppSettings, AppState};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use tauri::State;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ThemeDefinition {
    pub id: String,
    pub name: String,
    pub is_dark: bool,
    pub tokens: HashMap<String, String>,
}

fn read_settings_from_disk(state: &AppState) -> AppSettings {
    let path = state.settings_file();
    if let Ok(raw) = std::fs::read_to_string(&path) {
        if let Ok(parsed) = serde_json::from_str::<AppSettings>(&raw) {
            return parsed;
        }
    }
    AppSettings::default()
}

fn write_settings_to_disk(state: &AppState, settings: &AppSettings) -> Result<(), FluxonError> {
    std::fs::create_dir_all(&state.app_data_dir)
        .map_err(|e| FluxonError::io("commands::settings_cmd", "Failed to create app data dir", e))?;

    let json = serde_json::to_string_pretty(settings).map_err(|e| {
        FluxonError::new(
            "SETTINGS_SERIALIZE_ERROR",
            "commands::settings_cmd",
            "Failed to serialize settings",
        )
        .with_details(e.to_string())
    })?;

    std::fs::write(state.settings_file(), json)
        .map_err(|e| FluxonError::io("commands::settings_cmd", "Failed to write settings.json", e))?;

    Ok(())
}

fn font_cache_path(state: &AppState, font_name: &str) -> PathBuf {
    let slug: String = font_name
        .trim()
        .to_lowercase()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '-' })
        .collect();
    state.app_data_dir.join("fonts").join(format!("{slug}.css"))
}

#[tauri::command]
pub async fn get_settings(state: State<'_, AppState>) -> Result<AppSettings, FluxonError> {
    let mut settings = read_settings_from_disk(&state);
    if let Ok(mock) = state.mock_hardware.lock() {
        settings.mock_hardware = *mock;
    }
    Ok(settings)
}

#[tauri::command]
pub async fn save_settings(
    settings: AppSettings,
    state: State<'_, AppState>,
) -> Result<AppSettings, FluxonError> {
    {
        let mut mock = state
            .mock_hardware
            .lock()
            .map_err(|e| FluxonError::lock("commands::settings_cmd", e))?;
        *mock = settings.mock_hardware;
    }

    write_settings_to_disk(&state, &settings)?;
    logger::log_info(
        &state.app_data_dir,
        "commands::settings_cmd",
        &format!(
            "Saved settings (theme={}, uiFont={}, monoFont={}, size={}, layout={}, mockHardware={})",
            settings.theme,
            settings.ui_font_family,
            settings.font_family,
            settings.font_size,
            settings.layout_mode,
            settings.mock_hardware
        ),
    );
    Ok(settings)
}

#[tauri::command]
pub async fn set_mock_hardware(
    enabled: bool,
    state: State<'_, AppState>,
) -> Result<bool, FluxonError> {
    {
        let mut mock = state
            .mock_hardware
            .lock()
            .map_err(|e| FluxonError::lock("commands::settings_cmd", e))?;
        *mock = enabled;
    }

    let mut settings = read_settings_from_disk(&state);
    settings.mock_hardware = enabled;
    write_settings_to_disk(&state, &settings)?;

    logger::log_info(
        &state.app_data_dir,
        "commands::settings_cmd",
        &format!("set_mock_hardware -> {enabled}"),
    );
    Ok(enabled)
}

#[tauri::command]
pub async fn list_saved_themes(state: State<'_, AppState>) -> Result<Vec<ThemeDefinition>, FluxonError> {
    let themes_dir = state.app_data_dir.join("themes");
    if !themes_dir.exists() {
        return Ok(Vec::new());
    }

    let mut list = Vec::new();
    let entries = std::fs::read_dir(&themes_dir).map_err(|e| {
        FluxonError::io("commands::settings_cmd", "Failed to read themes directory", e)
    })?;

    for entry in entries.flatten() {
        let path = entry.path();
        if path.extension().and_then(|e| e.to_str()) == Some("json") {
            if let Ok(raw) = std::fs::read_to_string(&path) {
                if let Ok(theme) = serde_json::from_str::<ThemeDefinition>(&raw) {
                    list.push(theme);
                }
            }
        }
    }
    Ok(list)
}

#[tauri::command]
pub async fn save_custom_theme(
    theme: ThemeDefinition,
    state: State<'_, AppState>,
) -> Result<(), FluxonError> {
    let themes_dir = state.app_data_dir.join("themes");
    std::fs::create_dir_all(&themes_dir).map_err(|e| {
        FluxonError::io("commands::settings_cmd", "Failed to create themes directory", e)
    })?;

    let safe_id: String = theme
        .id
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '-' })
        .collect();
    let target = themes_dir.join(format!("{safe_id}.json"));

    let json = serde_json::to_string_pretty(&theme).map_err(|e| {
        FluxonError::new(
            "THEME_SERIALIZE_ERROR",
            "commands::settings_cmd",
            "Failed to serialize theme",
        )
        .with_details(e.to_string())
    })?;

    std::fs::write(&target, json).map_err(|e| {
        FluxonError::io("commands::settings_cmd", "Failed to save custom theme", e)
    })?;

    logger::log_info(
        &state.app_data_dir,
        "commands::settings_cmd",
        &format!("Saved custom theme '{}' to {}", theme.name, target.display()),
    );
    Ok(())
}

#[tauri::command]
pub async fn get_cached_font_css(
    font_name: String,
    state: State<'_, AppState>,
) -> Result<Option<String>, FluxonError> {
    let path = font_cache_path(&state, &font_name);
    if !path.exists() {
        return Ok(None);
    }
    let css = std::fs::read_to_string(&path).map_err(|e| {
        FluxonError::io("commands::settings_cmd", "Failed to read cached font CSS", e)
    })?;
    Ok(Some(css))
}

#[tauri::command]
pub async fn download_and_cache_font(
    font_name: String,
    state: State<'_, AppState>,
) -> Result<String, FluxonError> {
    let trimmed = font_name.trim();
    if trimmed.is_empty() {
        return Err(FluxonError::new(
            "INVALID_INPUT",
            "commands::settings_cmd",
            "Font name cannot be empty",
        ));
    }

    let cache_path = font_cache_path(&state, trimmed);
    if cache_path.exists() {
        if let Ok(cached) = std::fs::read_to_string(&cache_path) {
            return Ok(cached);
        }
    }

    let family_param = format!("{trimmed}:wght@400;500;600;700");
    let client = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36")
        .build()
        .map_err(|e| {
            FluxonError::new(
                "HTTP_CLIENT_ERROR",
                "commands::settings_cmd",
                "Failed to build HTTP client for font download",
            )
            .with_details(e.to_string())
        })?;

    let resp = client
        .get("https://fonts.googleapis.com/css2")
        .query(&[("family", family_param.as_str()), ("display", "swap")])
        .send()
        .await
        .map_err(|e| {
            FluxonError::new(
                "FONT_DOWNLOAD_FAILED",
                "commands::settings_cmd",
                format!("Failed to download font '{trimmed}'"),
            )
            .with_details(e.to_string())
        })?;

    if !resp.status().is_success() {
        return Err(FluxonError::new(
            "FONT_DOWNLOAD_HTTP_ERROR",
            "commands::settings_cmd",
            format!("Google Fonts returned HTTP {} for '{trimmed}'", resp.status()),
        ));
    }

    let css = resp.text().await.map_err(|e| {
        FluxonError::new(
            "FONT_READ_ERROR",
            "commands::settings_cmd",
            "Failed to read downloaded font CSS",
        )
        .with_details(e.to_string())
    })?;

    if let Some(parent) = cache_path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| {
            FluxonError::io("commands::settings_cmd", "Failed to create fonts cache dir", e)
        })?;
    }
    std::fs::write(&cache_path, &css).map_err(|e| {
        FluxonError::io("commands::settings_cmd", "Failed to cache font CSS", e)
    })?;

    logger::log_info(
        &state.app_data_dir,
        "commands::settings_cmd",
        &format!("Cached font '{trimmed}' to {}", cache_path.display()),
    );
    Ok(css)
}

#[tauri::command]
pub async fn set_window_caption_color(
    window: tauri::WebviewWindow,
    hex: String,
) -> Result<(), FluxonError> {
    crate::os::windows_dwm::apply_caption_color(&window, &hex);
    Ok(())
}
