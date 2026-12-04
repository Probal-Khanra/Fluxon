import { useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Bug,
  Calculator,
  Check,
  ChevronDown,
  ChevronRight,
  Cpu,
  Hammer,
  HardDrive,
  LayoutGrid,
  Loader2,
  Package,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Sliders,
  SlidersHorizontal,
  Stethoscope,
  Terminal,
  Zap,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import { lspClient } from "@/services/lspClient";
import { checkForAppUpdate } from "@/services/updater";
import { useAppStore } from "@/store/useAppStore";
import { useProjectStore } from "@/store/useProjectStore";

interface MenuItem {
  label: string;
  shortcut?: string;
  checked?: boolean;
  action: () => void | Promise<void>;
  disabled?: boolean;
}

interface PinnedToolDef {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  cppOnly?: boolean;
}

const ALL_PINNABLE_TOOLS: PinnedToolDef[] = [
  { id: "pinout", label: "Pinout Viewer", icon: Cpu },
  { id: "libraries", label: "Library Manager", icon: Package, cppOnly: true },
  { id: "serial", label: "Serial Monitor Toggle", icon: Terminal },
  { id: "config", label: "Visual platformio.ini", icon: Sliders, cppOnly: true },
  { id: "calc", label: "Hardware Calc", icon: Calculator },
  { id: "plotter", label: "Telemetry Plotter", icon: Activity },
  { id: "crash", label: "Crash Decoder", icon: Bug, cppOnly: true },
  { id: "memory", label: "Memory Map", icon: HardDrive, cppOnly: true },
  { id: "doctor", label: "Connection Doctor", icon: Stethoscope },
  { id: "layout", label: "Fixed / Dockable Toggle", icon: LayoutGrid },
  { id: "presets", label: "Workspace Presets", icon: SlidersHorizontal },
];

const DEFAULT_PINNED = ["pinout", "libraries", "serial"];

function FluxonMiniLogo() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="shrink-0"
    >
      <path
        d="M16.5 3.5L5.5 9.8V26.2L16.5 32.5V25.2L11.5 22.3V13.7L16.5 10.8V3.5Z"
        fill="currentColor"
      />
      <path
        d="M19.5 3.5L30.5 9.8V26.2L19.5 32.5V25.2L24.5 22.3V13.7L19.5 10.8V3.5Z"
        fill="#EF4444"
      />
    </svg>
  );
}

export function TopToolbar() {
  const setView = useAppStore((s) => s.setView);
  const layoutMode = useAppStore((s) => s.layoutMode);
  const setLayoutMode = useAppStore((s) => s.setLayoutMode);
  const activePersona = useAppStore((s) => s.activePersona);
  const openWorkspaceTool = useAppStore((s) => s.openWorkspaceTool);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const settings = useAppStore((s) => s.settings);
  const applySettings = useAppStore((s) => s.applySettings);
  const ports = useAppStore((s) => s.ports);
  const setPorts = useAppStore((s) => s.setPorts);

  const projectPath = useProjectStore((s) => s.projectPath);
  const projectName = useProjectStore((s) => s.projectName);
  const projectMode = useProjectStore((s) => s.projectMode);
  const selectedPort = useProjectStore((s) => s.selectedPort);
  const setSelectedPort = useProjectStore((s) => s.setSelectedPort);
  const resolvePreferredPort = useProjectStore((s) => s.resolvePreferredPort);
  const baudRate = useProjectStore((s) => s.baudRate);
  const boardEnv = useProjectStore((s) => s.boardEnv);
  const setBoardEnv = useProjectStore((s) => s.setBoardEnv);
  const pioEnvs = useProjectStore((s) => s.pioEnvs);
  const serialConnected = useProjectStore((s) => s.serialConnected);
  const setSerialConnected = useProjectStore((s) => s.setSerialConnected);
  const buildState = useProjectStore((s) => s.buildState);
  const setBuildState = useProjectStore((s) => s.setBuildState);
  const terminalTab = useProjectStore((s) => s.terminalTab);
  const setTerminalTab = useProjectStore((s) => s.setTerminalTab);
  const activeTabPath = useProjectStore((s) => s.activeTabPath);
  const openTabs = useProjectStore((s) => s.openTabs);
  const saveTab = useProjectStore((s) => s.saveTab);
  const saveAllDirtyTabs = useProjectStore((s) => s.saveAllDirtyTabs);
  const refreshFileTree = useProjectStore((s) => s.refreshFileTree);
  const resetProject = useProjectStore((s) => s.resetProject);

  const [refreshing, setRefreshing] = useState(false);
  const [toolbarError, setToolbarError] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeSubmenu, setActiveSubmenu] = useState<string>("File");
  const [flashMenuOpen, setFlashMenuOpen] = useState(false);
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const [presetsOpen, setPresetsOpen] = useState(false);

  const menuRef = useRef<HTMLDivElement>(null);
  const flashMenuRef = useRef<HTMLDivElement>(null);
  const customizeRef = useRef<HTMLDivElement>(null);

  const activeTab = openTabs.find((t) => t.path === activeTabPath) ?? null;
  const pinnedIds = settings.toolbarPinned ?? DEFAULT_PINNED;

  const refreshPorts = async () => {
    setRefreshing(true);
    try {
      const detected = await tauriApi.serial.listPorts();
      setPorts(detected);
      resolvePreferredPort(detected);
    } catch {
      // Ignore transient enumeration errors
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    void refreshPorts();
  }, []);

  useEffect(() => {
    const onDocMouseDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current && !menuRef.current.contains(target)) {
        setMenuOpen(false);
      }
      if (flashMenuRef.current && !flashMenuRef.current.contains(target)) {
        setFlashMenuOpen(false);
      }
      if (customizeRef.current && !customizeRef.current.contains(target)) {
        setCustomizeOpen(false);
        setPresetsOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, []);

  const persistPinned = async (nextPinned: string[]) => {
    const nextSettings = { ...settings, toolbarPinned: nextPinned };
    applySettings(nextSettings);
    await tauriApi.settings.save(nextSettings).catch(() => {});
  };

  const togglePinnedItem = (id: string) => {
    const next = pinnedIds.includes(id)
      ? pinnedIds.filter((x) => x !== id)
      : [...pinnedIds, id];
    void persistPinned(next);
  };

  const movePinnedItem = (id: string, dir: -1 | 1) => {
    const idx = pinnedIds.indexOf(id);
    if (idx === -1) return;
    const targetIdx = idx + dir;
    if (targetIdx < 0 || targetIdx >= pinnedIds.length) return;
    const next = [...pinnedIds];
    [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
    void persistPinned(next);
  };

  const handleBackToHub = async () => {
    await tauriApi.serial.close().catch(() => {});
    resetProject();
    setView("hub");
  };

  const handleCompile = async () => {
    if (!projectPath || buildState !== "idle") return;
    setToolbarError(null);
    setTerminalTab("build");
    setBuildState("compiling");
    try {
      await saveAllDirtyTabs();
      await tauriApi.build.compile(projectPath, boardEnv);
    } catch (err) {
      setToolbarError(formatTauriError(err));
    } finally {
      setBuildState("idle");
    }
  };

  const handleFlash = async (openSerialAfter = false) => {
    if (!projectPath || buildState !== "idle") return;
    if (!selectedPort) {
      setToolbarError("Select a COM port before flashing.");
      return;
    }
    setToolbarError(null);
    setTerminalTab("build");
    setBuildState("flashing");
    try {
      await saveAllDirtyTabs();
      if (projectMode === "micropython") {
        const sep = projectPath.includes("\\") ? "\\" : "/";
        const localPath =
          activeTab && activeTab.name.endsWith(".py")
            ? activeTab.path
            : `${projectPath}${sep}main.py`;
        const remoteName = localPath.split(/[/\\]/).pop() || "main.py";
        await tauriApi.mpy.uploadFile(selectedPort, localPath, remoteName);
        await tauriApi.mpy.runFile(selectedPort, localPath);
      } else {
        await tauriApi.build.flash(projectPath, selectedPort, boardEnv);
      }

      if (openSerialAfter && !useProjectStore.getState().serialConnected) {
        await tauriApi.serial.open(selectedPort, baudRate);
        setSerialConnected(true);
        setTerminalTab("serial");
      }
    } catch (err) {
      setToolbarError(formatTauriError(err));
    } finally {
      setBuildState("idle");
    }
  };

  const handleEraseFlash = async () => {
    if (!projectPath || buildState !== "idle" || !selectedPort) {
      if (!selectedPort) setToolbarError("Select a COM port first.");
      return;
    }
    setToolbarError(null);
    setTerminalTab("build");
    setBuildState("flashing");
    try {
      await tauriApi.build.erase(projectPath, selectedPort, boardEnv);
    } catch (err) {
      setToolbarError(formatTauriError(err));
    } finally {
      setBuildState("idle");
    }
  };

  const handleToggleSerialQuick = async () => {
    if (serialConnected) {
      await tauriApi.serial.close().catch(() => {});
      setSerialConnected(false);
      return;
    }
    setTerminalTab("serial");
    if (!selectedPort) return;
    try {
      await tauriApi.serial.open(selectedPort, baudRate);
      setSerialConnected(true);
    } catch (err) {
      setToolbarError(formatTauriError(err));
    }
  };

  const applyWorkspacePreset = (preset: "coding" | "debug" | "wiring") => {
    setPresetsOpen(false);
    if (preset === "coding") {
      openWorkspaceTool("code");
      setTerminalTab("build");
    } else if (preset === "debug") {
      openWorkspaceTool("plotter");
      if (projectMode === "cpp") openWorkspaceTool("crash");
      setTerminalTab("serial");
    } else if (preset === "wiring") {
      openWorkspaceTool("pinouts");
      openWorkspaceTool("calculator");
    }
  };

  const runPinnedTool = (id: string) => {
    switch (id) {
      case "pinout":
        openWorkspaceTool("pinouts");
        break;
      case "libraries":
        openWorkspaceTool("libraries");
        break;
      case "config":
        openWorkspaceTool("config");
        break;
      case "calc":
        openWorkspaceTool("calculator");
        break;
      case "plotter":
        openWorkspaceTool("plotter");
        break;
      case "crash":
        openWorkspaceTool("crash");
        break;
      case "memory":
        openWorkspaceTool("memory");
        break;
      case "serial":
        void handleToggleSerialQuick();
        break;
      case "doctor":
        setActiveModal("doctor");
        break;
      case "layout":
        setLayoutMode(layoutMode === "fixed" ? "dockable" : "fixed");
        break;
      case "presets":
        setPresetsOpen((p) => !p);
        break;
    }
  };

  const isPinnedActive = (id: string): boolean => {
    if (id === "pinout") return activePersona === "pinouts";
    if (id === "libraries") return activePersona === "libraries";
    if (id === "config") return activePersona === "config";
    if (id === "calc") return activePersona === "calculator";
    if (id === "plotter") return activePersona === "plotter";
    if (id === "crash") return activePersona === "crash";
    if (id === "memory") return activePersona === "memory";
    if (id === "serial") return serialConnected || terminalTab === "serial";
    if (id === "layout") return layoutMode === "dockable";
    return false;
  };

  const handleExportCleanZip = async () => {
    if (!projectPath) return;
    const defaultName = `${projectName || "fluxon-project"}.zip`;
    const dest = await tauriApi.dialogs.saveZipFile(defaultName);
    if (!dest) return;
    try {
      await tauriApi.project.exportCleanZip(projectPath, dest);
    } catch (err) {
      setToolbarError(formatTauriError(err));
    }
  };

  const menus: Record<string, MenuItem[]> = {
    File: [
      {
        label: "Save Active File",
        shortcut: "Ctrl+S",
        disabled: !activeTabPath,
        action: () => {
          if (activeTabPath) void saveTab(activeTabPath);
        },
      },
      {
        label: "Save All Files",
        action: () => void saveAllDirtyTabs(),
      },
      {
        label: "Export Clean Project ZIP...",
        disabled: !projectPath,
        action: () => void handleExportCleanZip(),
      },
      {
        label: "Settings",
        action: () => setActiveModal("settings"),
      },
      {
        label: "Return to Start Screen",
        action: () => void handleBackToHub(),
      },
    ],
    Edit: [
      {
        label: "Command Palette",
        shortcut: "Ctrl+K",
        action: () => setCommandPaletteOpen(true),
      },
      {
        label: "Insert Hardware Snippet...",
        action: () => setActiveModal("snippets"),
      },
    ],
    Project: [
      {
        label: "Visual platformio.ini Config",
        disabled: projectMode !== "cpp",
        action: () => openWorkspaceTool("config"),
      },
      {
        label: "Library Manager",
        disabled: projectMode !== "cpp",
        action: () => openWorkspaceTool("libraries"),
      },
      {
        label: "Save Firmware Snapshot",
        disabled: !projectPath,
        action: () => {
          if (projectPath) void tauriApi.snapshots.save(projectPath);
        },
      },
      {
        label: "Restore Snapshot...",
        disabled: !projectPath,
        action: () => setActiveModal("snapshots"),
      },
      {
        label: "Clean Build Cache",
        disabled: projectMode !== "cpp" || !projectPath,
        action: () => {
          if (projectPath) void tauriApi.config.cleanBuildCache(projectPath);
        },
      },
      {
        label: "Regenerate IntelliSense (compiledb)",
        disabled: projectMode !== "cpp" || !projectPath,
        action: () => {
          if (projectPath) void lspClient.startForProject(projectPath, false);
        },
      },
      {
        label: "Refresh File Explorer",
        action: () => void refreshFileTree(),
      },
    ],
    Build: [
      {
        label: "Compile Project",
        disabled: projectMode !== "cpp" || buildState !== "idle",
        action: () => void handleCompile(),
      },
      {
        label: projectMode === "micropython" ? "Upload & Run" : "Flash Board",
        disabled: buildState !== "idle",
        action: () => void handleFlash(false),
      },
      {
        label: "Flash & Open Serial Monitor",
        disabled: buildState !== "idle",
        action: () => void handleFlash(true),
      },
      {
        label: "Erase Flash",
        disabled: projectMode !== "cpp" || buildState !== "idle",
        action: () => void handleEraseFlash(),
      },
    ],
    Tools: [
      {
        label: "Serial Telemetry Plotter",
        action: () => openWorkspaceTool("plotter"),
      },
      {
        label: "ESP32 Crash Decoder",
        disabled: projectMode !== "cpp",
        action: () => openWorkspaceTool("crash"),
      },
      {
        label: "ELF Flash & RAM Memory Map",
        disabled: projectMode !== "cpp",
        action: () => openWorkspaceTool("memory"),
      },
      {
        label: "Board Pinout Viewer",
        action: () => openWorkspaceTool("pinouts"),
      },
      {
        label: "Hardware Quick-Calc",
        action: () => openWorkspaceTool("calculator"),
      },
      {
        label: "Board Connection Doctor",
        action: () => setActiveModal("doctor"),
      },
    ],
    View: [
      {
        label: "Fixed Layout",
        checked: layoutMode === "fixed",
        action: () => setLayoutMode("fixed"),
      },
      {
        label: "Dockable Layout",
        checked: layoutMode === "dockable",
        action: () => setLayoutMode("dockable"),
      },
      {
        label: "Appearance & Themes",
        action: () => setActiveModal("settings"),
      },
      {
        label: "Customize Top Bar",
        action: () => setCustomizeOpen(true),
      },
      {
        label: "Focus Build Output",
        action: () => setTerminalTab("build"),
      },
      {
        label: "Focus Serial Monitor",
        action: () => setTerminalTab("serial"),
      },
    ],
    Help: [
      {
        label: "Check for Updates...",
        action: async () => {
          const res = await checkForAppUpdate(false);
          if (res.error) setToolbarError(res.error);
        },
      },
      {
        label: "Copy AI Debug Report",
        action: async () => {
          const report = await tauriApi.diagnostics.getReport();
          await navigator.clipboard.writeText(report);
        },
      },
      {
        label: "About Fluxon",
        action: () => setActiveModal("about"),
      },
    ],
  };

  const hasPorts = ports.length > 0 && Boolean(selectedPort);

  return (
    <header
      onContextMenu={(e) => {
        e.preventDefault();
        setCustomizeOpen(true);
      }}
      className="h-10 px-3 bg-fluxon-surface border-b border-fluxon-border flex items-center justify-between gap-3 shrink-0 select-none"
    >
      {/* Left: Compact Fluxon Menu + Subtle Breadcrumb */}
      <div className="flex items-center gap-2.5 min-w-0" ref={menuRef}>
        <div className="relative">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            title="Fluxon Menu"
            className={`h-7 px-2 rounded inline-flex items-center gap-1.5 text-xs transition-colors ${
              menuOpen
                ? "bg-fluxon-elevated text-fluxon-text"
                : "text-fluxon-text hover:bg-fluxon-elevated"
            }`}
          >
            <FluxonMiniLogo />
            <ChevronDown className="w-3 h-3 text-fluxon-muted" />
          </button>

          {menuOpen && (
            <div className="absolute left-0 top-full mt-1 flex bg-fluxon-surface border border-fluxon-border rounded-md shadow-2xl z-50 overflow-hidden">
              <div className="w-32 py-1 border-r border-fluxon-border bg-fluxon-bg/40">
                {Object.keys(menus).map((category) => (
                  <button
                    key={category}
                    type="button"
                    onMouseEnter={() => setActiveSubmenu(category)}
                    onClick={() => setActiveSubmenu(category)}
                    className={`w-full text-left px-3 py-1.5 text-xs flex items-center justify-between transition-colors ${
                      activeSubmenu === category
                        ? "bg-fluxon-elevated text-fluxon-text"
                        : "text-fluxon-muted hover:text-fluxon-text"
                    }`}
                  >
                    <span>{category}</span>
                    <ChevronRight className="w-3 h-3 text-fluxon-dim" />
                  </button>
                ))}
              </div>

              <div className="w-60 py-1">
                {(menus[activeSubmenu] ?? []).map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    disabled={item.disabled}
                    onClick={() => {
                      setMenuOpen(false);
                      void item.action();
                    }}
                    className="w-full text-left px-3 py-1.5 text-xs flex items-center justify-between gap-3 text-fluxon-text hover:bg-fluxon-elevated disabled:opacity-40 disabled:pointer-events-none"
                  >
                    <span className="flex items-center gap-2">
                      <span className="w-3.5 flex items-center justify-center">
                        {item.checked && (
                          <Check className="w-3 h-3 text-fluxon-accent" />
                        )}
                      </span>
                      <span>{item.label}</span>
                    </span>
                    {item.shortcut && (
                      <span className="text-[10px] font-mono text-fluxon-dim">
                        {item.shortcut}
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="hidden md:flex items-center gap-1.5 text-xs font-mono text-fluxon-muted truncate max-w-[220px]">
          <span className="text-fluxon-text truncate">
            {projectName || "Fluxon"}
          </span>
          {activeTab && (
            <>
              <span className="text-fluxon-dim">/</span>
              <span className="truncate text-fluxon-muted">
                {activeTab.name}
              </span>
            </>
          )}
        </div>

        {toolbarError && (
          <span
            className="text-[11px] font-mono text-fluxon-accent truncate max-w-[160px]"
            title={toolbarError}
          >
            {toolbarError}
          </span>
        )}
      </div>

      {/* Center: Borderless Low-Contrast Command Trigger */}
      <button
        type="button"
        onClick={() => setCommandPaletteOpen(true)}
        className="hidden sm:flex h-7 flex-1 max-w-md items-center justify-between gap-3 px-3 rounded-md bg-fluxon-bg/70 hover:bg-fluxon-elevated text-xs text-fluxon-muted hover:text-fluxon-text transition-colors"
      >
        <span className="flex items-center gap-2 truncate">
          <Search className="w-3.5 h-3.5 text-fluxon-dim shrink-0" />
          <span className="truncate">Search or run command...</span>
        </span>
        <span className="text-[10px] font-mono text-fluxon-dim shrink-0">
          Ctrl+K
        </span>
      </button>

      {/* Right: [env] + Ghost Port + Compile + Split Flash + Hairline + Pinned Tools */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* PlatformIO [env] Switcher */}
        {projectMode === "cpp" && pioEnvs.length > 0 && (
          <select
            value={boardEnv ?? pioEnvs[0]}
            onChange={(e) => setBoardEnv(e.target.value)}
            title="Active PlatformIO [env] Target"
            className="h-7 px-1.5 rounded bg-transparent hover:bg-fluxon-elevated text-xs font-mono text-fluxon-muted hover:text-fluxon-text focus:outline-none max-w-[115px] cursor-pointer"
          >
            {pioEnvs.map((env) => (
              <option
                key={env}
                value={env}
                className="bg-fluxon-surface text-fluxon-text"
              >
                [{env}]
              </option>
            ))}
          </select>
        )}

        {/* Ghost COM Port Selector */}
        <div className="h-7 flex items-center rounded hover:bg-fluxon-elevated transition-colors px-1.5">
          <span
            className={`w-1.5 h-1.5 rounded-full mr-1.5 shrink-0 ${
              hasPorts ? "bg-fluxon-success" : "bg-fluxon-dim"
            }`}
          />
          <select
            value={selectedPort}
            onChange={(e) => {
              const chosen = ports.find((p) => p.portName === e.target.value);
              setSelectedPort(
                e.target.value,
                chosen?.vid ?? null,
                chosen?.pid ?? null
              );
            }}
            className="bg-transparent text-xs font-mono text-fluxon-muted hover:text-fluxon-text focus:outline-none max-w-[120px] cursor-pointer"
          >
            <option value="" className="bg-fluxon-surface text-fluxon-text">
              No Port
            </option>
            {ports.map((p) => (
              <option
                key={p.portName}
                value={p.portName}
                className="bg-fluxon-surface text-fluxon-text"
              >
                {p.portName} — {p.description}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={refreshPorts}
            title="Refresh serial ports"
            className="ml-1 p-1 rounded text-fluxon-dim hover:text-fluxon-text"
          >
            <RefreshCw
              className={`w-3 h-3 ${refreshing ? "animate-spin" : ""}`}
            />
          </button>
        </div>

        {/* Ghost Compile */}
        {projectMode === "cpp" && (
          <button
            type="button"
            onClick={handleCompile}
            disabled={!projectPath || buildState !== "idle"}
            className="h-7 inline-flex items-center gap-1.5 px-2.5 rounded hover:bg-fluxon-elevated disabled:opacity-40 text-xs font-medium text-fluxon-muted hover:text-fluxon-text transition-colors"
          >
            {buildState === "compiling" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-fluxon-accent" />
            ) : (
              <Hammer className="w-3.5 h-3.5" />
            )}
            <span>Compile</span>
          </button>
        )}

        {/* Fusion-Style Split Flash Button */}
        <div className="relative inline-flex items-center" ref={flashMenuRef}>
          <button
            type="button"
            onClick={() => void handleFlash(false)}
            disabled={!projectPath || buildState !== "idle"}
            className={`h-7 inline-flex items-center gap-1.5 px-3 bg-fluxon-accent hover:bg-fluxon-accentHover disabled:opacity-50 text-xs font-medium text-white transition-colors ${
              projectMode === "cpp" ? "rounded-l" : "rounded"
            }`}
          >
            {buildState === "flashing" ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : projectMode === "micropython" ? (
              <Play className="w-3.5 h-3.5" />
            ) : (
              <Zap className="w-3.5 h-3.5" />
            )}
            <span>{projectMode === "micropython" ? "Upload & Run" : "Flash"}</span>
          </button>

          {projectMode === "cpp" && (
            <button
              type="button"
              disabled={!projectPath || buildState !== "idle"}
              onClick={() => setFlashMenuOpen((p) => !p)}
              title="More Build & Flash Actions"
              className="h-7 px-1.5 rounded-r bg-fluxon-accent hover:bg-fluxon-accentHover disabled:opacity-50 border-l border-white/20 text-white transition-colors"
            >
              <ChevronDown className="w-3 h-3" />
            </button>
          )}

          {flashMenuOpen && (
            <div className="absolute right-0 top-full mt-1 w-56 bg-fluxon-surface border border-fluxon-border rounded-md shadow-2xl py-1 z-50">
              <button
                type="button"
                onClick={() => {
                  setFlashMenuOpen(false);
                  void handleFlash(true);
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-fluxon-text hover:bg-fluxon-elevated"
              >
                Flash &amp; Open Serial Monitor
              </button>
              <button
                type="button"
                onClick={() => {
                  setFlashMenuOpen(false);
                  if (projectPath) void tauriApi.config.cleanBuildCache(projectPath);
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-fluxon-text hover:bg-fluxon-elevated"
              >
                Clean Build
              </button>
              <button
                type="button"
                onClick={() => {
                  setFlashMenuOpen(false);
                  void handleEraseFlash();
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-fluxon-text hover:bg-fluxon-elevated"
              >
                Erase Flash
              </button>
              <button
                type="button"
                onClick={() => {
                  setFlashMenuOpen(false);
                  if (projectPath) void lspClient.startForProject(projectPath, false);
                }}
                className="w-full text-left px-3 py-1.5 text-xs text-fluxon-text hover:bg-fluxon-elevated"
              >
                Regenerate IntelliSense (compiledb)
              </button>
            </div>
          )}
        </div>

        <div className="w-px h-4 bg-fluxon-border mx-0.5" />

        {/* Pinned Quick-Access Tools + Customize Popover */}
        <div className="relative flex items-center gap-0.5" ref={customizeRef}>
          {pinnedIds.map((id) => {
            const def = ALL_PINNABLE_TOOLS.find((t) => t.id === id);
            if (!def) return null;
            if (def.cppOnly && projectMode !== "cpp") return null;
            const Icon = def.icon;
            const active = isPinnedActive(id);
            return (
              <button
                key={id}
                type="button"
                onClick={() => runPinnedTool(id)}
                title={def.label}
                className={`h-7 w-7 inline-flex items-center justify-center rounded transition-colors ${
                  active
                    ? "bg-fluxon-elevated text-fluxon-text"
                    : "text-fluxon-muted hover:text-fluxon-text hover:bg-fluxon-elevated/60"
                }`}
              >
                <Icon
                  className={`w-3.5 h-3.5 ${
                    id === "serial" && serialConnected ? "text-fluxon-success" : ""
                  }`}
                />
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setCustomizeOpen((p) => !p)}
            title="Customize Top Bar"
            className={`h-7 w-6 inline-flex items-center justify-center rounded transition-colors ${
              customizeOpen
                ? "bg-fluxon-elevated text-fluxon-text"
                : "text-fluxon-dim hover:text-fluxon-text hover:bg-fluxon-elevated/60"
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
          </button>

          {presetsOpen && (
            <div className="absolute right-0 top-full mt-1 w-44 bg-fluxon-surface border border-fluxon-border rounded-md shadow-2xl py-1 z-50">
              <div className="px-3 py-1 text-[10px] font-mono uppercase text-fluxon-dim">
                Workspace Presets
              </div>
              <button
                type="button"
                onClick={() => applyWorkspacePreset("coding")}
                className="w-full text-left px-3 py-1.5 text-xs text-fluxon-text hover:bg-fluxon-elevated"
              >
                Coding Focus
              </button>
              <button
                type="button"
                onClick={() => applyWorkspacePreset("debug")}
                className="w-full text-left px-3 py-1.5 text-xs text-fluxon-text hover:bg-fluxon-elevated"
              >
                Debug &amp; Plotter
              </button>
              <button
                type="button"
                onClick={() => applyWorkspacePreset("wiring")}
                className="w-full text-left px-3 py-1.5 text-xs text-fluxon-text hover:bg-fluxon-elevated"
              >
                Wiring &amp; Pinouts
              </button>
            </div>
          )}

          {customizeOpen && (
            <div className="absolute right-0 top-full mt-1 w-72 bg-fluxon-surface border border-fluxon-border rounded-md shadow-2xl z-50 overflow-hidden">
              <div className="px-3 py-2 border-b border-fluxon-border flex items-center justify-between bg-fluxon-bg/40">
                <span className="text-[11px] font-semibold text-fluxon-text">
                  Customize Top Bar
                </span>
                <button
                  type="button"
                  onClick={() => void persistPinned(DEFAULT_PINNED)}
                  className="inline-flex items-center gap-1 text-[10px] font-mono text-fluxon-muted hover:text-fluxon-text"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  <span>Reset</span>
                </button>
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-fluxon-border/50">
                {ALL_PINNABLE_TOOLS.map((tool) => {
                  const Icon = tool.icon;
                  const checked = pinnedIds.includes(tool.id);
                  return (
                    <div
                      key={tool.id}
                      className="px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-fluxon-elevated/40"
                    >
                      <button
                        type="button"
                        onClick={() => togglePinnedItem(tool.id)}
                        className="flex items-center gap-2 text-xs text-fluxon-text flex-1 text-left"
                      >
                        <span
                          className={`w-3.5 h-3.5 rounded border flex items-center justify-center ${
                            checked
                              ? "bg-fluxon-accent border-fluxon-accent text-white"
                              : "border-fluxon-border bg-fluxon-bg"
                          }`}
                        >
                          {checked && <Check className="w-2.5 h-2.5" />}
                        </span>
                        <Icon className="w-3.5 h-3.5 text-fluxon-muted" />
                        <span>{tool.label}</span>
                      </button>

                      {checked && (
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => movePinnedItem(tool.id, -1)}
                            className="p-0.5 rounded hover:bg-fluxon-elevated text-fluxon-dim hover:text-fluxon-text"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => movePinnedItem(tool.id, 1)}
                            className="p-0.5 rounded hover:bg-fluxon-elevated text-fluxon-dim hover:text-fluxon-text"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
