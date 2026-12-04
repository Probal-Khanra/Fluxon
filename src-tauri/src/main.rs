#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Wayland + NVIDIA WebKitGTK DMA-BUF stability guard on Linux
    #[cfg(target_os = "linux")]
    {
        let on_wayland = std::env::var_os("WAYLAND_DISPLAY").is_some();
        let has_nvidia = std::path::Path::new("/dev/nvidia0").exists();
        if (on_wayland && has_nvidia) || std::env::var_os("WEBKIT_DISABLE_DMABUF_RENDERER").is_none()
        {
            if on_wayland && has_nvidia {
                std::env::set_var("WEBKIT_DISABLE_DMABUF_RENDERER", "1");
            }
        }
    }

    fluxon_lib::run();
}
