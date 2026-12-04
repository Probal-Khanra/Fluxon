use crate::engine::bootstrap;
use crate::error::FluxonError;
use crate::logger;
use crate::state::{AppState, EngineStatus};
use serde::{Deserialize, Serialize};
use serialport::SerialPortType;
use tauri::{AppHandle, State};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SerialPortInfo {
    pub port_name: String,
    pub description: String,
    pub vid: Option<u16>,
    pub pid: Option<u16>,
    pub manufacturer: Option<String>,
    pub serial_number: Option<String>,
}

#[tauri::command]
pub async fn check_engine_status(state: State<'_, AppState>) -> Result<EngineStatus, FluxonError> {
    let status = bootstrap::check_engine_status(&state);
    logger::log_info(
        &state.app_data_dir,
        "commands::engine_cmd",
        &format!("check_engine_status -> {:?} ({})", status.stage, status.message),
    );
    Ok(status)
}

#[tauri::command]
pub async fn start_bootstrap(
    app: AppHandle,
    state: State<'_, AppState>,
) -> Result<EngineStatus, FluxonError> {
    logger::log_info(
        &state.app_data_dir,
        "commands::engine_cmd",
        "start_bootstrap invoked",
    );
    bootstrap::run_bootstrap(app).await
}

fn enumerate_ports() -> Result<Vec<SerialPortInfo>, FluxonError> {
    let ports = serialport::available_ports().map_err(|e| {
        FluxonError::new(
            "SERIAL_ENUM_FAILED",
            "commands::engine_cmd",
            "Failed to enumerate serial ports",
        )
        .with_details(e.to_string())
    })?;

    let mut result = Vec::with_capacity(ports.len());
    for port in ports {
        #[cfg(target_os = "linux")]
        if port.port_name.starts_with("/dev/ttyS")
            && !matches!(port.port_type, SerialPortType::UsbPort(_))
        {
            continue;
        }

        let (description, vid, pid, manufacturer, serial_number) = match port.port_type {
            SerialPortType::UsbPort(usb) => {
                let desc = usb
                    .product
                    .clone()
                    .filter(|s| !s.trim().is_empty())
                    .or_else(|| usb.manufacturer.clone())
                    .unwrap_or_else(|| "USB Serial Device".to_string());
                (
                    desc,
                    Some(usb.vid),
                    Some(usb.pid),
                    usb.manufacturer,
                    usb.serial_number,
                )
            }
            SerialPortType::BluetoothPort => (
                "Bluetooth Serial Port".to_string(),
                None,
                None,
                None,
                None,
            ),
            SerialPortType::PciPort => ("PCI Serial Port".to_string(), None, None, None, None),
            SerialPortType::Unknown => ("Serial Port".to_string(), None, None, None, None),
        };

        result.push(SerialPortInfo {
            port_name: port.port_name,
            description,
            vid,
            pid,
            manufacturer,
            serial_number,
        });
    }

    result.sort_by(|a, b| a.port_name.cmp(&b.port_name));
    Ok(result)
}

#[tauri::command]
pub async fn list_serial_ports(state: State<'_, AppState>) -> Result<Vec<SerialPortInfo>, FluxonError> {
    match enumerate_ports() {
        Ok(ports) => Ok(ports),
        Err(err) => {
            logger::log_error(&state.app_data_dir, &err);
            Err(err)
        }
    }
}

#[tauri::command]
pub async fn get_diagnostic_report(state: State<'_, AppState>) -> Result<String, FluxonError> {
    let status = bootstrap::check_engine_status(&state);
    let mock_hw = state
        .mock_hardware
        .lock()
        .map(|g| *g)
        .unwrap_or(false);
    let active_proj = state
        .active_project
        .lock()
        .ok()
        .and_then(|g| g.clone())
        .unwrap_or_else(|| "None".to_string());

    let ports_section = match enumerate_ports() {
        Ok(ports) if ports.is_empty() => "- No serial ports detected".to_string(),
        Ok(ports) => ports
            .iter()
            .map(|p| {
                let vid_pid = match (p.vid, p.pid) {
                    (Some(v), Some(pid)) => format!(" ({v:04X}:{pid:04X})"),
                    _ => String::new(),
                };
                format!("- `{}` — {}{}", p.port_name, p.description, vid_pid)
            })
            .collect::<Vec<_>>()
            .join("\n"),
        Err(e) => format!("- Error enumerating ports: {}", e.message),
    };

    let logs = logger::read_last_lines(&state.app_data_dir, 40);
    let logs_block = if logs.is_empty() {
        "(no log entries)".to_string()
    } else {
        logs.join("\n")
    };

    let report = format!(
        "# Fluxon Diagnostic Report\n\n\
        ## Environment\n\
        - **Fluxon Version:** {}\n\
        - **OS / Arch:** {} / {}\n\
        - **App Data Dir:** `{}`\n\
        - **Active Project:** `{}`\n\
        - **Mock Hardware Mode:** `{}`\n\n\
        ## Engine Status\n\
        - **Stage:** `{:?}`\n\
        - **Message:** {}\n\
        - **Python Ready:** `{}`\n\
        - **PlatformIO (`pio`) Ready:** `{}`\n\
        - **mpremote Ready:** `{}`\n\
        - **esptool Ready:** `{}`\n\
        - **Env Path:** `{}`\n\n\
        ## Detected Serial Ports\n\
        {}\n\n\
        ## Recent Logs (last 40 lines)\n\
        ```log\n{}\n```\n",
        env!("CARGO_PKG_VERSION"),
        std::env::consts::OS,
        std::env::consts::ARCH,
        state.app_data_dir.display(),
        active_proj,
        mock_hw,
        status.stage,
        status.message,
        status.python_ready,
        status.pio_ready,
        status.mpremote_ready,
        status.esptool_ready,
        status.env_path.as_deref().unwrap_or("none"),
        ports_section,
        logs_block
    );

    Ok(report)
}
