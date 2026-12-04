use crate::engine::pio;
use crate::error::FluxonError;
use crate::logger;
use crate::state::AppState;
use tauri::{AppHandle, State};

#[tauri::command]
pub async fn compile_project(
    project_path: String,
    environment: Option<String>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<bool, FluxonError> {
    match pio::compile_project(&app, &state, project_path, environment).await {
        Ok(success) => Ok(success),
        Err(err) => {
            logger::log_error(&state.app_data_dir, &err);
            Err(err)
        }
    }
}

#[tauri::command]
pub async fn flash_project(
    project_path: String,
    port: String,
    environment: Option<String>,
    ota_password: Option<String>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<bool, FluxonError> {
    match pio::flash_project(&app, &state, project_path, port, environment, ota_password).await {
        Ok(success) => Ok(success),
        Err(err) => {
            logger::log_error(&state.app_data_dir, &err);
            Err(err)
        }
    }
}

#[tauri::command]
pub async fn erase_flash(
    project_path: String,
    port: String,
    environment: Option<String>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<bool, FluxonError> {
    match pio::erase_flash(&app, &state, project_path, port, environment).await {
        Ok(success) => Ok(success),
        Err(err) => {
            logger::log_error(&state.app_data_dir, &err);
            Err(err)
        }
    }
}
