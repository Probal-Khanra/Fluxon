pub mod drivers;
pub mod windows_dwm;

/// Applies `CREATE_NO_WINDOW` (0x08000000) to `std::process::Command` on Windows.
/// No-op on Unix/Linux/macOS.
pub fn apply_no_window_std(cmd: &mut std::process::Command) {
    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(crate::state::CREATE_NO_WINDOW);
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = cmd;
    }
}

/// Applies `CREATE_NO_WINDOW` (0x08000000) to `tokio::process::Command` on Windows.
/// No-op on Unix/Linux/macOS.
pub fn apply_no_window_tokio(cmd: &mut tokio::process::Command) {
    #[cfg(target_os = "windows")]
    {
        cmd.creation_flags(crate::state::CREATE_NO_WINDOW);
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = cmd;
    }
}
