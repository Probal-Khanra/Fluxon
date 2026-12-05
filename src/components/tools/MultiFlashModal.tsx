import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Cpu,
  Flame,
  Loader2,
  RefreshCw,
  X,
  XCircle,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import { useProjectStore } from "@/store/useProjectStore";
import type { MultiFlashResult, SerialPortInfo } from "@/types";

interface MultiFlashModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function MultiFlashModal({ isOpen, onClose }: MultiFlashModalProps) {
  const projectPath = useProjectStore((s) => s.projectPath);
  const projectMode = useProjectStore((s) => s.projectMode);
  const boardEnv = useProjectStore((s) => s.boardEnv);
  const saveAllDirtyTabs = useProjectStore((s) => s.saveAllDirtyTabs);

  const [ports, setPorts] = useState<SerialPortInfo[]>([]);
  const [selectedPorts, setSelectedPorts] = useState<string[]>([]);
  const [loadingPorts, setLoadingPorts] = useState(false);
  const [flashing, setFlashing] = useState(false);
  const [results, setResults] = useState<MultiFlashResult[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshPorts = useCallback(async () => {
    setLoadingPorts(true);
    setError(null);
    try {
      const list = await tauriApi.serial.listPorts();
      setPorts(list);
      setSelectedPorts((prev) => {
        const valid = prev.filter((p) => list.some((i) => i.portName === p));
        if (valid.length > 0) return valid;
        return list.map((i) => i.portName);
      });
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setLoadingPorts(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      setResults(null);
      void refreshPorts();
    }
  }, [isOpen, refreshPorts]);

  if (!isOpen) return null;

  const togglePort = (portName: string) => {
    setSelectedPorts((prev) =>
      prev.includes(portName)
        ? prev.filter((p) => p !== portName)
        : [...prev, portName]
    );
  };

  const handleFlashAll = async () => {
    if (!projectPath || selectedPorts.length === 0) return;
    setFlashing(true);
    setError(null);
    setResults(null);
    try {
      await saveAllDirtyTabs();
      const res = await tauriApi.build.flashMulti(
        projectPath,
        selectedPorts,
        boardEnv
      );
      setResults(res);
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setFlashing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl bg-fluxon-surface border border-fluxon-border rounded-lg shadow-2xl overflow-hidden flex flex-col">
        <div className="px-5 py-3.5 border-b border-fluxon-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Flame className="w-4 h-4 text-fluxon-accent" />
            <h2 className="text-sm font-semibold text-fluxon-text">
              Multi-Board Synced Flashing
            </h2>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={refreshPorts}
              disabled={loadingPorts || flashing}
              className="h-7 px-2 rounded bg-fluxon-elevated hover:bg-fluxon-border text-xs text-fluxon-muted hover:text-fluxon-text flex items-center gap-1"
            >
              <RefreshCw
                className={`w-3 h-3 ${loadingPorts ? "animate-spin" : ""}`}
              />
              Refresh
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {projectMode !== "cpp" && (
            <div className="px-3 py-2 rounded bg-amber-500/15 border border-amber-500/40 text-xs text-amber-300">
              Multi-Board Synced Flashing is available for C++ (PlatformIO) projects.
            </div>
          )}

          {error && (
            <div className="px-3 py-2 rounded bg-fluxon-error/15 border border-fluxon-error/40 text-xs text-fluxon-error">
              {error}
            </div>
          )}

          <div className="space-y-2">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-fluxon-dim">
              Select Target COM Ports ({selectedPorts.length} selected)
            </div>
            {ports.length === 0 ? (
              <div className="p-4 rounded border border-fluxon-border bg-fluxon-bg/50 text-xs text-fluxon-muted text-center">
                No serial ports detected. Connect two or more boards and click Refresh.
              </div>
            ) : (
              <div className="space-y-1.5 max-h-56 overflow-y-auto">
                {ports.map((p) => {
                  const checked = selectedPorts.includes(p.portName);
                  const res = results?.find((r) => r.port === p.portName);
                  return (
                    <label
                      key={p.portName}
                      className={`p-2.5 rounded border flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                        checked
                          ? "border-fluxon-accent/60 bg-fluxon-elevated/60"
                          : "border-fluxon-border bg-fluxon-bg/40"
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          disabled={flashing}
                          onChange={() => togglePort(p.portName)}
                        />
                        <Cpu className="w-3.5 h-3.5 text-fluxon-accent shrink-0" />
                        <div className="min-w-0">
                          <div className="text-xs font-mono font-semibold text-fluxon-text">
                            {p.portName}
                          </div>
                          <div className="text-[11px] text-fluxon-muted truncate">
                            {p.description || p.manufacturer || "USB Serial Device"}
                          </div>
                        </div>
                      </div>
                      {res && (
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-mono ${
                            res.success ? "text-fluxon-success" : "text-fluxon-error"
                          }`}
                          title={res.error ?? undefined}
                        >
                          {res.success ? (
                            <>
                              <CheckCircle2 className="w-3.5 h-3.5" />
                              OK
                            </>
                          ) : (
                            <>
                              <XCircle className="w-3.5 h-3.5" />
                              Failed
                            </>
                          )}
                        </span>
                      )}
                    </label>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3 border-t border-fluxon-border flex items-center justify-between bg-fluxon-bg/40">
          <span className="text-[11px] text-fluxon-dim">
            Compiles once, then flashes all selected ports in parallel.
          </span>
          <button
            type="button"
            disabled={
              flashing ||
              projectMode !== "cpp" ||
              !projectPath ||
              selectedPorts.length === 0
            }
            onClick={handleFlashAll}
            className="h-8 px-4 rounded bg-fluxon-accent hover:bg-fluxon-accent-hover disabled:opacity-50 text-fluxon-bg font-semibold text-xs flex items-center gap-1.5"
          >
            {flashing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Flame className="w-3.5 h-3.5" />
            )}
            {flashing
              ? `Flashing ${selectedPorts.length} boards...`
              : `Flash ${selectedPorts.length} Board${selectedPorts.length === 1 ? "" : "s"}`}
          </button>
        </div>
      </div>
    </div>
  );
}
