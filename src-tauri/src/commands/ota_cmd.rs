use crate::error::FluxonError;
use mdns_sd::{ServiceDaemon, ServiceEvent};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OtaDevice {
    pub hostname: String,
    pub ip: String,
    pub port: u16,
    pub board: Option<String>,
}

#[tauri::command]
pub async fn discover_ota_devices() -> Result<Vec<OtaDevice>, FluxonError> {
    tokio::task::spawn_blocking(|| {
        let mdns = ServiceDaemon::new().map_err(|e| {
            FluxonError::new(
                "MDNS_INIT_ERROR",
                "commands::ota_cmd",
                "Failed to initialize mDNS discovery daemon",
            )
            .with_details(e.to_string())
        })?;

        let receiver = mdns.browse("_arduino._tcp.local.").map_err(|e| {
            FluxonError::new(
                "MDNS_BROWSE_ERROR",
                "commands::ota_cmd",
                "Failed to browse _arduino._tcp.local. services",
            )
            .with_details(e.to_string())
        })?;

        let mut devices: HashMap<String, OtaDevice> = HashMap::new();
        let deadline = Instant::now() + Duration::from_millis(2500);

        while Instant::now() < deadline {
            let remaining = deadline.saturating_duration_since(Instant::now());
            let timeout = remaining.min(Duration::from_millis(200));
            match receiver.recv_timeout(timeout) {
                Ok(ServiceEvent::ServiceResolved(info)) => {
                    let ip = info
                        .get_addresses()
                        .iter()
                        .find(|addr| addr.is_ipv4())
                        .or_else(|| info.get_addresses().iter().next())
                        .map(|addr| addr.to_string());

                    if let Some(ip_str) = ip {
                        let hostname = info
                            .get_hostname()
                            .trim_end_matches('.')
                            .to_string();
                        let board = info
                            .get_properties()
                            .get("board")
                            .map(|prop| prop.val_str().to_string())
                            .filter(|s| !s.is_empty());

                        devices.insert(
                            ip_str.clone(),
                            OtaDevice {
                                hostname,
                                ip: ip_str,
                                port: info.get_port(),
                                board,
                            },
                        );
                    }
                }
                Ok(_) => {}
                Err(_) => {}
            }
        }

        let _ = mdns.shutdown();
        let mut list: Vec<OtaDevice> = devices.into_values().collect();
        list.sort_by(|a, b| a.hostname.cmp(&b.hostname));
        Ok(list)
    })
    .await
    .map_err(|e| {
        FluxonError::new(
            "MDNS_TASK_ERROR",
            "commands::ota_cmd",
            "mDNS discovery task panicked",
        )
        .with_details(e.to_string())
    })?
}
