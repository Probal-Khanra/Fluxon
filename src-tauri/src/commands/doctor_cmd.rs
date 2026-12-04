use crate::error::FluxonError;
use crate::logger;
use crate::os::drivers_win::{self, ConnectionDoctorReport};
use crate::state::AppState;
use tauri::State;

#[tauri::command]
pub async fn run_connection_doctor(
    state: State<'_, AppState>,
) -> Result<ConnectionDoctorReport, FluxonError> {
    match drivers_win::run_connection_doctor(&state) {
        Ok(report) => {
            logger::log_info(
                &state.app_data_dir,
                "commands::doctor_cmd",
                &format!(
                    "Connection Doctor ran ({} ports, {} checks)",
                    report.ports.len(),
                    report.checks.len()
                ),
            );
            Ok(report)
        }
        Err(err) => {
            logger::log_error(&state.app_data_dir, &err);
            Err(err)
        }
    }
}
