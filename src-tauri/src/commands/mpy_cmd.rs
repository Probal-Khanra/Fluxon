use crate::engine::mpremote::{self, MpyFileEntry};
use crate::error::FluxonError;
use crate::logger;
use crate::state::AppState;
use tauri::{AppHandle, State};

#[tauri::command]
pub async fn mpy_list_files(
    port: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<MpyFileEntry>, FluxonError> {
    match mpremote::list_files(&app, &state, port).await {
        Ok(list) => Ok(list),
        Err(err) => {
            logger::log_error(&state.app_data_dir, &err);
            Err(err)
        }
    }
}

#[tauri::command]
pub async fn mpy_upload_file(
    port: String,
    local_path: String,
    remote_path: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), FluxonError> {
    if let Err(err) = mpremote::upload_file(&app, &state, port, local_path, remote_path).await {
        logger::log_error(&state.app_data_dir, &err);
        return Err(err);
    }
    Ok(())
}

#[tauri::command]
pub async fn mpy_run_file(
    port: String,
    local_path: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), FluxonError> {
    if let Err(err) = mpremote::run_file(&app, &state, port, local_path).await {
        logger::log_error(&state.app_data_dir, &err);
        return Err(err);
    }
    Ok(())
}
