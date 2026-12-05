import { create } from "zustand";
import {
  applyThemeDefinition,
  resolveEffectiveTokens,
} from "@/styles/themes";
import type {
  AppSettings,
  BootstrapProgressEvent,
  ClangdStatus,
  EditorTab,
  EngineStage,
  EngineStatus,
  FileNode,
  LayoutMode,
  LspState,
  ProjectSummary,
  SerialPortInfo,
  ThemeDefinition,
} from "@/types";

export type ActiveToolModal =
  | "none"
  | "pinouts"
  | "calculator"
  | "doctor"
  | "settings"
  | "snippets"
  | "snapshots"
  | "about"
  | "examples"
  | "pinConflicts"
  | "sensors"
  | "docs"
  | "multiFlash";

export type WorkspaceToolId =
  | "code"
  | "pinouts"
  | "config"
  | "libraries"
  | "calculator"
  | "plotter"
  | "crash"
  | "memory"
  | "filesystem"
  | "platforms"
  | "git";

interface AppState {
  // Navigation & layout
  view: "hub" | "workspace";
  layoutMode: LayoutMode;
  setView: (view: "hub" | "workspace") => void;
  setLayoutMode: (mode: LayoutMode) => void;

  // Global tool modals, workspace persona & command palette
  activeModal: ActiveToolModal;
  activePersona: WorkspaceToolId;
  panelRequest: { tool: WorkspaceToolId; nonce: number } | null;
  commandPaletteOpen: boolean;
  setActiveModal: (modal: ActiveToolModal) => void;
  setActivePersona: (persona: WorkspaceToolId) => void;
  openWorkspaceTool: (tool: WorkspaceToolId) => void;
  setCommandPaletteOpen: (open: boolean) => void;

  // Appearance & runtime settings
  settings: AppSettings;
  customThemes: ThemeDefinition[];
  setCustomThemes: (themes: ThemeDefinition[]) => void;
  applySettings: (settings: AppSettings) => void;

  // Engine bootstrap state
  engineStatus: EngineStage;
  engineInfo: EngineStatus;
  bootstrapProgress: BootstrapProgressEvent | null;
  setEngineStatus: (status: EngineStage) => void;
  setEngineInfo: (info: EngineStatus) => void;
  setBootstrapProgress: (progress: BootstrapProgressEvent | null) => void;

  // IntelliSense / LSP state
  lspState: LspState;
  clangdStatus: ClangdStatus | null;
  setLspState: (state: LspState) => void;
  setClangdStatus: (status: ClangdStatus | null) => void;

  // Non-intrusive app updater state
  availableUpdate: { version: string; notes: string } | null;
  updateToastVisible: boolean;
  setAvailableUpdate: (update: { version: string; notes: string } | null) => void;
  setUpdateToastVisible: (visible: boolean) => void;

  // Bottom drawer, explorer, right dock & editor status
  explorerOpen: boolean;
  setExplorerOpen: (open: boolean) => void;
  toggleExplorer: () => void;
  rightDockOpen: boolean;
  rightDockWidth: number;
  rightDockTools: Exclude<WorkspaceToolId, "code">[];
  rightDockActiveTool: Exclude<WorkspaceToolId, "code"> | null;
  popOutRequest: { tool: Exclude<WorkspaceToolId, "code">; nonce: number } | null;
  setRightDockOpen: (open: boolean) => void;
  toggleRightDock: () => void;
  setRightDockWidth: (width: number) => void;
  setRightDockActiveTool: (tool: Exclude<WorkspaceToolId, "code">) => void;
  closeRightDockTool: (tool: Exclude<WorkspaceToolId, "code">) => void;
  popOutRightDockTool: (tool: Exclude<WorkspaceToolId, "code">) => void;
  bottomPanelOpen: boolean;
  bottomPanelMinimized: boolean;
  setBottomPanelOpen: (open: boolean) => void;
  setBottomPanelMinimized: (minimized: boolean) => void;
  toggleBottomPanel: () => void;
  cursorPosition: { line: number; column: number };
  setCursorPosition: (pos: { line: number; column: number }) => void;
  postBuildMemory: { ramPercent: number; flashPercent: number } | null;
  setPostBuildMemory: (
    mem: { ramPercent: number; flashPercent: number } | null
  ) => void;
  clearTerminalNonce: number;
  triggerClearTerminal: () => void;

  // Hardware & serial state
  ports: SerialPortInfo[];
  otaDevices: import("@/types").OtaDevice[];
  selectedPort: string;
  baudRate: number;
  serialConnected: boolean;
  setPorts: (ports: SerialPortInfo[]) => void;
  setOtaDevices: (devices: import("@/types").OtaDevice[]) => void;
  setSelectedPort: (port: string) => void;
  setBaudRate: (baud: number) => void;
  setSerialConnected: (connected: boolean) => void;

  // Project & file tree state
  recentProjects: ProjectSummary[];
  activeProject: ProjectSummary | null;
  fileTree: FileNode[];
  setRecentProjects: (projects: ProjectSummary[]) => void;
  setActiveProject: (project: ProjectSummary | null) => void;
  setFileTree: (tree: FileNode[]) => void;

  // Editor tabs
  tabs: EditorTab[];
  activeTabPath: string | null;
  openTab: (tab: EditorTab) => void;
  closeTab: (path: string) => void;
  setActiveTabPath: (path: string) => void;
  updateTabContent: (path: string, content: string) => void;
  markTabClean: (path: string) => void;

  // Build state
  isBuilding: boolean;
  setIsBuilding: (building: boolean) => void;
}

const initialSettings: AppSettings = {
  theme: "fluxon-obsidian",
  uiFontFamily: "Inter",
  fontFamily: "JetBrains Mono",
  fontSize: 13,
  layoutMode: "fixed",
  mockHardware: false,
  liteMode: false,
  toolbarPinned: ["pinout", "libraries", "serial"],
  customAccent: null,
  surfacePreset: "obsidian",
  borderStrength: "subtle",
  uiDensity: "default",
  cornerRadius: "modern",
  editorTheme: "fluxon-obsidian",
  editorLineHeight: 1.5,
  editorLigatures: true,
  autoCheckUpdates: true,
  skippedUpdateVersion: null,
  hasSeenWelcomeCard: false,
};

const initialEngineInfo: EngineStatus = {
  stage: "checking",
  message: "Checking engine status...",
  uvAvailable: false,
  pythonReady: false,
  pioReady: false,
  mpremoteReady: false,
  esptoolReady: false,
  envPath: null,
};

export const useAppStore = create<AppState>((set, get) => ({
  view: "hub",
  layoutMode: "fixed",
  setView: (view) => set({ view }),
  setLayoutMode: (layoutMode) => set({ layoutMode }),

  activeModal: "none",
  activePersona: "code",
  panelRequest: null,
  commandPaletteOpen: false,
  setActiveModal: (activeModal) => set({ activeModal }),
  setActivePersona: (activePersona) => set({ activePersona }),
  openWorkspaceTool: (tool) => {
    const state = get();
    if (state.view === "workspace") {
      if (tool === "code") {
        set({
          activePersona: tool,
          panelRequest: { tool, nonce: Date.now() },
        });
        return;
      }
      const nextTools = state.rightDockTools.includes(tool)
        ? state.rightDockTools
        : [...state.rightDockTools, tool];
      set({
        activePersona: tool,
        rightDockOpen: true,
        rightDockTools: nextTools,
        rightDockActiveTool: tool,
      });
    } else if (tool === "pinouts" || tool === "calculator") {
      set({ activeModal: tool });
    }
  },
  setCommandPaletteOpen: (commandPaletteOpen) => set({ commandPaletteOpen }),

  settings: initialSettings,
  customThemes: [],
  setCustomThemes: (customThemes) => set({ customThemes }),
  applySettings: (settings) => {
    const root = document.documentElement.style;
    const uiFont = settings.uiFontFamily || "Inter";
    root.setProperty(
      "--font-sans",
      `"${uiFont}", "Inter", system-ui, -apple-system, sans-serif`
    );
    root.setProperty(
      "--font-mono",
      `"${settings.fontFamily}", "JetBrains Mono", "Consolas", monospace`
    );
    root.setProperty("--font-size-editor", `${settings.fontSize}px`);

    const resolved = resolveEffectiveTokens(settings, get().customThemes);
    applyThemeDefinition({
      id: settings.theme,
      name: settings.theme,
      isDark: resolved.isDark,
      tokens: resolved.tokens,
    });

    if (settings.liteMode) {
      document.documentElement.dataset.lite = "true";
    } else {
      delete document.documentElement.dataset.lite;
    }

    set({
      settings: {
        ...settings,
        uiFontFamily: uiFont,
        liteMode: Boolean(settings.liteMode),
        toolbarPinned: settings.toolbarPinned ?? ["pinout", "libraries", "serial"],
      },
      layoutMode: settings.layoutMode,
    });
  },

  engineStatus: "checking",
  engineInfo: initialEngineInfo,
  bootstrapProgress: null,
  setEngineStatus: (engineStatus) => set({ engineStatus }),
  setEngineInfo: (engineInfo) =>
    set({ engineInfo, engineStatus: engineInfo.stage }),
  setBootstrapProgress: (bootstrapProgress) => set({ bootstrapProgress }),

  lspState: "idle",
  clangdStatus: null,
  setLspState: (lspState) => set({ lspState }),
  setClangdStatus: (clangdStatus) => set({ clangdStatus }),

  availableUpdate: null,
  updateToastVisible: false,
  setAvailableUpdate: (availableUpdate) => set({ availableUpdate }),
  setUpdateToastVisible: (updateToastVisible) => set({ updateToastVisible }),

  explorerOpen: true,
  setExplorerOpen: (explorerOpen) => set({ explorerOpen }),
  toggleExplorer: () =>
    set((state) => ({ explorerOpen: !state.explorerOpen })),
  rightDockOpen: true,
  rightDockWidth: 340,
  rightDockTools: ["pinouts", "libraries"],
  rightDockActiveTool: "pinouts",
  popOutRequest: null,
  setRightDockOpen: (rightDockOpen) => set({ rightDockOpen }),
  toggleRightDock: () =>
    set((state) => ({ rightDockOpen: !state.rightDockOpen })),
  setRightDockWidth: (width) =>
    set({ rightDockWidth: Math.max(280, Math.min(650, Math.round(width))) }),
  setRightDockActiveTool: (tool) =>
    set({ rightDockActiveTool: tool, rightDockOpen: true, activePersona: tool }),
  closeRightDockTool: (tool) =>
    set((state) => {
      const nextTools = state.rightDockTools.filter((t) => t !== tool);
      const nextActive =
        state.rightDockActiveTool === tool
          ? nextTools[nextTools.length - 1] ?? null
          : state.rightDockActiveTool;
      return {
        rightDockTools: nextTools,
        rightDockActiveTool: nextActive,
        rightDockOpen: nextTools.length > 0 ? state.rightDockOpen : false,
      };
    }),
  popOutRightDockTool: (tool) =>
    set((state) => {
      const nextTools = state.rightDockTools.filter((t) => t !== tool);
      const nextActive =
        state.rightDockActiveTool === tool
          ? nextTools[nextTools.length - 1] ?? null
          : state.rightDockActiveTool;
      return {
        rightDockTools: nextTools,
        rightDockActiveTool: nextActive,
        rightDockOpen: nextTools.length > 0 ? state.rightDockOpen : false,
        popOutRequest: { tool, nonce: Date.now() },
      };
    }),
  bottomPanelOpen: true,
  bottomPanelMinimized: false,
  setBottomPanelOpen: (bottomPanelOpen) => set({ bottomPanelOpen }),
  setBottomPanelMinimized: (bottomPanelMinimized) =>
    set({ bottomPanelMinimized }),
  toggleBottomPanel: () =>
    set((state) => {
      if (!state.bottomPanelOpen) {
        return { bottomPanelOpen: true, bottomPanelMinimized: false };
      }
      return { bottomPanelOpen: false };
    }),
  cursorPosition: { line: 1, column: 1 },
  setCursorPosition: (cursorPosition) => set({ cursorPosition }),
  postBuildMemory: null,
  setPostBuildMemory: (postBuildMemory) => set({ postBuildMemory }),
  clearTerminalNonce: 0,
  triggerClearTerminal: () =>
    set((state) => ({ clearTerminalNonce: state.clearTerminalNonce + 1 })),

  ports: [],
  otaDevices: [],
  selectedPort: "",
  baudRate: 115200,
  serialConnected: false,
  setPorts: (ports) => set({ ports }),
  setOtaDevices: (otaDevices) => set({ otaDevices }),
  setSelectedPort: (selectedPort) => set({ selectedPort }),
  setBaudRate: (baudRate) => set({ baudRate }),
  setSerialConnected: (serialConnected) => set({ serialConnected }),

  recentProjects: [],
  activeProject: null,
  fileTree: [],
  setRecentProjects: (recentProjects) => set({ recentProjects }),
  setActiveProject: (activeProject) => set({ activeProject }),
  setFileTree: (fileTree) => set({ fileTree }),

  tabs: [],
  activeTabPath: null,
  openTab: (tab) =>
    set((state) => {
      const exists = state.tabs.some((t) => t.path === tab.path);
      if (exists) {
        return { activeTabPath: tab.path };
      }
      return { tabs: [...state.tabs, tab], activeTabPath: tab.path };
    }),
  closeTab: (path) =>
    set((state) => {
      const nextTabs = state.tabs.filter((t) => t.path !== path);
      let nextActive = state.activeTabPath;
      if (state.activeTabPath === path) {
        nextActive = nextTabs.length > 0 ? nextTabs[nextTabs.length - 1].path : null;
      }
      return { tabs: nextTabs, activeTabPath: nextActive };
    }),
  setActiveTabPath: (activeTabPath) => set({ activeTabPath }),
  updateTabContent: (path, content) =>
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.path === path ? { ...t, content, isDirty: true } : t
      ),
    })),
  markTabClean: (path) =>
    set((state) => ({
      tabs: state.tabs.map((t) => (t.path === path ? { ...t, isDirty: false } : t)),
    })),

  isBuilding: false,
  setIsBuilding: (isBuilding) => set({ isBuilding }),
}));
