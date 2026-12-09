import { lazy, Suspense, useEffect, useRef, useState } from "react";
import {
  DockviewReact,
  type DockviewApi,
  type DockviewReadyEvent,
  type IDockviewPanelProps,
} from "dockview";
import "dockview/dist/styles/dockview.css";
import { Maximize2, X } from "lucide-react";
import { EngineStatusBar } from "@/components/common/EngineStatusBar";
import { useAppStore, type WorkspaceToolId } from "@/store/useAppStore";
import { useProjectStore } from "@/store/useProjectStore";
import { CodeEditor } from "./CodeEditor";
import { FileTree } from "./FileTree";
import { SerialTerminal } from "./SerialTerminal";
import { TopToolbar } from "./TopToolbar";

const PinoutViewerPanel = lazy(() =>
  import("@/components/tools/PinoutViewerPanel").then((m) => ({
    default: m.PinoutViewerPanel,
  }))
);
const PioConfigPanel = lazy(() =>
  import("@/components/tools/PioConfigPanel").then((m) => ({
    default: m.PioConfigPanel,
  }))
);
const LibraryManagerPanel = lazy(() =>
  import("@/components/tools/LibraryManagerPanel").then((m) => ({
    default: m.LibraryManagerPanel,
  }))
);
const HardwareCalcPanel = lazy(() =>
  import("@/components/tools/HardwareCalcPanel").then((m) => ({
    default: m.HardwareCalcPanel,
  }))
);
const TelemetryPlotterPanel = lazy(() =>
  import("@/components/tools/TelemetryPlotterPanel").then((m) => ({
    default: m.TelemetryPlotterPanel,
  }))
);
const CrashDecoderPanel = lazy(() =>
  import("@/components/tools/CrashDecoderPanel").then((m) => ({
    default: m.CrashDecoderPanel,
  }))
);
const MemoryMapPanel = lazy(() =>
  import("@/components/tools/MemoryMapPanel").then((m) => ({
    default: m.MemoryMapPanel,
  }))
);
const FilesystemPanel = lazy(() =>
  import("@/components/tools/FilesystemPanel").then((m) => ({
    default: m.FilesystemPanel,
  }))
);
const PlatformManagerPanel = lazy(() =>
  import("@/components/tools/PlatformManagerPanel").then((m) => ({
    default: m.PlatformManagerPanel,
  }))
);
const GitPanel = lazy(() =>
  import("@/components/tools/GitPanel").then((m) => ({
    default: m.GitPanel,
  }))
);

function LazyPanel({ children }: { children: React.ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="h-full w-full bg-fluxon-surface flex items-center justify-center text-xs font-mono text-fluxon-muted">
          Loading panel...
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

const components: Record<string, React.FunctionComponent<IDockviewPanelProps>> = {
  fileTree: () => <FileTree />,
  codeEditor: () => <CodeEditor />,
  serialTerminal: () => <SerialTerminal />,
  pinoutViewer: () => (
    <LazyPanel>
      <PinoutViewerPanel />
    </LazyPanel>
  ),
  pioConfig: () => (
    <LazyPanel>
      <PioConfigPanel />
    </LazyPanel>
  ),
  libraryManager: () => (
    <LazyPanel>
      <LibraryManagerPanel />
    </LazyPanel>
  ),
  hardwareCalc: () => (
    <LazyPanel>
      <HardwareCalcPanel />
    </LazyPanel>
  ),
  telemetryPlotter: () => (
    <LazyPanel>
      <TelemetryPlotterPanel />
    </LazyPanel>
  ),
  crashDecoder: () => (
    <LazyPanel>
      <CrashDecoderPanel />
    </LazyPanel>
  ),
  memoryMap: () => (
    <LazyPanel>
      <MemoryMapPanel />
    </LazyPanel>
  ),
  filesystem: () => (
    <LazyPanel>
      <FilesystemPanel />
    </LazyPanel>
  ),
  platformManager: () => (
    <LazyPanel>
      <PlatformManagerPanel />
    </LazyPanel>
  ),
  gitPanel: () => (
    <LazyPanel>
      <GitPanel />
    </LazyPanel>
  ),
};

const TOOL_PANEL_META: Record<
  Exclude<WorkspaceToolId, "code">,
  { id: string; component: string; title: string; shortTitle: string }
> = {
  pinouts: {
    id: "tool-pinouts",
    component: "pinoutViewer",
    title: "Pinout Viewer",
    shortTitle: "Pinouts",
  },
  config: {
    id: "tool-config",
    component: "pioConfig",
    title: "platformio.ini",
    shortTitle: "Config",
  },
  libraries: {
    id: "tool-libraries",
    component: "libraryManager",
    title: "Libraries",
    shortTitle: "Libraries",
  },
  calculator: {
    id: "tool-calculator",
    component: "hardwareCalc",
    title: "Hardware Calc",
    shortTitle: "Calc",
  },
  plotter: {
    id: "tool-plotter",
    component: "telemetryPlotter",
    title: "Telemetry Plotter",
    shortTitle: "Plotter",
  },
  crash: {
    id: "tool-crash",
    component: "crashDecoder",
    title: "Crash Decoder",
    shortTitle: "Crash",
  },
  memory: {
    id: "tool-memory",
    component: "memoryMap",
    title: "Memory Map",
    shortTitle: "Memory",
  },
  filesystem: {
    id: "tool-filesystem",
    component: "filesystem",
    title: "Filesystem (LittleFS)",
    shortTitle: "LittleFS",
  },
  platforms: {
    id: "tool-platforms",
    component: "platformManager",
    title: "Platform / Core Manager",
    shortTitle: "Platforms",
  },
  git: {
    id: "tool-git",
    component: "gitPanel",
    title: "Git & Diff Viewer",
    shortTitle: "Git",
  },
};

function renderRightDockTool(tool: Exclude<WorkspaceToolId, "code">) {
  switch (tool) {
    case "pinouts":
      return <PinoutViewerPanel />;
    case "config":
      return <PioConfigPanel />;
    case "libraries":
      return <LibraryManagerPanel />;
    case "calculator":
      return <HardwareCalcPanel />;
    case "plotter":
      return <TelemetryPlotterPanel />;
    case "crash":
      return <CrashDecoderPanel />;
    case "memory":
      return <MemoryMapPanel />;
    case "filesystem":
      return <FilesystemPanel />;
    case "platforms":
      return <PlatformManagerPanel />;
    case "git":
      return <GitPanel />;
  }
}

export function WorkspaceShell() {
  const layoutMode = useAppStore((s) => s.layoutMode);
  const panelRequest = useAppStore((s) => s.panelRequest);
  const popOutRequest = useAppStore((s) => s.popOutRequest);
  const explorerOpen = useAppStore((s) => s.explorerOpen);
  const toggleExplorer = useAppStore((s) => s.toggleExplorer);
  const rightDockOpen = useAppStore((s) => s.rightDockOpen);
  const rightDockWidth = useAppStore((s) => s.rightDockWidth);
  const rightDockTools = useAppStore((s) => s.rightDockTools);
  const rightDockActiveTool = useAppStore((s) => s.rightDockActiveTool);
  const setRightDockOpen = useAppStore((s) => s.setRightDockOpen);
  const setRightDockWidth = useAppStore((s) => s.setRightDockWidth);
  const setRightDockActiveTool = useAppStore((s) => s.setRightDockActiveTool);
  const closeRightDockTool = useAppStore((s) => s.closeRightDockTool);
  const popOutRightDockTool = useAppStore((s) => s.popOutRightDockTool);
  const bottomPanelOpen = useAppStore((s) => s.bottomPanelOpen);
  const bottomPanelMinimized = useAppStore((s) => s.bottomPanelMinimized);
  const toggleBottomPanel = useAppStore((s) => s.toggleBottomPanel);
  const activeTabPath = useProjectStore((s) => s.activeTabPath);
  const apiRef = useRef<DockviewApi | null>(null);
  const resizingRef = useRef(false);
  const [windowWidth, setWindowWidth] = useState(
    typeof window !== "undefined" ? window.innerWidth : 1280
  );

  useEffect(() => {
    const onResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const maxSidebarWidth =
    windowWidth < 1100 ? Math.max(200, Math.floor(windowWidth * 0.32)) : 650;
  const effectiveRightDockWidth = Math.min(rightDockWidth, maxSidebarWidth);

  const applyLockState = (api: DockviewApi, mode: "fixed" | "dockable") => {
    const locked = mode === "fixed";
    for (const group of api.groups) {
      group.locked = locked;
      group.header.hidden = locked && group.panels.length <= 1;
    }
  };

  const ensureCodeEditorPanel = (api: DockviewApi) => {
    const existing = api.getPanel("code-editor");
    if (existing) {
      existing.api.setActive();
      return existing;
    }

    const terminalPanel = api.getPanel("serial-terminal");
    const treePanel = api.getPanel("file-tree");
    const created = api.addPanel({
      id: "code-editor",
      component: "codeEditor",
      title: "Editor",
      position: terminalPanel
        ? { referencePanel: terminalPanel, direction: "above" }
        : treePanel
        ? { referencePanel: treePanel, direction: "right" }
        : undefined,
    });

    if (terminalPanel) {
      terminalPanel.group.api.setSize({
        height: bottomPanelMinimized ? 32 : 240,
      });
    }
    if (treePanel) {
      treePanel.group.api.setSize({
        width: windowWidth < 1100 ? Math.min(240, maxSidebarWidth) : 240,
      });
    }
    applyLockState(api, layoutMode);
    created.api.setActive();
    return created;
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "`") {
        e.preventDefault();
        toggleBottomPanel();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleExplorer();
      } else if ((e.ctrlKey || e.metaKey) && (e.key === "=" || e.key === "+")) {
        e.preventDefault();
        const cur = parseFloat(document.documentElement.style.zoom || "1") || 1;
        document.documentElement.style.zoom = String(Math.min(1.5, Number((cur + 0.1).toFixed(2))));
      } else if ((e.ctrlKey || e.metaKey) && e.key === "-") {
        e.preventDefault();
        const cur = parseFloat(document.documentElement.style.zoom || "1") || 1;
        document.documentElement.style.zoom = String(Math.max(0.7, Number((cur - 0.1).toFixed(2))));
      } else if ((e.ctrlKey || e.metaKey) && e.key === "0") {
        e.preventDefault();
        document.documentElement.style.zoom = "1";
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [toggleBottomPanel, toggleExplorer]);

  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;

    const existing = api.getPanel("file-tree");
    if (!explorerOpen) {
      if (existing) existing.api.close();
      return;
    }

    if (!existing) {
      const editorPanel = api.getPanel("code-editor");
      const created = api.addPanel({
        id: "file-tree",
        component: "fileTree",
        title: "Explorer",
        position: editorPanel
          ? { referencePanel: editorPanel, direction: "left" }
          : undefined,
      });
      created.group.api.setSize({
        width: windowWidth < 1100 ? Math.min(240, maxSidebarWidth) : 240,
      });
      applyLockState(api, layoutMode);
    } else if (windowWidth < 1100) {
      existing.group.api.setSize({ width: Math.min(240, maxSidebarWidth) });
    }
  }, [explorerOpen, layoutMode, windowWidth, maxSidebarWidth]);

  useEffect(() => {
    const api = apiRef.current;
    if (!api || !popOutRequest) return;

    const meta = TOOL_PANEL_META[popOutRequest.tool];
    const existing = api.getPanel(meta.id);
    if (existing) {
      existing.api.setActive();
      return;
    }

    const editorPanel = api.getPanel("code-editor");
    const created = api.addPanel({
      id: meta.id,
      component: meta.component,
      title: meta.title,
      position: editorPanel
        ? { referencePanel: editorPanel, direction: "within" }
        : undefined,
    });
    created.group.header.hidden = false;
    created.api.setActive();
  }, [popOutRequest]);

  const handleStartResize = (e: React.MouseEvent) => {
    e.preventDefault();
    resizingRef.current = true;
    const onMouseMove = (ev: MouseEvent) => {
      if (!resizingRef.current) return;
      setRightDockWidth(window.innerWidth - ev.clientX);
    };
    const onMouseUp = () => {
      resizingRef.current = false;
      window.removeEventListener("mousemove", onMouseMove);
      window.removeEventListener("mouseup", onMouseUp);
    };
    window.addEventListener("mousemove", onMouseMove);
    window.addEventListener("mouseup", onMouseUp);
  };

  useEffect(() => {
    const api = apiRef.current;
    if (!api) return;

    const existing = api.getPanel("serial-terminal");
    if (!bottomPanelOpen) {
      if (existing) {
        existing.api.close();
      }
      return;
    }

    if (!existing) {
      const editorPanel = api.getPanel("code-editor");
      const created = api.addPanel({
        id: "serial-terminal",
        component: "serialTerminal",
        title: "Output & Serial",
        position: editorPanel
          ? { referencePanel: editorPanel, direction: "below" }
          : undefined,
      });
      created.group.api.setSize({
        height: bottomPanelMinimized ? 32 : 240,
      });
      applyLockState(api, layoutMode);
    } else {
      existing.group.api.setSize({
        height: bottomPanelMinimized ? 32 : 240,
      });
    }
  }, [bottomPanelOpen, bottomPanelMinimized, layoutMode]);

  useEffect(() => {
    if (apiRef.current) {
      applyLockState(apiRef.current, layoutMode);
    }
  }, [layoutMode]);

  useEffect(() => {
    const api = apiRef.current;
    if (!api || !activeTabPath) return;
    ensureCodeEditorPanel(api);
  }, [activeTabPath]);

  useEffect(() => {
    const api = apiRef.current;
    if (!api || !panelRequest) return;

    if (panelRequest.tool === "code") {
      ensureCodeEditorPanel(api);
      return;
    }

    const meta = TOOL_PANEL_META[panelRequest.tool];
    const existing = api.getPanel(meta.id);
    if (existing) {
      existing.api.setActive();
      return;
    }

    const existingToolPanel = Object.values(TOOL_PANEL_META)
      .map((m) => api.getPanel(m.id))
      .find((p) => p !== undefined);

    const editorPanel = api.getPanel("code-editor");

    const created = api.addPanel({
      id: meta.id,
      component: meta.component,
      title: meta.title,
      position: existingToolPanel
        ? { referencePanel: existingToolPanel, direction: "within" }
        : editorPanel
        ? { referencePanel: editorPanel, direction: "right" }
        : undefined,
    });

    if (!existingToolPanel) {
      created.group.api.setSize({ width: 420 });
    }
    created.group.header.hidden = false;
    created.api.setActive();
  }, [panelRequest]);

  const handleReady = (event: DockviewReadyEvent) => {
    const api = event.api;
    apiRef.current = api;

    const editorPanel = api.addPanel({
      id: "code-editor",
      component: "codeEditor",
      title: "Editor",
    });

    const treePanel = api.addPanel({
      id: "file-tree",
      component: "fileTree",
      title: "Explorer",
      position: { referencePanel: editorPanel, direction: "left" },
    });

    api.addPanel({
      id: "serial-terminal",
      component: "serialTerminal",
      title: "Output & Serial",
      position: { referencePanel: editorPanel, direction: "below" },
    });

    treePanel.group.api.setSize({ width: 240 });
    const terminalPanel = api.getPanel("serial-terminal");
    terminalPanel?.group.api.setSize({ height: 240 });

    applyLockState(api, layoutMode);
  };

  return (
    <div className="flex flex-col h-full w-full bg-fluxon-bg text-fluxon-text overflow-hidden">
      <TopToolbar />
      <div className="flex-1 flex overflow-hidden min-h-0">
        <div className="flex-1 overflow-hidden min-w-0">
          <DockviewReact
            className="dockview-theme-fluxon h-full w-full"
            components={components}
            onReady={handleReady}
            disableDnd={layoutMode === "fixed"}
          />
        </div>

        {rightDockOpen && rightDockTools.length > 0 && rightDockActiveTool && (
          <aside
            style={{ width: `${effectiveRightDockWidth}px` }}
            className="relative h-full bg-fluxon-surface border-l border-fluxon-border flex flex-col shrink-0 overflow-hidden"
          >
            {/* Left-edge vertical resize handle */}
            <div
              onMouseDown={handleStartResize}
              title="Drag to resize tool dock"
              className="absolute left-0 top-0 bottom-0 w-1 cursor-col-resize hover:bg-fluxon-accent/60 transition-colors z-20"
            />

            {/* Right Dock Tab Strip & Header Actions */}
            <div className="h-8 pl-2 pr-1.5 bg-fluxon-surface border-b border-fluxon-border flex items-center justify-between gap-1 shrink-0 select-none">
              <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar min-w-0 flex-1 h-full">
                {rightDockTools.map((toolId) => {
                  const meta = TOOL_PANEL_META[toolId];
                  const active = rightDockActiveTool === toolId;
                  return (
                    <div
                      key={toolId}
                      onClick={() => setRightDockActiveTool(toolId)}
                      onMouseDown={(e) => {
                        if (e.button === 1) {
                          e.preventDefault();
                          e.stopPropagation();
                          closeRightDockTool(toolId);
                        }
                      }}
                      title={meta.title}
                      className={`group h-full px-2 inline-flex items-center gap-1.5 text-[11px] font-mono cursor-pointer border-b-2 shrink-0 transition-colors ${
                        active
                          ? "border-fluxon-accent text-fluxon-text bg-fluxon-bg/50"
                          : "border-transparent text-fluxon-muted hover:text-fluxon-text"
                      }`}
                    >
                      <span className="truncate max-w-[90px]">
                        {meta.shortTitle}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          closeRightDockTool(toolId);
                        }}
                        className="p-0.5 rounded opacity-50 group-hover:opacity-100 hover:bg-fluxon-elevated text-fluxon-dim hover:text-fluxon-text"
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center gap-0.5 shrink-0">
                <button
                  type="button"
                  onClick={() => popOutRightDockTool(rightDockActiveTool)}
                  title="Pop-out to Editor Tab"
                  className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
                >
                  <Maximize2 className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => setRightDockOpen(false)}
                  title="Close Right Tool Dock"
                  className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>

            {/* Active Right Dock Panel */}
            <div className="flex-1 overflow-hidden">
              <LazyPanel>{renderRightDockTool(rightDockActiveTool)}</LazyPanel>
            </div>
          </aside>
        )}
      </div>
      <EngineStatusBar />
    </div>
  );
}
