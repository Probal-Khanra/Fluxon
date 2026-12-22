//! Engine bootstrapper using bundled `uv` sidecar.
//! Creates an isolated portable Python 3.12 environment (`uv venv --python 3.12 --seed`)
//! inside `<app_data_dir>/fluxon-env/` and installs PlatformIO Core (`platformio`),
//! `mpremote`, and `esptool`.

use crate::error::FluxonError;
use crate::logger;
use crate::state::{AppState, EngineStage, EngineStatus};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};
use tauri_plugin_shell::process::CommandEvent;
use tauri_plugin_shell::ShellExt;

pub const BOOTSTRAP_PROGRESS_EVENT: &str = "engine-bootstrap-progress";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BootstrapProgressEvent {
    pub step: String,
    pub message: String,
    pub percent: u8,
}

struct BootstrapGuard<'a> {
    state: &'a AppState,
}

impl<'a> Drop for BootstrapGuard<'a> {
    fn drop(&mut self) {
        if let Ok(mut flag) = self.state.is_bootstrapping.lock() {
            *flag = false;
        }
    }
}

/// Checks whether `fluxon-env` has Python, `pio`, `mpremote`, and `esptool` installed.
pub fn check_engine_status(state: &AppState) -> EngineStatus {
    let is_installing = state
        .is_bootstrapping
        .lock()
        .map(|g| *g)
        .unwrap_or(false);

    let python_ready = state.env_binary_path("python").exists();
    let pio_ready = state.env_binary_path("pio").exists();
    let mpremote_ready = state.env_binary_path("mpremote").exists();
    let esptool_ready = state.env_binary_path("esptool").exists();

    let (stage, message) = if is_installing {
        (
            EngineStage::Installing,
            "Installing PlatformIO & MicroPython toolchain...".to_string(),
        )
    } else if pio_ready && mpremote_ready {
        (
            EngineStage::Ready,
            "Engine ready (PlatformIO + MicroPython)".to_string(),
        )
    } else {
        (
            EngineStage::Missing,
            "Engine setup required (PlatformIO & MicroPython not installed)".to_string(),
        )
    };

    let status = EngineStatus {
        stage,
        message,
        uv_available: true,
        python_ready,
        pio_ready,
        mpremote_ready,
        esptool_ready,
        env_path: Some(state.env_dir.to_string_lossy().to_string()),
    };

    if let Ok(mut guard) = state.engine_status.lock() {
        *guard = status.clone();
    }

    status
}

fn emit_progress(app: &AppHandle, step: &str, message: impl Into<String>, percent: u8) {
    let payload = BootstrapProgressEvent {
        step: step.to_string(),
        message: message.into(),
        percent,
    };
    let _ = app.emit(BOOTSTRAP_PROGRESS_EVENT, payload);
}

fn set_error_status(state: &AppState, msg: &str) -> EngineStatus {
    let mut status = check_engine_status(state);
    status.stage = EngineStage::Error;
    status.message = msg.to_string();
    if let Ok(mut guard) = state.engine_status.lock() {
        *guard = status.clone();
    }
    status
}

async fn run_uv_command(
    app: &AppHandle,
    args: &[&str],
    step: &str,
    base_percent: u8,
    max_percent: u8,
) -> Result<(), FluxonError> {
    let mut command = app.shell().sidecar("uv").map_err(|e| {
        FluxonError::new(
            "UV_SIDECAR_MISSING",
            "engine::bootstrap",
            "Failed to locate bundled uv sidecar",
        )
        .with_details(e.to_string())
    })?;

    // Linux AppImages export PYTHONHOME/PYTHONPATH pointing inside the mounted
    // AppDir, which breaks uv's isolated Python 3.12 venv ("missing encodings").
    #[cfg(target_os = "linux")]
    {
        let clean_env: std::collections::HashMap<String, String> = std::env::vars()
            .filter(|(k, _)| {
                !matches!(
                    k.as_str(),
                    "PYTHONHOME" | "PYTHONPATH" | "PYTHONNOUSERSITE"
                )
            })
            .collect();
        command = command.env_clear().envs(clean_env);
    }

    let (mut rx, _child) = command.args(args).spawn().map_err(|e| {
        FluxonError::new(
            "UV_SPAWN_FAILED",
            "engine::bootstrap",
            "Failed to spawn uv sidecar",
        )
        .with_details(e.to_string())
    })?;

    let mut current_percent = base_percent;
    let mut last_error_line = String::new();

    while let Some(event) = rx.recv().await {
        match event {
            CommandEvent::Stdout(bytes) => {
                let text = String::from_utf8_lossy(&bytes);
                for line in text.lines().map(str::trim).filter(|l| !l.is_empty()) {
                    if current_percent < max_percent {
                        current_percent = (current_percent + 2).min(max_percent);
                    }
                    emit_progress(app, step, line, current_percent);
                }
            }
            CommandEvent::Stderr(bytes) => {
                let text = String::from_utf8_lossy(&bytes);
                for line in text.lines().map(str::trim).filter(|l| !l.is_empty()) {
                    last_error_line = line.to_string();
                    if current_percent < max_percent {
                        current_percent = (current_percent + 2).min(max_percent);
                    }
                    emit_progress(app, step, line, current_percent);
                }
            }
            CommandEvent::Error(err) => {
                return Err(FluxonError::new(
                    "UV_PROCESS_ERROR",
                    "engine::bootstrap",
                    "uv process encountered a runtime error",
                )
                .with_details(err));
            }
            CommandEvent::Terminated(payload) => {
                if payload.code != Some(0) {
                    let detail = if last_error_line.is_empty() {
                        format!("exit code {:?}", payload.code)
                    } else {
                        last_error_line
                    };
                    return Err(FluxonError::new(
                        "UV_COMMAND_FAILED",
                        "engine::bootstrap",
                        format!("uv {step} failed"),
                    )
                    .with_details(detail));
                }
            }
            _ => {}
        }
    }

    Ok(())
}

/// Bootstraps the isolated Python 3.12 + PlatformIO + mpremote + esptool environment.
pub async fn run_bootstrap(app: AppHandle) -> Result<EngineStatus, FluxonError> {
    let state = app.state::<AppState>();

    {
        let mut bootstrapping = state
            .is_bootstrapping
            .lock()
            .map_err(|e| FluxonError::lock("engine::bootstrap", e))?;
        if *bootstrapping {
            return Err(FluxonError::new(
                "BOOTSTRAP_IN_PROGRESS",
                "engine::bootstrap",
                "Engine installation is already in progress.",
            ));
        }
        *bootstrapping = true;
    }

    let _guard = BootstrapGuard { state: &state };
    logger::log_info(&state.app_data_dir, "engine::bootstrap", "Starting engine bootstrap");

    if let Err(e) = std::fs::create_dir_all(&state.app_data_dir) {
        let err = FluxonError::io("engine::bootstrap", "Failed to create app data directory", e);
        logger::log_error(&state.app_data_dir, &err);
        set_error_status(&state, &err.message);
        emit_progress(&app, "error", &err.message, 0);
        return Err(err);
    }

    if let Ok(mut guard) = state.engine_status.lock() {
        guard.stage = EngineStage::Installing;
        guard.message = "Creating isolated Python 3.12 environment...".to_string();
    }

    emit_progress(
        &app,
        "creating_venv",
        "Creating isolated Python 3.12 environment...",
        10,
    );
    logger::log_info(
        &state.app_data_dir,
        "engine::bootstrap",
        "Running uv venv --python 3.12 --seed --clear",
    );

    let env_dir_str = state.env_dir.to_string_lossy().to_string();
    if let Err(err) = run_uv_command(
        &app,
        &["venv", "--python", "3.12", "--seed", "--clear", &env_dir_str],
        "creating_venv",
        15,
        40,
    )
    .await
    {
        logger::log_error(&state.app_data_dir, &err);
        let msg = err.details.clone().unwrap_or_else(|| err.message.clone());
        set_error_status(&state, &msg);
        emit_progress(&app, "error", &msg, 0);
        return Err(err);
    }

    emit_progress(
        &app,
        "installing_packages",
        "Installing PlatformIO Core, mpremote, and esptool...",
        45,
    );
    logger::log_info(
        &state.app_data_dir,
        "engine::bootstrap",
        "Running uv pip install platformio mpremote esptool",
    );

    let python_exe = state.env_binary_path("python");
    let python_exe_str = python_exe.to_string_lossy().to_string();

    if let Err(err) = run_uv_command(
        &app,
        &[
            "pip",
            "install",
            "--python",
            &python_exe_str,
            "platformio",
            "mpremote",
            "esptool",
        ],
        "installing_packages",
        48,
        95,
    )
    .await
    {
        logger::log_error(&state.app_data_dir, &err);
        let msg = err.details.clone().unwrap_or_else(|| err.message.clone());
        set_error_status(&state, &msg);
        emit_progress(&app, "error", &msg, 0);
        return Err(err);
    }

    drop(_guard);

    let final_status = check_engine_status(&state);
    if final_status.stage == EngineStage::Ready {
        logger::log_info(
            &state.app_data_dir,
            "engine::bootstrap",
            "Engine bootstrap completed successfully",
        );
        emit_progress(
            &app,
            "complete",
            "Engine ready (PlatformIO + MicroPython)",
            100,
        );
        Ok(final_status)
    } else {
        let err = FluxonError::new(
            "ENGINE_BINARIES_MISSING",
            "engine::bootstrap",
            "Installation finished, but pio or mpremote binary was not found.",
        );
        logger::log_error(&state.app_data_dir, &err);
        set_error_status(&state, &err.message);
        emit_progress(&app, "error", &err.message, 0);
        Err(err)
    }
}
