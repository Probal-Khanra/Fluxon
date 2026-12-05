import { useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  Archive,
  ArrowLeft,
  BookOpen,
  Bug,
  Calculator,
  Code2,
  Cpu,
  Download,
  FileArchive,
  GitBranch,
  Hammer,
  HardDrive,
  Info,
  LayoutGrid,
  Package,
  Palette,
  Search,
  ShieldAlert,
  Sliders,
  Sparkles,
  Stethoscope,
  Trash2,
  Wand2,
  Zap,
} from "lucide-react";
import { tauriApi } from "@/api/tauri";
import { lspClient } from "@/services/lspClient";
import { checkForAppUpdate } from "@/services/updater";
import { useAppStore } from "@/store/useAppStore";
import { useProjectStore } from "@/store/useProjectStore";

interface PaletteAction {
  id: string;
  label: string;
  category: string;
  shortcut?: string;
  icon: React.ComponentType<{ className?: string }>;
  requiresProject?: boolean;
  run: () => void | Promise<void>;
}

export function CommandPalette() {
  const isOpen = useAppStore((s) => s.commandPaletteOpen);
  const setOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  const layoutMode = useAppStore((s) => s.layoutMode);
  const setLayoutMode = useAppStore((s) => s.setLayoutMode);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const openWorkspaceTool = useAppStore((s) => s.openWorkspaceTool);

  const projectPath = useProjectStore((s) => s.projectPath);
  const selectedPort = useProjectStore((s) => s.selectedPort);
  const saveAllDirtyTabs = useProjectStore((s) => s.saveAllDirtyTabs);
  const setBuildState = useProjectStore((s) => s.setBuildState);
  const setTerminalTab = useProjectStore((s) => s.setTerminalTab);
  const resetProject = useProjectStore((s) => s.resetProject);

  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Global Ctrl+K / Ctrl+Shift+P shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (
        ((e.ctrlKey || e.metaKey) && key === "k") ||
        ((e.ctrlKey || e.metaKey) && e.shiftKey && key === "p")
      ) {
        e.preventDefault();
        setOpen(!useAppStore.getState().commandPaletteOpen);
      } else if (key === "escape" && useAppStore.getState().commandPaletteOpen) {
        setOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [setOpen]);

  useEffect(() => {
    if (isOpen) {
      setQuery("");
      setSelectedIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [isOpen]);

  const actions: PaletteAction[] = useMemo(
    () => [
      {
        id: "compile",
        label: "Compile Project",
        category: "Build",
        icon: Hammer,
        requiresProject: true,
        run: async () => {
          if (!projectPath) return;
          setTerminalTab("build");
          setBuildState("compiling");
          try {
            await saveAllDirtyTabs();
            await tauriApi.build.compile(projectPath);
          } finally {
            setBuildState("idle");
          }
        },
      },
      {
        id: "flash",
        label: "Flash / Upload Board",
        category: "Build",
        icon: Zap,
        requiresProject: true,
        run: async () => {
          if (!projectPath || !selectedPort) return;
          setTerminalTab("build");
          setBuildState("flashing");
          try {
            await saveAllDirtyTabs();
            await tauriApi.build.flash(projectPath, selectedPort);
          } finally {
            setBuildState("idle");
          }
        },
      },
      {
        id: "clean",
        label: "Clean Build Cache",
        category: "Build",
        icon: Trash2,
        requiresProject: true,
        run: async () => {
          if (!projectPath) return;
          await tauriApi.config.cleanBuildCache(projectPath);
        },
      },
      {
        id: "layout",
        label: `Toggle Layout Mode (Current: ${layoutMode})`,
        category: "Workspace",
        icon: LayoutGrid,
        requiresProject: true,
        run: () => setLayoutMode(layoutMode === "fixed" ? "dockable" : "fixed"),
      },
      {
        id: "compiledb",
        label: "Regenerate IntelliSense (compiledb)",
        category: "Project",
        icon: Sparkles,
        requiresProject: true,
        run: () => {
          if (projectPath) void lspClient.startForProject(projectPath, false);
        },
      },
      {
        id: "config",
        label: "Open Visual Config (platformio.ini)",
        category: "Project",
        icon: Sliders,
        requiresProject: true,
        run: () => openWorkspaceTool("config"),
      },
      {
        id: "libraries",
        label: "Open Library Manager",
        category: "Project",
        icon: Package,
        requiresProject: true,
        run: () => openWorkspaceTool("libraries"),
      },
      {
        id: "plotter",
        label: "Open Serial Telemetry Plotter",
        category: "Pro Suite",
        icon: Activity,
        requiresProject: true,
        run: () => openWorkspaceTool("plotter"),
      },
      {
        id: "crash",
        label: "Open ESP32 Crash Decoder",
        category: "Pro Suite",
        icon: Bug,
        requiresProject: true,
        run: () => openWorkspaceTool("crash"),
      },
      {
        id: "memory",
        label: "Open ELF Flash & RAM Memory Map",
        category: "Pro Suite",
        icon: HardDrive,
        requiresProject: true,
        run: () => openWorkspaceTool("memory"),
      },
      {
        id: "pinouts",
        label: "Open Board Pinout Viewer",
        category: "Hardware",
        icon: Cpu,
        run: () => openWorkspaceTool("pinouts"),
      },
      {
        id: "calc",
        label: "Open Hardware Quick-Calc",
        category: "Hardware",
        icon: Calculator,
        run: () => openWorkspaceTool("calculator"),
      },
      {
        id: "doctor",
        label: "Run Connection Doctor",
        category: "Diagnostics",
        icon: Stethoscope,
        run: () => setActiveModal("doctor"),
      },
      {
        id: "settings",
        label: "Open Appearance & Themes",
        category: "Preferences",
        icon: Palette,
        run: () => setActiveModal("settings"),
      },
      {
        id: "snippets",
        label: "Insert Hardware Snippet...",
        category: "Edit",
        icon: Code2,
        requiresProject: true,
        run: () => setActiveModal("snippets"),
      },
      {
        id: "sensors",
        label: "Sensor / Peripheral Code Generator...",
        category: "Edit",
        icon: Wand2,
        requiresProject: true,
        run: () => setActiveModal("sensors"),
      },
      {
        id: "examples",
        label: "Browse Built-in Examples...",
        category: "File",
        icon: BookOpen,
        run: () => setActiveModal("examples"),
      },
      {
        id: "docs",
        label: "Open Fluxon Documentation & Tools Guide",
        category: "Help",
        icon: BookOpen,
        run: () => setActiveModal("docs"),
      },
      {
        id: "platforms",
        label: "Open Platform / Core Manager",
        category: "Tools",
        icon: Cpu,
        run: () => openWorkspaceTool("platforms"),
      },
      {
        id: "git",
        label: "Open Git & Diff Viewer",
        category: "Tools",
        icon: GitBranch,
        requiresProject: true,
        run: () => openWorkspaceTool("git"),
      },
      {
        id: "multi-flash",
        label: "Multi-Board Synced Flash...",
        category: "Build",
        icon: Zap,
        requiresProject: true,
        run: () => setActiveModal("multiFlash"),
      },
      {
        id: "pin-conflicts",
        label: "Check Pin Conflicts & Boot Hazards",
        category: "Diagnostics",
        icon: ShieldAlert,
        requiresProject: true,
        run: () => setActiveModal("pinConflicts"),
      },
      {
        id: "export-zip",
        label: "Export Clean Project ZIP...",
        category: "File",
        icon: FileArchive,
        requiresProject: true,
        run: async () => {
          if (!projectPath) return;
          const dest = await tauriApi.dialogs.saveZipFile("fluxon-project.zip");
          if (dest) await tauriApi.project.exportCleanZip(projectPath, dest);
        },
      },
      {
        id: "snapshots",
        label: "Firmware Snapshots (Save / Restore)...",
        category: "Project",
        icon: Archive,
        requiresProject: true,
        run: () => setActiveModal("snapshots"),
      },
      {
        id: "check-updates",
        label: "Check for Updates...",
        category: "Help",
        icon: Download,
        run: () => void checkForAppUpdate(false),
      },
      {
        id: "toggle-bottom-panel",
        label: "View: Toggle Bottom Panel",
        shortcut: "Ctrl+`",
        category: "View",
        icon: LayoutGrid,
        requiresProject: true,
        run: () => useAppStore.getState().toggleBottomPanel(),
      },
      {
        id: "open-filesystem",
        label: "Tools: Filesystem Uploader (LittleFS / SPIFFS)",
        category: "Tools",
        icon: HardDrive,
        requiresProject: true,
        run: () => useAppStore.getState().openWorkspaceTool("filesystem"),
      },
      {
        id: "about-fluxon",
        label: "About Fluxon",
        category: "Help",
        icon: Info,
        run: () => setActiveModal("about"),
      },
      {
        id: "debug-report",
        label: "Copy AI Debug Report",
        category: "Diagnostics",
        icon: Bug,
        run: async () => {
          const report = await tauriApi.diagnostics.getReport();
          await navigator.clipboard.writeText(report);
        },
      },
      {
        id: "hub",
        label: "Return to Start Screen",
        category: "Navigation",
        icon: ArrowLeft,
        requiresProject: true,
        run: async () => {
          await tauriApi.serial.close().catch(() => {});
          resetProject();
          setView("hub");
        },
      },
    ],
    [
      layoutMode,
      projectPath,
      resetProject,
      saveAllDirtyTabs,
      selectedPort,
      setActiveModal,
      openWorkspaceTool,
      setBuildState,
      setLayoutMode,
      setTerminalTab,
      setView,
    ]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return actions.filter((a) => {
      if (a.requiresProject && (view !== "workspace" || !projectPath)) {
        return false;
      }
      if (!q) return true;
      return (
        a.label.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
      );
    });
  }, [actions, projectPath, query, view]);

  if (!isOpen) return null;

  const execute = (action: PaletteAction | undefined) => {
    if (!action) return;
    setOpen(false);
    void action.run();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex((i) =>
        filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      execute(filtered[selectedIndex]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 backdrop-blur-sm pt-20 p-4"
      onMouseDown={() => setOpen(false)}
    >
      <div
        className="w-full max-w-lg bg-fluxon-surface border border-fluxon-border rounded-lg shadow-2xl overflow-hidden"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="px-3.5 py-2.5 border-b border-fluxon-border flex items-center gap-2.5 bg-fluxon-bg/60">
          <Search className="w-4 h-4 text-fluxon-accent shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleKeyDown}
            placeholder="Type a command or tool..."
            className="flex-1 bg-transparent text-sm font-mono text-fluxon-text placeholder:text-fluxon-dim focus:outline-none"
          />
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-fluxon-surface border border-fluxon-border text-fluxon-dim">
            ESC
          </span>
        </div>

        <div className="max-h-80 overflow-y-auto divide-y divide-fluxon-border/50">
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs font-mono text-fluxon-dim">
              No matching commands
            </div>
          ) : (
            filtered.map((action, idx) => {
              const Icon = action.icon;
              const selected = idx === selectedIndex;
              return (
                <button
                  key={action.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => execute(action)}
                  className={`w-full text-left px-4 py-2.5 flex items-center justify-between gap-3 transition-colors ${
                    selected
                      ? "bg-fluxon-accent/15 text-fluxon-text"
                      : "text-fluxon-muted hover:bg-fluxon-elevated/60"
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        selected ? "text-fluxon-accent" : "text-fluxon-dim"
                      }`}
                    />
                    <span className="text-xs font-medium truncate">
                      {action.label}
                    </span>
                  </div>
                  <span className="text-[10px] font-mono uppercase text-fluxon-dim shrink-0">
                    {action.category}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
