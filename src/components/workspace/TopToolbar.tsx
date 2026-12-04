import { useEffect, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  Hammer,
  Loader2,
  PanelRight,
  Play,
  RefreshCw,
  Search,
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
  const explorerOpen = useAppStore((s) => s.explorerOpen);
  const toggleExplorer = useAppStore((s) => s.toggleExplorer);
  const rightDockOpen = useAppStore((s) => s.rightDockOpen);
  const toggleRightDock = useAppStore((s) => s.toggleRightDock);
  const bottomPanelOpen = useAppStore((s) => s.bottomPanelOpen);
  const toggleBottomPanel = useAppStore((s) => s.toggleBottomPanel);
  const openWorkspaceTool = useAppStore((s) => s.openWorkspaceTool);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const setCommandPaletteOpen = useAppStore((s) => s.setCommandPaletteOpen);
  const ports = useAppStore((s) => s.ports);
  const setPorts = useAppStore((s) => s.setPorts);
  const otaDevices = useAppStore((s) => s.otaDevices);
  const setOtaDevices = useAppStore((s) => s.setOtaDevices);
  const activeProject = useAppStore((s) => s.activeProject);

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
  const otaPassword = useProjectStore((s) => s.otaPassword);
  const setOtaPassword = useProjectStore((s) => s.setOtaPassword);
  const manualOtaIps = useProjectStore((s) => s.manualOtaIps);
  const addManualOtaIp = useProjectStore((s) => s.addManualOtaIp);
  const setSerialConnected = useProjectStore((s) => s.setSerialConnected);
  const buildState = useProjectStore((s) => s.buildState);
  const setBuildState = useProjectStore((s) => s.setBuildState);
  const setTerminalTab = useProjectStore((s) => s.setTerminalTab);
  const activeTabPath = useProjectStore((s) => s.activeTabPath);
  const openTabs = useProjectStore((s) => s.openTabs);
  const saveTab = useProjectStore((s) => s.saveTab);
  const saveAllDirtyTabs = useProjectStore((s) => s.saveAllDirtyTabs);
  const resetProject = useProjectStore((s) => s.resetProject);

  const [refreshing, setRefreshing] = useState(false);
  const [toolbarError, setToolbarError] = useState<string | null>(null);
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [flashMenuOpen, setFlashMenuOpen] = useState(false);
  const [manualIpOpen, setManualIpOpen] = useState(false);
  const [manualIpInput, setManualIpInput] = useState("");
  const [otaPromptOpen, setOtaPromptOpen] = useState(false);
  const [otaPromptOpenSerial, setOtaPromptOpenSerial] = useState(false);
  const [otaPwInput, setOtaPwInput] = useState("");
  const [otaRememberPw, setOtaRememberPw] = useState(true);

  const menuRef = useRef<HTMLDivElement>(null);
  const flashMenuRef = useRef<HTMLDivElement>(null);

  const activeTab = openTabs.find((t) => t.path === activeTabPath) ?? null;
  const isMac =
    typeof navigator !== "undefined" &&
    navigator.platform.toLowerCase().includes("mac");

  const refreshPorts = async () => {
    setRefreshing(true);
    try {
      const detected = await tauriApi.serial.listPorts();
      setPorts(detected);
      resolvePreferredPort(detected);
      void tauriApi.ota
        .discover()
        .then(setOtaDevices)
        .catch(() => {});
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
        setActiveMenu(null);
      }
      if (flashMenuRef.current && !flashMenuRef.current.contains(target)) {
        setFlashMenuOpen(false);
      }
    };
    const onDocKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setActiveMenu(null);
        setFlashMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onDocMouseDown);
    document.addEventListener("keydown", onDocKeyDown);
    return () => {
      document.removeEventListener("mousedown", onDocMouseDown);
      document.removeEventListener("keydown", onDocKeyDown);
    };
  }, []);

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

  const executeFlash = async (
    openSerialAfter = false,
    resolvedOtaPw: string | null = null
  ) => {
    if (!projectPath || buildState !== "idle" || !selectedPort) return;
    const isOta = selectedPort.startsWith("ota:");
    const targetPort = isOta ? selectedPort.slice(4) : selectedPort;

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
        await tauriApi.mpy.uploadFile(targetPort, localPath, remoteName);
        await tauriApi.mpy.runFile(targetPort, localPath);
      } else {
        await tauriApi.build.flash(
          projectPath,
          targetPort,
          boardEnv,
          isOta ? resolvedOtaPw : null
        );
      }

      if (
        openSerialAfter &&
        !isOta &&
        !useProjectStore.getState().serialConnected
      ) {
        await tauriApi.serial.open(targetPort, baudRate);
        setSerialConnected(true);
        setTerminalTab("serial");
      }
    } catch (err) {
      setToolbarError(formatTauriError(err));
    } finally {
      setBuildState("idle");
    }
  };

  const handleFlash = async (openSerialAfter = false) => {
    if (!projectPath || buildState !== "idle") return;
    if (!selectedPort) {
      setToolbarError("Select a COM port or OTA target before flashing.");
      return;
    }
    if (selectedPort.startsWith("ota:") && otaPassword === null) {
      setOtaPromptOpenSerial(openSerialAfter);
      setOtaPwInput("");
      setOtaPromptOpen(true);
      return;
    }
    await executeFlash(openSerialAfter, otaPassword);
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

  const dispatchEditorAction = (
    action: "undo" | "redo" | "find" | "replace" | "format"
  ) => {
    window.dispatchEvent(
      new CustomEvent("fluxon:editor-action", { detail: { action } })
    );
  };

  const adjustZoom = (delta: number | "reset") => {
    if (delta === "reset") {
      document.documentElement.style.zoom = "1";
      return;
    }
    const cur = parseFloat(document.documentElement.style.zoom || "1") || 1;
    const next = Math.max(0.7, Math.min(1.5, Number((cur + delta).toFixed(2))));
    document.documentElement.style.zoom = String(next);
  };

  const handleOpenFolderFromMenu = async () => {
    const folder = await tauriApi.dialogs.pickFolder("Open Embedded Project");
    if (!folder) return;
    try {
      const project = await tauriApi.project.open(folder);
      await useProjectStore.getState().loadProject(project);
      useAppStore.getState().setActiveProject(project);
    } catch (err) {
      setToolbarError(formatTauriError(err));
    }
  };

  const menus: Record<string, MenuItem[]> = {
    File: [
      {
        label: "New File",
        shortcut: "Ctrl+N",
        action: () => {
          if (!explorerOpen) toggleExplorer();
          window.dispatchEvent(new CustomEvent("fluxon:new-file"));
        },
      },
      {
        label: "New Project",
        action: () => void handleBackToHub(),
      },
      {
        label: "Open Folder...",
        action: () => void handleOpenFolderFromMenu(),
      },
      {
        label: "Save",
        shortcut: "Ctrl+S",
        disabled: !activeTabPath,
        action: () => {
          if (activeTabPath) void saveTab(activeTabPath);
        },
      },
      {
        label: "Save All",
        action: () => void saveAllDirtyTabs(),
      },
      {
        label: "Export Clean Project ZIP...",
        disabled: !projectPath,
        action: () => void handleExportCleanZip(),
      },
      {
        label: "Close Project",
        action: () => void handleBackToHub(),
      },
    ],
    Edit: [
      {
        label: "Undo",
        shortcut: "Ctrl+Z",
        disabled: !activeTabPath,
        action: () => dispatchEditorAction("undo"),
      },
      {
        label: "Redo",
        shortcut: "Ctrl+Y",
        disabled: !activeTabPath,
        action: () => dispatchEditorAction("redo"),
      },
      {
        label: "Find",
        shortcut: "Ctrl+F",
        disabled: !activeTabPath,
        action: () => dispatchEditorAction("find"),
      },
      {
        label: "Replace",
        shortcut: "Ctrl+H",
        disabled: !activeTabPath,
        action: () => dispatchEditorAction("replace"),
      },
      {
        label: "Format Document",
        shortcut: "Shift+Alt+F",
        disabled: !activeTabPath,
        action: () => dispatchEditorAction("format"),
      },
      {
        label: "Insert Hardware Snippet...",
        action: () => setActiveModal("snippets"),
      },
    ],
    Project: [
      {
        label: "Compile",
        disabled: projectMode !== "cpp" || buildState !== "idle",
        action: () => void handleCompile(),
      },
      {
        label: projectMode === "micropython" ? "Upload & Run" : "Flash",
        disabled: buildState !== "idle",
        action: () => void handleFlash(false),
      },
      {
        label: "Clean Build",
        disabled: projectMode !== "cpp" || !projectPath,
        action: () => {
          if (projectPath) void tauriApi.config.cleanBuildCache(projectPath);
        },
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
        label: "Open platformio.ini",
        disabled: projectMode !== "cpp",
        action: () => openWorkspaceTool("config"),
      },
    ],
    View: [
      {
        label: "Toggle Explorer",
        shortcut: "Ctrl+B",
        checked: explorerOpen,
        action: () => toggleExplorer(),
      },
      {
        label: "Toggle Right Tool Dock",
        checked: rightDockOpen,
        action: () => toggleRightDock(),
      },
      {
        label: "Toggle Bottom Panel",
        shortcut: "Ctrl+`",
        checked: bottomPanelOpen,
        action: () => toggleBottomPanel(),
      },
      {
        label: "Zoom In",
        shortcut: "Ctrl+=",
        action: () => adjustZoom(0.1),
      },
      {
        label: "Zoom Out",
        shortcut: "Ctrl+-",
        action: () => adjustZoom(-0.1),
      },
      {
        label: "Reset Zoom",
        shortcut: "Ctrl+0",
        action: () => adjustZoom("reset"),
      },
      {
        label: "Command Palette",
        shortcut: isMac ? "⌘K" : "Ctrl+K",
        action: () => setCommandPaletteOpen(true),
      },
    ],
    Tools: [
      {
        label: "Library Manager",
        disabled: projectMode !== "cpp",
        action: () => openWorkspaceTool("libraries"),
      },
      {
        label: "Pinout Viewer",
        action: () => openWorkspaceTool("pinouts"),
      },
      {
        label: "Filesystem Uploader (LittleFS)",
        disabled: projectMode !== "cpp",
        action: () => openWorkspaceTool("filesystem"),
      },
      {
        label: "Memory Map",
        disabled: projectMode !== "cpp",
        action: () => openWorkspaceTool("memory"),
      },
      {
        label: "Crash Decoder",
        disabled: projectMode !== "cpp",
        action: () => openWorkspaceTool("crash"),
      },
      {
        label: "Telemetry Plotter",
        action: () => setTerminalTab("plotter"),
      },
      {
        label: "Hardware Calculators",
        action: () => openWorkspaceTool("calculator"),
      },
      {
        label: "Connection Doctor",
        action: () => setActiveModal("doctor"),
      },
    ],
    Help: [
      {
        label: "Serial Monitor & Macros Guide",
        action: () => {
          setTerminalTab("serial");
          window.setTimeout(() => {
            window.dispatchEvent(new CustomEvent("fluxon:open-serial-guide"));
          }, 30);
        },
      },
      {
        label: "Check for Updates...",
        action: async () => {
          const res = await checkForAppUpdate(false);
          if (res.error) setToolbarError(res.error);
        },
      },
      {
        label: "About Fluxon",
        action: () => setActiveModal("about"),
      },
    ],
  };

  const hasPorts =
    Boolean(selectedPort) &&
    (selectedPort.startsWith("ota:") || ports.length > 0);

  return (
    <header className="h-10 px-2 bg-fluxon-surface border-b border-fluxon-border flex items-center justify-between gap-2 shrink-0 select-none">
      {/* Left Zone: Brand + Visible Menu Strip */}
      <div className="flex items-center gap-1 shrink-0" ref={menuRef}>
        <button
          type="button"
          onClick={() => void handleBackToHub()}
          title="Return to Start Screen"
          className="h-7 px-1.5 rounded inline-flex items-center justify-center text-fluxon-text hover:bg-fluxon-elevated transition-colors shrink-0"
        >
          <FluxonMiniLogo />
        </button>

        <nav className="flex items-center gap-0.5 shrink-0">
          {Object.keys(menus).map((category) => {
            const isOpen = activeMenu === category;
            return (
              <div key={category} className="relative">
                <button
                  type="button"
                  onClick={() =>
                    setActiveMenu((prev) => (prev === category ? null : category))
                  }
                  onMouseEnter={() => {
                    if (activeMenu !== null) setActiveMenu(category);
                  }}
                  className={`h-7 px-2 rounded text-xs whitespace-nowrap transition-colors ${
                    isOpen
                      ? "bg-fluxon-elevated text-fluxon-text"
                      : "text-fluxon-muted hover:text-fluxon-text hover:bg-fluxon-elevated/60"
                  }`}
                >
                  {category}
                </button>

                {isOpen && (
                  <div className="absolute left-0 top-full mt-1 w-64 py-1 bg-fluxon-surface border border-fluxon-border rounded-md shadow-2xl z-50">
                    {menus[category].map((item) => (
                      <button
                        key={item.label}
                        type="button"
                        disabled={item.disabled}
                        onClick={() => {
                          setActiveMenu(null);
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
                )}
              </div>
            );
          })}
        </nav>

        {toolbarError && (
          <span
            className="ml-2 text-[11px] font-mono text-fluxon-accent truncate max-w-[160px]"
            title={toolbarError}
          >
            {toolbarError}
          </span>
        )}
      </div>

      {/* Center Zone: Responsive Command Palette Trigger */}
      <button
        type="button"
        onClick={() => setCommandPaletteOpen(true)}
        title={`Search or run command (${isMac ? "⌘K" : "Ctrl+K"})`}
        className="flex h-7 flex-1 min-w-[36px] max-w-[280px] mx-2 items-center justify-between gap-2 px-2.5 rounded-md bg-fluxon-bg/70 hover:bg-fluxon-elevated border border-fluxon-border/70 text-xs text-fluxon-muted hover:text-fluxon-text transition-colors overflow-hidden"
      >
        <span className="flex items-center gap-2 min-w-0 truncate">
          <Search className="w-3.5 h-3.5 text-fluxon-dim shrink-0" />
          <span className="hidden xl:inline truncate">
            Search or run command...
          </span>
          <span className="hidden lg:inline xl:hidden truncate">
            Search...
          </span>
        </span>
        <span className="hidden lg:inline text-[10px] font-mono text-fluxon-dim shrink-0">
          {isMac ? "⌘K" : "Ctrl+K"}
        </span>
      </button>

      {/* Right Zone: Locked Execution Anchor */}
      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => toggleRightDock()}
          title={rightDockOpen ? "Hide Right Tool Dock" : "Show Right Tool Dock"}
          className={`h-7 w-7 inline-flex items-center justify-center rounded transition-colors ${
            rightDockOpen
              ? "bg-fluxon-elevated/80 text-fluxon-text"
              : "text-fluxon-muted hover:text-fluxon-text hover:bg-fluxon-elevated"
          }`}
        >
          <PanelRight className="w-3.5 h-3.5" />
        </button>

        {projectMode === "cpp" && pioEnvs.length > 0 && (
          <select
            value={boardEnv ?? pioEnvs[0]}
            onChange={(e) => setBoardEnv(e.target.value)}
            title={`Active PlatformIO [env] Target${
              activeProject?.board ? ` · Board: ${activeProject.board}` : ""
            }`}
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

        <div className="h-7 flex items-center rounded hover:bg-fluxon-elevated transition-colors px-1.5">
          <span
            className={`w-1.5 h-1.5 rounded-full mr-1.5 shrink-0 ${
              hasPorts ? "bg-fluxon-success" : "bg-fluxon-dim"
            }`}
          />
          <select
            value={selectedPort}
            onChange={(e) => {
              const val = e.target.value;
              if (val === "__manual_ota__") {
                setManualIpInput("");
                setManualIpOpen(true);
                return;
              }
              if (val.startsWith("ota:")) {
                setSelectedPort(val, null, null);
                return;
              }
              const chosen = ports.find((p) => p.portName === val);
              setSelectedPort(val, chosen?.vid ?? null, chosen?.pid ?? null);
            }}
            className="bg-transparent text-xs font-mono text-fluxon-muted hover:text-fluxon-text focus:outline-none max-w-[140px] cursor-pointer"
          >
            <option value="" className="bg-fluxon-surface text-fluxon-text">
              No Port
            </option>
            {ports.length > 0 && (
              <optgroup
                label="USB Serial Ports"
                className="bg-fluxon-surface text-fluxon-muted"
              >
                {ports.map((p) => (
                  <option
                    key={p.portName}
                    value={p.portName}
                    className="bg-fluxon-surface text-fluxon-text"
                  >
                    {p.portName} — {p.description}
                  </option>
                ))}
              </optgroup>
            )}
            <optgroup
              label="Wireless (OTA)"
              className="bg-fluxon-surface text-fluxon-muted"
            >
              {otaDevices.map((d) => (
                <option
                  key={`ota-${d.ip}`}
                  value={`ota:${d.ip}`}
                  className="bg-fluxon-surface text-fluxon-text"
                >
                  {d.hostname || d.ip} ({d.ip})
                </option>
              ))}
              {manualOtaIps
                .filter((ip) => !otaDevices.some((d) => d.ip === ip))
                .map((ip) => (
                  <option
                    key={`manual-${ip}`}
                    value={`ota:${ip}`}
                    className="bg-fluxon-surface text-fluxon-text"
                  >
                    OTA ({ip})
                  </option>
                ))}
              <option
                value="__manual_ota__"
                className="bg-fluxon-surface text-fluxon-accent"
              >
                Add Manual IP...
              </option>
            </optgroup>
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
      </div>

      {/* Add Manual OTA IP Modal */}
      {manualIpOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setManualIpOpen(false);
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const clean = manualIpInput.trim();
              if (!clean) return;
              addManualOtaIp(clean);
              setSelectedPort(`ota:${clean}`, null, null);
              setManualIpOpen(false);
            }}
            className="w-full max-w-sm rounded-lg bg-fluxon-surface border border-fluxon-border p-4 space-y-3 shadow-2xl"
          >
            <div className="text-xs font-semibold text-fluxon-text">
              Add Manual Wireless (OTA) IP
            </div>
            <input
              type="text"
              autoFocus
              value={manualIpInput}
              onChange={(e) => setManualIpInput(e.target.value)}
              placeholder="192.168.1.42 or esp32.local"
              className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setManualIpOpen(false)}
                className="px-3 py-1 rounded bg-fluxon-elevated border border-fluxon-border text-xs text-fluxon-text"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1 rounded bg-fluxon-accent text-xs font-medium text-white"
              >
                Select Target
              </button>
            </div>
          </form>
        </div>
      )}

      {/* OTA Password Prompt Modal */}
      {otaPromptOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOtaPromptOpen(false);
          }}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const pw = otaPwInput;
              if (otaRememberPw) {
                setOtaPassword(pw);
              }
              setOtaPromptOpen(false);
              void executeFlash(otaPromptOpenSerial, pw || null);
            }}
            className="w-full max-w-sm rounded-lg bg-fluxon-surface border border-fluxon-border p-4 space-y-3 shadow-2xl"
          >
            <div className="text-xs font-semibold text-fluxon-text">
              Wireless OTA Password ({selectedPort.slice(4)})
            </div>
            <p className="text-[11px] text-fluxon-muted">
              Enter your ArduinoOTA password if configured, or leave blank if no password is set.
            </p>
            <input
              type="password"
              autoFocus
              value={otaPwInput}
              onChange={(e) => setOtaPwInput(e.target.value)}
              placeholder="Optional OTA password"
              className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
            />
            <label className="flex items-center gap-2 text-[11px] text-fluxon-muted cursor-pointer">
              <input
                type="checkbox"
                checked={otaRememberPw}
                onChange={(e) => setOtaRememberPw(e.target.checked)}
              />
              <span>Remember password for this project</span>
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOtaPromptOpen(false)}
                className="px-3 py-1 rounded bg-fluxon-elevated border border-fluxon-border text-xs text-fluxon-text"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-3 py-1 rounded bg-fluxon-accent text-xs font-medium text-white"
              >
                Flash OTA
              </button>
            </div>
          </form>
        </div>
      )}
    </header>
  );
}
