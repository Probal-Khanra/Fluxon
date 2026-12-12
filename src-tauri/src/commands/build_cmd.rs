use crate::engine::pio;
use crate::error::FluxonError;
use crate::logger;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, State};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MultiFlashResult {
    pub port: String,
    pub success: bool,
    pub error: Option<String>,
}

#[tauri::command]
pub async fn compile_project(
    project_path: String,
    environment: Option<String>,
    active_file: Option<String>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<bool, FluxonError> {
    match pio::compile_project(&app, &state, project_path, environment, active_file).await {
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
    active_file: Option<String>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<bool, FluxonError> {
    match pio::flash_project(&app, &state, project_path, port, environment, ota_password, active_file).await {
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

#[tauri::command]
pub async fn flash_multi_ports(
    project_path: String,
    ports: Vec<String>,
    environment: Option<String>,
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<Vec<MultiFlashResult>, FluxonError> {
    if ports.is_empty() {
        return Err(FluxonError::new(
            "NO_SERIAL_PORT",
            "commands::build_cmd",
            "Select at least one COM port for Multi-Board Synced Flashing.",
        ));
    }

    let compiled =
        pio::compile_project(&app, &state, project_path.clone(), environment.clone(), None).await?;
    if !compiled {
        return Err(FluxonError::new(
            "BUILD_FAILED",
            "commands::build_cmd",
            "Compilation failed before multi-board flashing.",
        ));
    }

    let mut join_set = tokio::task::JoinSet::new();
    for port in ports {
        let proj_c = project_path.clone();
        let env_c = environment.clone();
        let pio_bin = state.env_binary_path("pio");
        let app_data = state.app_data_dir.clone();
        join_set.spawn(async move {
            let mut cmd = tokio::process::Command::new(&pio_bin);
            cmd.current_dir(&proj_c)
                .args(["run", "--target", "upload", "--upload-port", &port]);
            if let Some(env_name) = env_c.as_deref().filter(|s| !s.is_empty()) {
                cmd.args(["-e", env_name]);
            }
            crate::os::apply_no_window_tokio(&mut cmd);

            match cmd.output().await {
                Ok(out) if out.status.success() => MultiFlashResult {
                    port,
                    success: true,
                    error: None,
                },
                Ok(out) => {
                    let stderr = String::from_utf8_lossy(&out.stderr).trim().to_string();
                    MultiFlashResult {
                        port,
                        success: false,
                        error: Some(if stderr.is_empty() {
                            "Upload exited with non-zero status".to_string()
                        } else {
                            stderr
                        }),
                    }
                }
                Err(e) => {
                    let err =
                        FluxonError::io("commands::build_cmd", "Failed to spawn pio upload", e);
                    logger::log_error(&app_data, &err);
                    MultiFlashResult {
                        port,
                        success: false,
                        error: Some(err.message),
                    }
                }
            }
        });
    }

    let mut results = Vec::new();
    while let Some(res) = join_set.join_next().await {
        if let Ok(item) = res {
            results.push(item);
        }
    }
    Ok(results)
}
