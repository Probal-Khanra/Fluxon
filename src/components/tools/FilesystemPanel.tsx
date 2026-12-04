import { useCallback, useEffect, useState } from "react";
import {
  FilePlus,
  FolderOpen,
  HardDriveUpload,
  Loader2,
  RefreshCw,
  Upload,
  Wrench,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import { useProjectStore } from "@/store/useProjectStore";
import type { FilesystemInfo } from "@/types";

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function FilesystemPanel() {
  const projectPath = useProjectStore((s) => s.projectPath);
  const projectMode = useProjectStore((s) => s.projectMode);
  const selectedPort = useProjectStore((s) => s.selectedPort);
  const boardEnv = useProjectStore((s) => s.boardEnv);
  const setTerminalTab = useProjectStore((s) => s.setTerminalTab);
  const openFile = useProjectStore((s) => s.openFile);
  const refreshFileTree = useProjectStore((s) => s.refreshFileTree);

  const [info, setInfo] = useState<FilesystemInfo | null>(null);
  const [fsType, setFsType] = useState<"littlefs" | "spiffs">("littlefs");
  const [creatingFile, setCreatingFile] = useState(false);
  const [newAssetName, setNewAssetName] = useState("");
  const [busy, setBusy] = useState<"build" | "upload" | "init" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadInfo = useCallback(async () => {
    if (!projectPath) return;
    try {
      const res = await tauriApi.filesystem.inspect(projectPath);
      setInfo(res);
      setFsType(res.filesystemType === "spiffs" ? "spiffs" : "littlefs");
    } catch (err) {
      setError(formatTauriError(err));
    }
  }, [projectPath]);

  useEffect(() => {
    void loadInfo();
  }, [loadInfo]);

  const handleInitData = async (targetFs = fsType) => {
    if (!projectPath) return;
    setBusy("init");
    setError(null);
    try {
      const res = await tauriApi.filesystem.initData(projectPath, targetFs);
      setInfo(res);
      setFsType(targetFs);
      await refreshFileTree();
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleCreateAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!info || !newAssetName.trim()) return;
    const sep = info.dataPath.includes("\\") ? "\\" : "/";
    const rel = newAssetName.trim().replace(/^[/\\]+/, "");
    const targetPath = `${info.dataPath}${sep}${rel}`;
    try {
      await tauriApi.project.createFile(targetPath);
      setNewAssetName("");
      setCreatingFile(false);
      await loadInfo();
      await refreshFileTree();
      const baseName = rel.split(/[/\\]/).pop() || rel;
      await openFile(targetPath, baseName);
    } catch (err) {
      setError(formatTauriError(err));
    }
  };

  const handleBuildFs = async () => {
    if (!projectPath) return;
    setBusy("build");
    setError(null);
    setTerminalTab("build");
    try {
      await tauriApi.filesystem.build(projectPath, boardEnv);
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setBusy(null);
    }
  };

  const handleUploadFs = async () => {
    if (!projectPath) return;
    const targetPort = selectedPort.startsWith("ota:")
      ? selectedPort.slice(4)
      : selectedPort;
    if (!targetPort) {
      setError("Select a COM port or OTA target before uploading.");
      return;
    }
    setBusy("upload");
    setError(null);
    setTerminalTab("build");
    try {
      await tauriApi.filesystem.upload(projectPath, targetPort, boardEnv);
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="h-full w-full bg-fluxon-surface flex flex-col overflow-hidden select-text">
      <div className="h-9 px-3 border-b border-fluxon-border flex items-center justify-between gap-2 shrink-0 select-none">
        <div className="flex items-center gap-2 min-w-0">
          <HardDriveUpload className="w-3.5 h-3.5 text-fluxon-accent shrink-0" />
          <span className="text-xs font-semibold text-fluxon-text truncate">
            Filesystem ({fsType === "spiffs" ? "SPIFFS" : "LittleFS"})
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <select
            value={fsType}
            onChange={(e) => {
              const next = e.target.value === "spiffs" ? "spiffs" : "littlefs";
              setFsType(next);
              if (info?.dataExists) void handleInitData(next);
            }}
            title="Filesystem format in platformio.ini"
            className="px-1.5 py-0.5 rounded bg-fluxon-bg border border-fluxon-border text-[11px] font-mono text-fluxon-text focus:outline-none"
          >
            <option value="littlefs">LittleFS</option>
            <option value="spiffs">SPIFFS</option>
          </select>
          <button
            type="button"
            onClick={() => void loadInfo()}
            title="Refresh data/ folder"
            className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="p-3 overflow-y-auto space-y-3 flex-1">
        {projectMode !== "cpp" ? (
          <div className="p-4 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-muted">
            LittleFS / SPIFFS image uploader is available for C++ (PlatformIO) projects.
          </div>
        ) : !info?.dataExists ? (
          <div className="p-4 rounded bg-fluxon-bg border border-fluxon-border space-y-3">
            <div className="text-xs text-fluxon-text font-medium">
              No <code className="font-mono text-fluxon-accent">data/</code> folder found
            </div>
            <p className="text-[11px] text-fluxon-muted leading-relaxed">
              Initialize <code className="font-mono">data/</code> and configure{" "}
              <code className="font-mono">board_build.filesystem = {fsType}</code>{" "}
              in <code className="font-mono">platformio.ini</code> to upload web assets, JSON configs, or certificates.
            </p>
            <button
              type="button"
              onClick={() => void handleInitData(fsType)}
              disabled={busy !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-fluxon-accent hover:bg-fluxon-accentHover disabled:opacity-50 text-xs font-medium text-white"
            >
              {busy === "init" && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              <span>Initialize data/ Folder</span>
            </button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-mono text-fluxon-muted">
                {info.files.length} {info.files.length === 1 ? "file" : "files"} ·{" "}
                <span className="text-fluxon-text">
                  {formatBytes(info.totalBytes)}
                </span>
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setCreatingFile((p) => !p)}
                  title="New Asset File in data/"
                  className="inline-flex items-center gap-1 px-2 py-1 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-[11px] font-mono text-fluxon-text"
                >
                  <FilePlus className="w-3 h-3" />
                  <span>New Asset</span>
                </button>
                <button
                  type="button"
                  onClick={() => void tauriApi.project.revealInExplorer(info.dataPath)}
                  title="Open data/ folder in Explorer"
                  className="p-1 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-fluxon-muted hover:text-fluxon-text"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {creatingFile && (
              <form onSubmit={handleCreateAsset} className="flex gap-1.5">
                <input
                  type="text"
                  autoFocus
                  value={newAssetName}
                  onChange={(e) => setNewAssetName(e.target.value)}
                  placeholder="index.html or config.json"
                  className="flex-1 px-2 py-1 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
                <button
                  type="submit"
                  className="px-2.5 py-1 rounded bg-fluxon-accent text-white text-xs font-mono"
                >
                  Create
                </button>
              </form>
            )}

            <div className="border border-fluxon-border rounded bg-fluxon-bg divide-y divide-fluxon-border">
              {info.files.length === 0 ? (
                <div className="p-5 text-center text-xs font-mono text-fluxon-dim">
                  data/ folder is empty. Add assets above to build an image.
                </div>
              ) : (
                info.files.map((f) => (
                  <button
                    key={f.path}
                    type="button"
                    onClick={() => void openFile(f.path, f.name)}
                    className="w-full text-left px-3 py-2 flex items-center justify-between gap-2 hover:bg-fluxon-elevated/50 transition-colors"
                  >
                    <span className="text-xs font-mono text-fluxon-text truncate">
                      {f.relativePath}
                    </span>
                    <span className="text-[11px] font-mono text-fluxon-dim shrink-0">
                      {formatBytes(f.sizeBytes)}
                    </span>
                  </button>
                ))
              )}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => void handleBuildFs()}
                disabled={busy !== null}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border disabled:opacity-50 text-xs font-medium text-fluxon-text"
              >
                {busy === "build" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wrench className="w-3.5 h-3.5" />
                )}
                <span>Build Image</span>
              </button>
              <button
                type="button"
                onClick={() => void handleUploadFs()}
                disabled={busy !== null}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-fluxon-accent hover:bg-fluxon-accentHover disabled:opacity-50 text-xs font-medium text-white"
              >
                {busy === "upload" ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                <span>Upload FS</span>
              </button>
            </div>
          </>
        )}

        {error && (
          <div className="px-3 py-2 rounded bg-fluxon-accent/10 border border-fluxon-accent/40 text-xs font-mono text-fluxon-accent">
            {error}
          </div>
        )}
      </div>
    </div>
  );
}
