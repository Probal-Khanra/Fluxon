use crate::error::FluxonError;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

const MAX_LOG_LINES: usize = 500;
static LOG_MUTEX: Mutex<()> = Mutex::new(());

pub fn log_file_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("logs").join("fluxon.log")
}

/// Formats the current UTC time as `YYYY-MM-DDTHH:MM:SSZ` without external crates.
fn utc_timestamp() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);

    let days = secs.div_euclid(86_400);
    let rem = secs.rem_euclid(86_400);
    let hour = rem / 3_600;
    let minute = (rem % 3_600) / 60;
    let second = rem % 60;

    // Howard Hinnant's civil-from-days algorithm
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = y + if m <= 2 { 1 } else { 0 };

    format!("{year:04}-{m:02}-{d:02}T{hour:02}:{minute:02}:{second:02}Z")
}

fn trim_log_if_needed(path: &Path) {
    if let Ok(content) = fs::read_to_string(path) {
        let lines: Vec<&str> = content.lines().collect();
        if lines.len() > MAX_LOG_LINES {
            let tail = &lines[lines.len() - MAX_LOG_LINES..];
            let mut trimmed = tail.join("\n");
            trimmed.push('\n');
            let _ = fs::write(path, trimmed);
        }
    }
}

/// Initializes the log directory and rotates `fluxon.log` to at most 500 lines on startup.
pub fn init_logger(app_data_dir: &Path) {
    let _guard = LOG_MUTEX.lock();
    let path = log_file_path(app_data_dir);
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }
    if path.exists() {
        trim_log_if_needed(&path);
    }
}

pub fn log_line(app_data_dir: &Path, level: &str, module: &str, message: &str) {
    let _guard = LOG_MUTEX.lock();
    let path = log_file_path(app_data_dir);
    if let Some(parent) = path.parent() {
        let _ = fs::create_dir_all(parent);
    }

    let sanitized = message.replace(['\r', '\n'], " ");
    let entry = format!("[{}] [{}] [{}] {}\n", utc_timestamp(), level, module, sanitized);

    if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(&path) {
        let _ = file.write_all(entry.as_bytes());
    }

    // Periodically keep file bounded
    if let Ok(meta) = fs::metadata(&path) {
        if meta.len() > 128 * 1024 {
            trim_log_if_needed(&path);
        }
    }
}

pub fn log_info(app_data_dir: &Path, module: &str, message: &str) {
    log_line(app_data_dir, "INFO", module, message);
}

pub fn log_error(app_data_dir: &Path, err: &FluxonError) {
    let msg = match &err.details {
        Some(d) => format!("{}: {} ({})", err.code, err.message, d),
        None => format!("{}: {}", err.code, err.message),
    };
    log_line(app_data_dir, "ERROR", &err.module, &msg);
}

pub fn read_last_lines(app_data_dir: &Path, count: usize) -> Vec<String> {
    let _guard = LOG_MUTEX.lock();
    let path = log_file_path(app_data_dir);
    let Ok(content) = fs::read_to_string(path) else {
        return Vec::new();
    };
    let lines: Vec<String> = content.lines().map(ToString::to_string).collect();
    if lines.len() <= count {
        lines
    } else {
        lines[lines.len() - count..].to_vec()
    }
}
