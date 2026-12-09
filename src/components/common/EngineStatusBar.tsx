import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronUp,
  Copy,
  Download,
  Loader2,
  RefreshCw,
  Settings,
  Sparkles,
  Stethoscope,
  Usb,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import { ConnectionDoctorModal } from "@/components/tools/ConnectionDoctorModal";
import { lspClient } from "@/services/lspClient";
import { useAppStore } from "@/store/useAppStore";
import { useProjectStore } from "@/store/useProjectStore";

export function EngineStatusBar() {
  const engineStatus = useAppStore((s) => s.engineStatus);
  const engineInfo = useAppStore((s) => s.engineInfo);
  const bootstrapProgress = useAppStore((s) => s.bootstrapProgress);
  const setEngineStatus = useAppStore((s) => s.setEngineStatus);
  const setEngineInfo = useAppStore((s) => s.setEngineInfo);
  const setBootstrapProgress = useAppStore((s) => s.setBootstrapProgress);
  const ports = useAppStore((s) => s.ports);
  const setPorts = useAppStore((s) => s.setPorts);
  const lspState = useAppStore((s) => s.lspState);
  const clangdStatus = useAppStore((s) => s.clangdStatus);
  const availableUpdate = useAppStore((s) => s.availableUpdate);
  const setUpdateToastVisible = useAppStore((s) => s.setUpdateToastVisible);
  const view = useAppStore((s) => s.view);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const cursorPosition = useAppStore((s) => s.cursorPosition);
  const projectPath = useProjectStore((s) => s.projectPath);
  const projectName = useProjectStore((s) => s.projectName);
  const projectMode = useProjectStore((s) => s.projectMode);
  const activeTabPath = useProjectStore((s) => s.activeTabPath);
  const buildState = useProjectStore((s) => s.buildState);

  const [portsOpen, setPortsOpen] = useState(false);
  const [lspOpen, setLspOpen] = useState(false);
  const [copiedWinget, setCopiedWinget] = useState(false);
  const [refreshingPorts, setRefreshingPorts] = useState(false);
  const [doctorOpen, setDoctorOpen] = useState(false);
  const [toolchainSync, setToolchainSync] = useState<{
    status: "syncing" | "ready" | "error";
    message: string;
  } | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const refreshPorts = async () => {
    setRefreshingPorts(true);
    try {
      const detected = await tauriApi.serial.listPorts();
      setPorts(detected);
    } catch {
      // Ignore transient enumeration errors
    } finally {
      setRefreshingPorts(false);
    }
  };

  useEffect(() => {
    let unlisten: (() => void) | undefined;

    const init = async () => {
      try {
        const status = await tauriApi.engine.checkStatus();
        setEngineInfo(status);
      } catch (err) {
        setEngineStatus("error");
        setBootstrapProgress({
          step: "error",
          message: formatTauriError(err),
          percent: 0,
        });
      }

      unlisten = await tauriApi.engine.onBootstrapProgress((progress) => {
        setBootstrapProgress(progress);
        if (progress.step === "complete") {
          tauriApi.engine.checkStatus().then(setEngineInfo).catch(() => {});
        } else if (progress.step === "error") {
          setEngineStatus("error");
        } else {
          setEngineStatus("installing");
        }
      });
    };

    void init();
    void refreshPorts();

    const interval = window.setInterval(() => {
      void refreshPorts();
    }, 3500);

    let unlistenSync: (() => void) | undefined;
    let hideTimer: number | undefined;
    void tauriApi.engine
      .onToolchainSync((ev) => {
        setToolchainSync(ev);
        if (hideTimer) window.clearTimeout(hideTimer);
        if (ev.status === "ready" || ev.status === "error") {
          hideTimer = window.setTimeout(() => setToolchainSync(null), 4000);
        }
      })
      .then((fn) => {
        unlistenSync = fn;
      });

    return () => {
      window.clearInterval(interval);
      if (hideTimer) window.clearTimeout(hideTimer);
      if (unlisten) unlisten();
      if (unlistenSync) unlistenSync();
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setPortsOpen(false);
        setLspOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleInstall = async () => {
    setEngineStatus("installing");
    setBootstrapProgress({
      step: "starting",
      message: "Starting engine installation...",
      percent: 5,
    });
    try {
      const status = await tauriApi.engine.startBootstrap();
      setEngineInfo(status);
    } catch (err) {
      setEngineStatus("error");
      setBootstrapProgress({
        step: "error",
        message: formatTauriError(err),
        percent: 0,
      });
    }
  };

  const progressPercent = bootstrapProgress?.percent ?? 0;
  const progressMessage =
    bootstrapProgress?.message || engineInfo.message || "Checking engine...";

  const activeBreadcrumb = (() => {
    if (view !== "workspace" || !projectPath || !activeTabPath) return null;
    const normProj = projectPath.replace(/\\/g, "/").replace(/\/+$/, "");
    const normTab = activeTabPath.replace(/\\/g, "/");
    const rel = normTab.toLowerCase().startsWith(normProj.toLowerCase())
      ? normTab.slice(normProj.length).replace(/^\/+/, "")
      : normTab.split("/").pop() || normTab;
    return [projectName || "Project", ...rel.split("/")].join(" / ");
  })();

  return (
    <footer className="h-6 px-3 bg-fluxon-surface border-t border-fluxon-border flex items-center justify-between text-[11px] font-mono text-fluxon-muted select-none shrink-0">
      {/* Left: Active breadcrumb + only visible when building/bootstrapping/error/update */}
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {activeBreadcrumb && (
          <span className="truncate text-fluxon-dim max-w-[320px]">
            {activeBreadcrumb}
          </span>
        )}

        {buildState !== "idle" && (
          <div className="flex items-center gap-1.5 text-fluxon-text shrink-0">
            <Loader2 className="w-3 h-3 animate-spin text-fluxon-accent" />
            <span>
              {buildState === "compiling" ? "Compiling..." : "Flashing..."}
            </span>
          </div>
        )}

        {engineStatus === "installing" && (
          <div className="flex items-center gap-2.5 min-w-0 flex-1 max-w-xl">
            <div className="flex items-center gap-1.5 text-fluxon-text shrink-0">
              <Loader2 className="w-3 h-3 animate-spin text-fluxon-accent" />
              <span>Installing</span>
              <span className="text-fluxon-accent tabular-nums">
                {progressPercent}%
              </span>
            </div>
            <div className="w-24 h-1 bg-fluxon-elevated rounded-full overflow-hidden shrink-0">
              <div
                className="h-full bg-fluxon-accent transition-all duration-300"
                style={{ width: `${Math.max(4, Math.min(100, progressPercent))}%` }}
              />
            </div>
            <span className="truncate text-fluxon-dim text-[11px]">
              {progressMessage}
            </span>
          </div>
        )}

        {(engineStatus === "missing" || engineStatus === "error") && (
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-1.5 h-1.5 rounded-full bg-fluxon-accent shrink-0" />
            <span className="text-fluxon-text truncate">
              {engineStatus === "error"
                ? `Engine Error: ${progressMessage}`
                : "Setup Required"}
            </span>
            <button
              type="button"
              onClick={handleInstall}
              className="inline-flex items-center gap-1 px-2 py-0.2 rounded hover:bg-fluxon-elevated text-fluxon-accent text-[11px] font-sans font-medium transition-colors shrink-0"
            >
              <Download className="w-3 h-3" />
              <span>{engineStatus === "error" ? "Retry" : "Install"}</span>
            </button>
          </div>
        )}

        {availableUpdate && (
          <button
            type="button"
            onClick={() => setUpdateToastVisible(true)}
            title="Click to view update details"
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-fluxon-accent/15 text-fluxon-accent hover:bg-fluxon-accent/25 text-[11px] transition-colors"
          >
            <Download className="w-3 h-3" />
            <span>Update v{availableUpdate.version}</span>
          </button>
        )}
      </div>

      {/* Right: Context-aware status indicators & live COM ports */}
      <div className="relative flex items-center gap-1.5 shrink-0" ref={dropdownRef}>
        {toolchainSync && (
          <span
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono ${
              toolchainSync.status === "syncing"
                ? "bg-amber-500/15 text-amber-400"
                : toolchainSync.status === "ready"
                  ? "bg-fluxon-success/15 text-fluxon-success"
                  : "bg-fluxon-elevated text-fluxon-muted"
            }`}
          >
            {toolchainSync.status === "syncing" ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Check className="w-3 h-3" />
            )}
            <span>{toolchainSync.message}</span>
          </span>
        )}
        {view === "workspace" && (
          <>
            <button
              type="button"
              onClick={() => {
                setLspOpen((prev) => !prev);
                setPortsOpen(false);
              }}
              title="IntelliSense (clangd) Status"
              className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text transition-colors"
            >
              <Sparkles
                className={`w-3 h-3 ${
                  lspState === "ready"
                    ? "text-fluxon-success"
                    : lspState === "indexing"
                    ? "text-fluxon-warning animate-pulse"
                    : lspState === "missing" || lspState === "error"
                    ? "text-fluxon-accent"
                    : "text-fluxon-dim"
                }`}
              />
              <span className="text-[11px]">
                {lspState === "ready"
                  ? "LSP: Ready"
                  : lspState === "indexing"
                  ? "LSP: Indexing..."
                  : lspState === "missing"
                  ? "No clangd"
                  : lspState === "error"
                  ? "LSP: Error"
                  : "LSP: Idle"}
              </span>
            </button>

            {lspOpen && (
              <div className="absolute bottom-full right-24 mb-1.5 w-80 bg-fluxon-surface border border-fluxon-border rounded-md shadow-2xl overflow-hidden z-50 p-3 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-sans font-semibold uppercase tracking-wider text-fluxon-muted">
                    C/C++ IntelliSense (clangd)
                  </span>
                  <span className="text-[10px] font-mono text-fluxon-dim">
                    {clangdStatus?.available ? "Installed" : "Not Found"}
                  </span>
                </div>

                {clangdStatus?.available ? (
                  <>
                    <div className="text-[11px] font-mono text-fluxon-muted truncate">
                      {clangdStatus.version || clangdStatus.path}
                    </div>
                    {projectPath && projectMode === "cpp" && (
                      <button
                        type="button"
                        onClick={() => {
                          setLspOpen(false);
                          void lspClient.startForProject(projectPath, false);
                        }}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-xs font-sans font-medium text-fluxon-text"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Regenerate compile_commands.json</span>
                      </button>
                    )}
                  </>
                ) : (
                  <div className="space-y-2">
                    <p className="text-xs font-sans text-fluxon-muted">
                      Install LLVM <span className="font-mono text-fluxon-text">clangd</span> on Windows for C/C++ autocomplete and diagnostics:
                    </p>
                    <div className="flex items-center gap-1.5 bg-fluxon-bg border border-fluxon-border rounded px-2.5 py-1.5">
                      <code className="text-[11px] font-mono text-fluxon-text flex-1 truncate">
                        winget install LLVM.LLVM
                      </code>
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText("winget install LLVM.LLVM");
                          setCopiedWinget(true);
                          window.setTimeout(() => setCopiedWinget(false), 2000);
                        }}
                        className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
                        title="Copy command"
                      >
                        {copiedWinget ? (
                          <Check className="w-3 h-3 text-fluxon-success" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {view === "hub" && (
          <button
            type="button"
            onClick={() => setDoctorOpen(true)}
            title="Board Connection Doctor"
            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text transition-colors"
          >
            <Stethoscope className="w-3.5 h-3.5" />
          </button>
        )}

        {view === "workspace" && activeTabPath && (
          <span className="text-[11px] text-fluxon-dim tabular-nums px-1.5">
            Ln {cursorPosition.line}, Col {cursorPosition.column}
          </span>
        )}

        <button
          type="button"
          onClick={() => setActiveModal("settings")}
          title="Settings & Themes"
          className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text transition-colors"
        >
          <Settings className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={refreshPorts}
          title="Refresh serial ports"
          className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text transition-colors"
        >
          <RefreshCw
            className={`w-3 h-3 ${refreshingPorts ? "animate-spin" : ""}`}
          />
        </button>

        <button
          type="button"
          onClick={() => setPortsOpen((prev) => !prev)}
          className="flex items-center gap-1.5 px-2 py-0.5 rounded hover:bg-fluxon-elevated text-fluxon-text transition-colors"
        >
          <Usb
            className={`w-3.5 h-3.5 ${
              ports.length > 0 ? "text-fluxon-success" : "text-fluxon-dim"
            }`}
          />
          <span className="tabular-nums">
            {ports.length} {ports.length === 1 ? "COM Port" : "COM Ports"}
          </span>
          <ChevronUp
            className={`w-3 h-3 text-fluxon-muted transition-transform ${
              portsOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        {portsOpen && (
          <div className="absolute bottom-full right-0 mb-1.5 w-80 bg-fluxon-surface border border-fluxon-border rounded-md shadow-2xl overflow-hidden z-50">
            <div className="px-3 py-2 border-b border-fluxon-border flex items-center justify-between bg-fluxon-elevated/60">
              <span className="text-[11px] font-sans font-semibold uppercase tracking-wider text-fluxon-muted">
                Detected Serial Ports
              </span>
              <span className="text-[11px] text-fluxon-dim">
                {ports.length} connected
              </span>
            </div>
            {ports.length === 0 ? (
              <div className="px-3 py-4 text-center text-fluxon-dim text-xs font-sans">
                No USB serial devices detected. Plug in a board to see it here.
              </div>
            ) : (
              <ul className="max-h-52 overflow-y-auto divide-y divide-fluxon-border">
                {ports.map((port) => (
                  <li
                    key={port.portName}
                    className="px-3 py-2 hover:bg-fluxon-elevated/60 transition-colors"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-fluxon-text">
                        {port.portName}
                      </span>
                      {port.vid !== null && port.pid !== null && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-fluxon-bg border border-fluxon-border text-fluxon-muted">
                          {port.vid.toString(16).toUpperCase().padStart(4, "0")}:
                          {port.pid.toString(16).toUpperCase().padStart(4, "0")}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] font-sans text-fluxon-muted truncate mt-0.5">
                      {port.description}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <ConnectionDoctorModal
        isOpen={doctorOpen}
        onClose={() => setDoctorOpen(false)}
      />
    </footer>
  );
}
