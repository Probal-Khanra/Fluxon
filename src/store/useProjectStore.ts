import { create } from "zustand";
import { tauriApi } from "@/api/tauri";
import { lspClient } from "@/services/lspClient";
import { useAppStore } from "@/store/useAppStore";
import type {
  BuildState,
  EditorTab,
  FileNode,
  ProjectKind,
  ProjectSummary,
  SerialMacro,
  SerialPortInfo,
} from "@/types";

export function detectLanguage(fileName: string): string {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".cpp") || lower.endsWith(".cc") || lower.endsWith(".cxx"))
    return "cpp";
  if (lower.endsWith(".c")) return "c";
  if (lower.endsWith(".h") || lower.endsWith(".hpp")) return "cpp";
  if (lower.endsWith(".ino")) return "cpp";
  if (lower.endsWith(".py")) return "python";
  if (lower.endsWith(".ini")) return "ini";
  if (lower.endsWith(".json")) return "json";
  if (lower.endsWith(".md")) return "markdown";
  if (lower.endsWith(".yaml") || lower.endsWith(".yml")) return "yaml";
  return "plaintext";
}

function findEntryFile(nodes: FileNode[], preferredNames: string[]): FileNode | null {
  for (const name of preferredNames) {
    const stack = [...nodes];
    while (stack.length > 0) {
      const node = stack.shift()!;
      if (!node.isDir && node.name.toLowerCase() === name.toLowerCase()) {
        return node;
      }
      if (node.children) {
        stack.push(...node.children);
      }
    }
  }
  return null;
}

interface ProjectStoreState {
  projectPath: string | null;
  projectName: string;
  projectMode: ProjectKind;
  fileTree: FileNode[];
  openTabs: EditorTab[];
  activeTabPath: string | null;
  selectedPort: string;
  selectedPortVid: number | null;
  selectedPortPid: number | null;
  baudRate: number;
  boardEnv: string | null;
  pioEnvs: string[];
  serialMacros: SerialMacro[];
  otaPassword: string | null;
  manualOtaIps: string[];
  serialConnected: boolean;
  buildState: BuildState;
  terminalTab: "build" | "serial" | "plotter";
  jumpRequest: { path: string; line: number; column?: number; nonce: number } | null;
  insertSnippetRequest: { code: string; nonce: number } | null;

  setActiveTabPath: (path: string | null) => void;
  setSelectedPort: (port: string, vid?: number | null, pid?: number | null) => void;
  resolvePreferredPort: (ports: SerialPortInfo[]) => void;
  setBaudRate: (baud: number) => void;
  setBoardEnv: (env: string | null) => void;
  setSerialMacros: (macros: SerialMacro[]) => void;
  setOtaPassword: (password: string | null) => void;
  addManualOtaIp: (ip: string) => void;
  setSerialConnected: (connected: boolean) => void;
  setBuildState: (state: BuildState) => void;
  setTerminalTab: (tab: "build" | "serial" | "plotter") => void;
  jumpToLocation: (path: string, line: number, column?: number) => Promise<void>;
  insertCodeAtCursor: (code: string) => void;

  loadProject: (project: ProjectSummary) => Promise<void>;
  refreshFileTree: () => Promise<void>;
  openFile: (path: string, name: string) => Promise<void>;
  closeTab: (path: string) => void;
  updateTabContent: (path: string, content: string) => void;
  saveTab: (path: string) => Promise<void>;
  saveAllDirtyTabs: () => Promise<void>;
  persistWorkspaceConfig: () => Promise<void>;
  resetProject: () => void;
}

export const useProjectStore = create<ProjectStoreState>((set, get) => ({
  projectPath: null,
  projectName: "",
  projectMode: "cpp",
  fileTree: [],
  openTabs: [],
  activeTabPath: null,
  selectedPort: "",
  selectedPortVid: null,
  selectedPortPid: null,
  baudRate: 115200,
  boardEnv: null,
  pioEnvs: [],
  serialMacros: [],
  otaPassword: null,
  manualOtaIps: [],
  serialConnected: false,
  buildState: "idle",
  terminalTab: "build",
  jumpRequest: null,
  insertSnippetRequest: null,

  setActiveTabPath: (activeTabPath) => set({ activeTabPath }),

  setSelectedPort: (selectedPort, vid, pid) => {
    set((state) => ({
      selectedPort,
      selectedPortVid: vid !== undefined ? vid : state.selectedPortVid,
      selectedPortPid: pid !== undefined ? pid : state.selectedPortPid,
    }));
    void get().persistWorkspaceConfig();
  },

  resolvePreferredPort: (ports) => {
    const { selectedPort, selectedPortVid, selectedPortPid } = get();
    if (ports.length === 0) return;

    // 1. If currently selected port is still connected, keep it
    if (selectedPort && ports.some((p) => p.portName === selectedPort)) {
      return;
    }

    // 2. Match saved VID/PID even if COM port number changed
    if (selectedPortVid !== null && selectedPortPid !== null) {
      const vidPidMatch = ports.find(
        (p) => p.vid === selectedPortVid && p.pid === selectedPortPid
      );
      if (vidPidMatch) {
        set({ selectedPort: vidPidMatch.portName });
        void get().persistWorkspaceConfig();
        return;
      }
    }

    // 3. Fallback to first available port
    if (!selectedPort) {
      set({
        selectedPort: ports[0].portName,
        selectedPortVid: ports[0].vid,
        selectedPortPid: ports[0].pid,
      });
    }
  },

  setBaudRate: (baudRate) => {
    set({ baudRate });
    void get().persistWorkspaceConfig();
  },

  setBoardEnv: (boardEnv) => {
    set({ boardEnv });
    void get().persistWorkspaceConfig();
  },

  setSerialMacros: (serialMacros) => {
    set({ serialMacros: serialMacros.slice(0, 5) });
    void get().persistWorkspaceConfig();
  },

  setOtaPassword: (otaPassword) => {
    set({ otaPassword });
    void get().persistWorkspaceConfig();
  },

  addManualOtaIp: (ip) => {
    const clean = ip.trim();
    if (!clean) return;
    const prev = get().manualOtaIps;
    if (!prev.includes(clean)) {
      set({ manualOtaIps: [...prev, clean] });
      void get().persistWorkspaceConfig();
    }
  },

  setSerialConnected: (serialConnected) => set({ serialConnected }),
  setBuildState: (buildState) => set({ buildState }),
  setTerminalTab: (terminalTab) => {
    useAppStore.getState().setBottomPanelOpen(true);
    useAppStore.getState().setBottomPanelMinimized(false);
    set({ terminalTab });
  },

  jumpToLocation: async (path, line, column = 1) => {
    const name = path.split(/[/\\]/).pop() || path;
    await get().openFile(path, name);
    set({ jumpRequest: { path, line, column, nonce: Date.now() } });
  },

  insertCodeAtCursor: (code) => {
    set({ insertSnippetRequest: { code, nonce: Date.now() } });
  },

  loadProject: async (project) => {
    useAppStore.getState().setPostBuildMemory(null);
    set({
      projectPath: project.path,
      projectName: project.name,
      projectMode: project.kind,
      openTabs: [],
      activeTabPath: null,
      buildState: "idle",
    });

    const [tree, wsConfig, envs] = await Promise.all([
      tauriApi.project.readTree(project.path),
      tauriApi.project.loadWorkspaceConfig(project.path).catch(() => ({
        selectedPort: null,
        selectedPortVid: null,
        selectedPortPid: null,
        baudRate: 115200,
        boardEnv: null,
        serialMacros: [],
        otaPassword: null,
        manualOtaIps: [],
      })),
      project.kind === "cpp"
        ? tauriApi.config.listEnvs(project.path).catch(() => [] as string[])
        : Promise.resolve([] as string[]),
    ]);

    set({
      fileTree: tree,
      selectedPort: wsConfig.selectedPort ?? "",
      selectedPortVid: wsConfig.selectedPortVid ?? null,
      selectedPortPid: wsConfig.selectedPortPid ?? null,
      baudRate: wsConfig.baudRate || 115200,
      boardEnv: wsConfig.boardEnv ?? (envs.length > 0 ? envs[0] : null),
      pioEnvs: envs,
      serialMacros: wsConfig.serialMacros ?? [],
      otaPassword: wsConfig.otaPassword ?? null,
      manualOtaIps: wsConfig.manualOtaIps ?? [],
    });

    const entry = findEntryFile(
      tree,
      project.kind === "micropython"
        ? ["main.py", "boot.py"]
        : ["main.cpp", "main.c", "platformio.ini"]
    );
    if (entry) {
      await get().openFile(entry.path, entry.name);
    }

    if (project.kind === "cpp") {
      const hasCompileDb = tree.some(
        (n) => !n.isDir && n.name.toLowerCase() === "compile_commands.json"
      );
      void lspClient.startForProject(project.path, hasCompileDb);
    } else {
      void lspClient.stop();
    }
  },

  refreshFileTree: async () => {
    const { projectPath } = get();
    if (!projectPath) return;
    const tree = await tauriApi.project.readTree(projectPath);
    set({ fileTree: tree });
  },

  openFile: async (path, name) => {
    const existing = get().openTabs.find((t) => t.path === path);
    if (existing) {
      set({ activeTabPath: path });
      return;
    }

    const content = await tauriApi.project.readFile(path);
    const tab: EditorTab = {
      path,
      name,
      content,
      isDirty: false,
      language: detectLanguage(name),
    };
    set((state) => ({
      openTabs: [...state.openTabs, tab],
      activeTabPath: path,
    }));

    if (tab.language === "cpp" || tab.language === "c") {
      lspClient.didOpen(path, tab.language, content);
    }
  },

  closeTab: (path) =>
    set((state) => {
      const nextTabs = state.openTabs.filter((t) => t.path !== path);
      let nextActive = state.activeTabPath;
      if (state.activeTabPath === path) {
        nextActive =
          nextTabs.length > 0 ? nextTabs[nextTabs.length - 1].path : null;
      }
      return { openTabs: nextTabs, activeTabPath: nextActive };
    }),

  updateTabContent: (path, content) => {
    lspClient.didChange(path, content);
    set((state) => ({
      openTabs: state.openTabs.map((t) =>
        t.path === path ? { ...t, content, isDirty: true } : t
      ),
    }));
  },

  saveTab: async (path) => {
    const tab = get().openTabs.find((t) => t.path === path);
    if (!tab) return;
    await tauriApi.project.writeFile(tab.path, tab.content);
    lspClient.didSave(tab.path, tab.content);
    set((state) => ({
      openTabs: state.openTabs.map((t) =>
        t.path === path ? { ...t, isDirty: false } : t
      ),
    }));
  },

  saveAllDirtyTabs: async () => {
    const dirtyTabs = get().openTabs.filter((t) => t.isDirty);
    for (const tab of dirtyTabs) {
      await tauriApi.project.writeFile(tab.path, tab.content);
      lspClient.didSave(tab.path, tab.content);
    }
    if (dirtyTabs.length > 0) {
      set((state) => ({
        openTabs: state.openTabs.map((t) => ({ ...t, isDirty: false })),
      }));
    }
  },

  persistWorkspaceConfig: async () => {
    const {
      projectPath,
      selectedPort,
      selectedPortVid,
      selectedPortPid,
      baudRate,
      boardEnv,
      serialMacros,
      otaPassword,
      manualOtaIps,
    } = get();
    if (!projectPath) return;
    try {
      await tauriApi.project.saveWorkspaceConfig(projectPath, {
        selectedPort: selectedPort || null,
        selectedPortVid,
        selectedPortPid,
        baudRate,
        boardEnv,
        serialMacros,
        otaPassword,
        manualOtaIps,
      });
    } catch {
      // Ignore transient workspace config write failures
    }
  },

  resetProject: () => {
    void lspClient.stop();
    set({
      projectPath: null,
      projectName: "",
      fileTree: [],
      openTabs: [],
      activeTabPath: null,
      serialConnected: false,
      buildState: "idle",
    });
  },
}));
