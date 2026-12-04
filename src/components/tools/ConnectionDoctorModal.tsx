import { useEffect, useState } from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Loader2,
  RefreshCw,
  Stethoscope,
  Usb,
  X,
  XCircle,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import type { ConnectionDoctorReport } from "@/types";

interface ConnectionDoctorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ConnectionDoctorModal({
  isOpen,
  onClose,
}: ConnectionDoctorModalProps) {
  const [report, setReport] = useState<ConnectionDoctorReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const runScan = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await tauriApi.diagnostics.runDoctor();
      setReport(data);
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      void runScan();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl bg-fluxon-surface border border-fluxon-border rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-fluxon-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Stethoscope className="w-4 h-4 text-fluxon-accent" />
            <h2 className="text-sm font-semibold text-fluxon-text">
              Board Connection Doctor
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={runScan}
              disabled={loading}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-xs font-mono text-fluxon-text"
            >
              <RefreshCw
                className={`w-3 h-3 ${loading ? "animate-spin" : ""}`}
              />
              <span>Re-scan</span>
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

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {loading && !report ? (
            <div className="py-12 flex items-center justify-center gap-2 text-xs font-mono text-fluxon-muted">
              <Loader2 className="w-4 h-4 animate-spin text-fluxon-accent" />
              <span>Scanning USB serial bridges and COM port locks...</span>
            </div>
          ) : error ? (
            <div className="px-3 py-2 rounded bg-fluxon-accent/10 border border-fluxon-accent/40 text-xs font-mono text-fluxon-accent">
              {error}
            </div>
          ) : report ? (
            <>
              {/* Diagnostic Checklist */}
              <div className="space-y-2">
                <h3 className="text-xs font-mono uppercase tracking-wider text-fluxon-muted font-semibold">
                  Diagnostic Checklist
                </h3>
                <div className="space-y-2">
                  {report.checks.map((check) => (
                    <div
                      key={check.id}
                      className="p-3 rounded bg-fluxon-bg border border-fluxon-border flex items-start justify-between gap-3"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        {check.status === "pass" && (
                          <CheckCircle2 className="w-4 h-4 text-fluxon-success shrink-0 mt-0.5" />
                        )}
                        {check.status === "warn" && (
                          <AlertTriangle className="w-4 h-4 text-fluxon-warning shrink-0 mt-0.5" />
                        )}
                        {check.status === "fail" && (
                          <XCircle className="w-4 h-4 text-fluxon-accent shrink-0 mt-0.5" />
                        )}
                        <div>
                          <div className="text-xs font-semibold text-fluxon-text">
                            {check.title}
                          </div>
                          <p className="text-xs text-fluxon-muted mt-0.5">
                            {check.summary}
                          </p>
                        </div>
                      </div>

                      {check.copyCommand && (
                        <button
                          type="button"
                          onClick={async () => {
                            if (!check.copyCommand) return;
                            await navigator.clipboard.writeText(check.copyCommand);
                            setCopiedId(check.id);
                            window.setTimeout(() => setCopiedId(null), 2000);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-[11px] font-mono text-fluxon-text shrink-0"
                        >
                          {copiedId === check.id ? (
                            <Check className="w-3 h-3 text-fluxon-success" />
                          ) : (
                            <Copy className="w-3 h-3" />
                          )}
                          <span>
                            {copiedId === check.id ? "Copied" : "Copy Fix"}
                          </span>
                        </button>
                      )}

                      {check.actionUrl && check.actionLabel && (
                        <a
                          href={check.actionUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-[11px] font-mono text-fluxon-text shrink-0"
                        >
                          <span>{check.actionLabel}</span>
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Detected Hardware Ports */}
              <div className="space-y-2">
                <h3 className="text-xs font-mono uppercase tracking-wider text-fluxon-muted font-semibold">
                  Detected USB Serial Bridges ({report.ports.length})
                </h3>
                {report.ports.length === 0 ? (
                  <div className="p-4 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-dim text-center">
                    No serial ports currently connected.
                  </div>
                ) : (
                  <div className="divide-y divide-fluxon-border rounded border border-fluxon-border bg-fluxon-bg">
                    {report.ports.map((p) => (
                      <div
                        key={p.portName}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Usb className="w-4 h-4 text-fluxon-muted shrink-0" />
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-mono font-semibold text-fluxon-text">
                                {p.portName}
                              </span>
                              <span className="text-[11px] font-mono text-fluxon-accent">
                                {p.chipFamily}
                              </span>
                              {p.vidPid && (
                                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-fluxon-surface border border-fluxon-border text-fluxon-dim">
                                  {p.vidPid}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-fluxon-muted truncate">
                              {p.description}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono shrink-0 ${
                            p.lockedByOther
                              ? "bg-fluxon-accent/15 text-fluxon-accent border border-fluxon-accent/40"
                              : p.heldByFluxon
                              ? "bg-fluxon-warning/15 text-fluxon-warning border border-fluxon-warning/40"
                              : "bg-fluxon-success/15 text-fluxon-success border border-fluxon-success/40"
                          }`}
                        >
                          {p.lockedByOther
                            ? "Locked by Another App"
                            : p.heldByFluxon
                            ? "Active in Fluxon"
                            : "Available"}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  );
}
