//! MicroPython runner using bundled `mpremote` inside `<env_dir>/Scripts/mpremote.exe`.
//! Automatically pauses the active Serial Monitor on the target port and reconnects afterward.

use crate::engine::pio::{BuildFinishedEvent, BuildOutputEvent, BUILD_FINISHED_EVENT, BUILD_OUTPUT_EVENT};
use crate::engine::serial::{self, SerialReconnectEvent, SERIAL_RECONNECT_EVENT};
use crate::error::FluxonError;
use crate::logger;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MpyFileEntry {
    pub name: String,
    pub size: Option<u64>,
    pub is_dir: bool,
}

async fn pause_serial_for_port(
    app: &AppHandle,
    state: &AppState,
    port: &str,
) -> Result<Option<(String, u32)>, FluxonError> {
    match serial::close_serial(state)? {
        Some((open_port, baud)) if open_port.eq_ignore_ascii_case(port) => {
            let _ = app.emit(
                BUILD_OUTPUT_EVENT,
                BuildOutputEvent {
                    stream: "system".to_string(),
                    line: format!("Paused Serial Monitor on {open_port} for mpremote..."),
                },
            );
            tokio::time::sleep(Duration::from_millis(250)).await;
            Ok(Some((open_port, baud)))
        }
        Some((other_port, baud)) => {
            let _ = serial::open_serial(app, state, other_port, baud);
            Ok(None)
        }
        None => Ok(None),
    }
}

fn resume_serial_if_paused(app: &AppHandle, paused: Option<(String, u32)>) {
    if let Some((port_name, baud_rate)) = paused {
        let _ = app.emit(
            SERIAL_RECONNECT_EVENT,
            SerialReconnectEvent {
                port_name,
                baud_rate,
            },
        );
    }
}

async fn run_mpremote(
    state: &AppState,
    args: &[&str],
) -> Result<(String, String), FluxonError> {
    let bin = state.env_binary_path("mpremote");
    if !bin.exists() {
        return Err(FluxonError::new(
            "ENGINE_NOT_INSTALLED",
            "engine::mpremote",
            "mpremote is not installed yet. Please install the Fluxon engine first.",
        ));
    }

    let mut cmd = Command::new(&bin);
    cmd.args(args);

    #[cfg(target_os = "windows")]
    cmd.creation_flags(crate::state::CREATE_NO_WINDOW);

    logger::log_info(
        &state.app_data_dir,
        "engine::mpremote",
        &format!("Running mpremote {}", args.join(" ")),
    );

    let output = cmd.output().await.map_err(|e| {
        FluxonError::io("engine::mpremote", "Failed to execute mpremote", e)
    })?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();

    if !output.status.success() {
        let detail = if !stderr.trim().is_empty() {
            stderr.trim().to_string()
        } else {
            stdout.trim().to_string()
        };
        return Err(FluxonError::new(
            "MPREMOTE_FAILED",
            "engine::mpremote",
            format!("mpremote command failed: {}", args.join(" ")),
        )
        .with_details(detail));
    }

    Ok((stdout, stderr))
}

pub async fn list_files(
    app: &AppHandle,
    state: &AppState,
    port: String,
) -> Result<Vec<MpyFileEntry>, FluxonError> {
    if port.trim().is_empty() {
        return Err(FluxonError::new(
            "NO_SERIAL_PORT",
            "engine::mpremote",
            "No COM port selected.",
        ));
    }

    let paused = pause_serial_for_port(app, state, &port).await?;
    let res = run_mpremote(state, &["connect", &port, "fs", "ls"]).await;
    resume_serial_if_paused(app, paused);

    let (stdout, _) = res?;
    let mut entries = Vec::new();

    for line in stdout.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with("ls ") || trimmed == "ls :" {
            continue;
        }
        // Typical mpremote fs ls format: "   1234 main.py" or "      0 lib/"
        let mut parts = trimmed.splitn(2, char::is_whitespace);
        let first = parts.next().unwrap_or("").trim();
        let rest = parts.next().unwrap_or("").trim();

        if let Ok(size) = first.parse::<u64>() {
            if !rest.is_empty() {
                let is_dir = rest.ends_with('/');
                entries.push(MpyFileEntry {
                    name: rest.trim_end_matches('/').to_string(),
                    size: Some(size),
                    is_dir,
                });
            }
        } else {
            let is_dir = trimmed.ends_with('/');
            entries.push(MpyFileEntry {
                name: trimmed.trim_end_matches('/').to_string(),
                size: None,
                is_dir,
            });
        }
    }

    Ok(entries)
}

pub async fn upload_file(
    app: &AppHandle,
    state: &AppState,
    port: String,
    local_path: String,
    remote_path: String,
) -> Result<(), FluxonError> {
    if port.trim().is_empty() {
        return Err(FluxonError::new(
            "NO_SERIAL_PORT",
            "engine::mpremote",
            "No COM port selected.",
        ));
    }

    let clean_remote = remote_path.trim().trim_start_matches(':');
    let remote_arg = format!(":{clean_remote}");

    let _ = app.emit(
        BUILD_OUTPUT_EVENT,
        BuildOutputEvent {
            stream: "system".to_string(),
            line: format!("> mpremote connect {port} fs cp {local_path} {remote_arg}"),
        },
    );

    let paused = pause_serial_for_port(app, state, &port).await?;
    let res = run_mpremote(state, &["connect", &port, "fs", "cp", &local_path, &remote_arg]).await;
    resume_serial_if_paused(app, paused);

    match res {
        Ok((stdout, _)) => {
            for line in stdout.lines().filter(|l| !l.trim().is_empty()) {
                let _ = app.emit(
                    BUILD_OUTPUT_EVENT,
                    BuildOutputEvent {
                        stream: "stdout".to_string(),
                        line: line.to_string(),
                    },
                );
            }
            let _ = app.emit(
                BUILD_FINISHED_EVENT,
                BuildFinishedEvent {
                    success: true,
                    exit_code: Some(0),
                },
            );
            Ok(())
        }
        Err(err) => {
            let _ = app.emit(
                BUILD_OUTPUT_EVENT,
                BuildOutputEvent {
                    stream: "stderr".to_string(),
                    line: err.details.clone().unwrap_or_else(|| err.message.clone()),
                },
            );
            let _ = app.emit(
                BUILD_FINISHED_EVENT,
                BuildFinishedEvent {
                    success: false,
                    exit_code: Some(1),
                },
            );
            Err(err)
        }
    }
}

pub async fn run_file(
    app: &AppHandle,
    state: &AppState,
    port: String,
    local_path: String,
) -> Result<(), FluxonError> {
    if port.trim().is_empty() {
        return Err(FluxonError::new(
            "NO_SERIAL_PORT",
            "engine::mpremote",
            "No COM port selected.",
        ));
    }

    let _ = app.emit(
        BUILD_OUTPUT_EVENT,
        BuildOutputEvent {
            stream: "system".to_string(),
            line: format!("> mpremote connect {port} run {local_path}"),
        },
    );

    let paused = pause_serial_for_port(app, state, &port).await?;
    let res = run_mpremote(state, &["connect", &port, "run", &local_path]).await;
    resume_serial_if_paused(app, paused);

    match res {
        Ok((stdout, _)) => {
            for line in stdout.lines() {
                let _ = app.emit(
                    BUILD_OUTPUT_EVENT,
                    BuildOutputEvent {
                        stream: "stdout".to_string(),
                        line: line.to_string(),
                    },
                );
            }
            let _ = app.emit(
                BUILD_FINISHED_EVENT,
                BuildFinishedEvent {
                    success: true,
                    exit_code: Some(0),
                },
            );
            Ok(())
        }
        Err(err) => {
            let _ = app.emit(
                BUILD_OUTPUT_EVENT,
                BuildOutputEvent {
                    stream: "stderr".to_string(),
                    line: err.details.clone().unwrap_or_else(|| err.message.clone()),
                },
            );
            let _ = app.emit(
                BUILD_FINISHED_EVENT,
                BuildFinishedEvent {
                    success: false,
                    exit_code: Some(1),
                },
            );
            Err(err)
        }
    }
}
