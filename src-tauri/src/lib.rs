pub mod commands;
pub mod engine;
pub mod error;
pub mod logger;
pub mod os;
pub mod state;

use state::AppState;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .expect("failed to resolve Tauri app_data_dir");
            logger::init_logger(&app_data_dir);
            logger::log_info(&app_data_dir, "lib", "Fluxon starting up");
            app.manage(AppState::new(app_data_dir));
            if let Some(window) = app.get_webview_window("main") {
                os::windows_dwm::apply_caption_color(&window, "#0c0d10");
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::engine_cmd::check_engine_status,
            commands::engine_cmd::start_bootstrap,
            commands::engine_cmd::list_serial_ports,
            commands::engine_cmd::get_diagnostic_report,
            commands::settings_cmd::get_settings,
            commands::settings_cmd::save_settings,
            commands::settings_cmd::set_mock_hardware,
            commands::settings_cmd::list_saved_themes,
            commands::settings_cmd::save_custom_theme,
            commands::settings_cmd::get_cached_font_css,
            commands::settings_cmd::download_and_cache_font,
            commands::settings_cmd::set_window_caption_color,
            commands::project_cmd::get_recent_projects,
            commands::project_cmd::toggle_pin_recent_project,
            commands::project_cmd::remove_recent_project,
            commands::project_cmd::create_project,
            commands::project_cmd::open_project,
            commands::project_cmd::import_ino_sketch,
            commands::project_cmd::read_project_tree,
            commands::project_cmd::read_file,
            commands::project_cmd::write_file,
            commands::project_cmd::create_file,
            commands::project_cmd::delete_file,
            commands::project_cmd::create_folder,
            commands::project_cmd::rename_file,
            commands::project_cmd::move_workspace_entry,
            commands::project_cmd::reveal_in_explorer,
            commands::project_cmd::load_workspace_config,
            commands::project_cmd::save_workspace_config,
            commands::project_cmd::export_clean_project_zip,
            commands::snapshot_cmd::save_firmware_snapshot,
            commands::snapshot_cmd::list_firmware_snapshots,
            commands::snapshot_cmd::restore_firmware_snapshot,
            commands::build_cmd::compile_project,
            commands::build_cmd::flash_project,
            commands::build_cmd::flash_multi_ports,
            commands::build_cmd::erase_flash,
            commands::serial_cmd::open_serial,
            commands::serial_cmd::close_serial,
            commands::serial_cmd::send_serial,
            commands::serial_cmd::open_serial_secondary,
            commands::serial_cmd::close_serial_secondary,
            commands::serial_cmd::send_serial_secondary,
            commands::serial_cmd::set_dtr_rts,
            commands::serial_cmd::hard_reset_board,
            commands::serial_cmd::enter_bootloader,
            commands::serial_cmd::append_serial_log,
            commands::config_cmd::read_pio_config,
            commands::config_cmd::write_pio_config,
            commands::config_cmd::clean_build_cache,
            commands::config_cmd::list_pio_envs,
            commands::lib_cmd::search_libraries,
            commands::lib_cmd::install_library,
            commands::lib_cmd::uninstall_library,
            commands::lib_cmd::list_installed_libraries,
            commands::lib_cmd::list_installed_libraries_grouped,
            commands::mpy_cmd::mpy_list_files,
            commands::mpy_cmd::mpy_upload_file,
            commands::mpy_cmd::mpy_run_file,
            commands::doctor_cmd::run_connection_doctor,
            commands::pinout_cmd::list_custom_pinouts,
            commands::pinout_cmd::save_custom_pinout,
            commands::pinout_cmd::delete_custom_pinout,
            commands::pio_cmd::inspect_filesystem,
            commands::pio_cmd::init_filesystem_data,
            commands::pio_cmd::build_filesystem,
            commands::pio_cmd::upload_filesystem,
            commands::pio_cmd::list_pio_platforms,
            commands::pio_cmd::install_pio_platform,
            commands::pio_cmd::update_pio_platforms,
            commands::ota_cmd::discover_ota_devices,
            commands::debug_cmd::decode_esp32_backtrace,
            commands::debug_cmd::analyze_firmware_memory,
            commands::lsp_cmd::check_clangd_status,
            commands::lsp_cmd::generate_compile_db,
            commands::lsp_cmd::lsp_start,
            commands::lsp_cmd::lsp_send,
            commands::lsp_cmd::lsp_stop,
            commands::git_cmd::git_status,
            commands::git_cmd::git_diff_file,
            commands::git_cmd::git_stage,
            commands::git_cmd::git_unstage,
            commands::git_cmd::git_commit,
            commands::git_cmd::git_push,
            commands::git_cmd::git_init,
            commands::pack_cmd::list_hardware_packs,
            commands::pack_cmd::install_hardware_pack,
            commands::pack_cmd::delete_hardware_pack,
            commands::pack_cmd::fetch_community_registry,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Fluxon");
}
