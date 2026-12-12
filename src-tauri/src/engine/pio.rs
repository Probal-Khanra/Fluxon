//! PlatformIO Core (`pio`) streaming compile and upload runner.
//! All Windows subprocesses apply `CREATE_NO_WINDOW`.

use crate::engine::serial::{self, SerialReconnectEvent, SERIAL_RECONNECT_EVENT};
use crate::error::FluxonError;
use crate::logger;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use std::process::Stdio;
use std::time::Duration;
use tauri::{AppHandle, Emitter};
use tokio::io::AsyncReadExt;
use tokio::process::Command;

pub const BUILD_OUTPUT_EVENT: &str = "build-output";
pub const BUILD_OUTPUT_CHUNK_EVENT: &str = "build-output-chunk";
pub const BUILD_FINISHED_EVENT: &str = "build-finished";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildOutputEvent {
    pub stream: String,
    pub line: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildOutputChunkEvent {
    pub stream: String,
    pub chunk: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BuildFinishedEvent {
    pub success: bool,
    pub exit_code: Option<i32>,
}

fn emit_build_line(app: &AppHandle, stream: &str, line: impl Into<String>) {
    let _ = app.emit(
        BUILD_OUTPUT_EVENT,
        BuildOutputEvent {
            stream: stream.to_string(),
            line: line.into(),
        },
    );
}

fn emit_build_chunk(app: &AppHandle, stream: &str, chunk: String) {
    let _ = app.emit(
        BUILD_OUTPUT_CHUNK_EVENT,
        BuildOutputChunkEvent {
            stream: stream.to_string(),
            chunk,
        },
    );
}

fn is_cpp_source_file(path: &Path) -> bool {
    path.extension()
        .and_then(|e| e.to_str())
        .map(|ext| matches!(ext.to_ascii_lowercase().as_str(), "cpp" | "cc" | "cxx" | "c" | "ino"))
        .unwrap_or(false)
}

fn is_cpp_entrypoint(path: &Path) -> bool {
    let Ok(content) = std::fs::read_to_string(path) else {
        return false;
    };
    content.contains("void setup(")
        || content.contains("void setup (")
        || content.contains("int main(")
        || content.contains("int main (")
        || content.contains("void app_main(")
        || content.contains("void app_main (")
}

fn collect_cpp_entrypoints(dir: &Path, out: &mut Vec<PathBuf>) {
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_dir() {
            collect_cpp_entrypoints(&p, out);
        } else if is_cpp_source_file(&p) && is_cpp_entrypoint(&p) {
            out.push(p);
        }
    }
}

fn resolve_active_src_env(
    app: &AppHandle,
    project_dir: &Path,
    active_file: Option<&str>,
) -> Vec<(String, String)> {
    let Some(raw) = active_file.map(str::trim).filter(|s| !s.is_empty()) else {
        return Vec::new();
    };
    let active_path = PathBuf::from(raw);
    if !active_path.exists() || !is_cpp_source_file(&active_path) || !is_cpp_entrypoint(&active_path) {
        return Vec::new();
    }

    let src_dir = project_dir.join("src");
    let canon_src = std::fs::canonicalize(&src_dir).unwrap_or_else(|_| src_dir.clone());
    let canon_active = std::fs::canonicalize(&active_path).unwrap_or_else(|_| active_path.clone());

    if canon_active.starts_with(&canon_src) {
        let mut entrypoints = Vec::new();
        collect_cpp_entrypoints(&canon_src, &mut entrypoints);
        let mut excludes = Vec::new();
        for ep in entrypoints {
            let canon_ep = std::fs::canonicalize(&ep).unwrap_or(ep);
            if canon_ep != canon_active {
                if let Ok(rel) = canon_ep.strip_prefix(&canon_src) {
                    let norm = rel.to_string_lossy().replace('\\', "/");
                    excludes.push(format!("-<{norm}>"));
                }
            }
        }
        if excludes.is_empty() {
            return Vec::new();
        }
        let active_rel = canon_active
            .strip_prefix(&canon_src)
            .map(|r| r.to_string_lossy().replace('\\', "/"))
            .unwrap_or_else(|_| {
                active_path
                    .file_name()
                    .map(|n| n.to_string_lossy().to_string())
                    .unwrap_or_default()
            });
        emit_build_line(
            app,
            "system",
            format!(
                "[Fluxon] Active target: {active_rel} (isolated from {} other entrypoint(s))",
                excludes.len()
            ),
        );
        let filter = format!("+<*> {}", excludes.join(" "));
        return vec![("PLATFORMIO_BUILD_SRC_FILTER".to_string(), filter)];
    }

    // Active entrypoint lives outside src/ (e.g. project root or nodes/ subfolder)
    if let (Some(parent), Some(file_name)) = (active_path.parent(), active_path.file_name()) {
        let fname = file_name.to_string_lossy().to_string();
        emit_build_line(
            app,
            "system",
            format!("[Fluxon] Active target: {fname} (outside src/)"),
        );
        return vec![
            (
                "PLATFORMIO_SRC_DIR".to_string(),
                parent.to_string_lossy().to_string(),
            ),
            (
                "PLATFORMIO_BUILD_SRC_FILTER".to_string(),
                format!("+<{fname}>"),
            ),
        ];
    }

    Vec::new()
}

async fn run_pio_streaming(
    app: &AppHandle,
    state: &AppState,
    project_path: &str,
    args: &[&str],
    extra_env: &[(String, String)],
) -> Result<bool, FluxonError> {
    let project_dir = PathBuf::from(project_path);
    if !project_dir.exists() || !project_dir.is_dir() {
        return Err(FluxonError::new(
            "PROJECT_NOT_FOUND",
            "engine::pio",
            format!("Project directory does not exist: {project_path}"),
        ));
    }

    let pio_bin = state.env_binary_path("pio");
    if !pio_bin.exists() {
        return Err(FluxonError::new(
            "ENGINE_NOT_INSTALLED",
            "engine::pio",
            "PlatformIO is not installed yet. Please install the Fluxon engine first.",
        ));
    }

    logger::log_info(
        &state.app_data_dir,
        "engine::pio",
        &format!("Running pio {} in {}", args.join(" "), project_path),
    );
    emit_build_line(app, "system", format!("> pio {}", args.join(" ")));

    let mut cmd = Command::new(&pio_bin);
    cmd.current_dir(&project_dir)
        .args(args)
        .env("PYTHONUNBUFFERED", "1")
        .env("PLATFORMIO_FORCE_COLOR", "1")
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());

    for (k, v) in extra_env {
        cmd.env(k, v);
    }

    crate::os::apply_no_window_tokio(&mut cmd);

    let mut child = cmd.spawn().map_err(|e| {
        FluxonError::io("engine::pio", "Failed to spawn PlatformIO process", e)
    })?;

    let stdout = child.stdout.take();
    let stderr = child.stderr.take();

    let app_out = app.clone();
    let out_task = tokio::spawn(async move {
        if let Some(mut out) = stdout {
            let mut buf = [0u8; 256];
            while let Ok(n) = out.read(&mut buf).await {
                if n == 0 {
                    break;
                }
                let text = String::from_utf8_lossy(&buf[..n]).into_owned();
                emit_build_chunk(&app_out, "stdout", text);
            }
        }
    });

    let app_err = app.clone();
    let err_task = tokio::spawn(async move {
        if let Some(mut err) = stderr {
            let mut buf = [0u8; 256];
            while let Ok(n) = err.read(&mut buf).await {
                if n == 0 {
                    break;
                }
                let text = String::from_utf8_lossy(&buf[..n]).into_owned();
                emit_build_chunk(&app_err, "stderr", text);
            }
        }
    });

    let _ = tokio::join!(out_task, err_task);

    let status = child.wait().await.map_err(|e| {
        FluxonError::io("engine::pio", "Failed waiting for PlatformIO process", e)
    })?;

    let success = status.success();
    let exit_code = status.code();

    let _ = app.emit(
        BUILD_FINISHED_EVENT,
        BuildFinishedEvent { success, exit_code },
    );

    logger::log_info(
        &state.app_data_dir,
        "engine::pio",
        &format!("pio {} finished (success={success}, code={exit_code:?})", args.join(" ")),
    );

    Ok(success)
}

pub async fn compile_project(
    app: &AppHandle,
    state: &AppState,
    project_path: String,
    environment: Option<String>,
    active_file: Option<String>,
) -> Result<bool, FluxonError> {
    let extra_env = resolve_active_src_env(app, Path::new(&project_path), active_file.as_deref());
    if let Some(env) = environment.as_deref().filter(|e| !e.trim().is_empty()) {
        run_pio_streaming(app, state, &project_path, &["run", "-e", env], &extra_env).await
    } else {
        run_pio_streaming(app, state, &project_path, &["run"], &extra_env).await
    }
}

fn is_network_target(port: &str) -> bool {
    let trimmed = port.trim();
    trimmed.parse::<std::net::IpAddr>().is_ok() || trimmed.ends_with(".local")
}

struct PausedSerialHandles {
    primary: Option<(String, u32)>,
    secondary: Option<(String, u32)>,
}

async fn pause_matching_serial(
    app: &AppHandle,
    state: &AppState,
    target_port: Option<&str>,
) -> Result<PausedSerialHandles, FluxonError> {
    let Some(port) = target_port.map(str::trim).filter(|p| !p.is_empty()) else {
        return Ok(PausedSerialHandles {
            primary: None,
            secondary: None,
        });
    };

    if is_network_target(port) {
        return Ok(PausedSerialHandles {
            primary: None,
            secondary: None,
        });
    }

    let mut paused_primary = None;
    let mut paused_secondary = None;

    match serial::close_serial(state)? {
        Some((open_port, baud)) if open_port.eq_ignore_ascii_case(port) => {
            emit_build_line(
                app,
                "system",
                format!("Paused Serial Monitor on {open_port} (250ms COM release)..."),
            );
            paused_primary = Some((open_port, baud));
        }
        Some((other_port, baud)) => {
            let _ = serial::open_serial(app, state, other_port, baud);
        }
        None => {}
    }

    match serial::close_serial_secondary(state)? {
        Some((open_port, baud)) if open_port.eq_ignore_ascii_case(port) => {
            emit_build_line(
                app,
                "system",
                format!("Paused Secondary Serial Monitor on {open_port} (250ms COM release)..."),
            );
            paused_secondary = Some((open_port, baud));
        }
        Some((other_port, baud)) => {
            let _ = serial::open_serial_secondary(app, state, other_port, baud);
        }
        None => {}
    }

    if paused_primary.is_some() || paused_secondary.is_some() {
        tokio::time::sleep(Duration::from_millis(250)).await;
    }

    Ok(PausedSerialHandles {
        primary: paused_primary,
        secondary: paused_secondary,
    })
}

fn resume_paused_serial(
    app: &AppHandle,
    state: &AppState,
    paused: PausedSerialHandles,
) {
    if let Some((reconnect_port, baud_rate)) = paused.primary {
        let _ = app.emit(
            SERIAL_RECONNECT_EVENT,
            SerialReconnectEvent {
                port_name: reconnect_port,
                baud_rate,
            },
        );
    }
    if let Some((reconnect_port, baud_rate)) = paused.secondary {
        let _ = serial::open_serial_secondary(app, state, reconnect_port, baud_rate);
    }
}

pub async fn run_pio_target(
    app: &AppHandle,
    state: &AppState,
    project_path: String,
    target: &str,
    environment: Option<String>,
    port: Option<String>,
) -> Result<bool, FluxonError> {
    let paused_serial = pause_matching_serial(app, state, port.as_deref()).await?;

    let mut args: Vec<String> = vec!["run".to_string()];
    if let Some(env) = environment.as_deref().filter(|e| !e.trim().is_empty()) {
        args.push("-e".to_string());
        args.push(env.to_string());
    }
    args.push("-t".to_string());
    args.push(target.to_string());
    if let Some(ref p) = port {
        if !p.trim().is_empty() {
            args.push("--upload-port".to_string());
            args.push(p.trim().to_string());
        }
    }

    let arg_refs: Vec<&str> = args.iter().map(|s| s.as_str()).collect();
    let result = run_pio_streaming(app, state, &project_path, &arg_refs, &[]).await;

    resume_paused_serial(app, state, paused_serial);

    result
}

pub async fn flash_project(
    app: &AppHandle,
    state: &AppState,
    project_path: String,
    port: String,
    environment: Option<String>,
    ota_password: Option<String>,
    active_file: Option<String>,
) -> Result<bool, FluxonError> {
    if port.trim().is_empty() {
        return Err(FluxonError::new(
            "NO_SERIAL_PORT",
            "engine::pio",
            "No COM port or OTA IP selected for flashing.",
        ));
    }

    let extra_env = resolve_active_src_env(app, Path::new(&project_path), active_file.as_deref());

    // Step 1: Automatic 250ms Serial Handoff if primary or secondary Serial Monitor holds the target port (skip for OTA)
    let paused_serial = pause_matching_serial(app, state, Some(&port)).await?;

    // Step 2: Run PlatformIO upload
    let mut args: Vec<String> = vec!["run".to_string()];
    if let Some(env) = environment.as_deref().filter(|e| !e.trim().is_empty()) {
        args.push("-e".to_string());
        args.push(env.to_string());
    }
    args.push("-t".to_string());
    args.push("upload".to_string());
    args.push("--upload-port".to_string());
    args.push(port.trim().to_string());

    if let Some(pw) = ota_password.as_deref().filter(|p| !p.is_empty()) {
        if is_network_target(&port) {
            args.push(format!("--upload-flags=--auth={pw}"));
        }
    }

    let arg_refs: Vec<&str> = args.iter().map(|s| s.as_str()).collect();
    let result = run_pio_streaming(app, state, &project_path, &arg_refs, &extra_env).await;

    // Step 3: Reconnect any paused Serial Monitor handles
    resume_paused_serial(app, state, paused_serial);

    result
}

pub async fn erase_flash(
    app: &AppHandle,
    state: &AppState,
    project_path: String,
    port: String,
    environment: Option<String>,
) -> Result<bool, FluxonError> {
    if port.trim().is_empty() {
        return Err(FluxonError::new(
            "NO_SERIAL_PORT",
            "engine::pio",
            "No COM port selected for erasing flash.",
        ));
    }

    let paused_serial = pause_matching_serial(app, state, Some(&port)).await?;

    let result = if let Some(env) = environment.as_deref().filter(|e| !e.trim().is_empty()) {
        run_pio_streaming(
            app,
            state,
            &project_path,
            &["run", "-e", env, "-t", "erase", "--upload-port", &port],
            &[],
        )
        .await
    } else {
        run_pio_streaming(
            app,
            state,
            &project_path,
            &["run", "-t", "erase", "--upload-port", &port],
            &[],
        )
        .await
    };

    resume_paused_serial(app, state, paused_serial);

    result
}
