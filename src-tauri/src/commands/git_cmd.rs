use crate::error::FluxonError;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tokio::process::Command;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitFileStatus {
    pub path: String,
    pub status: String,
    pub staged: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitRepoStatus {
    pub is_repo: bool,
    pub branch: String,
    pub files: Vec<GitFileStatus>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GitDiffResult {
    pub path: String,
    pub original: String,
    pub modified: String,
}

async fn run_git(project_path: &str, args: &[&str]) -> Result<(bool, String, String), FluxonError> {
    let mut cmd = Command::new("git");
    cmd.current_dir(project_path).args(args);
    crate::os::apply_no_window_tokio(&mut cmd);

    let output = cmd.output().await.map_err(|e| {
        FluxonError::io("commands::git_cmd", "Failed to execute git (is git installed?)", e)
    })?;

    Ok((
        output.status.success(),
        String::from_utf8_lossy(&output.stdout).to_string(),
        String::from_utf8_lossy(&output.stderr).to_string(),
    ))
}

#[tauri::command]
pub async fn git_status(project_path: String) -> Result<GitRepoStatus, FluxonError> {
    let git_dir = PathBuf::from(&project_path).join(".git");
    if !git_dir.exists() {
        // Also check rev-parse in case project is inside a parent git repo
        let (ok, _, _) = run_git(&project_path, &["rev-parse", "--is-inside-work-tree"])
            .await
            .unwrap_or((false, String::new(), String::new()));
        if !ok {
            return Ok(GitRepoStatus {
                is_repo: false,
                branch: String::new(),
                files: Vec::new(),
            });
        }
    }

    let (branch_ok, branch_out, _) =
        run_git(&project_path, &["rev-parse", "--abbrev-ref", "HEAD"]).await?;
    let branch = if branch_ok {
        branch_out.trim().to_string()
    } else {
        "main".to_string()
    };

    let (ok, stdout, stderr) =
        run_git(&project_path, &["status", "--porcelain=v1", "-uall"]).await?;
    if !ok {
        return Err(FluxonError::new("GIT_STATUS_FAILED", "commands::git_cmd", stderr.trim()));
    }

    let mut files = Vec::new();
    for line in stdout.lines() {
        if line.len() < 4 {
            continue;
        }
        let bytes = line.as_bytes();
        let x = bytes[0] as char;
        let y = bytes[1] as char;
        let raw_path = line[3..].trim();
        let rel_path = if let Some((_, new_p)) = raw_path.split_once(" -> ") {
            new_p.trim().trim_matches('"').to_string()
        } else {
            raw_path.trim_matches('"').to_string()
        };

        if x == '?' && y == '?' {
            files.push(GitFileStatus {
                path: rel_path,
                status: "U".to_string(),
                staged: false,
            });
            continue;
        }

        if x != ' ' {
            files.push(GitFileStatus {
                path: rel_path.clone(),
                status: x.to_string(),
                staged: true,
            });
        }
        if y != ' ' {
            files.push(GitFileStatus {
                path: rel_path,
                status: y.to_string(),
                staged: false,
            });
        }
    }

    Ok(GitRepoStatus {
        is_repo: true,
        branch,
        files,
    })
}

#[tauri::command]
pub async fn git_diff_file(
    project_path: String,
    file_path: String,
    staged: bool,
) -> Result<GitDiffResult, FluxonError> {
    let clean_rel = file_path.replace('\\', "/");
    let head_spec = format!("HEAD:{clean_rel}");
    let (head_ok, head_content, _) = run_git(&project_path, &["show", &head_spec]).await?;
    let original = if head_ok { head_content } else { String::new() };

    let modified = if staged {
        let idx_spec = format!(":{clean_rel}");
        let (idx_ok, idx_content, _) = run_git(&project_path, &["show", &idx_spec]).await?;
        if idx_ok { idx_content } else { String::new() }
    } else {
        let abs = PathBuf::from(&project_path).join(&file_path);
        tokio::fs::read_to_string(&abs).await.unwrap_or_default()
    };

    Ok(GitDiffResult {
        path: file_path,
        original,
        modified,
    })
}

#[tauri::command]
pub async fn git_stage(project_path: String, paths: Vec<String>) -> Result<(), FluxonError> {
    let mut args: Vec<&str> = vec!["add", "--"];
    for p in &paths {
        args.push(p.as_str());
    }
    let (ok, _, stderr) = run_git(&project_path, &args).await?;
    if !ok {
        return Err(FluxonError::new("GIT_STAGE_FAILED", "commands::git_cmd", stderr.trim()));
    }
    Ok(())
}

#[tauri::command]
pub async fn git_unstage(project_path: String, paths: Vec<String>) -> Result<(), FluxonError> {
    let mut args: Vec<&str> = vec!["reset", "HEAD", "--"];
    for p in &paths {
        args.push(p.as_str());
    }
    let (ok, _, stderr) = run_git(&project_path, &args).await?;
    if !ok {
        return Err(FluxonError::new("GIT_UNSTAGE_FAILED", "commands::git_cmd", stderr.trim()));
    }
    Ok(())
}

#[tauri::command]
pub async fn git_commit(project_path: String, message: String) -> Result<String, FluxonError> {
    let trimmed = message.trim();
    if trimmed.is_empty() {
        return Err(FluxonError::new(
            "INVALID_INPUT",
            "commands::git_cmd",
            "Commit message cannot be empty.",
        ));
    }
    let (ok, stdout, stderr) = run_git(&project_path, &["commit", "-m", trimmed]).await?;
    if !ok {
        return Err(FluxonError::new(
            "GIT_COMMIT_FAILED",
            "commands::git_cmd",
            if stderr.trim().is_empty() { stdout.trim() } else { stderr.trim() },
        ));
    }
    Ok(stdout.trim().to_string())
}

#[tauri::command]
pub async fn git_push(project_path: String) -> Result<String, FluxonError> {
    let (ok, stdout, stderr) = run_git(&project_path, &["push"]).await?;
    if !ok {
        return Err(FluxonError::new(
            "GIT_PUSH_FAILED",
            "commands::git_cmd",
            if stderr.trim().is_empty() { stdout.trim() } else { stderr.trim() },
        ));
    }
    Ok(if stderr.trim().is_empty() {
        stdout.trim().to_string()
    } else {
        stderr.trim().to_string()
    })
}

#[tauri::command]
pub async fn git_init(project_path: String) -> Result<(), FluxonError> {
    let (ok, _, stderr) = run_git(&project_path, &["init"]).await?;
    if !ok {
        return Err(FluxonError::new("GIT_INIT_FAILED", "commands::git_cmd", stderr.trim()));
    }
    Ok(())
}
