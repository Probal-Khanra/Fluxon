use crate::error::FluxonError;
use crate::logger;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tauri::State;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PioConfig {
    pub env_name: String,
    pub platform: String,
    pub board: String,
    pub framework: String,
    pub upload_speed: Option<String>,
    pub monitor_speed: Option<String>,
    pub cpu_freq: Option<String>,
    pub lib_ldf_mode: Option<String>,
    pub build_flags: Vec<String>,
    pub lib_deps: Vec<String>,
}

impl Default for PioConfig {
    fn default() -> Self {
        Self {
            env_name: "esp32dev".to_string(),
            platform: "espressif32".to_string(),
            board: "esp32dev".to_string(),
            framework: "arduino".to_string(),
            upload_speed: None,
            monitor_speed: Some("115200".to_string()),
            cpu_freq: None,
            lib_ldf_mode: None,
            build_flags: Vec::new(),
            lib_deps: Vec::new(),
        }
    }
}

fn parse_ini_list(first_val: &str, extra_lines: &[String]) -> Vec<String> {
    let mut items = Vec::new();
    let push_tokens = |raw: &str, out: &mut Vec<String>| {
        let trimmed = raw.trim();
        if trimmed.is_empty() {
            return;
        }
        if trimmed.contains(',') && !trimmed.contains("http") {
            for part in trimmed.split(',') {
                let p = part.trim();
                if !p.is_empty() {
                    out.push(p.to_string());
                }
            }
        } else {
            out.push(trimmed.to_string());
        }
    };
    push_tokens(first_val, &mut items);
    for line in extra_lines {
        push_tokens(line, &mut items);
    }
    items
}

pub fn parse_pio_ini(content: &str) -> PioConfig {
    let mut config = PioConfig::default();
    let mut in_target_env = false;
    let mut found_env = false;
    let mut current_multi_key: Option<String> = None;
    let mut multi_lines: Vec<String> = Vec::new();

    let flush_multi = |key: &mut Option<String>, buf: &mut Vec<String>, cfg: &mut PioConfig| {
        if let Some(k) = key.take() {
            let first = buf.first().cloned().unwrap_or_default();
            let rest = if buf.len() > 1 { &buf[1..] } else { &[] };
            let parsed = parse_ini_list(&first, rest);
            if k == "build_flags" {
                cfg.build_flags = parsed;
            } else if k == "lib_deps" {
                cfg.lib_deps = parsed;
            }
            buf.clear();
        }
    };

    for raw_line in content.lines() {
        let trimmed = raw_line.trim();

        if trimmed.starts_with('[') && trimmed.ends_with(']') {
            flush_multi(&mut current_multi_key, &mut multi_lines, &mut config);
            let section = &trimmed[1..trimmed.len() - 1].trim();
            if let Some(env_name) = section.strip_prefix("env:") {
                if !found_env {
                    found_env = true;
                    in_target_env = true;
                    config.env_name = env_name.trim().to_string();
                } else {
                    in_target_env = false;
                }
            } else {
                in_target_env = false;
            }
            continue;
        }

        if !in_target_env || trimmed.is_empty() || trimmed.starts_with(';') || trimmed.starts_with('#') {
            continue;
        }

        // Indented continuation line for build_flags / lib_deps
        if (raw_line.starts_with(' ') || raw_line.starts_with('\t')) && current_multi_key.is_some() {
            multi_lines.push(trimmed.to_string());
            continue;
        }

        flush_multi(&mut current_multi_key, &mut multi_lines, &mut config);

        if let Some((k, v)) = trimmed.split_once('=') {
            let key = k.trim().to_ascii_lowercase();
            let val = v.trim().to_string();
            match key.as_str() {
                "platform" => config.platform = val,
                "board" => config.board = val,
                "framework" => config.framework = val,
                "upload_speed" => config.upload_speed = if val.is_empty() { None } else { Some(val) },
                "monitor_speed" => config.monitor_speed = if val.is_empty() { None } else { Some(val) },
                "board_build.f_cpu" => config.cpu_freq = if val.is_empty() { None } else { Some(val) },
                "lib_ldf_mode" => config.lib_ldf_mode = if val.is_empty() { None } else { Some(val) },
                "build_flags" | "lib_deps" => {
                    current_multi_key = Some(key);
                    multi_lines.push(val);
                }
                _ => {}
            }
        }
    }

    flush_multi(&mut current_multi_key, &mut multi_lines, &mut config);
    config
}

fn format_key_value(key: &str, val: &str) -> String {
    format!("{key} = {val}")
}

fn format_multi_line(key: &str, items: &[String]) -> Vec<String> {
    if items.is_empty() {
        return Vec::new();
    }
    let mut lines = vec![format!("{key} =")];
    for item in items {
        lines.push(format!("    {item}"));
    }
    lines
}

/// Updates the first `[env:...]` section in `platformio.ini` without destroying comments or extra sections.
pub fn update_pio_ini(content: &str, cfg: &PioConfig) -> String {
    let managed_keys = [
        "platform",
        "board",
        "framework",
        "upload_speed",
        "monitor_speed",
        "board_build.f_cpu",
        "lib_ldf_mode",
        "build_flags",
        "lib_deps",
    ];

    let mut out_lines: Vec<String> = Vec::new();
    let mut in_target_env = false;
    let mut found_env = false;
    let mut skipping_continuation = false;
    let mut injected = false;

    let emit_managed = |out: &mut Vec<String>| {
        if !cfg.platform.trim().is_empty() {
            out.push(format_key_value("platform", cfg.platform.trim()));
        }
        if !cfg.board.trim().is_empty() {
            out.push(format_key_value("board", cfg.board.trim()));
        }
        if !cfg.framework.trim().is_empty() {
            out.push(format_key_value("framework", cfg.framework.trim()));
        }
        if let Some(us) = cfg.upload_speed.as_deref().filter(|s| !s.trim().is_empty()) {
            out.push(format_key_value("upload_speed", us.trim()));
        }
        if let Some(ms) = cfg.monitor_speed.as_deref().filter(|s| !s.trim().is_empty()) {
            out.push(format_key_value("monitor_speed", ms.trim()));
        }
        if let Some(cpu) = cfg.cpu_freq.as_deref().filter(|s| !s.trim().is_empty()) {
            out.push(format_key_value("board_build.f_cpu", cpu.trim()));
        }
        if let Some(ldf) = cfg.lib_ldf_mode.as_deref().filter(|s| !s.trim().is_empty()) {
            out.push(format_key_value("lib_ldf_mode", ldf.trim()));
        }
        out.extend(format_multi_line("build_flags", &cfg.build_flags));
        out.extend(format_multi_line("lib_deps", &cfg.lib_deps));
    };

    for raw_line in content.lines() {
        let trimmed = raw_line.trim();

        if trimmed.starts_with('[') && trimmed.ends_with(']') {
            if in_target_env && !injected {
                emit_managed(&mut out_lines);
                injected = true;
            }
            skipping_continuation = false;
            let section = &trimmed[1..trimmed.len() - 1].trim();
            if section.starts_with("env:") && !found_env {
                found_env = true;
                in_target_env = true;
                let header_name = if cfg.env_name.trim().is_empty() {
                    section.to_string()
                } else {
                    format!("env:{}", cfg.env_name.trim())
                };
                out_lines.push(format!("[{header_name}]"));
            } else {
                in_target_env = false;
                out_lines.push(raw_line.to_string());
            }
            continue;
        }

        if in_target_env {
            if skipping_continuation && (raw_line.starts_with(' ') || raw_line.starts_with('\t')) {
                continue;
            }
            skipping_continuation = false;

            if !trimmed.is_empty() && !trimmed.starts_with(';') && !trimmed.starts_with('#') {
                if let Some((k, _)) = trimmed.split_once('=') {
                    let key = k.trim().to_ascii_lowercase();
                    if managed_keys.contains(&key.as_str()) {
                        skipping_continuation = true;
                        continue;
                    }
                }
            }
        }

        out_lines.push(raw_line.to_string());
    }

    if in_target_env && !injected {
        emit_managed(&mut out_lines);
    }

    if !found_env {
        if !out_lines.is_empty() {
            out_lines.push(String::new());
        }
        let env_label = if cfg.env_name.trim().is_empty() {
            "esp32dev"
        } else {
            cfg.env_name.trim()
        };
        out_lines.push(format!("[env:{env_label}]"));
        emit_managed(&mut out_lines);
    }

    let mut result = out_lines.join("\n");
    result.push('\n');
    result
}

fn dir_size_bytes(path: &Path) -> u64 {
    let mut total = 0u64;
    if let Ok(entries) = std::fs::read_dir(path) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                total += dir_size_bytes(&p);
            } else if let Ok(meta) = entry.metadata() {
                total += meta.len();
            }
        }
    }
    total
}

#[tauri::command]
pub async fn read_pio_config(project_path: String) -> Result<PioConfig, FluxonError> {
    let ini_path = PathBuf::from(&project_path).join("platformio.ini");
    if !ini_path.exists() {
        return Err(FluxonError::new(
            "PIO_INI_NOT_FOUND",
            "commands::config_cmd",
            "platformio.ini not found in project root",
        ));
    }
    let content = std::fs::read_to_string(&ini_path).map_err(|e| {
        FluxonError::io("commands::config_cmd", "Failed to read platformio.ini", e)
    })?;
    Ok(parse_pio_ini(&content))
}

#[tauri::command]
pub async fn write_pio_config(
    project_path: String,
    config: PioConfig,
    state: State<'_, AppState>,
) -> Result<(), FluxonError> {
    let ini_path = PathBuf::from(&project_path).join("platformio.ini");
    let existing = if ini_path.exists() {
        std::fs::read_to_string(&ini_path).map_err(|e| {
            FluxonError::io("commands::config_cmd", "Failed to read platformio.ini", e)
        })?
    } else {
        String::new()
    };

    let updated = update_pio_ini(&existing, &config);
    std::fs::write(&ini_path, updated).map_err(|e| {
        FluxonError::io("commands::config_cmd", "Failed to write platformio.ini", e)
    })?;

    logger::log_info(
        &state.app_data_dir,
        "commands::config_cmd",
        &format!("Updated platformio.ini in {project_path}"),
    );
    Ok(())
}

#[tauri::command]
pub async fn clean_build_cache(
    project_path: String,
    state: State<'_, AppState>,
) -> Result<f64, FluxonError> {
    let build_dir = PathBuf::from(&project_path).join(".pio").join("build");
    if !build_dir.exists() {
        return Ok(0.0);
    }

    let bytes = dir_size_bytes(&build_dir);
    std::fs::remove_dir_all(&build_dir).map_err(|e| {
        FluxonError::io("commands::config_cmd", "Failed to remove .pio/build", e)
    })?;

    let reclaimed_mb = ((bytes as f64) / (1024.0 * 1024.0) * 100.0).round() / 100.0;
    logger::log_info(
        &state.app_data_dir,
        "commands::config_cmd",
        &format!("Cleaned .pio/build in {project_path} ({reclaimed_mb} MB reclaimed)"),
    );
    Ok(reclaimed_mb)
}

#[tauri::command]
pub async fn list_pio_envs(project_path: String) -> Result<Vec<String>, FluxonError> {
    let ini_path = PathBuf::from(&project_path).join("platformio.ini");
    if !ini_path.exists() {
        return Ok(Vec::new());
    }
    let content = std::fs::read_to_string(&ini_path).map_err(|e| {
        FluxonError::io("commands::config_cmd", "Failed to read platformio.ini", e)
    })?;
    let mut envs = Vec::new();
    for line in content.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("[env:") && trimmed.ends_with(']') {
            let name = trimmed[5..trimmed.len() - 1].trim();
            if !name.is_empty() {
                envs.push(name.to_string());
            }
        }
    }
    Ok(envs)
}
