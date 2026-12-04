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
    #[serde(default)]
    pub copy_command: Option<String>,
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
    use std::process::Command;

    let mut cmd = Command::new("powershell");
    cmd.args([
        "-NoProfile",
        "-NonInteractive",
        "-Command",
        "Get-PnpDevice -Class Ports,USB -ErrorAction SilentlyContinue | Where-Object { $_.Status -ne 'OK' } | Select-Object -Property FriendlyName,InstanceId | ConvertTo-Json -Compress",
    ]);
    crate::os::apply_no_window_std(&mut cmd);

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

#[cfg(target_os = "linux")]
fn check_linux_serial_group() -> DoctorCheckItem {
    use std::os::unix::fs::MetadataExt;

    let current_user = std::env::var("USER")
        .or_else(|_| std::env::var("LOGNAME"))
        .unwrap_or_default();

    let etc_group = std::fs::read_to_string("/etc/group").unwrap_or_default();

    // Determine target serial group from /dev/ttyUSB* or /dev/ttyACM* gid, or /etc/group
    let mut detected_group: Option<String> = None;
    let mut device_gids: Vec<u32> = Vec::new();
    if let Ok(entries) = std::fs::read_dir("/dev") {
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with("ttyUSB") || name.starts_with("ttyACM") {
                if let Ok(meta) = entry.metadata() {
                    device_gids.push(meta.gid());
                }
            }
        }
    }

    let mut group_members: std::collections::HashMap<String, Vec<String>> =
        std::collections::HashMap::new();

    for line in etc_group.lines() {
        let parts: Vec<&str> = line.split(':').collect();
        if parts.len() >= 4 {
            let gname = parts[0].trim().to_string();
            let gid_val = parts[2].trim().parse::<u32>().ok();
            let members: Vec<String> = parts[3]
                .split(',')
                .map(|m| m.trim().to_string())
                .filter(|m| !m.is_empty())
                .collect();

            if let Some(gid) = gid_val {
                if device_gids.contains(&gid) && (gname == "dialout" || gname == "uucp") {
                    detected_group = Some(gname.clone());
                }
            }
            if gname == "dialout" || gname == "uucp" {
                group_members.insert(gname, members);
            }
        }
    }

    // Fallback detection: Arch/EndeavourOS/CachyOS/Artix use uucp; Debian/Ubuntu/Mint/Fedora use dialout
    let target_group = detected_group.unwrap_or_else(|| {
        if group_members.contains_key("uucp") && !group_members.contains_key("dialout") {
            "uucp".to_string()
        } else if std::path::Path::new("/etc/arch-release").exists() {
            "uucp".to_string()
        } else {
            "dialout".to_string()
        }
    });

    let in_group = group_members
        .get(&target_group)
        .map(|m| m.iter().any(|u| u == &current_user))
        .unwrap_or(false);

    if in_group {
        DoctorCheckItem {
            id: "linux-serial-group".to_string(),
            title: "Linux Serial Group Permissions".to_string(),
            status: "pass".to_string(),
            summary: format!(
                "User '{current_user}' is a member of '{target_group}' for USB serial access."
            ),
            action_label: None,
            action_url: None,
            copy_command: None,
        }
    } else {
        let fix_cmd = format!("sudo usermod -aG {target_group} $USER");
        DoctorCheckItem {
            id: "linux-serial-group".to_string(),
            title: "Linux Serial Group Permissions".to_string(),
            status: "fail".to_string(),
            summary: format!(
                "User '{current_user}' is not in the '{target_group}' group. Run '{fix_cmd}', then log out and log back in."
            ),
            action_label: None,
            action_url: None,
            copy_command: Some(fix_cmd),
        }
    }
}

pub fn check_serial_environment(state: &AppState) -> Result<ConnectionDoctorReport, FluxonError> {
    let ports = serialport::available_ports().map_err(|e| {
        FluxonError::new(
            "SERIAL_ENUM_FAILED",
            "os::drivers",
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
        #[cfg(target_os = "linux")]
        if p.port_name.starts_with("/dev/ttyS") && !matches!(p.port_type, SerialPortType::UsbPort(_))
        {
            continue;
        }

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
            summary: "No USB serial ports detected. Check USB data cable (some cables are charge-only).".to_string(),
            action_label: Some("CP210x Driver Download".to_string()),
            action_url: Some("https://www.silabs.com/developers/usb-to-uart-bridge-vcp-drivers".to_string()),
            copy_command: None,
        });
    } else {
        checks.push(DoctorCheckItem {
            id: "usb-ports".to_string(),
            title: "USB Serial Board Detection".to_string(),
            status: "pass".to_string(),
            summary: format!("Detected {} serial port(s).", port_infos.len()),
            action_label: None,
            action_url: None,
            copy_command: None,
        });
    }

    // Check 2: Port Lock Contention
    if locked_ports.is_empty() {
        checks.push(DoctorCheckItem {
            id: "port-locks".to_string(),
            title: "Serial Port Availability".to_string(),
            status: "pass".to_string(),
            summary: "No external applications are locking detected serial ports.".to_string(),
            action_label: None,
            action_url: None,
            copy_command: None,
        });
    } else {
        checks.push(DoctorCheckItem {
            id: "port-locks".to_string(),
            title: "Serial Port Availability".to_string(),
            status: "fail".to_string(),
            summary: format!(
                "Port(s) {} appear locked by another program (or missing group permissions).",
                locked_ports.join(", ")
            ),
            action_label: None,
            action_url: None,
            copy_command: None,
        });
    }

    // Check 3: OS-specific Driver / Group Health
    #[cfg(target_os = "windows")]
    {
        let errored_drivers = check_windows_errored_drivers();
        if errored_drivers.is_empty() {
            checks.push(DoctorCheckItem {
                id: "driver-health".to_string(),
                title: "USB-to-UART Driver Health".to_string(),
                status: "pass".to_string(),
                summary: "No errored or missing COM/USB drivers reported by Windows.".to_string(),
                action_label: Some("CH340 Driver Info".to_string()),
                action_url: Some("https://www.wch-ic.com/downloads/CH341SER_EXE.html".to_string()),
                copy_command: None,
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
                copy_command: None,
            });
        }
    }

    #[cfg(target_os = "linux")]
    {
        checks.push(check_linux_serial_group());
    }

    Ok(ConnectionDoctorReport {
        checks,
        ports: port_infos,
    })
}
