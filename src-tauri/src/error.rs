use serde::{Deserialize, Serialize};
use thiserror::Error;

/// Structured, serializable error returned by all Fluxon Tauri commands.
#[derive(Debug, Clone, Serialize, Deserialize, Error)]
#[error("[{code}] ({module}) {message}")]
pub struct FluxonError {
    pub code: String,
    pub module: String,
    pub message: String,
    pub details: Option<String>,
}

impl FluxonError {
    pub fn new(
        code: impl Into<String>,
        module: impl Into<String>,
        message: impl Into<String>,
    ) -> Self {
        Self {
            code: code.into(),
            module: module.into(),
            message: message.into(),
            details: None,
        }
    }

    pub fn with_details(mut self, details: impl Into<String>) -> Self {
        self.details = Some(details.into());
        self
    }

    pub fn io(module: impl Into<String>, message: impl Into<String>, err: std::io::Error) -> Self {
        Self::new("IO_ERROR", module, message).with_details(err.to_string())
    }

    pub fn lock(module: impl Into<String>, detail: impl std::fmt::Display) -> Self {
        Self::new("LOCK_ERROR", module, "Failed to acquire internal state lock")
            .with_details(detail.to_string())
    }
}
