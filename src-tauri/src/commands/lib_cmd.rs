use crate::commands::config_cmd::{parse_pio_ini, update_pio_ini};
use crate::error::FluxonError;
use crate::logger;
use crate::state::AppState;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::PathBuf;
use std::sync::OnceLock;
use tauri::State;
use tokio::process::Command;
use tokio::sync::Mutex;

static PIO_INI_LOCK: OnceLock<Mutex<()>> = OnceLock::new();

fn pio_ini_mutex() -> &'static Mutex<()> {
    PIO_INI_LOCK.get_or_init(|| Mutex::new(()))
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledLibraryGroup {
    pub name: String,
    pub spec: String,
    pub is_primary: bool,
    pub dependencies: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LibrarySearchResult {
    pub name: String,
    pub owner: String,
    pub version: String,
    pub description: String,
    pub frameworks: Vec<String>,
}

fn extract_str(val: &Value, key: &str) -> String {
    val.get(key)
        .and_then(|v| v.as_str())
        .unwrap_or("")
        .to_string()
}

fn parse_search_json(raw: &str) -> Result<Vec<LibrarySearchResult>, FluxonError> {
    let val: Value = serde_json::from_str(raw).map_err(|e| {
        FluxonError::new(
            "PIO_SEARCH_PARSE_ERROR",
            "commands::lib_cmd",
            "Failed to parse PlatformIO library search output",
        )
        .with_details(e.to_string())
    })?;

    let items = if let Some(arr) = val.get("items").and_then(|v| v.as_array()) {
        arr.clone()
    } else if let Some(arr) = val.as_array() {
        arr.clone()
    } else {
        Vec::new()
    };

    let mut results = Vec::with_capacity(items.len());
    for item in items {
        let name = extract_str(&item, "name");
        if name.is_empty() {
            continue;
        }
        let owner = item
            .get("owner")
            .and_then(|o| o.get("username").and_then(|u| u.as_str()))
            .unwrap_or("")
            .to_string();
        let version = item
            .get("version")
            .and_then(|v| {
                v.get("name")
                    .and_then(|n| n.as_str())
                    .or_else(|| v.as_str())
            })
            .unwrap_or("latest")
            .to_string();
        let description = extract_str(&item, "description");
        let frameworks = item
            .get("frameworks")
            .and_then(|f| f.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|x| {
                        x.get("name")
                            .and_then(|n| n.as_str())
                            .or_else(|| x.as_str())
                            .map(ToString::to_string)
                    })
                    .collect()
            })
            .unwrap_or_default();

        results.push(LibrarySearchResult {
            name,
            owner,
            version,
            description,
            frameworks,
        });
    }

    Ok(results)
}

#[tauri::command]
pub async fn search_libraries(
    query: String,
    state: State<'_, AppState>,
) -> Result<Vec<LibrarySearchResult>, FluxonError> {
    let trimmed = query.trim();
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }

    let client = reqwest::Client::builder()
        .user_agent("Fluxon-IDE/0.1.0")
        .build()
        .map_err(|e| {
            FluxonError::new(
                "HTTP_CLIENT_ERROR",
                "commands::lib_cmd",
                "Failed to initialize HTTP client",
            )
            .with_details(e.to_string())
        })?;

    let search_query = format!("type:library {trimmed}");
    let resp = client
        .get("https://api.registry.platformio.org/v3/search")
        .query(&[("query", search_query.as_str())])
        .send()
        .await
        .map_err(|e| {
            let err = FluxonError::new(
                "PIO_REGISTRY_REQUEST_FAILED",
                "commands::lib_cmd",
                "Failed to reach PlatformIO Registry API",
            )
            .with_details(e.to_string());
            logger::log_error(&state.app_data_dir, &err);
            err
        })?;

    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        let err = FluxonError::new(
            "PIO_REGISTRY_HTTP_ERROR",
            "commands::lib_cmd",
            format!("PlatformIO Registry returned HTTP {status}"),
        )
        .with_details(body);
        logger::log_error(&state.app_data_dir, &err);
        return Err(err);
    }

    let body = resp.text().await.map_err(|e| {
        FluxonError::new(
            "PIO_REGISTRY_READ_ERROR",
            "commands::lib_cmd",
            "Failed to read PlatformIO Registry response",
        )
        .with_details(e.to_string())
    })?;

    parse_search_json(&body)
}

#[tauri::command]
pub async fn install_library(
    project_path: String,
    lib_spec: String,
    state: State<'_, AppState>,
) -> Result<(), FluxonError> {
    let spec = lib_spec.trim();
    if spec.is_empty() {
        return Err(FluxonError::new(
            "INVALID_INPUT",
            "commands::lib_cmd",
            "Library name or URL cannot be empty.",
        ));
    }

    let pio_bin = state.env_binary_path("pio");
    if !pio_bin.exists() {
        return Err(FluxonError::new(
            "ENGINE_NOT_INSTALLED",
            "commands::lib_cmd",
            "PlatformIO is not installed yet.",
        ));
    }

    let project_dir = PathBuf::from(&project_path);
    let mut cmd = Command::new(&pio_bin);
    cmd.current_dir(&project_dir)
        .args(["pkg", "install", "-l", spec]);

    #[cfg(target_os = "windows")]
    cmd.creation_flags(crate::state::CREATE_NO_WINDOW);

    logger::log_info(
        &state.app_data_dir,
        "commands::lib_cmd",
        &format!("Installing library '{spec}' in {project_path}"),
    );

    let output = cmd.output().await.map_err(|e| {
        FluxonError::io("commands::lib_cmd", "Failed to run pio pkg install", e)
    })?;

    if !output.status.success() {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        let stdout = String::from_utf8_lossy(&output.stdout).trim().to_string();
        let detail = if !stderr.is_empty() { stderr } else { stdout };
        let err = FluxonError::new(
            "PIO_LIB_INSTALL_FAILED",
            "commands::lib_cmd",
            format!("Failed to install library '{spec}'"),
        )
        .with_details(detail);
        logger::log_error(&state.app_data_dir, &err);
        return Err(err);
    }

    // Update platformio.ini lib_deps (serialized to prevent concurrent write races)
    let _guard = pio_ini_mutex().lock().await;
    let ini_path = project_dir.join("platformio.ini");
    if ini_path.exists() {
        if let Ok(raw) = std::fs::read_to_string(&ini_path) {
            let mut cfg = parse_pio_ini(&raw);
            if !cfg
                .lib_deps
                .iter()
                .any(|d| d.eq_ignore_ascii_case(spec))
            {
                cfg.lib_deps.push(spec.to_string());
                let updated = update_pio_ini(&raw, &cfg);
                let _ = std::fs::write(&ini_path, updated);
            }
        }
    }

    Ok(())
}

#[tauri::command]
pub async fn uninstall_library(
    project_path: String,
    lib_name: String,
    state: State<'_, AppState>,
) -> Result<(), FluxonError> {
    let target = lib_name.trim();
    if target.is_empty() {
        return Ok(());
    }

    let project_dir = PathBuf::from(&project_path);
    let pio_bin = state.env_binary_path("pio");
    if pio_bin.exists() {
        let mut cmd = Command::new(&pio_bin);
        cmd.current_dir(&project_dir)
            .args(["pkg", "uninstall", "-l", target]);
        #[cfg(target_os = "windows")]
        cmd.creation_flags(crate::state::CREATE_NO_WINDOW);
        let _ = cmd.output().await;
    }

    let _guard = pio_ini_mutex().lock().await;
    let ini_path = project_dir.join("platformio.ini");
    if ini_path.exists() {
        if let Ok(raw) = std::fs::read_to_string(&ini_path) {
            let mut cfg = parse_pio_ini(&raw);
            cfg.lib_deps.retain(|d| {
                !d.eq_ignore_ascii_case(target)
                    && !d.to_lowercase().contains(&target.to_lowercase())
            });
            let updated = update_pio_ini(&raw, &cfg);
            std::fs::write(&ini_path, updated).map_err(|e| {
                FluxonError::io("commands::lib_cmd", "Failed to update platformio.ini", e)
            })?;
        }
    }

    logger::log_info(
        &state.app_data_dir,
        "commands::lib_cmd",
        &format!("Uninstalled library '{target}' from {project_path}"),
    );
    Ok(())
}

#[tauri::command]
pub async fn list_installed_libraries(project_path: String) -> Result<Vec<String>, FluxonError> {
    let project_dir = PathBuf::from(&project_path);
    let ini_path = project_dir.join("platformio.ini");
    let mut libs = Vec::new();

    if ini_path.exists() {
        if let Ok(raw) = std::fs::read_to_string(&ini_path) {
            let cfg = parse_pio_ini(&raw);
            libs.extend(cfg.lib_deps);
        }
    }

    // Also inspect .pio/libdeps/<env>/
    let libdeps_dir = project_dir.join(".pio").join("libdeps");
    if libdeps_dir.exists() {
        if let Ok(envs) = std::fs::read_dir(&libdeps_dir) {
            for env_entry in envs.flatten() {
                if env_entry.path().is_dir() {
                    if let Ok(pkgs) = std::fs::read_dir(env_entry.path()) {
                        for pkg in pkgs.flatten() {
                            if pkg.path().is_dir() {
                                let name = pkg.file_name().to_string_lossy().to_string();
                                if !libs.iter().any(|l| {
                                    l.eq_ignore_ascii_case(&name)
                                        || l.to_lowercase().ends_with(&format!("/{name}").to_lowercase())
                                }) {
                                    libs.push(name);
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    Ok(libs)
}

fn normalize_lib_name(spec: &str) -> String {
    let trimmed = spec.trim();
    let without_ver = trimmed.split('@').next().unwrap_or(trimmed);
    let last_seg = without_ver
        .rsplit('/')
        .next()
        .unwrap_or(without_ver)
        .trim_end_matches(".git");
    last_seg.trim().to_string()
}

#[tauri::command]
pub async fn list_installed_libraries_grouped(
    project_path: String,
) -> Result<Vec<InstalledLibraryGroup>, FluxonError> {
    let project_dir = PathBuf::from(&project_path);
    let ini_path = project_dir.join("platformio.ini");
    let mut primary_specs = Vec::new();

    if ini_path.exists() {
        if let Ok(raw) = std::fs::read_to_string(&ini_path) {
            let cfg = parse_pio_ini(&raw);
            primary_specs.extend(cfg.lib_deps);
        }
    }

    let mut installed_dirs: Vec<String> = Vec::new();
    let mut dep_map: std::collections::HashMap<String, Vec<String>> =
        std::collections::HashMap::new();

    let libdeps_dir = project_dir.join(".pio").join("libdeps");
    if libdeps_dir.exists() {
        if let Ok(envs) = std::fs::read_dir(&libdeps_dir) {
            for env_entry in envs.flatten() {
                if env_entry.path().is_dir() {
                    if let Ok(pkgs) = std::fs::read_dir(env_entry.path()) {
                        for pkg in pkgs.flatten() {
                            if pkg.path().is_dir() {
                                let dir_name = pkg.file_name().to_string_lossy().to_string();
                                if !installed_dirs
                                    .iter()
                                    .any(|d| d.eq_ignore_ascii_case(&dir_name))
                                {
                                    installed_dirs.push(dir_name.clone());
                                }
                                let lib_json = pkg.path().join("library.json");
                                if let Ok(raw_json) = std::fs::read_to_string(&lib_json) {
                                    if let Ok(val) = serde_json::from_str::<Value>(&raw_json) {
                                        if let Some(deps) =
                                            val.get("dependencies").and_then(|d| d.as_array())
                                        {
                                            let dep_names: Vec<String> = deps
                                                .iter()
                                                .filter_map(|d| {
                                                    d.get("name")
                                                        .and_then(|n| n.as_str())
                                                        .or_else(|| d.as_str())
                                                        .map(ToString::to_string)
                                                })
                                                .collect();
                                            dep_map.insert(dir_name.to_lowercase(), dep_names);
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    let mut claimed_subs: std::collections::HashSet<String> = std::collections::HashSet::new();
    let mut groups: Vec<InstalledLibraryGroup> = Vec::new();

    for spec in &primary_specs {
        let name = normalize_lib_name(spec);
        claimed_subs.insert(name.to_lowercase());
        let declared_deps = dep_map.get(&name.to_lowercase()).cloned().unwrap_or_default();
        let mut matched_deps = Vec::new();
        for dep in declared_deps {
            if !dep.eq_ignore_ascii_case(&name)
                && !primary_specs
                    .iter()
                    .any(|p| normalize_lib_name(p).eq_ignore_ascii_case(&dep))
            {
                claimed_subs.insert(dep.to_lowercase());
                matched_deps.push(dep);
            }
        }
        groups.push(InstalledLibraryGroup {
            name,
            spec: spec.clone(),
            is_primary: true,
            dependencies: matched_deps,
        });
    }

    let unclaimed: Vec<String> = installed_dirs
        .into_iter()
        .filter(|d| !claimed_subs.contains(&d.to_lowercase()))
        .collect();

    if !unclaimed.is_empty() {
        if let Some(first) = groups.first_mut() {
            for u in unclaimed {
                if !first.dependencies.iter().any(|d| d.eq_ignore_ascii_case(&u)) {
                    first.dependencies.push(u);
                }
            }
        } else {
            for u in unclaimed {
                groups.push(InstalledLibraryGroup {
                    name: u.clone(),
                    spec: u,
                    is_primary: false,
                    dependencies: Vec::new(),
                });
            }
        }
    }

    Ok(groups)
}
