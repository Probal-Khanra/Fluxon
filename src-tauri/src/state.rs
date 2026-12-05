use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use std::sync::{Arc, Mutex};

/// Windows creation flag to prevent console windows from flashing on subprocess spawn.
#[cfg(target_os = "windows")]
pub const CREATE_NO_WINDOW: u32 = 0x08000000;

/// Active serial port handle managed inside AppState for safe Flash handoff.
pub struct SerialHandle {
    pub port_name: String,
    pub baud_rate: u32,
    pub port: Box<dyn serialport::SerialPort>,
    pub stop_signal: Arc<std::sync::atomic::AtomicBool>,
}

/// Active clangd LSP child process handle managed inside AppState.
pub struct LspHandle {
    pub child: std::process::Child,
    pub stdin: std::process::ChildStdin,
    pub stop_signal: Arc<std::sync::atomic::AtomicBool>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "snake_case")]
pub enum EngineStage {
    Checking,
    Missing,
    Installing,
    Ready,
    Error,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineStatus {
    pub stage: EngineStage,
    pub message: String,
    pub uv_available: bool,
    pub python_ready: bool,
    pub pio_ready: bool,
    pub mpremote_ready: bool,
    pub esptool_ready: bool,
    pub env_path: Option<String>,
}

impl Default for EngineStatus {
    fn default() -> Self {
        Self {
            stage: EngineStage::Checking,
            message: "Checking engine status...".to_string(),
            uv_available: false,
            python_ready: false,
            pio_ready: false,
            mpremote_ready: false,
            esptool_ready: false,
            env_path: None,
        }
    }
}

fn default_ui_font() -> String {
    "Inter".to_string()
}

fn default_toolbar_pinned() -> Vec<String> {
    vec![
        "pinout".to_string(),
        "libraries".to_string(),
        "serial".to_string(),
    ]
}

fn default_surface_preset() -> String {
    "obsidian".to_string()
}

fn default_border_strength() -> String {
    "subtle".to_string()
}

fn default_ui_density() -> String {
    "default".to_string()
}

fn default_corner_radius() -> String {
    "modern".to_string()
}

fn default_editor_theme() -> String {
    "fluxon-obsidian".to_string()
}

fn default_editor_line_height() -> f32 {
    1.5
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub theme: String,
    #[serde(default = "default_ui_font")]
    pub ui_font_family: String,
    pub font_family: String,
    pub font_size: u16,
    pub layout_mode: String,
    pub mock_hardware: bool,
    #[serde(default)]
    pub lite_mode: bool,
    #[serde(default = "default_toolbar_pinned")]
    pub toolbar_pinned: Vec<String>,
    #[serde(default)]
    pub custom_accent: Option<String>,
    #[serde(default = "default_surface_preset")]
    pub surface_preset: String,
    #[serde(default = "default_border_strength")]
    pub border_strength: String,
    #[serde(default = "default_ui_density")]
    pub ui_density: String,
    #[serde(default = "default_corner_radius")]
    pub corner_radius: String,
    #[serde(default = "default_editor_theme")]
    pub editor_theme: String,
    #[serde(default = "default_editor_line_height")]
    pub editor_line_height: f32,
    #[serde(default = "default_true")]
    pub editor_ligatures: bool,
    #[serde(default = "default_true")]
    pub auto_check_updates: bool,
    #[serde(default)]
    pub skipped_update_version: Option<String>,
    #[serde(default)]
    pub has_seen_welcome_card: bool,
    #[serde(default)]
    pub custom_tokens: std::collections::HashMap<String, String>,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: "fluxon-obsidian".to_string(),
            ui_font_family: "Inter".to_string(),
            font_family: "JetBrains Mono".to_string(),
            font_size: 13,
            layout_mode: "fixed".to_string(),
            mock_hardware: false,
            lite_mode: false,
            toolbar_pinned: default_toolbar_pinned(),
            custom_accent: None,
            surface_preset: default_surface_preset(),
            border_strength: default_border_strength(),
            ui_density: default_ui_density(),
            corner_radius: default_corner_radius(),
            editor_theme: default_editor_theme(),
            editor_line_height: default_editor_line_height(),
            editor_ligatures: true,
            auto_check_updates: true,
            skipped_update_version: None,
            has_seen_welcome_card: false,
            custom_tokens: std::collections::HashMap::new(),
        }
    }
}

pub struct AppState {
    pub app_data_dir: PathBuf,
    pub env_dir: PathBuf,
    pub is_bootstrapping: Mutex<bool>,
    pub mock_hardware: Mutex<bool>,
    pub serial: Arc<Mutex<Option<SerialHandle>>>,
    pub serial_secondary: Arc<Mutex<Option<SerialHandle>>>,
    pub lsp: Arc<Mutex<Option<LspHandle>>>,
    pub active_project: Mutex<Option<String>>,
    pub engine_status: Arc<Mutex<EngineStatus>>,
}

impl AppState {
    pub fn new(app_data_dir: PathBuf) -> Self {
        let env_dir = app_data_dir.join("fluxon-env");
        let initial_mock = std::fs::read_to_string(app_data_dir.join("settings.json"))
            .ok()
            .and_then(|raw| serde_json::from_str::<AppSettings>(&raw).ok())
            .map(|s| s.mock_hardware)
            .unwrap_or(false);

        Self {
            app_data_dir,
            env_dir,
            is_bootstrapping: Mutex::new(false),
            mock_hardware: Mutex::new(initial_mock),
            serial: Arc::new(Mutex::new(None)),
            serial_secondary: Arc::new(Mutex::new(None)),
            lsp: Arc::new(Mutex::new(None)),
            active_project: Mutex::new(None),
            engine_status: Arc::new(Mutex::new(EngineStatus::default())),
        }
    }

    /// Returns `<app_data_dir>/fluxon-env` where the isolated Python + pio + mpremote + esptool live.
    pub fn fluxon_env_dir(&self) -> &PathBuf {
        &self.env_dir
    }

    /// Returns `<app_data_dir>/recent.json`.
    pub fn recent_projects_file(&self) -> PathBuf {
        self.app_data_dir.join("recent.json")
    }

    /// Returns `<app_data_dir>/settings.json`.
    pub fn settings_file(&self) -> PathBuf {
        self.app_data_dir.join("settings.json")
    }

    /// Returns the path to a binary inside `fluxon-env` (`Scripts/<name>.exe` on Windows, `bin/<name>` on Unix).
    pub fn env_binary_path(&self, name: &str) -> PathBuf {
        #[cfg(target_os = "windows")]
        {
            self.env_dir.join("Scripts").join(format!("{name}.exe"))
        }
        #[cfg(not(target_os = "windows"))]
        {
            self.env_dir.join("bin").join(name)
        }
    }
}
