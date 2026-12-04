use tauri::WebviewWindow;

fn parse_hex_rgb(hex: &str) -> Option<(u8, u8, u8)> {
    let trimmed = hex.trim().trim_start_matches('#');
    if trimmed.len() == 6 {
        let r = u8::from_str_radix(&trimmed[0..2], 16).ok()?;
        let g = u8::from_str_radix(&trimmed[2..4], 16).ok()?;
        let b = u8::from_str_radix(&trimmed[4..6], 16).ok()?;
        Some((r, g, b))
    } else if trimmed.len() == 3 {
        let r = u8::from_str_radix(&trimmed[0..1], 16).ok()? * 17;
        let g = u8::from_str_radix(&trimmed[1..2], 16).ok()? * 17;
        let b = u8::from_str_radix(&trimmed[2..3], 16).ok()? * 17;
        Some((r, g, b))
    } else {
        None
    }
}

#[cfg(target_os = "windows")]
#[link(name = "dwmapi")]
extern "system" {
    fn DwmSetWindowAttribute(
        hwnd: isize,
        dw_attribute: u32,
        pv_attribute: *const u32,
        cb_attribute: u32,
    ) -> i32;
}

/// Applies the Windows 11 DWM caption bar color and immersive dark mode flag
/// so the native title bar blends seamlessly with the active Fluxon theme.
#[cfg(target_os = "windows")]
pub fn apply_caption_color(window: &WebviewWindow, hex: &str) {
    const DWMWA_USE_IMMERSIVE_DARK_MODE: u32 = 20;
    const DWMWA_CAPTION_COLOR: u32 = 35;

    let Some((r, g, b)) = parse_hex_rgb(hex) else {
        return;
    };

    let Ok(hwnd) = window.hwnd() else {
        return;
    };

    let colorref: u32 = ((b as u32) << 16) | ((g as u32) << 8) | (r as u32);
    let luminance = 0.299 * (r as f32) + 0.587 * (g as f32) + 0.114 * (b as f32);
    let is_dark: u32 = if luminance < 128.0 { 1 } else { 0 };

    unsafe {
        let raw_hwnd = hwnd.0 as isize;
        let _ = DwmSetWindowAttribute(
            raw_hwnd,
            DWMWA_USE_IMMERSIVE_DARK_MODE,
            &is_dark as *const u32,
            std::mem::size_of::<u32>() as u32,
        );
        let _ = DwmSetWindowAttribute(
            raw_hwnd,
            DWMWA_CAPTION_COLOR,
            &colorref as *const u32,
            std::mem::size_of::<u32>() as u32,
        );
    }
}

#[cfg(not(target_os = "windows"))]
pub fn apply_caption_color(_window: &WebviewWindow, _hex: &str) {}
