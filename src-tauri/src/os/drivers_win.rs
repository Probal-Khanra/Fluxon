use crate::error::FluxonError;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use serialport::SerialPortType;
use std::time::Duration;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DoctorCheckItem {
    pub id: String,
    pub title: String,
    pub status: String, // "pass" | "warn" | "fail"
    pub summary: String,
    pub action_label: Option<String>,
    pub action_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DoctorPortInfo {
    pub port_name: String,
    pub chip_family: String,
    pub description: String,
    pub vid_pid: Option<String>,
    pub locked_by_other: bool,
    pub held_by_fluxon: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ConnectionDoctorReport {
    pub checks: Vec<DoctorCheckItem>,
    pub ports: Vec<DoctorPortInfo>,
}

fn identify_chip(vid: u16, pid: u16) -> &'static str {
    match (vid, pid) {
        (0x10C4, _) => "Silicon Labs CP210x",
        (0x1A86, _) => "WCH CH340 / CH9102",
        (0x0403, _) => "FTDI USB-UART",
        (0x303A, _) => "Espressif Native USB-JTAG",
        (0x0483, _) => "STMicroelectronics ST-Link",
        (0x2E8A, _) => "Raspberry Pi RP2040",
        (0x2341, _) | (0x2A03, _) => "Arduino USB Serial",
        _ => "Generic USB Serial",
    }
}

#[cfg(target_os = "windows")]
fn check_windows_errored_drivers() -> Vec<(String, String)> {
    use std::os::windows::process::CommandExt;
    use std::process::Command;

    let mut cmd = Command::new("powershell");
    cmd.args([
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "Get-PnpDevice -Class Ports,USB -ErrorAction SilentlyContinue | Where-Object { $_.Status -ne 'OK' } | Select-Object -Property FriendlyName,InstanceId | ConvertTo-Json -Compress",
    ]);
    cmd.creation_flags(crate::state::CREATE_NO_WINDOW);

    let Ok(output) = cmd.output() else {
        return Vec::new();
    };
    if !output.status.success() {
        return Vec::new();
    }

    let raw = String::from_utf8_lossy(&output.stdout).trim().to_string();
    if raw.is_empty() {
        return Vec::new();
    }

    let mut errored = Vec::new();
    if let Ok(val) = serde_json::from_str::<serde_json::Value>(&raw) {
        let items = if let Some(arr) = val.as_array() {
            arr.clone()
        } else {
            vec![val]
        };
        for item in items {
            let name = item
                .get("FriendlyName")
                .and_then(|v| v.as_str())
                .unwrap_or("Unknown USB/COM Device")
                .to_string();
            let id = item
                .get("InstanceId")
                .and_then(|v| v.as_str())
                .unwrap_or("")
                .to_string();
            errored.push((name, id));
        }
    }
    errored
}

#[cfg(not(target_os = "windows"))]
fn check_windows_errored_drivers() -> Vec<(String, String)> {
    Vec::new()
}

pub fn run_connection_doctor(state: &AppState) -> Result<ConnectionDoctorReport, FluxonError> {
    let ports = serialport::available_ports().map_err(|e| {
        FluxonError::new(
            "SERIAL_ENUM_FAILED",
            "os::drivers_win",
            "Failed to enumerate serial ports",
        )
        .with_details(e.to_string())
    })?;

    let fluxon_open_port = state
        .serial
        .lock()
        .ok()
        .and_then(|g| g.as_ref().map(|h| h.port_name.clone()));

    let mut port_infos = Vec::new();
    let mut locked_ports = Vec::new();

    for p in ports {
        let (chip_family, description, vid_pid) = match p.port_type {
            SerialPortType::UsbPort(usb) => {
                let chip = identify_chip(usb.vid, usb.pid).to_string();
                let desc = usb
                    .product
                    .clone()
                    .filter(|s| !s.trim().is_empty())
                    .unwrap_or_else(|| chip.clone());
                (
                    chip,
                    desc,
                    Some(format!("{:04X}:{:04X}", usb.vid, usb.pid)),
                )
            }
            SerialPortType::BluetoothPort => (
                "Bluetooth".to_string(),
                "Bluetooth Serial Port".to_string(),
                None,
            ),
            SerialPortType::PciPort => ("PCI".to_string(), "PCI Serial Port".to_string(), None),
            SerialPortType::Unknown => ("Unknown".to_string(), "Serial Port".to_string(), None),
        };

        let held_by_fluxon = fluxon_open_port
            .as_ref()
            .map(|open| open.eq_ignore_ascii_case(&p.port_name))
            .unwrap_or(false);

        let locked_by_other = if held_by_fluxon {
            false
        } else {
            serialport::new(&p.port_name, 115200)
                .timeout(Duration::from_millis(20))
                .open()
                .is_err()
        };

        if locked_by_other {
            locked_ports.push(p.port_name.clone());
        }

        port_infos.push(DoctorPortInfo {
            port_name: p.port_name,
            chip_family,
            description,
            vid_pid,
            locked_by_other,
            held_by_fluxon,
        });
    }

    let mut checks = Vec::new();

    // Check 1: USB Serial Devices Detected
    if port_infos.is_empty() {
        checks.push(DoctorCheckItem {
            id: "usb-ports".to_string(),
            title: "USB Serial Board Detection".to_string(),
            status: "warn".to_string(),
            summary: "No COM ports detected. Check USB data cable (some cables are charge-only).".to_string(),
            action_label: Some("CP210x Driver Download".to_string()),
            action_url: Some("https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers".to_string()),
        });
    } else {
        checks.push(DoctorCheckItem {
            id: "usb-ports".to_string(),
            title: "USB Serial Board Detection".to_string(),
            status: "pass".to_string(),
            summary: format!("Detected {} serial port(s).", port_infos.len()),
            action_label: None,
            action_url: None,
        });
    }

    // Check 2: Port Lock Contention
    if locked_ports.is_empty() {
        checks.push(DoctorCheckItem {
            id: "port-locks".to_string(),
            title: "COM Port Availability".to_string(),
            status: "pass".to_string(),
            summary: "No external applications are locking detected COM ports.".to_string(),
            action_label: None,
            action_url: None,
        });
    } else {
        checks.push(DoctorCheckItem {
            id: "port-locks".to_string(),
            title: "COM Port Availability".to_string(),
            status: "fail".to_string(),
            summary: format!(
                "Port(s) {} appear locked by another program (e.g. Arduino IDE, PuTTY, Cura).",
                locked_ports.join(", ")
            ),
            action_label: None,
            action_url: None,
        });
    }

    // Check 3: Windows Driver Health
    let errored_drivers = check_windows_errored_drivers();
    if errored_drivers.is_empty() {
        checks.push(DoctorCheckItem {
            id: "driver-health".to_string(),
            title: "USB-to-UART Driver Health".to_string(),
            status: "pass".to_string(),
            summary: "No errored or missing COM/USB drivers reported by OS.".to_string(),
            action_label: Some("CH340 Driver Info".to_string()),
            action_url: Some("https://www.wch-ic.com/downloads/CH341SER_EXE.html".to_string()),
        });
    } else {
        let names: Vec<String> = errored_drivers.into_iter().map(|(n, _)| n).collect();
        checks.push(DoctorCheckItem {
            id: "driver-health".to_string(),
            title: "USB-to-UART Driver Health".to_string(),
            status: "fail".to_string(),
            summary: format!("Errored device(s): {}", names.join(", ")),
            action_label: Some("Download CP210x / CH340 Drivers".to_string()),
            action_url: Some("https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers".to_string()),
        });
    }

    Ok(ConnectionDoctorReport {
        checks,
        ports: port_infos,
    })
}
