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

export interface TabTargetPreference {
  port?: string;
  env?: string;
}

function getTabTargetsStorageKey(projectPath: string): string {
  return `fluxon:tab-targets:${projectPath}`;
}

function loadTabTargetMap(projectPath: string): Record<string, TabTargetPreference> {
  try {
    const raw = localStorage.getItem(getTabTargetsStorageKey(projectPath));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function persistTabTargetMap(
  projectPath: string | null,
  map: Record<string, TabTargetPreference>
) {
  if (!projectPath) return;
  try {
    localStorage.setItem(getTabTargetsStorageKey(projectPath), JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function parsePortDirective(content: string): string | undefined {
  const firstLines = content.split(/\r?\n/).slice(0, 5);
  for (const line of firstLines) {
    const match = line.match(/^\s*(?:\/\/|#)\s*@port\s+([^\s]+)/i);
    if (match?.[1]) {
      return match[1];
    }
  }
  return undefined;
}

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
  secondaryPort: string;
  secondaryBaudRate: number;
  secondaryConnected: boolean;
  boardEnv: string | null;
  pioEnvs: string[];
  serialMacros: SerialMacro[];
  otaPassword: string | null;
  manualOtaIps: string[];
  serialConnected: boolean;
  buildState: BuildState;
  terminalTab: "build" | "serial" | "plotter";
  tabTargetMap: Record<string, TabTargetPreference>;
  jumpRequest: { path: string; line: number; column?: number; nonce: number } | null;
  insertSnippetRequest: { code: string; nonce: number } | null;

  setActiveTabPath: (path: string | null) => void;
  setSelectedPort: (port: string, vid?: number | null, pid?: number | null) => void;
  resolvePreferredPort: (ports: SerialPortInfo[]) => void;
  setBaudRate: (baud: number) => void;
  setSecondaryPort: (port: string) => void;
  setSecondaryBaudRate: (baud: number) => void;
  setSecondaryConnected: (connected: boolean) => void;
  setBoardEnv: (env: string | null) => void;
  updateMovedEntryTabs: (oldPath: string, newPath: string) => void;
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
  syncOpenTabsFromDisk: () => Promise<void>;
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
  secondaryPort: "",
  secondaryBaudRate: 115200,
  secondaryConnected: false,
  boardEnv: null,
  pioEnvs: [],
  serialMacros: [],
  otaPassword: null,
  manualOtaIps: [],
  serialConnected: false,
  buildState: "idle",
  terminalTab: "build",
  tabTargetMap: {},
  jumpRequest: null,
  insertSnippetRequest: null,

  setActiveTabPath: (activeTabPath) => {
    set({ activeTabPath });
    if (!activeTabPath) return;
    const { openTabs, tabTargetMap, pioEnvs } = get();
    const tab = openTabs.find((t) => t.path === activeTabPath);
    const pref = tabTargetMap[activeTabPath];
    const directivePort = tab ? parsePortDirective(tab.content) : undefined;
    const targetPort = directivePort ?? pref?.port;

    const updates: Partial<ProjectStoreState> = {};
    if (targetPort) {
      const connectedPorts = useAppStore.getState().ports;
      const matched = connectedPorts.find((p) => p.portName === targetPort);
      if (matched) {
        updates.selectedPort = matched.portName;
        updates.selectedPortVid = matched.vid ?? null;
        updates.selectedPortPid = matched.pid ?? null;
      } else if (targetPort.startsWith("ota:")) {
        updates.selectedPort = targetPort;
        updates.selectedPortVid = null;
        updates.selectedPortPid = null;
      }
    }
    if (pref?.env && (pioEnvs.length === 0 || pioEnvs.includes(pref.env))) {
      updates.boardEnv = pref.env;
    }
    if (Object.keys(updates).length > 0) {
      set(updates);
      void get().persistWorkspaceConfig();
    }
  },

  setSelectedPort: (selectedPort, vid, pid) => {
    set((state) => {
      const nextMap = { ...state.tabTargetMap };
      if (state.activeTabPath) {
        nextMap[state.activeTabPath] = {
          ...nextMap[state.activeTabPath],
          port: selectedPort || undefined,
        };
        persistTabTargetMap(state.projectPath, nextMap);
      }
      return {
        selectedPort,
        selectedPortVid: vid !== undefined ? vid : state.selectedPortVid,
        selectedPortPid: pid !== undefined ? pid : state.selectedPortPid,
        tabTargetMap: nextMap,
      };
    });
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

  setSecondaryPort: (secondaryPort) => set({ secondaryPort }),
  setSecondaryBaudRate: (secondaryBaudRate) => set({ secondaryBaudRate }),
  setSecondaryConnected: (secondaryConnected) => set({ secondaryConnected }),

  setBoardEnv: (boardEnv) => {
    set((state) => {
      const nextMap = { ...state.tabTargetMap };
      if (state.activeTabPath) {
        nextMap[state.activeTabPath] = {
          ...nextMap[state.activeTabPath],
          env: boardEnv || undefined,
        };
        persistTabTargetMap(state.projectPath, nextMap);
      }
      return { boardEnv, tabTargetMap: nextMap };
    });
    void get().persistWorkspaceConfig();
  },

  updateMovedEntryTabs: (oldPath, newPath) => {
    set((state) => {
      const sepOldSlash = `${oldPath}/`;
      const sepOldBack = `${oldPath}\\`;
      const remapPath = (p: string): string | null => {
        if (p === oldPath) return newPath;
        if (p.startsWith(sepOldSlash) || p.startsWith(sepOldBack)) {
          return `${newPath}${p.slice(oldPath.length)}`;
        }
        return null;
      };

      const nextTabs = state.openTabs.map((tab) => {
        const remapped = remapPath(tab.path);
        if (!remapped) return tab;
        const nextName = remapped.split(/[/\\]/).pop() || tab.name;
        return {
          ...tab,
          path: remapped,
          name: nextName,
          language: detectLanguage(nextName),
        };
      });

      const remappedActive = state.activeTabPath ? remapPath(state.activeTabPath) : null;
      const nextActiveTabPath = remappedActive ?? state.activeTabPath;

      const nextMap: Record<string, TabTargetPreference> = {};
      for (const [k, v] of Object.entries(state.tabTargetMap)) {
        nextMap[remapPath(k) ?? k] = v;
      }
      persistTabTargetMap(state.projectPath, nextMap);

      return {
        openTabs: nextTabs,
        activeTabPath: nextActiveTabPath,
        tabTargetMap: nextMap,
      };
    });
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
      tabTargetMap: loadTabTargetMap(project.path),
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

  syncOpenTabsFromDisk: async () => {
    const { projectPath, openTabs, fileTree } = get();
    if (!projectPath) return;

    const cleanTabs = openTabs.filter((t) => !t.isDirty);
    const updates = new Map<string, string>();

    await Promise.all(
      cleanTabs.map(async (tab) => {
        try {
          const diskContent = await tauriApi.project.readFile(tab.path);
          if (diskContent !== tab.content) {
            updates.set(tab.path, diskContent);
          }
        } catch {
          // File may have been moved or deleted externally; ignore
        }
      })
    );

    let nextTree: FileNode[] | null = null;
    try {
      const tree = await tauriApi.project.readTree(projectPath);
      if (JSON.stringify(tree) !== JSON.stringify(fileTree)) {
        nextTree = tree;
      }
    } catch {
      // Ignore transient tree read errors
    }

    if (updates.size === 0 && !nextTree) return;

    for (const [path, diskContent] of updates.entries()) {
      const tab = cleanTabs.find((t) => t.path === path);
      if (tab && (tab.language === "cpp" || tab.language === "c")) {
        lspClient.didChange(path, diskContent);
      }
    }

    set((state) => ({
      ...(nextTree ? { fileTree: nextTree } : {}),
      ...(updates.size > 0
        ? {
            openTabs: state.openTabs.map((t) => {
              if (t.isDirty) return t;
              const updated = updates.get(t.path);
              return updated !== undefined ? { ...t, content: updated } : t;
            }),
          }
        : {}),
    }));
  },

  openFile: async (path, name) => {
    const existing = get().openTabs.find((t) => t.path === path);
    if (existing) {
      get().setActiveTabPath(path);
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
    }));
    get().setActiveTabPath(path);

    if (tab.language === "cpp" || tab.language === "c") {
      lspClient.didOpen(path, tab.language, content);
    }
  },

  closeTab: (path) => {
    let nextActiveToApply: string | null = null;
    set((state) => {
      const nextTabs = state.openTabs.filter((t) => t.path !== path);
      let nextActive = state.activeTabPath;
      if (state.activeTabPath === path) {
        nextActive =
          nextTabs.length > 0 ? nextTabs[nextTabs.length - 1].path : null;
        nextActiveToApply = nextActive;
      }
      return { openTabs: nextTabs, activeTabPath: nextActive };
    });
    if (nextActiveToApply) {
      get().setActiveTabPath(nextActiveToApply);
    }
  },

  updateTabContent: (path, content) => {
    const existing = get().openTabs.find((t) => t.path === path);
    if (!existing || existing.content === content) return;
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
      tabTargetMap: {},
      serialConnected: false,
      buildState: "idle",
    });
  },
}));
