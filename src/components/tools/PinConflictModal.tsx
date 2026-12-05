import { useCallback, useEffect, useState } from "react";
import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  ShieldAlert,
  X,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import {
  analyzePinConflicts,
  type PinScanReport,
} from "@/services/pinConflictChecker";
import { useProjectStore } from "@/store/useProjectStore";
import type { FileNode } from "@/types";

interface PinConflictModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SOURCE_EXTS = [".cpp", ".c", ".h", ".hpp", ".ino", ".py"];

function collectSourceFiles(nodes: FileNode[]): FileNode[] {
  const out: FileNode[] = [];
  const walk = (list: FileNode[]) => {
    for (const n of list) {
      if (n.isDir) {
        if (
          n.name === ".pio" ||
          n.name === "build" ||
          n.name === ".git" ||
          n.name === "node_modules"
        ) {
          continue;
        }
        if (n.children) walk(n.children);
      } else if (SOURCE_EXTS.some((ext) => n.name.toLowerCase().endsWith(ext))) {
        out.push(n);
      }
    }
  };
  walk(nodes);
  return out;
}

export function PinConflictModal({ isOpen, onClose }: PinConflictModalProps) {
  const projectPath = useProjectStore((s) => s.projectPath);
  const projectMode = useProjectStore((s) => s.projectMode);
  const fileTree = useProjectStore((s) => s.fileTree);
  const openTabs = useProjectStore((s) => s.openTabs);
  const jumpToLocation = useProjectStore((s) => s.jumpToLocation);

  const [report, setReport] = useState<PinScanReport | null>(null);
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runScan = useCallback(async () => {
    if (!projectPath) return;
    setScanning(true);
    setError(null);
    try {
      let boardId: string | undefined;
      if (projectMode === "cpp") {
        try {
          const pio = await tauriApi.config.readPio(projectPath);
          boardId = pio.board;
        } catch {
          // fall back to default board if platformio.ini missing
        }
      }

      const nodes = collectSourceFiles(fileTree);
      const tabContentMap = new Map(openTabs.map((t) => [t.path, t.content]));

      const sources = await Promise.all(
        nodes.map(async (node) => {
          const cached = tabContentMap.get(node.path);
          if (cached !== undefined) {
            return { path: node.path, content: cached };
          }
          const content = await tauriApi.project.readFile(node.path);
          return { path: node.path, content };
        })
      );

      setReport(analyzePinConflicts(sources, boardId));
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setScanning(false);
    }
  }, [projectPath, projectMode, fileTree, openTabs]);

  useEffect(() => {
    if (isOpen && projectPath) {
      void runScan();
    }
  }, [isOpen, projectPath, runScan]);

  if (!isOpen) return null;

  const handleJump = async (filePath: string, line: number) => {
    await jumpToLocation(filePath, line);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl bg-fluxon-surface border border-fluxon-border rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[84vh]">
        <div className="px-5 py-3.5 border-b border-fluxon-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="w-4 h-4 text-fluxon-accent" />
            <h2 className="text-sm font-semibold text-fluxon-text">
              Pin Conflict & Boot Hazard Checker
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={runScan}
              disabled={scanning || !projectPath}
              className="h-7 px-2.5 rounded bg-fluxon-elevated hover:bg-fluxon-border disabled:opacity-50 text-xs text-fluxon-text flex items-center gap-1"
            >
              <RefreshCw className={`w-3 h-3 ${scanning ? "animate-spin" : ""}`} />
              Rescan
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

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {!projectPath && (
            <div className="text-xs text-fluxon-muted">
              Open a project to scan its source files for pin conflicts.
            </div>
          )}

          {error && (
            <div className="px-3 py-2 rounded bg-fluxon-error/15 border border-fluxon-error/40 text-xs text-fluxon-error">
              {error}
            </div>
          )}

          {scanning && (
            <div className="flex items-center gap-2 text-xs text-fluxon-muted py-6 justify-center">
              <Loader2 className="w-4 h-4 animate-spin text-fluxon-accent" />
              Scanning source files against board pinout...
            </div>
          )}

          {!scanning && report && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded border border-fluxon-border bg-fluxon-bg/60 text-xs">
                <div>
                  <span className="font-semibold text-fluxon-text">
                    {report.boardName}
                  </span>
                  <span className="ml-2 text-fluxon-dim font-mono">
                    ({report.mcu})
                  </span>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-mono text-fluxon-muted">
                  <span>{report.scannedFiles} files</span>
                  <span>{report.totalUsages} pin references</span>
                  <span>{report.findings.length} alerts</span>
                </div>
              </div>

              {report.findings.length === 0 ? (
                <div className="p-4 rounded border border-fluxon-success/40 bg-fluxon-success/10 flex items-center gap-2.5 text-xs text-fluxon-success">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  No pin collisions or boot-strapping hazards detected across your source files.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {report.findings.map((finding) => (
                    <div
                      key={finding.id}
                      className={`p-3 rounded border text-xs ${
                        finding.severity === "error"
                          ? "border-fluxon-error/40 bg-fluxon-error/10"
                          : "border-amber-500/40 bg-amber-500/10"
                      }`}
                    >
                      <div className="flex items-center gap-2 font-semibold text-fluxon-text">
                        {finding.severity === "error" ? (
                          <AlertOctagon className="w-4 h-4 text-fluxon-error shrink-0" />
                        ) : (
                          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                        )}
                        {finding.title}
                      </div>
                      <p className="text-[11px] text-fluxon-muted mt-1">
                        {finding.detail}
                      </p>
                      <div className="mt-2 space-y-1">
                        {finding.usages.map((u, idx) => (
                          <button
                            key={`${u.filePath}:${u.line}:${idx}`}
                            type="button"
                            onClick={() => handleJump(u.filePath, u.line)}
                            className="w-full text-left px-2 py-1 rounded bg-fluxon-bg/70 hover:bg-fluxon-elevated flex items-center justify-between gap-2 text-[11px] font-mono"
                          >
                            <span className="text-fluxon-accent truncate">
                              {u.role} · {u.snippet}
                            </span>
                            <span className="text-fluxon-dim shrink-0">
                              {u.filePath.split(/[/\\]/).pop()}:{u.line}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {report.usages.length > 0 && (
                <div>
                  <h3 className="text-[11px] font-semibold uppercase tracking-wider text-fluxon-dim mb-2">
                    Detected Pin References
                  </h3>
                  <div className="border border-fluxon-border rounded overflow-hidden divide-y divide-fluxon-border/60">
                    {report.usages.map((u, idx) => (
                      <button
                        key={`${u.filePath}:${u.line}:row:${idx}`}
                        type="button"
                        onClick={() => handleJump(u.filePath, u.line)}
                        className="w-full text-left px-3 py-1.5 bg-fluxon-bg/40 hover:bg-fluxon-elevated/50 flex items-center justify-between gap-2 text-[11px] font-mono"
                      >
                        <span className="text-fluxon-text">
                          Pin {u.pinKey}{" "}
                          <span className="text-fluxon-muted">({u.role})</span>
                        </span>
                        <span className="text-fluxon-dim">
                          {u.filePath.split(/[/\\]/).pop()}:{u.line}
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
