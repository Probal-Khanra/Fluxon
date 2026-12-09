export type ProjectKind = "cpp" | "micropython";

export type LayoutMode = "fixed" | "dockable";

export type EngineStage =
  | "checking"
  | "missing"
  | "installing"
  | "ready"
  | "error";

export interface BootstrapProgressEvent {
  step: string;
  message: string;
  percent: number;
}

export interface EngineStatus {
  stage: EngineStage;
  message: string;
  uvAvailable: boolean;
  pythonReady: boolean;
  pioReady: boolean;
  mpremoteReady: boolean;
  esptoolReady: boolean;
  envPath: string | null;
}

export interface SerialPortInfo {
  portName: string;
  description: string;
  vid: number | null;
  pid: number | null;
  manufacturer: string | null;
  serialNumber: string | null;
}

export interface ProjectSummary {
  name: string;
  path: string;
  kind: ProjectKind;
  board: string;
  framework?: string | null;
  lastOpened: number;
  pinned?: boolean;
}

export interface FileNode {
  name: string;
  path: string;
  isDir: boolean;
  children?: FileNode[];
}

export interface EditorTab {
  path: string;
  name: string;
  content: string;
  isDirty: boolean;
  language: string;
}

export interface CreateProjectRequest {
  name: string;
  parentDir: string;
  kind: ProjectKind;
  board: string;
  framework?: string;
}

export interface BuildOutputEvent {
  stream: "stdout" | "stderr" | "system";
  line: string;
}

export interface BuildOutputChunkEvent {
  stream: "stdout" | "stderr" | "system";
  chunk: string;
}

export interface ToolchainSyncEvent {
  status: "syncing" | "ready" | "error";
  message: string;
}

export interface BuildFinishedEvent {
  success: boolean;
  exitCode: number | null;
}

export type BuildState = "idle" | "compiling" | "flashing";

export interface SerialMacro {
  label: string;
  command: string;
}

export interface WorkspaceConfig {
  selectedPort: string | null;
  selectedPortVid: number | null;
  selectedPortPid: number | null;
  baudRate: number;
  boardEnv: string | null;
  serialMacros: SerialMacro[];
  otaPassword?: string | null;
  manualOtaIps?: string[];
}

export interface SnapshotInfo {
  fileName: string;
  sizeBytes: number;
  createdAt: number;
}

export interface SerialDataEvent {
  data: string;
}

export interface SerialReconnectEvent {
  portName: string;
  baudRate: number;
}

export interface FluxonError {
  code: string;
  module: string;
  message: string;
  details?: string | null;
}

export interface AppSettings {
  theme: string;
  uiFontFamily: string;
  fontFamily: string;
  fontSize: number;
  layoutMode: LayoutMode;
  mockHardware: boolean;
  liteMode: boolean;
  toolbarPinned: string[];
  customAccent: string | null;
  surfacePreset: string;
  borderStrength: string;
  uiDensity: string;
  cornerRadius: string;
  editorTheme: string;
  editorLineHeight: number;
  editorLigatures: boolean;
  autoCheckUpdates: boolean;
  skippedUpdateVersion: string | null;
  hasSeenWelcomeCard: boolean;
  customTokens?: Record<string, string>;
}

export interface ThemeDefinition {
  id: string;
  name: string;
  isDark: boolean;
  tokens: Record<string, string>;
}

export interface CustomPinoutEntry {
  id: string;
  jsonContent: string;
}

export interface DecodedFrame {
  address: string;
  function: string;
  file: string;
  line: number | null;
  inProject: boolean;
}

export interface MemorySymbol {
  name: string;
  sizeBytes: number;
  section: string;
  region: string;
}

export interface MemoryAnalysis {
  envName: string;
  ramUsed: number;
  ramMax: number;
  ramPercent: number;
  flashUsed: number;
  flashMax: number;
  flashPercent: number;
  symbols: MemorySymbol[];
}

export interface ClangdStatus {
  available: boolean;
  path: string | null;
  version: string | null;
}

export type LspState = "idle" | "indexing" | "ready" | "missing" | "error";

export interface PioConfig {
  envName: string;
  platform: string;
  board: string;
  framework: string;
  uploadSpeed: string | null;
  monitorSpeed: string | null;
  cpuFreq: string | null;
  libLdfMode: string | null;
  buildFlags: string[];
  libDeps: string[];
}

export interface LibrarySearchResult {
  name: string;
  owner: string;
  version: string;
  description: string;
  frameworks: string[];
}

export interface InstalledLibraryGroup {
  name: string;
  spec: string;
  isPrimary: boolean;
  dependencies: string[];
}

export interface DataFileEntry {
  name: string;
  relativePath: string;
  path: string;
  sizeBytes: number;
}

export interface FilesystemInfo {
  dataExists: boolean;
  dataPath: string;
  filesystemType: string;
  totalBytes: number;
  files: DataFileEntry[];
}

export interface OtaDevice {
  hostname: string;
  ip: string;
  port: number;
  board: string | null;
}

export interface PioPlatformInfo {
  name: string;
  title: string;
  version: string;
}

export interface MpyFileEntry {
  name: string;
  size: number | null;
  isDir: boolean;
}

export interface DoctorCheckItem {
  id: string;
  title: string;
  status: "pass" | "warn" | "fail";
  summary: string;
  actionLabel: string | null;
  actionUrl: string | null;
  copyCommand?: string | null;
}

export interface DoctorPortInfo {
  portName: string;
  chipFamily: string;
  description: string;
  vidPid: string | null;
  lockedByOther: boolean;
  heldByFluxon: boolean;
}

export interface ConnectionDoctorReport {
  checks: DoctorCheckItem[];
  ports: DoctorPortInfo[];
}

export interface MultiFlashResult {
  port: string;
  success: boolean;
  error?: string | null;
}

export interface GitFileStatus {
  path: string;
  status: string;
  staged: boolean;
}

export interface GitRepoStatus {
  isRepo: boolean;
  branch: string;
  files: GitFileStatus[];
}

export interface GitDiffResult {
  path: string;
  original: string;
  modified: string;
}

export interface PackSensorParam {
  key: string;
  label: string;
  boardDefault?: string;
  literalDefault?: string;
}

export interface PackSensorDef {
  id: string;
  name: string;
  category: string;
  bus: string;
  description: string;
  libDep?: string;
  params: PackSensorParam[];
  cppTemplate: string;
  mpyTemplate?: string;
}

export interface HardwarePack {
  id: string;
  name: string;
  author?: string;
  version?: string;
  description?: string;
  sensors: PackSensorDef[];
}
