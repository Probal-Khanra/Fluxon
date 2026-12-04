use crate::engine::lsp::{self, ClangdStatus};
use crate::error::FluxonError;
use crate::logger;
use crate::state::AppState;
use tauri::{AppHandle, State};

#[tauri::command]
pub async fn check_clangd_status(state: State<'_, AppState>) -> Result<ClangdStatus, FluxonError> {
    Ok(lsp::check_clangd_status(&state))
}

#[tauri::command]
pub async fn generate_compile_db(
    project_path: String,
    state: State<'_, AppState>,
) -> Result<String, FluxonError> {
    match lsp::generate_compile_db(&state, &project_path).await {
        Ok(path) => Ok(path),
        Err(err) => {
            logger::log_error(&state.app_data_dir, &err);
            Err(err)
        }
    }
}

#[tauri::command]
pub async fn lsp_start(
    project_path: String,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), FluxonError> {
    if let Err(err) = lsp::lsp_start(&app, &state, &project_path) {
        logger::log_error(&state.app_data_dir, &err);
        return Err(err);
    }
    Ok(())
}

#[tauri::command]
pub async fn lsp_send(
    json_rpc_payload: String,
    state: State<'_, AppState>,
) -> Result<(), FluxonError> {
    lsp::lsp_send(&state, &json_rpc_payload)
}

#[tauri::command]
pub async fn lsp_stop(state: State<'_, AppState>) -> Result<(), FluxonError> {
    lsp::lsp_stop(&state)
}
