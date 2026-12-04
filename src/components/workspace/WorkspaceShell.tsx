import { lazy, Suspense, useEffect, useRef } from "react";
import {
  DockviewReact,
  type DockviewApi,
  type DockviewReadyEvent,
  type IDockviewPanelProps,
} from "dockview";
import "dockview/dist/styles/dockview.css";
import { EngineStatusBar } from "@/components/common/EngineStatusBar";
import { useAppStore, type WorkspaceToolId } from "@/store/useAppStore";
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
};

const TOOL_PANEL_META: Record<
  Exclude<WorkspaceToolId, "code">,
  { id: string; component: string; title: string }
> = {
  pinouts: {
    id: "tool-pinouts",
    component: "pinoutViewer",
    title: "Pinout Viewer",
  },
  config: {
    id: "tool-config",
    component: "pioConfig",
    title: "platformio.ini",
  },
  libraries: {
    id: "tool-libraries",
    component: "libraryManager",
    title: "Libraries",
  },
  calculator: {
    id: "tool-calculator",
    component: "hardwareCalc",
    title: "Hardware Calc",
  },
  plotter: {
    id: "tool-plotter",
    component: "telemetryPlotter",
    title: "Telemetry Plotter",
  },
  crash: {
    id: "tool-crash",
    component: "crashDecoder",
    title: "Crash Decoder",
  },
  memory: {
    id: "tool-memory",
    component: "memoryMap",
    title: "Memory Map",
  },
};

export function WorkspaceShell() {
  const layoutMode = useAppStore((s) => s.layoutMode);
  const panelRequest = useAppStore((s) => s.panelRequest);
  const apiRef = useRef<DockviewApi | null>(null);

  const applyLockState = (api: DockviewApi, mode: "fixed" | "dockable") => {
    const locked = mode === "fixed";
    for (const group of api.groups) {
      group.locked = locked;
      group.header.hidden = locked && group.panels.length <= 1;
    }
  };

  useEffect(() => {
    if (apiRef.current) {
      applyLockState(apiRef.current, layoutMode);
    }
  }, [layoutMode]);

  useEffect(() => {
    const api = apiRef.current;
    if (!api || !panelRequest) return;

    if (panelRequest.tool === "code") {
      const editor = api.getPanel("code-editor");
      editor?.api.setActive();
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
      <div className="flex-1 overflow-hidden">
        <DockviewReact
          className="dockview-theme-fluxon h-full w-full"
          components={components}
          onReady={handleReady}
          disableDnd={layoutMode === "fixed"}
        />
      </div>
      <EngineStatusBar />
    </div>
  );
}
