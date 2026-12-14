//! Serial port discovery, streaming monitor, DTR/RTS control, and Flash handoff.

use crate::error::FluxonError;
use crate::logger;
use crate::state::{AppState, SerialHandle};
use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

pub const SERIAL_DATA_EVENT: &str = "serial-data";
pub const SERIAL_DATA_SECONDARY_EVENT: &str = "serial-data-2";
pub const SERIAL_RECONNECT_EVENT: &str = "serial-reconnect-request";

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SerialDataEvent {
    pub data: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SerialReconnectEvent {
    pub port_name: String,
    pub baud_rate: u32,
}

fn open_serial_slot(
    app: &AppHandle,
    state: &AppState,
    slot: &std::sync::Mutex<Option<SerialHandle>>,
    event_name: &'static str,
    port_name: String,
    baud_rate: u32,
) -> Result<(), FluxonError> {
    let _ = close_serial_slot(slot);

    let port = serialport::new(&port_name, baud_rate)
        .timeout(Duration::from_millis(50))
        .open()
        .map_err(|e| {
            FluxonError::new(
                "SERIAL_OPEN_FAILED",
                "engine::serial",
                format!("Failed to open serial port {port_name} at {baud_rate} baud"),
            )
            .with_details(e.to_string())
        })?;

    let mut reader_port = port.try_clone().map_err(|e| {
        FluxonError::new(
            "SERIAL_CLONE_FAILED",
            "engine::serial",
            "Failed to clone serial handle for reader thread",
        )
        .with_details(e.to_string())
    })?;

    let stop_signal = Arc::new(AtomicBool::new(false));
    let thread_stop = Arc::clone(&stop_signal);
    let app_handle = app.clone();

    {
        let mut guard = slot
            .lock()
            .map_err(|e| FluxonError::lock("engine::serial", e))?;
        *guard = Some(SerialHandle {
            port_name: port_name.clone(),
            baud_rate,
            port,
            stop_signal,
        });
    }

    std::thread::spawn(move || {
        let mut buf = [0u8; 1024];
        while !thread_stop.load(Ordering::Relaxed) {
            match reader_port.read(&mut buf) {
                Ok(n) if n > 0 => {
                    let text = String::from_utf8_lossy(&buf[..n]).to_string();
                    let _ = app_handle.emit(event_name, SerialDataEvent { data: text });
                }
                Ok(_) => {}
                Err(ref e) if e.kind() == std::io::ErrorKind::TimedOut => continue,
                Err(_) => break,
            }
        }
    });

    logger::log_info(
        &state.app_data_dir,
        "engine::serial",
        &format!("Opened serial port {port_name} @ {baud_rate} baud ({event_name})"),
    );
    Ok(())
}

fn close_serial_slot(
    slot: &std::sync::Mutex<Option<SerialHandle>>,
) -> Result<Option<(String, u32)>, FluxonError> {
    let mut guard = slot
        .lock()
        .map_err(|e| FluxonError::lock("engine::serial", e))?;
    if let Some(handle) = guard.take() {
        handle.stop_signal.store(true, Ordering::Relaxed);
        return Ok(Some((handle.port_name, handle.baud_rate)));
    }
    Ok(None)
}

pub fn open_serial(
    app: &AppHandle,
    state: &AppState,
    port_name: String,
    baud_rate: u32,
) -> Result<(), FluxonError> {
    open_serial_slot(
        app,
        state,
        &state.serial,
        SERIAL_DATA_EVENT,
        port_name,
        baud_rate,
    )
}

pub fn open_serial_secondary(
    app: &AppHandle,
    state: &AppState,
    port_name: String,
    baud_rate: u32,
) -> Result<(), FluxonError> {
    open_serial_slot(
        app,
        state,
        &state.serial_secondary,
        SERIAL_DATA_SECONDARY_EVENT,
        port_name,
        baud_rate,
    )
}

pub fn close_serial_secondary(state: &AppState) -> Result<Option<(String, u32)>, FluxonError> {
    close_serial_slot(&state.serial_secondary)
}

pub fn send_serial_secondary(state: &AppState, data: &str) -> Result<(), FluxonError> {
    let mut guard = state
        .serial_secondary
        .lock()
        .map_err(|e| FluxonError::lock("engine::serial", e))?;
    let handle = guard.as_mut().ok_or_else(|| {
        FluxonError::new(
            "SERIAL_NOT_CONNECTED",
            "engine::serial",
            "Secondary serial monitor is not connected.",
        )
    })?;
    handle
        .port
        .write_all(data.as_bytes())
        .map_err(|e| FluxonError::io("engine::serial", "Failed to write to secondary serial port", e))?;
    let _ = handle.port.flush();
    Ok(())
}

/// Closes the active serial port if open and returns `(port_name, baud_rate)`.
pub fn close_serial(state: &AppState) -> Result<Option<(String, u32)>, FluxonError> {
    let handle_opt = {
        let mut guard = state
            .serial
            .lock()
            .map_err(|e| FluxonError::lock("engine::serial", e))?;
        guard.take()
    };

    if let Some(handle) = handle_opt {
        handle.stop_signal.store(true, Ordering::Relaxed);
        let info = (handle.port_name.clone(), handle.baud_rate);
        drop(handle);
        logger::log_info(
            &state.app_data_dir,
            "engine::serial",
            &format!("Closed serial port {}", info.0),
        );
        Ok(Some(info))
    } else {
        Ok(None)
    }
}

pub fn send_serial(state: &AppState, data: &str) -> Result<(), FluxonError> {
    let mut guard = state
        .serial
        .lock()
        .map_err(|e| FluxonError::lock("engine::serial", e))?;

    let handle = guard.as_mut().ok_or_else(|| {
        FluxonError::new(
            "SERIAL_NOT_CONNECTED",
            "engine::serial",
            "Serial port is not connected",
        )
    })?;

    handle
        .port
        .write_all(data.as_bytes())
        .and_then(|_| handle.port.flush())
        .map_err(|e| FluxonError::io("engine::serial", "Failed to write to serial port", e))
}

pub fn set_dtr_rts(state: &AppState, dtr: bool, rts: bool) -> Result<(), FluxonError> {
    let mut guard = state
        .serial
        .lock()
        .map_err(|e| FluxonError::lock("engine::serial", e))?;

    let handle = guard.as_mut().ok_or_else(|| {
        FluxonError::new(
            "SERIAL_NOT_CONNECTED",
            "engine::serial",
            "Serial port is not connected",
        )
    })?;

    handle
        .port
        .write_data_terminal_ready(dtr)
        .map_err(|e| {
            FluxonError::new(
                "SERIAL_CONTROL_FAILED",
                "engine::serial",
                "Failed to set DTR line",
            )
            .with_details(e.to_string())
        })?;

    handle
        .port
        .write_request_to_send(rts)
        .map_err(|e| {
            FluxonError::new(
                "SERIAL_CONTROL_FAILED",
                "engine::serial",
                "Failed to set RTS line",
            )
            .with_details(e.to_string())
        })?;

    Ok(())
}

pub fn hard_reset_board(state: &AppState) -> Result<(), FluxonError> {
    let mut guard = state
        .serial
        .lock()
        .map_err(|e| FluxonError::lock("engine::serial", e))?;

    let handle = guard.as_mut().ok_or_else(|| {
        FluxonError::new(
            "SERIAL_NOT_CONNECTED",
            "engine::serial",
            "Serial port is not connected",
        )
    })?;

    // Standard ESP32 / STM32 EN/RTS reset pulse
    let _ = handle.port.write_data_terminal_ready(false);
    let _ = handle.port.write_request_to_send(true);
    std::thread::sleep(Duration::from_millis(120));
    let _ = handle.port.write_request_to_send(false);

    logger::log_info(
        &state.app_data_dir,
        "engine::serial",
        &format!("Hard reset pulse sent on {}", handle.port_name),
    );
    Ok(())
}

pub fn enter_bootloader(state: &AppState) -> Result<(), FluxonError> {
    let mut guard = state
        .serial
        .lock()
        .map_err(|e| FluxonError::lock("engine::serial", e))?;

    let handle = guard.as_mut().ok_or_else(|| {
        FluxonError::new(
            "SERIAL_NOT_CONNECTED",
            "engine::serial",
            "Serial port is not connected",
        )
    })?;

    // Standard ESP32 / ESP8266 DTR/RTS bootloader sequence (IO0=LOW on EN rising edge)
    let _ = handle.port.write_data_terminal_ready(false);
    let _ = handle.port.write_request_to_send(true);
    std::thread::sleep(Duration::from_millis(100));
    let _ = handle.port.write_data_terminal_ready(true);
    let _ = handle.port.write_request_to_send(false);
    std::thread::sleep(Duration::from_millis(50));
    let _ = handle.port.write_data_terminal_ready(false);

    logger::log_info(
        &state.app_data_dir,
        "engine::serial",
        &format!("Bootloader sequence sent on {}", handle.port_name),
    );
    Ok(())
}
