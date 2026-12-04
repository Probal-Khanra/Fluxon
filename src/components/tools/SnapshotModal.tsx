import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Archive,
  Check,
  Loader2,
  RotateCcw,
  Save,
  X,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import { useProjectStore } from "@/store/useProjectStore";
import type { SnapshotInfo } from "@/types";

interface SnapshotModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SnapshotModal({ isOpen, onClose }: SnapshotModalProps) {
  const projectPath = useProjectStore((s) => s.projectPath);
  const refreshFileTree = useProjectStore((s) => s.refreshFileTree);

  const [snapshots, setSnapshots] = useState<SnapshotInfo[]>([]);
  const [label, setLabel] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmRestore, setConfirmRestore] = useState<string | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadSnapshots = async () => {
    if (!projectPath) return;
    setLoading(true);
    try {
      const list = await tauriApi.snapshots.list(projectPath);
      setSnapshots(list);
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen && projectPath) {
      setError(null);
      setStatusMsg(null);
      setConfirmRestore(null);
      void loadSnapshots();
    }
  }, [isOpen, projectPath]);

  if (!isOpen) return null;

  const handleSaveSnapshot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectPath) return;
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const info = await tauriApi.snapshots.save(
        projectPath,
        label.trim() || undefined
      );
      setLabel("");
      setStatusMsg(`Saved snapshot: ${info.fileName}`);
      await loadSnapshots();
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async (fileName: string) => {
    if (!projectPath) return;
    setRestoring(true);
    setError(null);
    setStatusMsg(null);
    try {
      await tauriApi.snapshots.restore(projectPath, fileName);
      await refreshFileTree();
      setConfirmRestore(null);
      setStatusMsg(`Restored snapshot ${fileName}`);
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setRestoring(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl bg-fluxon-surface border border-fluxon-border rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[82vh]">
        <div className="px-5 py-3.5 border-b border-fluxon-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Archive className="w-4 h-4 text-fluxon-accent" />
            <h2 className="text-sm font-semibold text-fluxon-text">
              Local Firmware Snapshots
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1">
          <form onSubmit={handleSaveSnapshot} className="flex gap-2">
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Snapshot label (e.g. before-ota-refactor)..."
              className="flex-1 px-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text placeholder:text-fluxon-dim focus:outline-none focus:border-fluxon-accent"
            />
            <button
              type="submit"
              disabled={saving || !projectPath}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-fluxon-accent hover:bg-fluxon-accentHover disabled:opacity-50 text-white text-xs font-medium shrink-0"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>Save Snapshot</span>
            </button>
          </form>

          {confirmRestore && (
            <div className="p-3.5 rounded bg-fluxon-accent/10 border border-fluxon-accent/40 space-y-2.5">
              <div className="flex items-start gap-2 text-xs text-fluxon-text">
                <AlertTriangle className="w-4 h-4 text-fluxon-accent shrink-0 mt-0.5" />
                <span>
                  Restoring{" "}
                  <span className="font-mono font-semibold">
                    {confirmRestore}
                  </span>{" "}
                  will overwrite <span className="font-mono">src/</span>,{" "}
                  <span className="font-mono">include/</span>, and{" "}
                  <span className="font-mono">platformio.ini</span>. Continue?
                </span>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmRestore(null)}
                  disabled={restoring}
                  className="px-2.5 py-1 rounded text-xs text-fluxon-muted hover:text-fluxon-text"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => void handleRestore(confirmRestore)}
                  disabled={restoring}
                  className="inline-flex items-center gap-1 px-3 py-1 rounded bg-fluxon-accent hover:bg-fluxon-accentHover text-white text-xs font-medium"
                >
                  {restoring && <Loader2 className="w-3 h-3 animate-spin" />}
                  <span>Confirm Overwrite</span>
                </button>
              </div>
            </div>
          )}

          <div className="divide-y divide-fluxon-border border border-fluxon-border rounded bg-fluxon-bg">
            {loading ? (
              <div className="p-6 text-center text-xs font-mono text-fluxon-muted">
                Loading snapshots...
              </div>
            ) : snapshots.length === 0 ? (
              <div className="p-6 text-center text-xs font-mono text-fluxon-dim">
                No snapshots saved yet in .fluxon/snapshots/.
              </div>
            ) : (
              snapshots.map((snap) => (
                <div
                  key={snap.fileName}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-mono text-fluxon-text truncate">
                      {snap.fileName}
                    </div>
                    <div className="text-[11px] font-mono text-fluxon-dim mt-0.5">
                      {(snap.sizeBytes / 1024).toFixed(1)} KB
                      {snap.createdAt > 0
                        ? ` · ${new Date(snap.createdAt * 1000).toLocaleString()}`
                        : ""}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setConfirmRestore(snap.fileName)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-xs font-mono text-fluxon-text shrink-0"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Restore</span>
                  </button>
                </div>
              ))
            )}
          </div>

          {error && (
            <div className="px-3 py-2 rounded bg-fluxon-accent/10 border border-fluxon-accent/40 text-xs font-mono text-fluxon-accent">
              {error}
            </div>
          )}
          {statusMsg && (
            <div className="px-3 py-2 rounded bg-fluxon-success/10 border border-fluxon-success/40 text-xs font-mono text-fluxon-success flex items-center gap-2">
              <Check className="w-3.5 h-3.5" />
              <span>{statusMsg}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
