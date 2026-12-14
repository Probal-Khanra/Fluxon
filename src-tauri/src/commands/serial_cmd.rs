use crate::engine::serial;
use crate::error::FluxonError;
use crate::logger;
use crate::state::AppState;
use std::fs::OpenOptions;
use std::io::Write;
use std::path::PathBuf;
use tauri::{AppHandle, State};

#[tauri::command]
pub async fn open_serial(
    port: String,
    baud: u32,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), FluxonError> {
    if let Err(err) = serial::open_serial(&app, &state, port, baud) {
        logger::log_error(&state.app_data_dir, &err);
        return Err(err);
    }
    Ok(())
}

#[tauri::command]
pub async fn close_serial(state: State<'_, AppState>) -> Result<(), FluxonError> {
    serial::close_serial(&state)?;
    Ok(())
}

#[tauri::command]
pub async fn send_serial(data: String, state: State<'_, AppState>) -> Result<(), FluxonError> {
    serial::send_serial(&state, &data)
}

#[tauri::command]
pub async fn open_serial_secondary(
    port: String,
    baud: u32,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<(), FluxonError> {
    if let Err(err) = serial::open_serial_secondary(&app, &state, port, baud) {
        logger::log_error(&state.app_data_dir, &err);
        return Err(err);
    }
    Ok(())
}

#[tauri::command]
pub async fn close_serial_secondary(state: State<'_, AppState>) -> Result<(), FluxonError> {
    serial::close_serial_secondary(&state)?;
    Ok(())
}

#[tauri::command]
pub async fn send_serial_secondary(
    data: String,
    state: State<'_, AppState>,
) -> Result<(), FluxonError> {
    serial::send_serial_secondary(&state, &data)
}

#[tauri::command]
pub async fn set_dtr_rts(
    dtr: bool,
    rts: bool,
    state: State<'_, AppState>,
) -> Result<(), FluxonError> {
    serial::set_dtr_rts(&state, dtr, rts)
}

#[tauri::command]
pub async fn hard_reset_board(state: State<'_, AppState>) -> Result<(), FluxonError> {
    serial::hard_reset_board(&state)
}

#[tauri::command]
pub async fn enter_bootloader(state: State<'_, AppState>) -> Result<(), FluxonError> {
    serial::enter_bootloader(&state)
}

#[tauri::command]
pub async fn append_serial_log(
    project_path: String,
    file_name: String,
    content: String,
) -> Result<(), FluxonError> {
    let logs_dir = PathBuf::from(&project_path).join(".fluxon").join("logs");
    std::fs::create_dir_all(&logs_dir).map_err(|e| {
        FluxonError::io("commands::serial_cmd", "Failed to create .fluxon/logs directory", e)
    })?;

    let safe_name = PathBuf::from(&file_name)
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("serial.log")
        .to_string();

    let mut file = OpenOptions::new()
        .create(true)
        .append(true)
        .open(logs_dir.join(safe_name))
        .map_err(|e| {
            FluxonError::io("commands::serial_cmd", "Failed to open serial log file", e)
        })?;

    file.write_all(content.as_bytes()).map_err(|e| {
        FluxonError::io("commands::serial_cmd", "Failed to write to serial log file", e)
    })
}
