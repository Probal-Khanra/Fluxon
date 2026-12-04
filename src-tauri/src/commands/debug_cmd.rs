use crate::error::FluxonError;
use crate::logger;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};
use tauri::State;
use tokio::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DecodedFrame {
    pub address: String,
    pub function: String,
    pub file: String,
    pub line: Option<u32>,
    pub in_project: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemorySymbol {
    pub name: String,
    pub size_bytes: u64,
    pub section: String,
    pub region: String, // "Flash" | "RAM"
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryAnalysis {
    pub env_name: String,
    pub ram_used: u64,
    pub ram_max: u64,
    pub ram_percent: f64,
    pub flash_used: u64,
    pub flash_max: u64,
    pub flash_percent: f64,
    pub symbols: Vec<MemorySymbol>,
}

fn find_firmware_elf(project_path: &Path) -> Result<(PathBuf, String), FluxonError> {
    let build_dir = project_path.join(".pio").join("build");
    if !build_dir.exists() {
        return Err(FluxonError::new(
            "ELF_NOT_FOUND",
            "commands::debug_cmd",
            "No .pio/build directory found. Compile the project first.",
        ));
    }

    if let Ok(entries) = std::fs::read_dir(&build_dir) {
        for entry in entries.flatten() {
            let p = entry.path();
            if p.is_dir() {
                let elf = p.join("firmware.elf");
                if elf.exists() {
                    let env_name = p
                        .file_name()
                        .and_then(|s| s.to_str())
                        .unwrap_or("default")
                        .to_string();
                    return Ok((elf, env_name));
                }
            }
        }
    }

    Err(FluxonError::new(
        "ELF_NOT_FOUND",
        "commands::debug_cmd",
        "firmware.elf not found in .pio/build/. Compile the project first.",
    ))
}

fn home_dir() -> Option<PathBuf> {
    #[cfg(target_os = "windows")]
    {
        std::env::var_os("USERPROFILE").map(PathBuf::from)
    }
    #[cfg(not(target_os = "windows"))]
    {
        std::env::var_os("HOME").map(PathBuf::from)
    }
}

fn find_pio_toolchain_binary(candidates: &[&str]) -> Option<PathBuf> {
    let home = home_dir()?;
    let packages_dir = home.join(".platformio").join("packages");
    if !packages_dir.exists() {
        return None;
    }

    let entries = std::fs::read_dir(&packages_dir).ok()?;
    for entry in entries.flatten() {
        let pkg = entry.path();
        if !pkg.is_dir() {
            continue;
        }
        let bin_dir = pkg.join("bin");
        if !bin_dir.exists() {
            continue;
        }
        for name in candidates {
            let candidate = bin_dir.join(name);
            if candidate.exists() {
                return Some(candidate);
            }
        }
    }
    None
}

fn extract_esp32_addresses(text: &str) -> Vec<String> {
    let mut addrs = Vec::new();
    for token in text.split_whitespace() {
        let addr_part = token.split(':').next().unwrap_or("");
        let clean = addr_part.trim_matches(|c: char| !c.is_ascii_alphanumeric());
        if clean.starts_with("0x4") && clean.len() >= 8 {
            if u64::from_str_radix(clean.trim_start_matches("0x"), 16).is_ok() {
                addrs.push(clean.to_string());
            }
        }
    }
    addrs
}

fn parse_addr2line_output(raw: &str, project_path: &Path) -> Vec<DecodedFrame> {
    let proj_norm = project_path
        .to_string_lossy()
        .replace('\\', "/")
        .to_lowercase();
    let mut frames = Vec::new();

    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() {
            continue;
        }

        // Example: "0x400d1234: loop() at C:\proj\src\main.cpp:42"
        let (address, rest) = match trimmed.split_once(':') {
            Some((a, r)) if a.trim().starts_with("0x") => (a.trim().to_string(), r.trim()),
            _ => continue,
        };

        let (function, loc) = match rest.rsplit_once(" at ") {
            Some((f, l)) => (f.trim().to_string(), l.trim()),
            None => (rest.to_string(), "??:0"),
        };

        // Strip trailing " (discriminator N)"
        let loc_clean = loc.split(" (discriminator").next().unwrap_or(loc).trim();

        let (file, line_num) = match loc_clean.rsplit_once(':') {
            Some((f, l)) => (f.trim().to_string(), l.trim().parse::<u32>().ok()),
            None => (loc_clean.to_string(), None),
        };

        let file_norm = file.replace('\\', "/").to_lowercase();
        let in_project = !file.starts_with("??") && file_norm.starts_with(&proj_norm);

        frames.push(DecodedFrame {
            address,
            function,
            file,
            line: line_num,
            in_project,
        });
    }

    frames
}

#[tauri::command]
pub async fn decode_esp32_backtrace(
    project_path: String,
    backtrace_text: String,
    state: State<'_, AppState>,
) -> Result<Vec<DecodedFrame>, FluxonError> {
    let addrs = extract_esp32_addresses(&backtrace_text);
    if addrs.is_empty() {
        return Err(FluxonError::new(
            "NO_ADDRESSES_FOUND",
            "commands::debug_cmd",
            "No ESP32 instruction addresses (0x40.../0x42...) found in pasted text.",
        ));
    }

    let project_dir = PathBuf::from(&project_path);
    let mock_hw = state.mock_hardware.lock().map(|g| *g).unwrap_or(false);

    if mock_hw && find_firmware_elf(&project_dir).is_err() {
        let sep = if cfg!(target_os = "windows") { "\\" } else { "/" };
        let main_cpp = format!("{project_path}{sep}src{sep}main.cpp");
        return Ok(vec![
            DecodedFrame {
                address: addrs[0].clone(),
                function: "sensorTask(void*)".to_string(),
                file: main_cpp.clone(),
                line: Some(12),
                in_project: true,
            },
            DecodedFrame {
                address: addrs.get(1).cloned().unwrap_or_else(|| "0x400d12a8".to_string()),
                function: "loop()".to_string(),
                file: main_cpp,
                line: Some(8),
                in_project: true,
            },
        ]);
    }

    let (elf_path, _) = find_firmware_elf(&project_dir)?;

    let addr2line_candidates = if cfg!(target_os = "windows") {
        &[
            "xtensa-esp32-elf-addr2line.exe",
            "xtensa-esp32s3-elf-addr2line.exe",
            "xtensa-esp-elf-addr2line.exe",
            "riscv32-esp-elf-addr2line.exe",
        ][..]
    } else {
        &[
            "xtensa-esp32-elf-addr2line",
            "xtensa-esp32s3-elf-addr2line",
            "xtensa-esp-elf-addr2line",
            "riscv32-esp-elf-addr2line",
        ][..]
    };

    let addr2line_bin = find_pio_toolchain_binary(addr2line_candidates).ok_or_else(|| {
        FluxonError::new(
            "ADDR2LINE_NOT_FOUND",
            "commands::debug_cmd",
            "Could not locate ESP32 addr2line binary inside ~/.platformio/packages/.",
        )
    })?;

    let mut cmd = Command::new(&addr2line_bin);
    cmd.arg("-pfiaC").arg("-e").arg(&elf_path).args(&addrs);

    #[cfg(target_os = "windows")]
    cmd.creation_flags(crate::state::CREATE_NO_WINDOW);

    logger::log_info(
        &state.app_data_dir,
        "commands::debug_cmd",
        &format!("Decoding {} backtrace address(es) via {}", addrs.len(), addr2line_bin.display()),
    );

    let output = cmd.output().await.map_err(|e| {
        FluxonError::io("commands::debug_cmd", "Failed to execute addr2line", e)
    })?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        return Err(FluxonError::new(
            "ADDR2LINE_FAILED",
            "commands::debug_cmd",
            "addr2line failed to decode firmware.elf",
        )
        .with_details(stderr));
    }

    let stdout = String::from_utf8_lossy(&output.stdout);
    Ok(parse_addr2line_output(&stdout, &project_dir))
}

fn parse_pio_size_line(line: &str) -> Option<(f64, u64, u64)> {
    // Example: "RAM:   [=         ]  12.4% (used 40560 bytes from 327680 bytes)"
    let pct_pos = line.find('%')?;
    let pct_str = line[..pct_pos].split_whitespace().last()?;
    let pct = pct_str.parse::<f64>().ok()?;

    let used_idx = line.find("used ")?;
    let after_used = &line[used_idx + 5..];
    let used = after_used.split_whitespace().next()?.parse::<u64>().ok()?;

    let from_idx = after_used.find("from ")?;
    let after_from = &after_used[from_idx + 5..];
    let max = after_from.split_whitespace().next()?.parse::<u64>().ok()?;

    Some((pct, used, max))
}

fn parse_nm_symbols(raw: &str) -> Vec<MemorySymbol> {
    let mut symbols = Vec::new();

    for line in raw.lines() {
        // nm -S --size-sort -r -C format: "<addr> <hex_size> <type> <symbol_name>"
        let parts: Vec<&str> = line.splitn(4, char::is_whitespace).filter(|s| !s.is_empty()).collect();
        if parts.len() < 4 {
            continue;
        }
        let size_bytes = match u64::from_str_radix(parts[1], 16) {
            Ok(s) if s > 0 => s,
            _ => continue,
        };
        let sym_type = parts[2].chars().next().unwrap_or('?');
        let name = parts[3].trim().to_string();

        let (section, region) = match sym_type {
            'T' | 't' => (".text", "Flash"),
            'R' | 'r' => (".rodata", "Flash"),
            'D' | 'd' => (".data", "RAM"),
            'B' | 'b' => (".bss", "RAM"),
            _ => (".other", "Flash"),
        };

        symbols.push(MemorySymbol {
            name,
            size_bytes,
            section: section.to_string(),
            region: region.to_string(),
        });

        if symbols.len() >= 25 {
            break;
        }
    }

    symbols
}

#[tauri::command]
pub async fn analyze_firmware_memory(
    project_path: String,
    state: State<'_, AppState>,
) -> Result<MemoryAnalysis, FluxonError> {
    let project_dir = PathBuf::from(&project_path);
    let pio_bin = state.env_binary_path("pio");
    if !pio_bin.exists() {
        return Err(FluxonError::new(
            "ENGINE_NOT_INSTALLED",
            "commands::debug_cmd",
            "PlatformIO is not installed yet.",
        ));
    }

    let mut cmd = Command::new(&pio_bin);
    cmd.current_dir(&project_dir).args(["run", "-t", "size"]);

    #[cfg(target_os = "windows")]
    cmd.creation_flags(crate::state::CREATE_NO_WINDOW);

    let output = cmd.output().await.map_err(|e| {
        FluxonError::io("commands::debug_cmd", "Failed to run pio run -t size", e)
    })?;

    let stdout = String::from_utf8_lossy(&output.stdout);
    let stderr = String::from_utf8_lossy(&output.stderr);

    if !output.status.success() {
        return Err(FluxonError::new(
            "PIO_SIZE_FAILED",
            "commands::debug_cmd",
            "Failed to analyze firmware memory size",
        )
        .with_details(stderr.trim().to_string()));
    }

    let mut ram_used = 0u64;
    let mut ram_max = 0u64;
    let mut ram_percent = 0.0f64;
    let mut flash_used = 0u64;
    let mut flash_max = 0u64;
    let mut flash_percent = 0.0f64;

    for line in stdout.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("RAM:") {
            if let Some((p, u, m)) = parse_pio_size_line(trimmed) {
                ram_percent = p;
                ram_used = u;
                ram_max = m;
            }
        } else if trimmed.starts_with("Flash:") {
            if let Some((p, u, m)) = parse_pio_size_line(trimmed) {
                flash_percent = p;
                flash_used = u;
                flash_max = m;
            }
        }
    }

    let (elf_path, env_name) = find_firmware_elf(&project_dir)
        .unwrap_or_else(|_| (PathBuf::new(), "default".to_string()));

    let mut symbols = Vec::new();
    if elf_path.exists() {
        let nm_candidates = if cfg!(target_os = "windows") {
            &[
                "xtensa-esp32-elf-nm.exe",
                "xtensa-esp32s3-elf-nm.exe",
                "xtensa-esp-elf-nm.exe",
                "riscv32-esp-elf-nm.exe",
                "arm-none-eabi-nm.exe",
                "avr-nm.exe",
            ][..]
        } else {
            &[
                "xtensa-esp32-elf-nm",
                "xtensa-esp32s3-elf-nm",
                "xtensa-esp-elf-nm",
                "riscv32-esp-elf-nm",
                "arm-none-eabi-nm",
                "avr-nm",
            ][..]
        };

        if let Some(nm_bin) = find_pio_toolchain_binary(nm_candidates) {
            let mut nm_cmd = Command::new(&nm_bin);
            nm_cmd
                .args(["-S", "--size-sort", "-r", "-C"])
                .arg(&elf_path);
            #[cfg(target_os = "windows")]
            nm_cmd.creation_flags(crate::state::CREATE_NO_WINDOW);

            if let Ok(nm_out) = nm_cmd.output().await {
                if nm_out.status.success() {
                    let nm_stdout = String::from_utf8_lossy(&nm_out.stdout);
                    symbols = parse_nm_symbols(&nm_stdout);
                }
            }
        }
    }

    Ok(MemoryAnalysis {
        env_name,
        ram_used,
        ram_max,
        ram_percent,
        flash_used,
        flash_max,
        flash_percent,
        symbols,
    })
}
