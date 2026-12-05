import { useCallback, useEffect, useState } from "react";
import { DiffEditor } from "@monaco-editor/react";
import {
  Check,
  Eye,
  GitBranch,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import { detectLanguage, useProjectStore } from "@/store/useProjectStore";
import type { GitDiffResult, GitRepoStatus } from "@/types";

const STATUS_COLORS: Record<string, string> = {
  M: "text-amber-400",
  A: "text-fluxon-success",
  U: "text-fluxon-success",
  D: "text-fluxon-error",
  R: "text-sky-400",
};

export function GitPanel() {
  const projectPath = useProjectStore((s) => s.projectPath);

  const [status, setStatus] = useState<GitRepoStatus | null>(null);
  const [loading, setLoading] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [commitMsg, setCommitMsg] = useState("");
  const [diffView, setDiffView] = useState<GitDiffResult | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshStatus = useCallback(async () => {
    if (!projectPath) return;
    setLoading(true);
    setError(null);
    try {
      const res = await tauriApi.git.status(projectPath);
      setStatus(res);
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setLoading(false);
    }
  }, [projectPath]);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  const runAction = async (label: string, fn: () => Promise<void>) => {
    setBusyAction(label);
    setError(null);
    setNotice(null);
    try {
      await fn();
      await refreshStatus();
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setBusyAction(null);
    }
  };

  const handleOpenDiff = async (filePath: string, staged: boolean) => {
    if (!projectPath) return;
    setError(null);
    try {
      const diff = await tauriApi.git.diffFile(projectPath, filePath, staged);
      setDiffView(diff);
    } catch (err) {
      setError(formatTauriError(err));
    }
  };

  if (!projectPath) {
    return (
      <div className="h-full w-full bg-fluxon-surface flex items-center justify-center p-4 text-xs text-fluxon-muted">
        Open a project to use Git &amp; Diff Viewer.
      </div>
    );
  }

  const stagedFiles = status?.files.filter((f) => f.staged) ?? [];
  const unstagedFiles = status?.files.filter((f) => !f.staged) ?? [];

  return (
    <div className="h-full w-full bg-fluxon-surface flex flex-col overflow-hidden text-xs">
      <div className="px-3 py-2.5 border-b border-fluxon-border flex items-center justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <GitBranch className="w-3.5 h-3.5 text-fluxon-accent shrink-0" />
          <span className="font-semibold text-fluxon-text">Source Control</span>
          {status?.isRepo && (
            <span className="px-1.5 py-0.5 rounded bg-fluxon-bg border border-fluxon-border text-[10px] font-mono text-fluxon-accent truncate">
              {status.branch}
            </span>
          )}
        </div>
        <button
          type="button"
          onClick={refreshStatus}
          disabled={loading}
          title="Refresh Git status"
          className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      {error && (
        <div className="mx-3 mt-2 px-2.5 py-1.5 rounded bg-fluxon-error/15 border border-fluxon-error/40 text-[11px] text-fluxon-error">
          {error}
        </div>
      )}
      {notice && (
        <div className="mx-3 mt-2 px-2.5 py-1.5 rounded bg-fluxon-success/15 border border-fluxon-success/40 text-[11px] text-fluxon-success">
          {notice}
        </div>
      )}

      {status && !status.isRepo ? (
        <div className="p-4 space-y-3">
          <p className="text-xs text-fluxon-muted">
            This project is not yet a Git repository.
          </p>
          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() =>
              runAction("init", async () => {
                await tauriApi.git.init(projectPath);
                setNotice("Initialized empty Git repository.");
              })
            }
            className="h-8 px-3 rounded bg-fluxon-accent hover:bg-fluxon-accent-hover text-fluxon-bg font-semibold text-xs flex items-center gap-1.5"
          >
            {busyAction === "init" && (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            )}
            Initialize Git Repository
          </button>
        </div>
      ) : (
        <>
          <div className="p-3 border-b border-fluxon-border space-y-2 bg-fluxon-bg/30">
            <textarea
              value={commitMsg}
              onChange={(e) => setCommitMsg(e.target.value)}
              rows={2}
              placeholder="Commit message..."
              className="w-full p-2 rounded bg-fluxon-bg border border-fluxon-border text-xs text-fluxon-text resize-none focus:outline-none focus:border-fluxon-accent"
            />
            <div className="flex gap-1.5">
              <button
                type="button"
                disabled={!commitMsg.trim() || stagedFiles.length === 0 || busyAction !== null}
                onClick={() =>
                  runAction("commit", async () => {
                    await tauriApi.git.commit(projectPath, commitMsg);
                    setCommitMsg("");
                    setNotice("Committed staged changes.");
                  })
                }
                className="flex-1 h-7 px-2.5 rounded bg-fluxon-accent hover:bg-fluxon-accent-hover disabled:opacity-45 text-fluxon-bg font-semibold flex items-center justify-center gap-1"
              >
                {busyAction === "commit" ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Check className="w-3 h-3" />
                )}
                Commit ({stagedFiles.length})
              </button>
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={() =>
                  runAction("push", async () => {
                    const out = await tauriApi.git.push(projectPath);
                    setNotice(out || "Pushed to remote.");
                  })
                }
                className="h-7 px-2.5 rounded bg-fluxon-elevated hover:bg-fluxon-border disabled:opacity-45 text-fluxon-text flex items-center gap-1"
                title="Push to remote"
              >
                {busyAction === "push" ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Upload className="w-3 h-3" />
                )}
                Push
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-4">
            {/* Staged Changes */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-fluxon-dim">
                  Staged Changes ({stagedFiles.length})
                </span>
              </div>
              {stagedFiles.length === 0 ? (
                <div className="text-[11px] text-fluxon-dim italic">
                  No staged files.
                </div>
              ) : (
                <div className="space-y-1">
                  {stagedFiles.map((f) => (
                    <div
                      key={`staged-${f.path}`}
                      className="px-2 py-1 rounded bg-fluxon-bg/60 hover:bg-fluxon-elevated/60 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => void handleOpenDiff(f.path, true)}
                        className="flex-1 text-left truncate font-mono text-[11px] text-fluxon-text"
                        title={`View diff: ${f.path}`}
                      >
                        {f.path}
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className={`text-[10px] font-mono font-bold ${
                            STATUS_COLORS[f.status] ?? "text-fluxon-muted"
                          }`}
                        >
                          {f.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleOpenDiff(f.path, true)}
                          title="View Diff"
                          className="p-0.5 rounded hover:bg-fluxon-border text-fluxon-muted hover:text-fluxon-text"
                        >
                          <Eye className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(`unstage-${f.path}`, () =>
                              tauriApi.git.unstage(projectPath, [f.path])
                            )
                          }
                          title="Unstage"
                          className="p-0.5 rounded hover:bg-fluxon-border text-fluxon-muted hover:text-fluxon-text"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Unstaged Changes */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-fluxon-dim">
                  Changes ({unstagedFiles.length})
                </span>
                {unstagedFiles.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      void runAction("stage-all", () =>
                        tauriApi.git.stage(projectPath, ["."])
                      )
                    }
                    className="text-[10px] font-mono text-fluxon-accent hover:underline"
                  >
                    Stage All
                  </button>
                )}
              </div>
              {unstagedFiles.length === 0 ? (
                <div className="text-[11px] text-fluxon-dim italic">
                  Working tree clean.
                </div>
              ) : (
                <div className="space-y-1">
                  {unstagedFiles.map((f) => (
                    <div
                      key={`unstaged-${f.path}`}
                      className="px-2 py-1 rounded bg-fluxon-bg/60 hover:bg-fluxon-elevated/60 flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => void handleOpenDiff(f.path, false)}
                        className="flex-1 text-left truncate font-mono text-[11px] text-fluxon-text"
                        title={`View diff: ${f.path}`}
                      >
                        {f.path}
                      </button>
                      <div className="flex items-center gap-1 shrink-0">
                        <span
                          className={`text-[10px] font-mono font-bold ${
                            STATUS_COLORS[f.status] ?? "text-fluxon-muted"
                          }`}
                        >
                          {f.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleOpenDiff(f.path, false)}
                          title="View Diff"
                          className="p-0.5 rounded hover:bg-fluxon-border text-fluxon-muted hover:text-fluxon-text"
                        >
                          <Eye className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void runAction(`stage-${f.path}`, () =>
                              tauriApi.git.stage(projectPath, [f.path])
                            )
                          }
                          title="Stage"
                          className="p-0.5 rounded hover:bg-fluxon-border text-fluxon-muted hover:text-fluxon-text"
                        >
                          <Plus className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {diffView && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-6">
          <div className="w-full max-w-5xl h-[82vh] bg-fluxon-surface border border-fluxon-border rounded-lg shadow-2xl overflow-hidden flex flex-col">
            <div className="px-4 py-2.5 border-b border-fluxon-border flex items-center justify-between">
              <span className="text-xs font-mono font-semibold text-fluxon-text">
                Diff: {diffView.path}
              </span>
              <button
                type="button"
                onClick={() => setDiffView(null)}
                className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0">
              <DiffEditor
                original={diffView.original}
                modified={diffView.modified}
                language={detectLanguage(diffView.path)}
                theme="vs-dark"
                options={{
                  readOnly: true,
                  renderSideBySide: true,
                  minimap: { enabled: false },
                  fontSize: 12,
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
