//! clangd LSP stdio proxy and PlatformIO `compiledb` generator.
//! All Windows subprocesses apply `CREATE_NO_WINDOW`.

use crate::error::FluxonError;
use crate::logger;
use crate::state::{AppState, LspHandle};
use serde::{Deserialize, Serialize};
use std::io::{BufRead, BufReader, Read, Write};
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::{AppHandle, Emitter};

pub const LSP_MESSAGE_EVENT: &str = "lsp-message";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ClangdStatus {
    pub available: bool,
    pub path: Option<String>,
    pub version: Option<String>,
}

fn clangd_binary_name() -> &'static str {
    #[cfg(target_os = "windows")]
    {
        "clangd.exe"
    }
    #[cfg(not(target_os = "windows"))]
    {
        "clangd"
    }
}

fn probe_clangd_version(bin: &Path) -> Option<String> {
    let mut cmd = Command::new(bin);
    cmd.arg("--version")
        .stdout(Stdio::piped())
        .stderr(Stdio::null());

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(crate::state::CREATE_NO_WINDOW);
    }

    let out = cmd.output().ok()?;
    if !out.status.success() {
        return None;
    }
    let text = String::from_utf8_lossy(&out.stdout);
    text.lines().next().map(|l| l.trim().to_string())
}

pub fn check_clangd_status(state: &AppState) -> ClangdStatus {
    let bin_name = clangd_binary_name();
    let local_bin = state
        .app_data_dir
        .join("tools")
        .join("clangd")
        .join("bin")
        .join(bin_name);

    if local_bin.exists() {
        let version = probe_clangd_version(&local_bin);
        return ClangdStatus {
            available: true,
            path: Some(local_bin.to_string_lossy().to_string()),
            version,
        };
    }

    // Check system PATH
    let path_bin = Path::new(bin_name);
    if let Some(version) = probe_clangd_version(path_bin) {
        return ClangdStatus {
            available: true,
            path: Some(bin_name.to_string()),
            version: Some(version),
        };
    }

    ClangdStatus {
        available: false,
        path: None,
        version: None,
    }
}

pub async fn generate_compile_db(
    state: &AppState,
    project_path: &str,
) -> Result<String, FluxonError> {
    let pio_bin = state.env_binary_path("pio");
    if !pio_bin.exists() {
        return Err(FluxonError::new(
            "ENGINE_NOT_INSTALLED",
            "engine::lsp",
            "PlatformIO is not installed yet.",
        ));
    }

    let project_dir = PathBuf::from(project_path);
    let mut cmd = tokio::process::Command::new(&pio_bin);
    cmd.current_dir(&project_dir)
        .args(["run", "-t", "compiledb"]);

    #[cfg(target_os = "windows")]
    cmd.creation_flags(crate::state::CREATE_NO_WINDOW);

    logger::log_info(
        &state.app_data_dir,
        "engine::lsp",
        &format!("Generating compile_commands.json in {project_path}"),
    );

    let output = cmd.output().await.map_err(|e| {
        FluxonError::io("engine::lsp", "Failed to run pio run -t compiledb", e)
    })?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(FluxonError::new(
            "COMPILEDB_FAILED",
            "engine::lsp",
            "Failed to generate compile_commands.json",
        )
        .with_details(stderr));
    }

    let db_path = project_dir.join("compile_commands.json");
    Ok(db_path.to_string_lossy().to_string())
}

pub fn lsp_start(
    app: &AppHandle,
    state: &AppState,
    project_path: &str,
) -> Result<(), FluxonError> {
    let _ = lsp_stop(state);

    let status = check_clangd_status(state);
    let clangd_path = status.path.ok_or_else(|| {
        FluxonError::new(
            "CLANGD_NOT_FOUND",
            "engine::lsp",
            "clangd binary not found in app_data_dir/tools/clangd/bin or system PATH.",
        )
    })?;

    let mut cmd = Command::new(&clangd_path);
    cmd.arg(format!("--compile-commands-dir={project_path}"))
        .arg("--header-insertion=never")
        .arg("--log=error")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null());

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(crate::state::CREATE_NO_WINDOW);
    }

    let mut child = cmd.spawn().map_err(|e| {
        FluxonError::io("engine::lsp", "Failed to spawn clangd process", e)
    })?;

    let stdin = child.stdin.take().ok_or_else(|| {
        FluxonError::new("LSP_STDIO_ERROR", "engine::lsp", "Failed to capture clangd stdin")
    })?;
    let stdout = child.stdout.take().ok_or_else(|| {
        FluxonError::new("LSP_STDIO_ERROR", "engine::lsp", "Failed to capture clangd stdout")
    })?;

    let stop_signal = Arc::new(AtomicBool::new(false));
    let thread_stop = Arc::clone(&stop_signal);
    let app_handle = app.clone();

    {
        let mut guard = state
            .lsp
            .lock()
            .map_err(|e| FluxonError::lock("engine::lsp", e))?;
        *guard = Some(LspHandle {
            child,
            stdin,
            stop_signal,
        });
    }

    // Background thread reading Content-Length framed JSON-RPC messages
    std::thread::spawn(move || {
        let mut reader = BufReader::new(stdout);
        while !thread_stop.load(Ordering::Relaxed) {
            let mut content_length: usize = 0;
            let mut header_line = String::new();

            loop {
                header_line.clear();
                match reader.read_line(&mut header_line) {
                    Ok(0) => return, // EOF
                    Ok(_) => {
                        let trimmed = header_line.trim();
                        if trimmed.is_empty() {
                            break;
                        }
                        if let Some((k, v)) = trimmed.split_once(':') {
                            if k.trim().eq_ignore_ascii_case("Content-Length") {
                                if let Ok(len) = v.trim().parse::<usize>() {
                                    content_length = len;
                                }
                            }
                        }
                    }
                    Err(_) => return,
                }
            }

            if content_length == 0 {
                continue;
            }

            let mut buf = vec![0u8; content_length];
            if reader.read_exact(&mut buf).is_err() {
                return;
            }
            if let Ok(payload) = String::from_utf8(buf) {
                let _ = app_handle.emit(LSP_MESSAGE_EVENT, payload);
            }
        }
    });

    logger::log_info(
        &state.app_data_dir,
        "engine::lsp",
        &format!("Started clangd LSP for {project_path}"),
    );
    Ok(())
}

pub fn lsp_send(state: &AppState, json_rpc_payload: &str) -> Result<(), FluxonError> {
    let mut guard = state
        .lsp
        .lock()
        .map_err(|e| FluxonError::lock("engine::lsp", e))?;

    let handle = guard.as_mut().ok_or_else(|| {
        FluxonError::new(
            "LSP_NOT_RUNNING",
            "engine::lsp",
            "clangd LSP is not running",
        )
    })?;

    let framed = format!(
        "Content-Length: {}\r\n\r\n{}",
        json_rpc_payload.len(),
        json_rpc_payload
    );

    handle
        .stdin
        .write_all(framed.as_bytes())
        .and_then(|_| handle.stdin.flush())
        .map_err(|e| FluxonError::io("engine::lsp", "Failed to write to clangd stdin", e))
}

pub fn lsp_stop(state: &AppState) -> Result<(), FluxonError> {
    let handle_opt = {
        let mut guard = state
            .lsp
            .lock()
            .map_err(|e| FluxonError::lock("engine::lsp", e))?;
        guard.take()
    };

    if let Some(mut handle) = handle_opt {
        handle.stop_signal.store(true, Ordering::Relaxed);
        let _ = handle.child.kill();
        let _ = handle.child.wait();
        logger::log_info(&state.app_data_dir, "engine::lsp", "Stopped clangd LSP");
    }

    Ok(())
}
