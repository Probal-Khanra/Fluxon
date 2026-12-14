import { invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open as openDialog, save as saveDialog } from "@tauri-apps/plugin-dialog";
import type {
  AppSettings,
  BootstrapProgressEvent,
  BuildFinishedEvent,
  BuildOutputChunkEvent,
  BuildOutputEvent,
  ClangdStatus,
  ConnectionDoctorReport,
  CreateProjectRequest,
  CustomPinoutEntry,
  DecodedFrame,
  EngineStatus,
  FileNode,
  FilesystemInfo,
  FluxonError,
  GitDiffResult,
  GitRepoStatus,
  HardwarePack,
  InstalledLibraryGroup,
  LibrarySearchResult,
  MemoryAnalysis,
  MpyFileEntry,
  MultiFlashResult,
  OtaDevice,
  PioConfig,
  PioPlatformInfo,
  ProjectSummary,
  SerialDataEvent,
  ToolchainSyncEvent,
  SerialPortInfo,
  SerialReconnectEvent,
  SnapshotInfo,
  ThemeDefinition,
  WorkspaceConfig,
} from "@/types";

export function formatTauriError(err: unknown): string {
  if (typeof err === "string") return err;
  if (err && typeof err === "object" && "message" in err) {
    const fe = err as Partial<FluxonError>;
    const prefix = fe.code ? `[${fe.code}] ` : "";
    const details = fe.details ? ` (${fe.details})` : "";
    return `${prefix}${fe.message}${details}`;
  }
  return String(err);
}

/**
 * Typed IPC boundary for all Fluxon backend calls and event subscriptions.
 * React components must never call Tauri `invoke()` directly.
 */
export const tauriApi = {
  engine: {
    checkStatus: () => invoke<EngineStatus>("check_engine_status"),
    startBootstrap: () => invoke<EngineStatus>("start_bootstrap"),
    onBootstrapProgress: (
      handler: (event: BootstrapProgressEvent) => void
    ): Promise<UnlistenFn> =>
      listen<BootstrapProgressEvent>("engine-bootstrap-progress", (event) =>
        handler(event.payload)
      ),
    onToolchainSync: (
      handler: (event: ToolchainSyncEvent) => void
    ): Promise<UnlistenFn> =>
      listen<ToolchainSyncEvent>("toolchain-sync-status", (event) =>
        handler(event.payload)
      ),
  },

  project: {
    getRecent: () => invoke<ProjectSummary[]>("get_recent_projects"),
    togglePinRecent: (path: string) =>
      invoke<ProjectSummary[]>("toggle_pin_recent_project", { path }),
    removeRecent: (path: string) =>
      invoke<ProjectSummary[]>("remove_recent_project", { path }),
    create: (request: CreateProjectRequest) =>
      invoke<ProjectSummary>("create_project", { request }),
    open: (path: string) => invoke<ProjectSummary>("open_project", { path }),
    importIno: (inoPath: string, targetDir: string, board: string) =>
      invoke<ProjectSummary>("import_ino_sketch", { inoPath, targetDir, board }),
    readTree: (projectPath: string) =>
      invoke<FileNode[]>("read_project_tree", { projectPath }),
    readFile: (path: string) => invoke<string>("read_file", { path }),
    writeFile: (path: string, content: string) =>
      invoke<void>("write_file", { path, content }),
    createFile: (path: string) => invoke<void>("create_file", { path }),
    deleteFile: (path: string) => invoke<void>("delete_file", { path }),
    createFolder: (path: string) => invoke<void>("create_folder", { path }),
    renameFile: (oldPath: string, newPath: string) =>
      invoke<void>("rename_file", { oldPath, newPath }),
    moveWorkspaceEntry: (sourcePath: string, targetDir: string) =>
      invoke<string>("move_workspace_entry", { sourcePath, targetDir }),
    revealInExplorer: (path: string) =>
      invoke<void>("reveal_in_explorer", { path }),
    loadWorkspaceConfig: (projectPath: string) =>
      invoke<WorkspaceConfig>("load_workspace_config", { projectPath }),
    saveWorkspaceConfig: (projectPath: string, config: WorkspaceConfig) =>
      invoke<void>("save_workspace_config", { projectPath, config }),
    exportCleanZip: (projectPath: string, destZipPath: string) =>
      invoke<string>("export_clean_project_zip", { projectPath, destZipPath }),
  },

  snapshots: {
    save: (projectPath: string, label?: string) =>
      invoke<SnapshotInfo>("save_firmware_snapshot", {
        projectPath,
        label: label || null,
      }),
    list: (projectPath: string) =>
      invoke<SnapshotInfo[]>("list_firmware_snapshots", { projectPath }),
    restore: (projectPath: string, snapshotFile: string) =>
      invoke<void>("restore_firmware_snapshot", { projectPath, snapshotFile }),
  },

  build: {
    compile: (
      projectPath: string,
      environment?: string | null,
      activeFile?: string | null
    ) =>
      invoke<boolean>("compile_project", {
        projectPath,
        environment: environment || null,
        activeFile: activeFile || null,
      }),
    flash: (
      projectPath: string,
      port: string,
      environment?: string | null,
      otaPassword?: string | null,
      activeFile?: string | null
    ) =>
      invoke<boolean>("flash_project", {
        projectPath,
        port,
        environment: environment || null,
        otaPassword: otaPassword ?? null,
        activeFile: activeFile || null,
      }),
    erase: (projectPath: string, port: string, environment?: string | null) =>
      invoke<boolean>("erase_flash", {
        projectPath,
        port,
        environment: environment || null,
      }),
    flashMulti: (
      projectPath: string,
      ports: string[],
      environment?: string | null
    ) =>
      invoke<MultiFlashResult[]>("flash_multi_ports", {
        projectPath,
        ports,
        environment: environment || null,
      }),
    onOutput: (handler: (event: BuildOutputEvent) => void): Promise<UnlistenFn> =>
      listen<BuildOutputEvent>("build-output", (event) => handler(event.payload)),
    onOutputChunk: (
      handler: (event: BuildOutputChunkEvent) => void
    ): Promise<UnlistenFn> =>
      listen<BuildOutputChunkEvent>("build-output-chunk", (event) =>
        handler(event.payload)
      ),
    onFinished: (
      handler: (event: BuildFinishedEvent) => void
    ): Promise<UnlistenFn> =>
      listen<BuildFinishedEvent>("build-finished", (event) =>
        handler(event.payload)
      ),
  },

  serial: {
    listPorts: () => invoke<SerialPortInfo[]>("list_serial_ports"),
    open: (port: string, baud: number) =>
      invoke<void>("open_serial", { port, baud }),
    close: () => invoke<void>("close_serial"),
    send: (data: string) => invoke<void>("send_serial", { data }),
    openSecondary: (port: string, baud: number) =>
      invoke<void>("open_serial_secondary", { port, baud }),
    closeSecondary: () => invoke<void>("close_serial_secondary"),
    sendSecondary: (data: string) =>
      invoke<void>("send_serial_secondary", { data }),
    setDtrRts: (dtr: boolean, rts: boolean) =>
      invoke<void>("set_dtr_rts", { dtr, rts }),
    hardReset: () => invoke<void>("hard_reset_board"),
    enterBootloader: () => invoke<void>("enter_bootloader"),
    appendLog: (projectPath: string, fileName: string, content: string) =>
      invoke<void>("append_serial_log", { projectPath, fileName, content }),
    onData: (handler: (event: SerialDataEvent) => void): Promise<UnlistenFn> =>
      listen<SerialDataEvent>("serial-data", (event) => handler(event.payload)),
    onDataSecondary: (
      handler: (event: SerialDataEvent) => void
    ): Promise<UnlistenFn> =>
      listen<SerialDataEvent>("serial-data-2", (event) => handler(event.payload)),
    onReconnectRequest: (
      handler: (event: SerialReconnectEvent) => void
    ): Promise<UnlistenFn> =>
      listen<SerialReconnectEvent>("serial-reconnect-request", (event) =>
        handler(event.payload)
      ),
  },

  diagnostics: {
    getReport: () => invoke<string>("get_diagnostic_report"),
    runDoctor: () => invoke<ConnectionDoctorReport>("run_connection_doctor"),
  },

  config: {
    readPio: (projectPath: string) =>
      invoke<PioConfig>("read_pio_config", { projectPath }),
    writePio: (projectPath: string, config: PioConfig) =>
      invoke<void>("write_pio_config", { projectPath, config }),
    cleanBuildCache: (projectPath: string) =>
      invoke<number>("clean_build_cache", { projectPath }),
    listEnvs: (projectPath: string) =>
      invoke<string[]>("list_pio_envs", { projectPath }),
  },

  libraries: {
    search: (query: string) =>
      invoke<LibrarySearchResult[]>("search_libraries", { query }),
    install: (projectPath: string, libSpec: string) =>
      invoke<void>("install_library", { projectPath, libSpec }),
    uninstall: (projectPath: string, libName: string) =>
      invoke<void>("uninstall_library", { projectPath, libName }),
    listInstalled: (projectPath: string) =>
      invoke<string[]>("list_installed_libraries", { projectPath }),
    listInstalledGrouped: (projectPath: string) =>
      invoke<InstalledLibraryGroup[]>("list_installed_libraries_grouped", {
        projectPath,
      }),
  },

  platforms: {
    list: () => invoke<PioPlatformInfo[]>("list_pio_platforms"),
    install: (platform: string) =>
      invoke<boolean>("install_pio_platform", { platform }),
    updateAll: () => invoke<boolean>("update_pio_platforms"),
  },

  git: {
    status: (projectPath: string) =>
      invoke<GitRepoStatus>("git_status", { projectPath }),
    diffFile: (projectPath: string, filePath: string, staged: boolean) =>
      invoke<GitDiffResult>("git_diff_file", { projectPath, filePath, staged }),
    stage: (projectPath: string, paths: string[]) =>
      invoke<void>("git_stage", { projectPath, paths }),
    unstage: (projectPath: string, paths: string[]) =>
      invoke<void>("git_unstage", { projectPath, paths }),
    commit: (projectPath: string, message: string) =>
      invoke<string>("git_commit", { projectPath, message }),
    push: (projectPath: string) =>
      invoke<string>("git_push", { projectPath }),
    init: (projectPath: string) =>
      invoke<void>("git_init", { projectPath }),
  },

  mpy: {
    listFiles: (port: string) =>
      invoke<MpyFileEntry[]>("mpy_list_files", { port }),
    uploadFile: (port: string, localPath: string, remotePath: string) =>
      invoke<void>("mpy_upload_file", { port, localPath, remotePath }),
    runFile: (port: string, localPath: string) =>
      invoke<void>("mpy_run_file", { port, localPath }),
  },

  settings: {
    get: () => invoke<AppSettings>("get_settings"),
    save: (settings: AppSettings) =>
      invoke<AppSettings>("save_settings", { settings }),
    setMockHardware: (enabled: boolean) =>
      invoke<boolean>("set_mock_hardware", { enabled }),
    listSavedThemes: () => invoke<ThemeDefinition[]>("list_saved_themes"),
    saveCustomTheme: (theme: ThemeDefinition) =>
      invoke<void>("save_custom_theme", { theme }),
    getCachedFontCss: (fontName: string) =>
      invoke<string | null>("get_cached_font_css", { fontName }),
    downloadAndCacheFont: (fontName: string) =>
      invoke<string>("download_and_cache_font", { fontName }),
    setWindowCaptionColor: (hex: string) =>
      invoke<void>("set_window_caption_color", { hex }),
  },

  pinouts: {
    listCustom: () => invoke<CustomPinoutEntry[]>("list_custom_pinouts"),
    saveCustom: (id: string, jsonContent: string) =>
      invoke<void>("save_custom_pinout", { id, jsonContent }),
    deleteCustom: (id: string) =>
      invoke<void>("delete_custom_pinout", { id }),
  },

  filesystem: {
    inspect: (projectPath: string) =>
      invoke<FilesystemInfo>("inspect_filesystem", { projectPath }),
    initData: (projectPath: string, fsType: string) =>
      invoke<FilesystemInfo>("init_filesystem_data", { projectPath, fsType }),
    build: (projectPath: string, environment?: string | null) =>
      invoke<boolean>("build_filesystem", {
        projectPath,
        environment: environment || null,
      }),
    upload: (projectPath: string, port: string, environment?: string | null) =>
      invoke<boolean>("upload_filesystem", {
        projectPath,
        port,
        environment: environment || null,
      }),
  },

  ota: {
    discover: () => invoke<OtaDevice[]>("discover_ota_devices"),
  },

  debug: {
    decodeBacktrace: (projectPath: string, backtraceText: string) =>
      invoke<DecodedFrame[]>("decode_esp32_backtrace", {
        projectPath,
        backtraceText,
      }),
    analyzeMemory: (projectPath: string) =>
      invoke<MemoryAnalysis>("analyze_firmware_memory", { projectPath }),
  },

  lsp: {
    checkClangdStatus: () => invoke<ClangdStatus>("check_clangd_status"),
    generateCompileDb: (projectPath: string) =>
      invoke<string>("generate_compile_db", { projectPath }),
    start: (projectPath: string) => invoke<void>("lsp_start", { projectPath }),
    send: (jsonRpcPayload: string) =>
      invoke<void>("lsp_send", { jsonRpcPayload }),
    stop: () => invoke<void>("lsp_stop"),
    onMessage: (handler: (payload: string) => void): Promise<UnlistenFn> =>
      listen<string>("lsp-message", (event) => handler(event.payload)),
  },

  packs: {
    list: () => invoke<HardwarePack[]>("list_hardware_packs"),
    install: (packJson: string) =>
      invoke<HardwarePack>("install_hardware_pack", { packJson }),
    delete: (packId: string) =>
      invoke<void>("delete_hardware_pack", { packId }),
  },

  community: {
    fetchRegistry: (url: string) =>
      invoke<string>("fetch_community_registry", { url }),
  },

  dialogs: {
    pickFolder: (title = "Select Folder") =>
      openDialog({ directory: true, multiple: false, title }) as Promise<string | null>,
    pickInoFile: () =>
      openDialog({
        directory: false,
        multiple: false,
        title: "Import Arduino Sketch (.ino)",
        filters: [{ name: "Arduino Sketch", extensions: ["ino"] }],
      }) as Promise<string | null>,
    pickJsonFile: () =>
      openDialog({
        directory: false,
        multiple: false,
        title: "Import Board Pinout JSON",
        filters: [{ name: "Pinout JSON", extensions: ["json"] }],
      }) as Promise<string | null>,
    saveZipFile: (defaultName: string) =>
      saveDialog({
        title: "Export Clean Project ZIP",
        defaultPath: defaultName,
        filters: [{ name: "ZIP Archive", extensions: ["zip"] }],
      }),
  },
};
