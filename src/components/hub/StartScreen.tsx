import { useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  ArrowUpRight,
  Calculator,
  Clock,
  Cpu,
  FileCode2,
  FolderOpen,
  Loader2,
  Pin,
  PinOff,
  Plus,
  Search,
  Settings,
  X,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import { EngineStatusBar } from "@/components/common/EngineStatusBar";
import { NewProjectModal } from "@/components/hub/NewProjectModal";
import { useAppStore } from "@/store/useAppStore";
import { useProjectStore } from "@/store/useProjectStore";
import type { ProjectSummary } from "@/types";

function formatBadge(project: ProjectSummary): string {
  const b = project.board.toLowerCase();
  let family = project.board.toUpperCase();
  if (b.includes("esp32")) family = "ESP32";
  else if (b.includes("esp8266") || b.includes("esp12")) family = "ESP8266";
  else if (b.includes("stm32") || b.includes("nucleo")) family = "STM32";
  else if (b.includes("pico") || b.includes("rp2040")) family = "RP2040";
  else if (b.includes("uno") || b.includes("nano") || b.includes("mega"))
    family = "AVR";

  if (project.kind === "micropython") {
    return `${family} · MicroPython`;
  }
  if (project.framework?.toLowerCase() === "stm32cube") {
    return `${family} · HAL`;
  }
  return `${family} · C++`;
}

function formatRelativeTime(unixSecs: number): string {
  if (!unixSecs) return "";
  const diff = Math.max(0, Math.floor(Date.now() / 1000) - unixSecs);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function formatDisplayPath(fullPath: string, projectName: string): string {
  let display = fullPath.trim();
  // Collapse user home directory to ~/ or ~\
  display = display.replace(/^[A-Za-z]:\\Users\\[^\\]+\\/, "~\\");
  display = display.replace(/^\/(?:Users|home)\/[^/]+\//, "~/");

  // Avoid redundant trailing <project>\<project> or <project>/<project>
  const escaped = projectName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const dupRegex = new RegExp(`([\\\\/])${escaped}\\1${escaped}$`, "i");
  if (dupRegex.test(display)) {
    display = display.replace(dupRegex, `$1${projectName}`);
  }
  return display;
}

function FluxonLogo() {
  return (
    <svg
      width="36"
      height="36"
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-label="Fluxon Logo"
      className="shrink-0"
    >
      {/* Left half of split hexagon */}
      <path
        d="M16.5 3.5L5.5 9.8V26.2L16.5 32.5V25.2L11.5 22.3V13.7L16.5 10.8V3.5Z"
        fill="#FAFAFA"
      />
      {/* Right half of split hexagon with red accent */}
      <path
        d="M19.5 3.5L30.5 9.8V26.2L19.5 32.5V25.2L24.5 22.3V13.7L19.5 10.8V3.5Z"
        fill="#EF4444"
      />
    </svg>
  );
}

export function StartScreen() {
  const recentProjects = useAppStore((s) => s.recentProjects);
  const setRecentProjects = useAppStore((s) => s.setRecentProjects);
  const setActiveProject = useAppStore((s) => s.setActiveProject);
  const setView = useAppStore((s) => s.setView);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const settings = useAppStore((s) => s.settings);
  const applySettings = useAppStore((s) => s.applySettings);

  const isMac =
    typeof navigator !== "undefined" &&
    navigator.platform.toLowerCase().includes("mac");

  const [search, setSearch] = useState("");
  const [newModalOpen, setNewModalOpen] = useState(false);
  const [hubError, setHubError] = useState<string | null>(null);

  // Import .ino modal state
  const [inoPath, setInoPath] = useState<string | null>(null);
  const [inoBoard, setInoBoard] = useState("esp32dev");
  const [inoTargetDir, setInoTargetDir] = useState("");
  const [importingIno, setImportingIno] = useState(false);

  const loadRecent = async () => {
    try {
      const list = await tauriApi.project.getRecent();
      setRecentProjects(list);
    } catch {
      // Ignore initial load error if backend isn't ready
    }
  };

  useEffect(() => {
    void loadRecent();
  }, []);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return recentProjects;
    return recentProjects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.path.toLowerCase().includes(q) ||
        p.board.toLowerCase().includes(q) ||
        formatBadge(p).toLowerCase().includes(q)
    );
  }, [recentProjects, search]);

  const markWelcomeSeen = async () => {
    if (settings.hasSeenWelcomeCard) return;
    const updated = { ...settings, hasSeenWelcomeCard: true };
    applySettings(updated);
    try {
      await tauriApi.settings.save(updated);
    } catch {
      // Ignore transient save errors
    }
  };

  const enterWorkspace = async (project: ProjectSummary) => {
    try {
      await useProjectStore.getState().loadProject(project);
      await markWelcomeSeen();
      setActiveProject(project);
      setView("workspace");
      void loadRecent();
    } catch (err) {
      setHubError(formatTauriError(err));
    }
  };

  const handleTogglePinRecent = async (
    e: React.MouseEvent,
    path: string
  ) => {
    e.stopPropagation();
    try {
      const updated = await tauriApi.project.togglePinRecent(path);
      setRecentProjects(updated);
    } catch (err) {
      setHubError(formatTauriError(err));
    }
  };

  const handleRemoveRecent = async (e: React.MouseEvent, path: string) => {
    e.stopPropagation();
    try {
      const updated = await tauriApi.project.removeRecent(path);
      setRecentProjects(updated);
    } catch (err) {
      setHubError(formatTauriError(err));
    }
  };

  const handleOpenRecent = async (path: string) => {
    setHubError(null);
    try {
      const project = await tauriApi.project.open(path);
      enterWorkspace(project);
    } catch (err) {
      setHubError(formatTauriError(err));
    }
  };

  const handleOpenFolder = async () => {
    setHubError(null);
    const folder = await tauriApi.dialogs.pickFolder("Open Embedded Project");
    if (!folder) return;
    try {
      const project = await tauriApi.project.open(folder);
      enterWorkspace(project);
    } catch (err) {
      setHubError(formatTauriError(err));
    }
  };

  const handleStartImportIno = async () => {
    setHubError(null);
    const picked = await tauriApi.dialogs.pickInoFile();
    if (!picked) return;
    setInoPath(picked);
  };

  const handleConfirmImportIno = async () => {
    if (!inoPath) return;
    if (!inoTargetDir.trim()) {
      setHubError("Please select a target folder for the imported project.");
      return;
    }
    setImportingIno(true);
    setHubError(null);
    try {
      const project = await tauriApi.project.importIno(
        inoPath,
        inoTargetDir.trim(),
        inoBoard.trim() || "esp32dev"
      );
      setInoPath(null);
      enterWorkspace(project);
    } catch (err) {
      setHubError(formatTauriError(err));
    } finally {
      setImportingIno(false);
    }
  };

  return (
    <div className="flex flex-col h-full w-full bg-fluxon-bg text-fluxon-text">
      {/* Main Hub Canvas */}
      <div className="flex-1 overflow-y-auto flex items-center justify-center p-6 sm:p-10">
        <div className="w-full max-w-5xl space-y-8">
          {/* Header */}
          <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-fluxon-border">
            <div className="flex items-center gap-3.5">
              <FluxonLogo />
              <div>
                <div className="flex items-center gap-2.5">
                  <h1 className="text-2xl font-bold tracking-tight text-fluxon-text">
                    Fluxon
                  </h1>
                  <span className="px-1.5 py-0.5 text-[10px] font-mono uppercase tracking-wider rounded bg-fluxon-surface border border-fluxon-border text-fluxon-muted">
                    IDE
                  </span>
                </div>
                <p className="text-sm text-fluxon-muted mt-0.5">
                  Zero-bloat embedded development. C++ and MicroPython, unified.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActiveModal("pinouts")}
                title="Board Pinout Viewer"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded hover:bg-fluxon-surface text-xs font-mono text-fluxon-muted hover:text-fluxon-text transition-colors"
              >
                <Cpu className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Pinouts</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModal("calculator")}
                title="Hardware Quick-Calc"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded hover:bg-fluxon-surface text-xs font-mono text-fluxon-muted hover:text-fluxon-text transition-colors"
              >
                <Calculator className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Calc</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveModal("settings")}
                title="Settings & Themes"
                className="p-1.5 rounded hover:bg-fluxon-surface text-fluxon-muted hover:text-fluxon-text transition-colors"
              >
                <Settings className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCommandPaletteOpen(true)}
                title={`Command Palette (${isMac ? "⌘K" : "Ctrl+K"})`}
                className="inline-flex items-center justify-between gap-4 min-w-[165px] px-3 py-1.5 rounded bg-fluxon-surface/80 hover:bg-fluxon-elevated border border-fluxon-border text-xs font-mono text-fluxon-muted hover:text-fluxon-text transition-colors"
              >
                <span className="inline-flex items-center gap-1.5">
                  <Search className="w-3.5 h-3.5 text-fluxon-dim" />
                  <span>Search...</span>
                </span>
                <span className="text-[10px] text-fluxon-dim">
                  {isMac ? "⌘K" : "Ctrl+K"}
                </span>
              </button>
            </div>
          </header>

          {hubError && (
            <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-md bg-fluxon-accent/10 border border-fluxon-accent/40 text-xs font-mono text-fluxon-accent">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{hubError}</span>
              </div>
              <button
                type="button"
                onClick={() => setHubError(null)}
                className="p-0.5 hover:bg-fluxon-accent/20 rounded"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Two-Column Hub Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Panel: Recent Projects */}
            <section className="lg:col-span-7 bg-fluxon-surface border border-fluxon-border rounded-lg flex flex-col overflow-hidden min-h-[360px]">
              <div className="px-4 py-3 border-b border-fluxon-border flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-fluxon-muted" />
                  <h2 className="text-xs font-mono uppercase tracking-wider text-fluxon-muted font-semibold">
                    Recent Projects
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={handleOpenFolder}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-xs font-medium text-fluxon-text transition-colors"
                >
                  <FolderOpen className="w-3.5 h-3.5 text-fluxon-muted" />
                  <span>Open Folder</span>
                </button>
              </div>

              {/* Search Bar */}
              <div className="px-4 py-2.5 border-b border-fluxon-border bg-fluxon-bg/40">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-fluxon-dim absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter projects by name, board, or path..."
                    className="w-full pl-8 pr-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text placeholder:text-fluxon-dim focus:outline-none focus:border-fluxon-accent"
                  />
                </div>
              </div>

              {/* Project List */}
              <div className="flex-1 overflow-y-auto divide-y divide-fluxon-border">
                {filteredProjects.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center p-8 text-fluxon-dim">
                    <FolderOpen className="w-8 h-8 mb-2.5 opacity-40" />
                    <p className="text-sm text-fluxon-muted font-medium">
                      {recentProjects.length === 0
                        ? "No recent projects yet"
                        : "No matching projects"}
                    </p>
                    <p className="text-xs text-fluxon-dim mt-1">
                      Create a new project or open an existing firmware folder.
                    </p>
                  </div>
                ) : (
                  filteredProjects.map((project) => (
                    <div
                      key={project.path}
                      role="button"
                      tabIndex={0}
                      title={project.path}
                      onClick={() => {
                        if (window.getSelection()?.toString().trim()) return;
                        void handleOpenRecent(project.path);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          void handleOpenRecent(project.path);
                        }
                      }}
                      className="w-full text-left px-4 py-3 hover:bg-fluxon-elevated/70 transition-colors flex items-center justify-between gap-3 group cursor-pointer"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          {project.pinned && (
                            <Pin className="w-3 h-3 text-fluxon-accent shrink-0" />
                          )}
                          <span className="text-sm font-medium text-fluxon-text group-hover:text-white truncate select-text cursor-text">
                            {project.name}
                          </span>
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-fluxon-bg border border-fluxon-border text-fluxon-muted shrink-0">
                            {formatBadge(project)}
                          </span>
                        </div>
                        <p className="text-xs font-mono text-fluxon-dim truncate mt-1 select-text cursor-text">
                          {formatDisplayPath(project.path, project.name)}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={(e) =>
                            void handleTogglePinRecent(e, project.path)
                          }
                          title={
                            project.pinned ? "Unpin project" : "Pin to top"
                          }
                          className={`p-1 rounded hover:bg-fluxon-bg text-fluxon-dim hover:text-fluxon-text transition-opacity ${
                            project.pinned
                              ? "opacity-100 text-fluxon-accent"
                              : "opacity-0 group-hover:opacity-100"
                          }`}
                        >
                          {project.pinned ? (
                            <PinOff className="w-3.5 h-3.5" />
                          ) : (
                            <Pin className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) =>
                            void handleRemoveRecent(e, project.path)
                          }
                          title="Remove from recent"
                          className="p-1 rounded hover:bg-fluxon-bg text-fluxon-dim hover:text-fluxon-accent opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                        <span className="text-[11px] font-mono text-fluxon-dim ml-1">
                          {formatRelativeTime(project.lastOpened)}
                        </span>
                        <ArrowUpRight className="w-4 h-4 text-fluxon-dim group-hover:text-fluxon-accent transition-colors" />
                      </div>
                    </div>
                  ))
                )}
              </div>
            </section>

            {/* Right Panel: Quick Actions */}
            <section className="lg:col-span-5 flex flex-col gap-4">
              <div className="bg-fluxon-surface border border-fluxon-border rounded-lg p-5 space-y-3">
                <h2 className="text-xs font-mono uppercase tracking-wider text-fluxon-muted font-semibold">
                  Quick Actions
                </h2>

                <button
                  type="button"
                  onClick={() => setNewModalOpen(true)}
                  className="w-full text-left p-4 rounded-md bg-fluxon-bg hover:bg-fluxon-elevated border border-fluxon-border hover:border-fluxon-accent/60 transition-all group"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded bg-fluxon-accent/15 border border-fluxon-accent/30 text-fluxon-accent">
                        <Plus className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-fluxon-text">
                          New Project
                        </div>
                        <div className="text-xs text-fluxon-muted mt-0.5">
                          Scaffold C++ (PlatformIO) or MicroPython
                        </div>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-fluxon-dim group-hover:text-fluxon-accent transition-colors" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleStartImportIno}
                  className="w-full text-left p-4 rounded-md bg-fluxon-bg hover:bg-fluxon-elevated border border-fluxon-border hover:border-fluxon-dim transition-all group"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="p-2 rounded bg-fluxon-elevated border border-fluxon-border text-fluxon-text">
                        <FileCode2 className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-sm font-semibold text-fluxon-text">
                          Import{" "}
                          <span className="font-mono text-fluxon-accent">
                            .ino
                          </span>{" "}
                          Sketch
                        </div>
                        <div className="text-xs text-fluxon-muted mt-0.5">
                          Convert Arduino sketch to PlatformIO C++
                        </div>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-fluxon-dim group-hover:text-fluxon-text transition-colors" />
                  </div>
                </button>
              </div>

              {!settings.hasSeenWelcomeCard && (
                <div className="bg-fluxon-surface border border-fluxon-border rounded-lg p-5 flex-1 flex flex-col justify-between relative">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <h3 className="text-xs font-mono uppercase tracking-wider text-fluxon-muted font-semibold">
                        Unified Toolchain
                      </h3>
                      <button
                        type="button"
                        onClick={() => void markWelcomeSeen()}
                        title="Dismiss"
                        aria-label="Dismiss Unified Toolchain card"
                        className="p-0.5 rounded text-fluxon-dim hover:text-fluxon-text hover:bg-fluxon-elevated transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-fluxon-muted leading-relaxed">
                      Fluxon isolates PlatformIO Core,{" "}
                      <span className="font-mono text-fluxon-text">
                        mpremote
                      </span>
                      , and{" "}
                      <span className="font-mono text-fluxon-text">
                        esptool
                      </span>{" "}
                      inside a self-contained Python 3.12 runtime—no global
                      Python or VS Code extensions required.
                    </p>
                  </div>
                  <div className="mt-4 pt-3 border-t border-fluxon-border flex items-center justify-between text-[11px] font-mono text-fluxon-dim">
                    <span>C++ · Arduino · HAL</span>
                    <span>MicroPython · REPL</span>
                  </div>
                </div>
              )}
            </section>
          </div>
        </div>
      </div>

      {/* Bottom Engine & Serial Status Bar */}
      <EngineStatusBar />

      {/* New Project Wizard Modal */}
      <NewProjectModal
        isOpen={newModalOpen}
        onClose={() => setNewModalOpen(false)}
        onCreated={enterWorkspace}
      />

      {/* Import .ino Configuration Modal */}
      {inoPath && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-md bg-fluxon-surface border border-fluxon-border rounded-lg shadow-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-fluxon-border flex items-center justify-between">
              <h2 className="text-sm font-semibold text-fluxon-text">
                Import Arduino Sketch
              </h2>
              <button
                type="button"
                onClick={() => setInoPath(null)}
                className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-mono text-fluxon-muted mb-1">
                  Source Sketch
                </label>
                <div className="px-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text truncate">
                  {inoPath}
                </div>
              </div>
              <div>
                <label className="block text-xs font-mono text-fluxon-muted mb-1">
                  Target Board ID
                </label>
                <input
                  type="text"
                  value={inoBoard}
                  onChange={(e) => setInoBoard(e.target.value)}
                  placeholder="esp32dev"
                  className="w-full px-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-mono text-fluxon-muted mb-1">
                  Destination Parent Folder
                </label>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={inoTargetDir}
                    onChange={(e) => setInoTargetDir(e.target.value)}
                    placeholder="Choose folder..."
                    className="flex-1 min-w-0 px-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const dir = await tauriApi.dialogs.pickFolder(
                        "Select Destination Folder"
                      );
                      if (dir) setInoTargetDir(dir);
                    }}
                    className="px-2.5 py-1.5 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-fluxon-text"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
            <div className="px-5 py-3.5 border-t border-fluxon-border bg-fluxon-bg/50 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setInoPath(null)}
                disabled={importingIno}
                className="px-3 py-1.5 rounded text-xs font-medium text-fluxon-muted hover:text-fluxon-text hover:bg-fluxon-elevated"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmImportIno}
                disabled={importingIno}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-fluxon-accent hover:bg-fluxon-accentHover disabled:opacity-60 text-white text-xs font-medium"
              >
                {importingIno && (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                )}
                <span>{importingIno ? "Importing..." : "Import Sketch"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
