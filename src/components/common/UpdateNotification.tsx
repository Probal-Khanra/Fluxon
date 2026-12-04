import { useState } from "react";
import { Download, Loader2, Sparkles, X } from "lucide-react";
import { tauriApi } from "@/api/tauri";
import { downloadAndInstallUpdate } from "@/services/updater";
import { useAppStore } from "@/store/useAppStore";

export function UpdateNotification() {
  const availableUpdate = useAppStore((s) => s.availableUpdate);
  const visible = useAppStore((s) => s.updateToastVisible);
  const setVisible = useAppStore((s) => s.setUpdateToastVisible);
  const setAvailableUpdate = useAppStore((s) => s.setAvailableUpdate);
  const settings = useAppStore((s) => s.settings);
  const applySettings = useAppStore((s) => s.applySettings);

  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  if (!availableUpdate || !visible) return null;

  const handleUpdateNow = async () => {
    setInstalling(true);
    setError(null);
    try {
      await downloadAndInstallUpdate(setProgress);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setInstalling(false);
    }
  };

  const handleSkipVersion = async () => {
    const next = { ...settings, skippedUpdateVersion: availableUpdate.version };
    applySettings(next);
    await tauriApi.settings.save(next).catch(() => {});
    setAvailableUpdate(null);
    setVisible(false);
  };

  return (
    <div className="fixed bottom-9 right-4 z-50 w-80 bg-fluxon-surface border border-fluxon-border rounded-md shadow-2xl p-3.5 space-y-2.5">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-fluxon-accent shrink-0" />
          <div>
            <div className="text-xs font-semibold text-fluxon-text">
              Fluxon v{availableUpdate.version} Available
            </div>
            <p className="text-[11px] text-fluxon-muted mt-0.5 line-clamp-2">
              {availableUpdate.notes || "A new release of Fluxon is ready."}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setVisible(false)}
          disabled={installing}
          className="p-0.5 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {installing && (
        <div className="space-y-1">
          <div className="h-1.5 w-full rounded-full bg-fluxon-bg overflow-hidden">
            <div
              className="h-full bg-fluxon-accent transition-all"
              style={{ width: `${Math.max(5, progress)}%` }}
            />
          </div>
          <div className="text-[10px] font-mono text-fluxon-muted text-right">
            Downloading &amp; installing... {progress}%
          </div>
        </div>
      )}

      {error && (
        <div className="text-[11px] font-mono text-fluxon-accent">{error}</div>
      )}

      {!installing && (
        <div className="flex items-center justify-between gap-2 pt-1">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setVisible(false)}
              className="text-[11px] text-fluxon-muted hover:text-fluxon-text"
            >
              Later
            </button>
            <button
              type="button"
              onClick={handleSkipVersion}
              className="text-[11px] text-fluxon-dim hover:text-fluxon-muted"
            >
              Skip Version
            </button>
          </div>

          <button
            type="button"
            onClick={handleUpdateNow}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded bg-fluxon-accent hover:bg-fluxon-accentHover text-white text-xs font-medium"
          >
            {installing ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Download className="w-3 h-3" />
            )}
            <span>Update Now</span>
          </button>
        </div>
      )}
    </div>
  );
}
