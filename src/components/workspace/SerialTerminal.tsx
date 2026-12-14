import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  ArrowDownToLine,
  ChevronDown,
  ChevronUp,
  Clock,
  Columns2,
  HelpCircle,
  Pencil,
  Plus,
  Radio,
  RotateCcw,
  Send,
  Terminal,
  Trash2,
  Wrench,
  X,
  Zap,
} from "lucide-react";

const TelemetryPlotterPanel = lazy(() =>
  import("@/components/tools/TelemetryPlotterPanel").then((m) => ({
    default: m.TelemetryPlotterPanel,
  }))
);
import { formatTauriError, tauriApi } from "@/api/tauri";
import { useAppStore } from "@/store/useAppStore";
import { useProjectStore } from "@/store/useProjectStore";

type LineEnding = "nl" | "cr" | "crlf" | "none";
type SendTarget = "primary" | "secondary" | "both";

const MAX_LOG_LINES = 1500;
const FLUSH_INTERVAL_MS = 60;
const BAUD_RATES = [9600, 57600, 115200, 230400, 460800, 921600];

const LINE_ENDING_MAP: Record<LineEnding, string> = {
  nl: "\n",
  cr: "\r",
  crlf: "\r\n",
  none: "",
};

interface BuildLogEntry {
  text: string;
  stream: "stdout" | "stderr" | "system";
}

function formatTimestamp(): string {
  const d = new Date();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  const ms = String(d.getMilliseconds()).padStart(3, "0");
  return `[${hh}:${mm}:${ss}.${ms}] `;
}

function toHexString(text: string): string {
  return Array.from(new TextEncoder().encode(text))
    .map((b) => b.toString(16).toUpperCase().padStart(2, "0"))
    .join(" ");
}

function copyTextToClipboard(text: string) {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).catch(() => {
      fallbackCopyText(text);
    });
    return;
  }
  fallbackCopyText(text);
}

function fallbackCopyText(text: string) {
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  try {
    document.execCommand("copy");
  } catch {
    // Ignore copy errors in restricted environments
  }
  document.body.removeChild(textarea);
}

function getSerialLineClass(line: string): string {
  if (/Guru Meditation|ERROR|\bERR\b/i.test(line)) {
    return "text-red-400";
  }
  if (/\bWARN(?:ING)?\b/i.test(line)) {
    return "text-yellow-400";
  }
  if (line.startsWith("[Fluxon")) {
    return "text-cyan-400";
  }
  return "text-[#f1f3f8]";
}

function renderSerialLine(line: string) {
  if (!line) return "\u00a0";
  if (/Guru Meditation|ERROR|\bERR\b|\bWARN(?:ING)?\b|^\[Fluxon/i.test(line)) {
    return line;
  }
  // Highlight key:value or "key":value telemetry pairs inline without breaking text selection
  const kvRegex = /("?[a-zA-Z_][a-zA-Z0-9_.-]*"?\s*[:=]\s*)(-?\d+(?:\.\d+)?)/g;
  if (!kvRegex.test(line)) {
    return line;
  }
  kvRegex.lastIndex = 0;
  const parts: Array<JSX.Element | string> = [];
  let lastIdx = 0;
  let match: RegExpExecArray | null;
  while ((match = kvRegex.exec(line)) !== null) {
    if (match.index > lastIdx) {
      parts.push(line.slice(lastIdx, match.index));
    }
    parts.push(
      <span key={`k-${match.index}`} className="text-sky-300">
        {match[1]}
      </span>
    );
    parts.push(
      <span key={`v-${match.index}`} className="text-emerald-300 font-semibold">
        {match[2]}
      </span>
    );
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < line.length) {
    parts.push(line.slice(lastIdx));
  }
  return parts;
}

function renderBuildLineWithLinks(
  line: string,
  onOpenLocation: (rawPath: string, lineNum: number, colNum: number) => void
) {
  const regex = /([A-Za-z]:\\[^\s:()]+|[^\s:()]+\.(?:cpp|c|h|hpp|ino|py)):(\d+)(?::(\d+))?/g;
  const parts: Array<JSX.Element | string> = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      parts.push(line.slice(lastIndex, match.index));
    }
    const rawPath = match[1];
    const lineNum = parseInt(match[2], 10);
    const colNum = match[3] ? parseInt(match[3], 10) : 1;
    const label = match[0];

    parts.push(
      <button
        key={`${match.index}-${label}`}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenLocation(rawPath, lineNum, colNum);
        }}
        className="underline decoration-dotted hover:text-fluxon-accent cursor-pointer text-left"
      >
        {label}
      </button>
    );
    lastIndex = match.index + label.length;
  }

  if (lastIndex < line.length) {
    parts.push(line.slice(lastIndex));
  }

  return parts.length > 0 ? parts : line;
}

interface SerialPaneHeaderProps {
  ports: string[];
  port: string;
  onPortChange: (port: string) => void;
  baud: number;
  onBaudChange: (baud: number) => void;
  connected: boolean;
  onToggleConnect: () => void;
  dtr: boolean;
  onToggleDtr: () => void;
  rts: boolean;
  onToggleRts: () => void;
  onHardReset?: () => void;
  onEnterBoot?: () => void;
  onClear: () => void;
  portPlaceholder: string;
  dtrRtsTitlePrefix?: string;
}

function SerialPaneHeader({
  ports,
  port,
  onPortChange,
  baud,
  onBaudChange,
  connected,
  onToggleConnect,
  dtr,
  onToggleDtr,
  rts,
  onToggleRts,
  onHardReset,
  onEnterBoot,
  onClear,
  portPlaceholder,
  dtrRtsTitlePrefix = "",
}: SerialPaneHeaderProps) {
  return (
    <div className="h-8 px-2 bg-fluxon-surface/75 border-b border-fluxon-border flex items-center justify-between gap-1.5 shrink-0 select-none">
      <div className="flex items-center gap-1.5 min-w-0">
        <select
          value={port}
          onChange={(e) => onPortChange(e.target.value)}
          disabled={connected}
          title="Select COM / serial port"
          className="h-6 bg-fluxon-bg border border-fluxon-border rounded px-1.5 text-[11px] font-mono text-fluxon-text focus:outline-none disabled:opacity-50 max-w-[120px] truncate"
        >
          <option value="">{portPlaceholder}</option>
          {ports.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          value={baud}
          onChange={(e) => onBaudChange(Number(e.target.value))}
          disabled={connected}
          title="Serial communication speed in bits/sec (must match Serial.begin(...))"
          className="h-6 bg-fluxon-bg border border-fluxon-border rounded px-1.5 text-[11px] font-mono text-fluxon-text focus:outline-none disabled:opacity-50"
        >
          {BAUD_RATES.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={onToggleConnect}
          title={connected ? "Disconnect active COM port" : "Connect to selected COM port"}
          className={`h-6 inline-flex items-center gap-1.5 px-2 rounded text-[11px] font-mono font-medium whitespace-nowrap border transition-colors ${
            connected
              ? "bg-fluxon-accent/15 border-fluxon-accent/40 text-fluxon-accent hover:bg-fluxon-accent/25"
              : "bg-fluxon-bg border-fluxon-border text-fluxon-text hover:bg-fluxon-elevated"
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full shrink-0 ${
              connected ? "bg-fluxon-success" : "bg-fluxon-dim"
            }`}
          />
          <span>{connected ? "Disconnect" : "Connect"}</span>
        </button>
      </div>

      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={onToggleDtr}
          title={`${dtrRtsTitlePrefix}Toggle Data Terminal Ready (DTR) control line`}
          className={`h-6 px-1.5 rounded text-[10px] font-mono whitespace-nowrap transition-colors ${
            dtr
              ? "bg-fluxon-elevated text-fluxon-accent border border-fluxon-accent/40"
              : "text-fluxon-muted hover:text-fluxon-text hover:bg-fluxon-elevated/60"
          }`}
        >
          DTR
        </button>

        <button
          type="button"
          onClick={onToggleRts}
          title={`${dtrRtsTitlePrefix}Toggle Request To Send (RTS) control line`}
          className={`h-6 px-1.5 rounded text-[10px] font-mono whitespace-nowrap transition-colors ${
            rts
              ? "bg-fluxon-elevated text-fluxon-accent border border-fluxon-accent/40"
              : "text-fluxon-muted hover:text-fluxon-text hover:bg-fluxon-elevated/60"
          }`}
        >
          RTS
        </button>

        {onHardReset && (
          <button
            type="button"
            onClick={onHardReset}
            disabled={!connected}
            title="Hardware Reset (RTS pulse)"
            className="h-6 px-1.5 rounded text-[10px] font-mono inline-flex items-center gap-1 text-fluxon-muted hover:text-fluxon-text hover:bg-fluxon-elevated/60 disabled:opacity-35 transition-colors"
          >
            <RotateCcw className="w-2.5 h-2.5" />
            <span>Reset</span>
          </button>
        )}

        {onEnterBoot && (
          <button
            type="button"
            onClick={onEnterBoot}
            disabled={!connected}
            title="Enter ROM Bootloader (ESP32/ESP8266 DTR+RTS sequence)"
            className="h-6 px-1.5 rounded text-[10px] font-mono text-fluxon-muted hover:text-amber-300 hover:bg-fluxon-elevated/60 disabled:opacity-35 transition-colors"
          >
            Boot
          </button>
        )}

        <button
          type="button"
          onClick={onClear}
          title="Clear pane output"
          className="h-6 w-6 inline-flex items-center justify-center rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text transition-colors"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}

export function SerialTerminal() {
  const openWorkspaceTool = useAppStore((s) => s.openWorkspaceTool);
  const availablePorts = useAppStore((s) => s.ports);
  const bottomPanelMinimized = useAppStore((s) => s.bottomPanelMinimized);
  const setBottomPanelMinimized = useAppStore((s) => s.setBottomPanelMinimized);
  const setBottomPanelOpen = useAppStore((s) => s.setBottomPanelOpen);
  const postBuildMemory = useAppStore((s) => s.postBuildMemory);
  const setPostBuildMemory = useAppStore((s) => s.setPostBuildMemory);
  const triggerClearTerminal = useAppStore((s) => s.triggerClearTerminal);
  const projectPath = useProjectStore((s) => s.projectPath);
  const terminalTab = useProjectStore((s) => s.terminalTab);
  const setTerminalTab = useProjectStore((s) => s.setTerminalTab);
  const selectedPort = useProjectStore((s) => s.selectedPort);
  const setSelectedPort = useProjectStore((s) => s.setSelectedPort);
  const baudRate = useProjectStore((s) => s.baudRate);
  const setBaudRate = useProjectStore((s) => s.setBaudRate);
  const serialConnected = useProjectStore((s) => s.serialConnected);
  const setSerialConnected = useProjectStore((s) => s.setSerialConnected);
  const port2 = useProjectStore((s) => s.secondaryPort);
  const setPort2 = useProjectStore((s) => s.setSecondaryPort);
  const baud2 = useProjectStore((s) => s.secondaryBaudRate);
  const setBaud2 = useProjectStore((s) => s.setSecondaryBaudRate);
  const connected2 = useProjectStore((s) => s.secondaryConnected);
  const setConnected2 = useProjectStore((s) => s.setSecondaryConnected);
  const serialMacros = useProjectStore((s) => s.serialMacros);
  const setSerialMacros = useProjectStore((s) => s.setSerialMacros);
  const jumpToLocation = useProjectStore((s) => s.jumpToLocation);

  const buildContainerRef = useRef<HTMLDivElement>(null);
  const serialContainerRef = useRef<HTMLDivElement>(null);
  const serial2ContainerRef = useRef<HTMLDivElement>(null);

  // Throttled 60ms ring buffers (never per-line setState)
  const buildLinesRef = useRef<BuildLogEntry[]>([]);
  const buildTailRef = useRef<BuildLogEntry | null>(null);
  const buildDirtyRef = useRef(false);
  const [buildLines, setBuildLines] = useState<BuildLogEntry[]>([]);
  const [bootPromptVisible, setBootPromptVisible] = useState(false);

  const serial1LinesRef = useRef<string[]>([]);
  const serial1TailRef = useRef<string>("");
  const serial1DirtyRef = useRef(false);
  const [serial1Lines, setSerial1Lines] = useState<string[]>([]);

  const serial2LinesRef = useRef<string[]>([]);
  const serial2TailRef = useRef<string>("");
  const serial2DirtyRef = useRef(false);
  const [serial2Lines, setSerial2Lines] = useState<string[]>([]);

  const buildPinnedRef = useRef(true);
  const serial1PinnedRef = useRef(true);
  const serial2PinnedRef = useRef(true);
  const isSelectingRef = useRef(false);

  useEffect(() => {
    const onMouseUp = () => {
      isSelectingRef.current = false;
    };
    window.addEventListener("mouseup", onMouseUp);
    return () => window.removeEventListener("mouseup", onMouseUp);
  }, []);

  const [dtr, setDtr] = useState(false);
  const [rts, setRts] = useState(false);
  const [dtr2, setDtr2] = useState(false);
  const [rts2, setRts2] = useState(false);
  const [lineEnding, setLineEnding] = useState<LineEnding>("nl");
  const [sendTarget, setSendTarget] = useState<SendTarget>("primary");
  const [inputText, setInputText] = useState("");
  const [serialError, setSerialError] = useState<string | null>(null);

  // Power-ups state
  const [showTimestamps, setShowTimestamps] = useState(false);
  const [hexMode, setHexMode] = useState(false);
  const [autoScroll, setAutoScroll] = useState(true);
  const [recordingLog, setRecordingLog] = useState(false);
  const [logFileName, setLogFileName] = useState<string>("");
  const [macrosOpen, setMacrosOpen] = useState(false);
  const [addingMacro, setAddingMacro] = useState(false);
  const [editingMacroIdx, setEditingMacroIdx] = useState<number | null>(null);
  const [newMacroLabel, setNewMacroLabel] = useState("");
  const [newMacroCmd, setNewMacroCmd] = useState("");
  const [guideOpen, setGuideOpen] = useState(false);

  // Dual Serial Monitor (Port 2) state
  const [dualMode, setDualMode] = useState(false);
  const [ports2, setPorts2] = useState<string[]>([]);

  useEffect(() => {
    const onOpenGuide = () => setGuideOpen(true);
    window.addEventListener("fluxon:open-serial-guide", onOpenGuide);
    return () =>
      window.removeEventListener("fluxon:open-serial-guide", onOpenGuide);
  }, []);

  const showTimestampsRef = useRef(showTimestamps);
  showTimestampsRef.current = showTimestamps;
  const hexModeRef = useRef(hexMode);
  hexModeRef.current = hexMode;
  const autoScrollRef = useRef(autoScroll);
  autoScrollRef.current = autoScroll;
  const recordingRef = useRef(recordingLog);
  recordingRef.current = recordingLog;
  const logFileRef = useRef(logFileName);
  logFileRef.current = logFileName;
  const projectPathRef = useRef(projectPath);
  projectPathRef.current = projectPath;

  const pushBuildLine = useCallback((entry: BuildLogEntry) => {
    const cleanText = entry.text.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "");
    if (buildTailRef.current) {
      buildLinesRef.current.push(buildTailRef.current);
      buildTailRef.current = null;
    }
    const buf = buildLinesRef.current;
    buf.push({ ...entry, text: cleanText });
    if (buf.length > MAX_LOG_LINES) {
      buf.splice(0, buf.length - MAX_LOG_LINES);
    }
    buildDirtyRef.current = true;
  }, []);

  const appendBuildChunk = useCallback(
    (stream: "stdout" | "stderr" | "system", rawChunk: string) => {
      const clean = rawChunk.replace(/\x1b\[[0-9;]*[A-Za-z]/g, "");
      if (clean.includes("Connecting...")) {
        setBootPromptVisible(true);
      }
      if (clean.includes("Chip is") || clean.includes("Writing at")) {
        setBootPromptVisible(false);
      }

      const buf = buildLinesRef.current;
      let current = buildTailRef.current ?? { text: "", stream };
      current.stream = stream;

      for (let i = 0; i < clean.length; i++) {
        const ch = clean[i];
        if (ch === "\r") {
          if (clean[i + 1] === "\n") {
            buf.push({ text: current.text, stream: current.stream });
            if (current.stream === "stdout") {
              const ramMatch = current.text.match(/RAM:\s*\[[^\]]*\]\s*([\d.]+)%/i);
              const flashMatch = current.text.match(/Flash:\s*\[[^\]]*\]\s*([\d.]+)%/i);
              if (ramMatch || flashMatch) {
                const prev = useAppStore.getState().postBuildMemory;
                setPostBuildMemory({
                  ramPercent: ramMatch ? parseFloat(ramMatch[1]) : prev?.ramPercent ?? 0,
                  flashPercent: flashMatch
                    ? parseFloat(flashMatch[1])
                    : prev?.flashPercent ?? 0,
                });
              }
            }
            current = { text: "", stream };
            i++;
          } else {
            // Standalone CR: overwrite current progress line in place
            current = { text: "", stream };
          }
        } else if (ch === "\n") {
          buf.push({ text: current.text, stream: current.stream });
          if (current.stream === "stdout") {
            const ramMatch = current.text.match(/RAM:\s*\[[^\]]*\]\s*([\d.]+)%/i);
            const flashMatch = current.text.match(/Flash:\s*\[[^\]]*\]\s*([\d.]+)%/i);
            if (ramMatch || flashMatch) {
              const prev = useAppStore.getState().postBuildMemory;
              setPostBuildMemory({
                ramPercent: ramMatch ? parseFloat(ramMatch[1]) : prev?.ramPercent ?? 0,
                flashPercent: flashMatch
                  ? parseFloat(flashMatch[1])
                  : prev?.flashPercent ?? 0,
              });
            }
          }
          current = { text: "", stream };
        } else {
          current.text += ch;
        }
      }

      buildTailRef.current = current.text.length > 0 ? current : null;
      if (buf.length > MAX_LOG_LINES) {
        buf.splice(0, buf.length - MAX_LOG_LINES);
      }
      buildDirtyRef.current = true;
    },
    [setPostBuildMemory]
  );

  const pushSerialLine = useCallback(
    (
      linesRef: React.MutableRefObject<string[]>,
      tailRef: React.MutableRefObject<string>,
      dirtyRef: React.MutableRefObject<boolean>,
      line: string
    ) => {
      if (tailRef.current) {
        line = `${tailRef.current}${line}`;
        tailRef.current = "";
      }
      const buf = linesRef.current;
      buf.push(line);
      if (buf.length > MAX_LOG_LINES) {
        buf.splice(0, buf.length - MAX_LOG_LINES);
      }
      dirtyRef.current = true;
    },
    []
  );

  const appendSerialChunk = useCallback(
    (
      linesRef: React.MutableRefObject<string[]>,
      tailRef: React.MutableRefObject<string>,
      dirtyRef: React.MutableRefObject<boolean>,
      rawData: string
    ) => {
      if (hexModeRef.current) {
        const prefix = showTimestampsRef.current ? formatTimestamp() : "";
        const buf = linesRef.current;
        buf.push(`${prefix}${toHexString(rawData)}`);
        if (buf.length > MAX_LOG_LINES) {
          buf.splice(0, buf.length - MAX_LOG_LINES);
        }
        dirtyRef.current = true;
        return;
      }

      const combined = `${tailRef.current}${rawData}`;
      const parts = combined.split(/\r?\n/);
      tailRef.current = parts.pop() ?? "";

      const buf = linesRef.current;
      for (const part of parts) {
        const prefix = showTimestampsRef.current ? formatTimestamp() : "";
        buf.push(`${prefix}${part}`);
      }
      if (buf.length > MAX_LOG_LINES) {
        buf.splice(0, buf.length - MAX_LOG_LINES);
      }
      dirtyRef.current = true;
    },
    []
  );

  // 60ms throttled flush for Build Output and both Serial Monitor panes
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (isSelectingRef.current) return;
      if (buildDirtyRef.current) {
        buildDirtyRef.current = false;
        const tail = buildTailRef.current ? [buildTailRef.current] : [];
        setBuildLines([...buildLinesRef.current, ...tail].slice(-MAX_LOG_LINES));
      }
      if (serial1DirtyRef.current) {
        serial1DirtyRef.current = false;
        const tail = serial1TailRef.current ? [serial1TailRef.current] : [];
        setSerial1Lines([...serial1LinesRef.current, ...tail].slice(-MAX_LOG_LINES));
      }
      if (serial2DirtyRef.current) {
        serial2DirtyRef.current = false;
        const tail = serial2TailRef.current ? [serial2TailRef.current] : [];
        setSerial2Lines([...serial2LinesRef.current, ...tail].slice(-MAX_LOG_LINES));
      }
    }, FLUSH_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, []);

  // Keep auto-scroll pinned to bottom unless user scrolled up
  useEffect(() => {
    const el = buildContainerRef.current;
    if (el && buildPinnedRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [buildLines]);

  useEffect(() => {
    const el = serialContainerRef.current;
    if (el && autoScroll && serial1PinnedRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [serial1Lines, autoScroll]);

  useEffect(() => {
    const el = serial2ContainerRef.current;
    if (el && autoScroll && serial2PinnedRef.current) {
      el.scrollTop = el.scrollHeight;
    }
  }, [serial2Lines, autoScroll, dualMode]);

  // Subscribe to Secondary Serial data events when Dual mode is enabled
  useEffect(() => {
    if (!dualMode) return;
    let unlisten: (() => void) | null = null;
    let mounted = true;
    tauriApi.serial
      .onDataSecondary((ev) => {
        if (!mounted) return;
        appendSerialChunk(
          serial2LinesRef,
          serial2TailRef,
          serial2DirtyRef,
          ev.data
        );
      })
      .then((fn) => {
        if (mounted) unlisten = fn;
        else fn();
      })
      .catch(() => {});

    return () => {
      mounted = false;
      if (unlisten) unlisten();
    };
  }, [dualMode, appendSerialChunk]);

  // Subscribe to build & primary serial events (StrictMode-safe with isMounted guard)
  useEffect(() => {
    let isMounted = true;
    const unlisteners: Array<() => void> = [];

    const register = (fn: () => void) => {
      if (isMounted) {
        unlisteners.push(fn);
      } else {
        fn();
      }
    };

    const setup = async () => {
      register(
        await tauriApi.build.onOutput((ev) => {
          pushBuildLine({ text: ev.line, stream: ev.stream });
          if (ev.stream === "stdout") {
            const ramMatch = ev.line.match(/RAM:\s*\[[^\]]*\]\s*([\d.]+)%/i);
            const flashMatch = ev.line.match(/Flash:\s*\[[^\]]*\]\s*([\d.]+)%/i);
            if (ramMatch || flashMatch) {
              const prev = useAppStore.getState().postBuildMemory;
              setPostBuildMemory({
                ramPercent: ramMatch ? parseFloat(ramMatch[1]) : prev?.ramPercent ?? 0,
                flashPercent: flashMatch
                  ? parseFloat(flashMatch[1])
                  : prev?.flashPercent ?? 0,
              });
            }
          }
        })
      );

      register(
        await tauriApi.build.onOutputChunk((ev) => {
          appendBuildChunk(ev.stream, ev.chunk);
        })
      );

      register(
        await tauriApi.build.onFinished((ev) => {
          setBootPromptVisible(false);
          if (ev.success) {
            pushBuildLine({
              text: "[SUCCESS] Operation completed.",
              stream: "system",
            });
          } else {
            pushBuildLine({
              text: `[FAILED] Process exited with code ${ev.exitCode ?? "unknown"}.`,
              stream: "stderr",
            });
          }
        })
      );

      register(
        await tauriApi.serial.onData((ev) => {
          if (recordingRef.current && projectPathRef.current && logFileRef.current) {
            void tauriApi.serial
              .appendLog(projectPathRef.current, logFileRef.current, ev.data)
              .catch(() => {});
          }
          appendSerialChunk(
            serial1LinesRef,
            serial1TailRef,
            serial1DirtyRef,
            ev.data
          );
        })
      );

      register(
        await tauriApi.serial.onReconnectRequest(async (ev) => {
          try {
            await tauriApi.serial.open(ev.portName, ev.baudRate);
            setSerialConnected(true);
            pushSerialLine(
              serial1LinesRef,
              serial1TailRef,
              serial1DirtyRef,
              `[Fluxon] Reconnected to ${ev.portName} @ ${ev.baudRate} baud.`
            );
          } catch (err) {
            setSerialConnected(false);
            setSerialError(formatTauriError(err));
          }
        })
      );
    };

    void setup();

    return () => {
      isMounted = false;
      for (const unlisten of unlisteners) {
        unlisten();
      }
    };
  }, [
    appendBuildChunk,
    appendSerialChunk,
    pushBuildLine,
    pushSerialLine,
    setPostBuildMemory,
    setSerialConnected,
  ]);

  const handleOpenBuildLocation = useCallback(
    (rawPath: string, lineNum: number, colNum: number) => {
      const proj = projectPathRef.current;
      let resolved = rawPath;
      if (proj && !rawPath.startsWith("/") && !/^[A-Za-z]:/.test(rawPath)) {
        const sep = proj.includes("\\") ? "\\" : "/";
        resolved = `${proj}${sep}${rawPath.replace(/\//g, sep)}`;
      }
      void jumpToLocation(resolved, lineNum, colNum).then(() => {
        openWorkspaceTool("code");
      });
    },
    [jumpToLocation, openWorkspaceTool]
  );

  const handleOutputKeyDown = (
    e: React.KeyboardEvent<HTMLDivElement>,
    containerEl: HTMLDivElement | null,
    serialTarget?: "primary" | "secondary"
  ) => {
    const key = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && key === "a") {
      if (!containerEl) return;
      e.preventDefault();
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.selectAllChildren(containerEl);
      }
      return;
    }

    if ((e.ctrlKey || e.metaKey) && key === "c") {
      const selectedText = window.getSelection()?.toString() || "";
      if (selectedText.length > 0) {
        e.preventDefault();
        copyTextToClipboard(selectedText);
        return;
      }

      if (serialTarget === "primary" && serialConnected && e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        void tauriApi.serial.send("\x03").catch(() => {});
      } else if (
        serialTarget === "secondary" &&
        connected2 &&
        e.ctrlKey &&
        !e.metaKey
      ) {
        e.preventDefault();
        void tauriApi.serial.sendSecondary("\x03").catch(() => {});
      }
    }
  };

  const handleContainerScroll = (
    el: HTMLDivElement | null,
    pinnedRef: React.MutableRefObject<boolean>
  ) => {
    if (!el) return;
    pinnedRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 24;
  };

  const clearBuildOutput = () => {
    buildLinesRef.current = [];
    buildTailRef.current = null;
    buildDirtyRef.current = false;
    setBootPromptVisible(false);
    setBuildLines([]);
  };

  const clearSerial1Output = () => {
    serial1LinesRef.current = [];
    serial1TailRef.current = "";
    serial1DirtyRef.current = false;
    setSerial1Lines([]);
  };

  const clearSerial2Output = () => {
    serial2LinesRef.current = [];
    serial2TailRef.current = "";
    serial2DirtyRef.current = false;
    setSerial2Lines([]);
  };

  const handleToggleConnect = async () => {
    setSerialError(null);
    if (serialConnected) {
      try {
        await tauriApi.serial.close();
        setSerialConnected(false);
        pushSerialLine(
          serial1LinesRef,
          serial1TailRef,
          serial1DirtyRef,
          "[Fluxon] Disconnected."
        );
      } catch (err) {
        setSerialError(formatTauriError(err));
      }
      return;
    }

    if (!selectedPort) {
      setSerialError("Select a COM port first.");
      return;
    }

    try {
      await tauriApi.serial.open(selectedPort, baudRate);
      setSerialConnected(true);
      setTerminalTab("serial");
      pushSerialLine(
        serial1LinesRef,
        serial1TailRef,
        serial1DirtyRef,
        `[Fluxon] Connected to ${selectedPort} @ ${baudRate} baud.`
      );
    } catch (err) {
      setSerialConnected(false);
      setSerialError(formatTauriError(err));
    }
  };

  const handleToggleConnect2 = async () => {
    setSerialError(null);
    if (connected2) {
      try {
        await tauriApi.serial.closeSecondary();
        setConnected2(false);
        pushSerialLine(
          serial2LinesRef,
          serial2TailRef,
          serial2DirtyRef,
          "[Fluxon Port 2] Disconnected."
        );
      } catch (err) {
        setSerialError(formatTauriError(err));
      }
      return;
    }

    if (!port2) {
      setSerialError("Select a secondary COM port.");
      return;
    }

    try {
      await tauriApi.serial.openSecondary(port2, baud2);
      setConnected2(true);
      pushSerialLine(
        serial2LinesRef,
        serial2TailRef,
        serial2DirtyRef,
        `[Fluxon Port 2] Connected to ${port2} @ ${baud2}.`
      );
    } catch (err) {
      setConnected2(false);
      setSerialError(formatTauriError(err));
    }
  };

  const handleToggleRecording = () => {
    if (recordingLog) {
      setRecordingLog(false);
      pushSerialLine(
        serial1LinesRef,
        serial1TailRef,
        serial1DirtyRef,
        `[Fluxon] Stopped recording (.fluxon/logs/${logFileName}).`
      );
      return;
    }
    if (!projectPath) return;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const fname = `serial-${stamp}.log`;
    setLogFileName(fname);
    setRecordingLog(true);
    pushSerialLine(
      serial1LinesRef,
      serial1TailRef,
      serial1DirtyRef,
      `[Fluxon] Recording serial output to .fluxon/logs/${fname}`
    );
  };

  const handleToggleDtr = async () => {
    const nextDtr = !dtr;
    setDtr(nextDtr);
    if (!serialConnected) return;
    try {
      await tauriApi.serial.setDtrRts(nextDtr, rts);
    } catch (err) {
      setSerialError(formatTauriError(err));
    }
  };

  const handleToggleRts = async () => {
    const nextRts = !rts;
    setRts(nextRts);
    if (!serialConnected) return;
    try {
      await tauriApi.serial.setDtrRts(dtr, nextRts);
    } catch (err) {
      setSerialError(formatTauriError(err));
    }
  };

  const handleHardReset = async () => {
    if (!serialConnected) return;
    setSerialError(null);
    try {
      await tauriApi.serial.hardReset();
      pushSerialLine(
        serial1LinesRef,
        serial1TailRef,
        serial1DirtyRef,
        "[Fluxon] Hard reset pulse sent."
      );
    } catch (err) {
      setSerialError(formatTauriError(err));
    }
  };

  const handleEnterBoot = async () => {
    if (!serialConnected) return;
    setSerialError(null);
    try {
      await tauriApi.serial.enterBootloader();
      pushSerialLine(
        serial1LinesRef,
        serial1TailRef,
        serial1DirtyRef,
        "[Fluxon] Bootloader sequence sent (IO0=LOW on EN rising edge)."
      );
    } catch (err) {
      setSerialError(formatTauriError(err));
    }
  };

  const sendRawCommand = async (cmdText: string) => {
    const payload = `${cmdText}${LINE_ENDING_MAP[lineEnding]}`;
    try {
      if (sendTarget === "primary") {
        if (!serialConnected) return;
        await tauriApi.serial.send(payload);
      } else if (sendTarget === "secondary") {
        if (!connected2) return;
        await tauriApi.serial.sendSecondary(payload);
      } else {
        const tasks: Array<Promise<void>> = [];
        if (serialConnected) tasks.push(tauriApi.serial.send(payload));
        if (connected2) tasks.push(tauriApi.serial.sendSecondary(payload));
        if (tasks.length === 0) return;
        await Promise.all(tasks);
      }
    } catch (err) {
      setSerialError(formatTauriError(err));
    }
  };

  const canSendToTarget =
    sendTarget === "primary"
      ? serialConnected
      : sendTarget === "secondary"
        ? connected2
        : serialConnected || connected2;

  const portOptions = Array.from(
    new Set([
      ...availablePorts.map((p) => p.portName),
      ...ports2,
      ...(selectedPort ? [selectedPort] : []),
      ...(port2 ? [port2] : []),
    ])
  );

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSendToTarget) return;
    await sendRawCommand(inputText);
    setInputText("");
  };

  const handleSaveMacro = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMacroLabel.trim() || !newMacroCmd.trim()) return;
    if (editingMacroIdx !== null) {
      setSerialMacros(
        serialMacros.map((m, i) =>
          i === editingMacroIdx
            ? { label: newMacroLabel.trim(), command: newMacroCmd.trim() }
            : m
        )
      );
      setEditingMacroIdx(null);
    } else if (serialMacros.length < 5) {
      setSerialMacros([
        ...serialMacros,
        { label: newMacroLabel.trim(), command: newMacroCmd.trim() },
      ]);
    }
    setNewMacroLabel("");
    setNewMacroCmd("");
    setAddingMacro(false);
  };

  const handleEditMacro = (idx: number) => {
    const target = serialMacros[idx];
    if (!target) return;
    setEditingMacroIdx(idx);
    setNewMacroLabel(target.label);
    setNewMacroCmd(target.command);
    setAddingMacro(true);
  };

  const handleClear = () => {
    if (terminalTab === "build") {
      clearBuildOutput();
    } else if (terminalTab === "serial") {
      clearSerial1Output();
    } else {
      triggerClearTerminal();
    }
  };

  return (
    <div className="h-full w-full bg-fluxon-bg flex flex-col overflow-hidden">
      {/* Row 1: Dedicated Single-Line Tab Bar */}
      <div className="h-8 px-2 bg-fluxon-surface border-b border-fluxon-border flex items-center justify-between gap-2 shrink-0 select-none">
        <div className="flex items-center gap-1 h-full overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => setTerminalTab("build")}
            className={`h-full px-2.5 inline-flex items-center gap-1.5 text-[11px] font-mono border-b-2 whitespace-nowrap shrink-0 transition-colors ${
              terminalTab === "build"
                ? "border-fluxon-accent text-fluxon-text"
                : "border-transparent text-fluxon-muted hover:text-fluxon-text"
            }`}
          >
            <Wrench className="w-3 h-3 shrink-0" />
            <span>Build Output</span>
          </button>

          <button
            type="button"
            onClick={() => setTerminalTab("serial")}
            className={`h-full px-2.5 inline-flex items-center gap-1.5 text-[11px] font-mono border-b-2 whitespace-nowrap shrink-0 transition-colors ${
              terminalTab === "serial"
                ? "border-fluxon-accent text-fluxon-text"
                : "border-transparent text-fluxon-muted hover:text-fluxon-text"
            }`}
          >
            <Terminal className="w-3 h-3 shrink-0" />
            <span>Serial Monitor</span>
            {serialConnected && (
              <span className="w-1.5 h-1.5 rounded-full bg-fluxon-success shrink-0" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setTerminalTab("plotter")}
            className={`h-full px-2.5 inline-flex items-center gap-1.5 text-[11px] font-mono border-b-2 whitespace-nowrap shrink-0 transition-colors ${
              terminalTab === "plotter"
                ? "border-fluxon-accent text-fluxon-text"
                : "border-transparent text-fluxon-muted hover:text-fluxon-text"
            }`}
          >
            <Activity className="w-3 h-3 shrink-0" />
            <span>Serial Plotter</span>
          </button>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {postBuildMemory && (
            <div className="hidden sm:flex items-center gap-1.5 mr-1">
              <span className="px-1.5 py-0.5 rounded bg-fluxon-bg border border-fluxon-border text-[10px] font-mono text-fluxon-muted whitespace-nowrap">
                RAM {postBuildMemory.ramPercent.toFixed(0)}%
              </span>
              <span className="px-1.5 py-0.5 rounded bg-fluxon-bg border border-fluxon-border text-[10px] font-mono text-fluxon-muted whitespace-nowrap">
                Flash {postBuildMemory.flashPercent.toFixed(0)}%
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={handleClear}
            title="Clear output"
            className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
          >
            <Trash2 className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => setBottomPanelMinimized(!bottomPanelMinimized)}
            title={bottomPanelMinimized ? "Expand panel" : "Minimize panel"}
            className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
          >
            {bottomPanelMinimized ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setBottomPanelOpen(false)}
            title="Close bottom panel (Ctrl+`)"
            className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Row 2: Top Global Bar (34px) — Global Session Controls Only */}
      {terminalTab === "serial" && !bottomPanelMinimized && (
        <div className="h-[34px] px-2 bg-fluxon-surface/60 border-b border-fluxon-border flex items-center justify-between gap-1.5 shrink-0 select-none overflow-x-auto no-scrollbar">
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setHexMode((h) => !h)}
              title="Switch between plain text (ASCII) and raw hexadecimal byte view"
              className={`h-6 px-2 rounded text-[11px] font-mono whitespace-nowrap border transition-colors ${
                hexMode
                  ? "bg-fluxon-elevated border-fluxon-accent/40 text-fluxon-accent"
                  : "bg-fluxon-bg border-fluxon-border text-fluxon-muted hover:text-fluxon-text"
              }`}
            >
              {hexMode ? "HEX" : "ASCII"}
            </button>

            <button
              type="button"
              onClick={() => setShowTimestamps((s) => !s)}
              title="Prepend [HH:MM:SS.mmm] arrival timestamps to each incoming line"
              className={`h-6 inline-flex items-center gap-1 px-2 rounded text-[11px] font-mono whitespace-nowrap border transition-colors ${
                showTimestamps
                  ? "bg-fluxon-elevated border-fluxon-accent/40 text-fluxon-accent"
                  : "bg-fluxon-bg border-fluxon-border text-fluxon-muted hover:text-fluxon-text"
              }`}
            >
              <Clock className="w-3 h-3" />
              <span>Timestamps</span>
            </button>

            <button
              type="button"
              onClick={handleToggleRecording}
              disabled={!projectPath}
              title={
                recordingLog
                  ? "Stop recording serial traffic to .log"
                  : "Stream all incoming serial traffic live to <project>/.fluxon/logs/serial-<timestamp>.log"
              }
              className={`h-6 inline-flex items-center gap-1 px-2 rounded text-[11px] font-mono whitespace-nowrap border transition-colors disabled:opacity-40 ${
                recordingLog
                  ? "bg-fluxon-accent/15 border-fluxon-accent/40 text-fluxon-accent"
                  : "bg-fluxon-bg border-fluxon-border text-fluxon-muted hover:text-fluxon-text"
              }`}
            >
              <Radio
                className={`w-3 h-3 ${recordingLog ? "animate-pulse" : ""}`}
              />
              <span>{recordingLog ? "REC" : "Log"}</span>
            </button>

            <button
              type="button"
              onClick={() => setAutoScroll((a) => !a)}
              title="Toggle automatic scroll to latest incoming serial output"
              className={`h-6 inline-flex items-center gap-1 px-2 rounded text-[11px] font-mono whitespace-nowrap border transition-colors ${
                autoScroll
                  ? "bg-fluxon-elevated border-fluxon-accent/40 text-fluxon-accent"
                  : "bg-fluxon-bg border-fluxon-border text-fluxon-muted hover:text-fluxon-text"
              }`}
            >
              <ArrowDownToLine className="w-3 h-3" />
              <span>Auto-scroll</span>
            </button>

            <button
              type="button"
              onClick={() => {
                const next = !dualMode;
                setDualMode(next);
                if (!next && !connected2) {
                  setSendTarget("primary");
                }
                if (next) {
                  tauriApi.serial
                    .listPorts()
                    .then((list) => {
                      const names = list.map((p) => p.portName);
                      setPorts2(names);
                      if (!port2) {
                        const other =
                          names.find((n) => n !== selectedPort) ?? names[0] ?? "";
                        setPort2(other);
                      }
                    })
                    .catch(() => {});
                }
              }}
              title="Toggle Dual Serial Monitor (Side-by-Side COM ports)"
              className={`h-6 px-2 rounded text-[11px] font-mono inline-flex items-center gap-1 whitespace-nowrap border transition-colors ${
                dualMode
                  ? "bg-fluxon-elevated border-fluxon-accent/40 text-fluxon-accent"
                  : "bg-fluxon-bg border-fluxon-border text-fluxon-muted hover:text-fluxon-text"
              }`}
            >
              <Columns2 className="w-3 h-3" />
              <span>Dual</span>
            </button>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setMacrosOpen((m) => !m)}
              title="Toggle Quick-Send Macro Bar (up to 5 one-click serial commands)"
              className={`h-6 px-1.5 rounded inline-flex items-center justify-center transition-colors ${
                macrosOpen
                  ? "bg-fluxon-elevated text-fluxon-accent"
                  : "text-fluxon-muted hover:text-fluxon-text"
              }`}
            >
              <Zap className="w-3 h-3" />
            </button>

            <button
              type="button"
              onClick={() => setGuideOpen((g) => !g)}
              title="Serial Monitor & Quick-Send Macros Guide"
              className={`h-6 px-1.5 rounded inline-flex items-center justify-center transition-colors ${
                guideOpen
                  ? "bg-fluxon-elevated text-fluxon-accent"
                  : "text-fluxon-muted hover:text-fluxon-text"
              }`}
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {serialError && terminalTab === "serial" && (
        <div className="px-3 py-1 bg-fluxon-accent/10 border-b border-fluxon-accent/30 text-[11px] font-mono text-fluxon-accent shrink-0">
          {serialError}
        </div>
      )}

      {/* Buffered 60 FPS Output & Plotter Panels */}
      <div
        className={`flex-1 relative overflow-hidden p-1.5 select-text ${
          bottomPanelMinimized ? "hidden" : "block"
        }`}
      >
        {/* Build Output Container */}
        <div
          className={`h-full w-full flex flex-col ${
            terminalTab === "build" ? "flex" : "hidden"
          }`}
        >
          {bootPromptVisible && (
            <div className="px-3 py-1.5 bg-amber-500/15 border-b border-amber-500/40 text-amber-300 text-xs font-mono font-medium shrink-0 flex items-center justify-between gap-2">
              <span>
                Connecting to board — press and hold the BOOT button if upload stalls.
              </span>
              <button
                type="button"
                onClick={() => setBootPromptVisible(false)}
                className="text-amber-300/80 hover:text-amber-200"
                title="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <div
            ref={buildContainerRef}
            tabIndex={0}
            onMouseDown={(e) => {
              isSelectingRef.current = true;
              e.stopPropagation();
            }}
            onKeyDown={(e) => handleOutputKeyDown(e, buildContainerRef.current)}
            onScroll={() =>
              handleContainerScroll(buildContainerRef.current, buildPinnedRef)
            }
            className="fluxon-selectable-log flex-1 min-h-0 w-full overflow-y-auto bg-[#0c0d10] px-2.5 py-2 font-mono text-xs leading-[1.35] focus:outline-none select-text"
          >
            {buildLines.length === 0 ? (
              <div className="text-fluxon-dim">
                Build output will appear here...
              </div>
            ) : (
              buildLines.map((entry, idx) => (
                <div
                  key={idx}
                  className={`whitespace-pre-wrap break-all ${
                    entry.stream === "stderr"
                      ? "text-red-400"
                      : entry.stream === "system"
                        ? "text-cyan-400"
                        : "text-[#f1f3f8]"
                  }`}
                >
                  {renderBuildLineWithLinks(entry.text, handleOpenBuildLocation)}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Serial Monitor Single / Dual Panes */}
        <div
          className={`h-full w-full ${
            terminalTab === "serial"
              ? dualMode
                ? "grid grid-cols-2 gap-1.5"
                : "block"
              : "hidden"
          }`}
        >
          <div
            className={`h-full w-full min-w-0 flex flex-col ${
              dualMode
                ? "border border-fluxon-border/70 rounded overflow-hidden bg-fluxon-bg"
                : ""
            }`}
          >
            <SerialPaneHeader
              ports={portOptions}
              port={selectedPort}
              onPortChange={(p) => {
                const match = availablePorts.find((item) => item.portName === p);
                setSelectedPort(p, match?.vid ?? null, match?.pid ?? null);
              }}
              baud={baudRate}
              onBaudChange={setBaudRate}
              connected={serialConnected}
              onToggleConnect={handleToggleConnect}
              dtr={dtr}
              onToggleDtr={handleToggleDtr}
              rts={rts}
              onToggleRts={handleToggleRts}
              onHardReset={() => void handleHardReset()}
              onEnterBoot={() => void handleEnterBoot()}
              onClear={clearSerial1Output}
              portPlaceholder="Port 1..."
            />
            <div
              ref={serialContainerRef}
              tabIndex={0}
              onMouseDown={(e) => {
                isSelectingRef.current = true;
                e.stopPropagation();
              }}
              onKeyDown={(e) =>
                handleOutputKeyDown(e, serialContainerRef.current, "primary")
              }
              onScroll={() =>
                handleContainerScroll(serialContainerRef.current, serial1PinnedRef)
              }
              className="fluxon-selectable-log flex-1 min-h-0 w-full overflow-y-auto bg-[#0c0d10] px-2.5 py-2 font-mono text-xs leading-[1.35] focus:outline-none select-text"
            >
              {serial1Lines.length === 0 ? (
                <div className="text-fluxon-dim">
                  Connect to a serial port to view output...
                </div>
              ) : (
                serial1Lines.map((line, idx) => (
                  <div
                    key={idx}
                    className={`whitespace-pre-wrap break-all ${getSerialLineClass(line)}`}
                  >
                    {renderSerialLine(line)}
                  </div>
                ))
              )}
            </div>
          </div>

          {dualMode && (
            <div className="h-full w-full min-w-0 flex flex-col border border-fluxon-border/70 rounded overflow-hidden bg-fluxon-bg">
              <SerialPaneHeader
                ports={portOptions}
                port={port2}
                onPortChange={setPort2}
                baud={baud2}
                onBaudChange={setBaud2}
                connected={connected2}
                onToggleConnect={handleToggleConnect2}
                dtr={dtr2}
                onToggleDtr={() => setDtr2((v) => !v)}
                rts={rts2}
                onToggleRts={() => setRts2((v) => !v)}
                onClear={clearSerial2Output}
                portPlaceholder="Port 2..."
                dtrRtsTitlePrefix="Port 2: "
              />
              <div
                ref={serial2ContainerRef}
                tabIndex={0}
                onMouseDown={(e) => {
                  isSelectingRef.current = true;
                  e.stopPropagation();
                }}
                onKeyDown={(e) =>
                  handleOutputKeyDown(e, serial2ContainerRef.current, "secondary")
                }
                onScroll={() =>
                  handleContainerScroll(serial2ContainerRef.current, serial2PinnedRef)
                }
                className="fluxon-selectable-log flex-1 min-h-0 w-full overflow-y-auto bg-[#0c0d10] px-2.5 py-2 font-mono text-xs leading-[1.35] focus:outline-none select-text"
              >
                {serial2Lines.length === 0 ? (
                  <div className="text-fluxon-dim">
                    Connect secondary port to view output...
                  </div>
                ) : (
                  serial2Lines.map((line, idx) => (
                    <div
                      key={idx}
                      className={`whitespace-pre-wrap break-all ${getSerialLineClass(line)}`}
                    >
                      {renderSerialLine(line)}
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </div>

        {terminalTab === "plotter" && (
          <div className="h-full w-full overflow-hidden">
            <Suspense
              fallback={
                <div className="h-full w-full flex items-center justify-center text-xs font-mono text-fluxon-muted">
                  Loading Serial Plotter...
                </div>
              }
            >
              <TelemetryPlotterPanel />
            </Suspense>
          </div>
        )}

        {guideOpen && (
          <div className="absolute inset-0 z-20 bg-fluxon-surface/95 backdrop-blur-sm p-4 overflow-y-auto select-text">
            <div className="max-w-2xl mx-auto space-y-3">
              <div className="flex items-center justify-between border-b border-fluxon-border pb-2">
                <span className="text-xs font-mono uppercase tracking-wider font-semibold text-fluxon-text">
                  Serial Monitor &amp; Quick-Send Macros Guide
                </span>
                <button
                  type="button"
                  onClick={() => setGuideOpen(false)}
                  className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                <div className="p-2.5 rounded bg-fluxon-bg border border-fluxon-border">
                  <div className="font-mono font-semibold text-fluxon-text">Baud Rate</div>
                  <p className="text-fluxon-muted mt-0.5">Communication speed in bits/sec; must match <code className="text-fluxon-text">Serial.begin(...)</code>.</p>
                </div>
                <div className="p-2.5 rounded bg-fluxon-bg border border-fluxon-border">
                  <div className="font-mono font-semibold text-fluxon-text">Timestamps &amp; ASCII / HEX</div>
                  <p className="text-fluxon-muted mt-0.5">Prepend <code className="text-fluxon-text">[HH:MM:SS.mmm]</code> per line or switch between plain text and raw hex bytes.</p>
                </div>
                <div className="p-2.5 rounded bg-fluxon-bg border border-fluxon-border">
                  <div className="font-mono font-semibold text-fluxon-text">Record to .log</div>
                  <p className="text-fluxon-muted mt-0.5">Streams incoming serial data live to <code className="text-fluxon-text">.fluxon/logs/serial-*.log</code>.</p>
                </div>
                <div className="p-2.5 rounded bg-fluxon-bg border border-fluxon-border">
                  <div className="font-mono font-semibold text-fluxon-text">DTR / RTS &amp; Hard Reset</div>
                  <p className="text-fluxon-muted mt-0.5">Toggle DTR/RTS lines manually or send a hardware reset pulse to reboot the MCU.</p>
                </div>
                <div className="p-2.5 rounded bg-fluxon-bg border border-fluxon-border">
                  <div className="font-mono font-semibold text-fluxon-text">Line Endings (\n / \r\n)</div>
                  <p className="text-fluxon-muted mt-0.5">Appends NL, CR, CRLF, or nothing when sending commands from the input bar or macros.</p>
                </div>
                <div className="p-2.5 rounded bg-fluxon-bg border border-fluxon-border">
                  <div className="font-mono font-semibold text-fluxon-text">Quick-Send Macros</div>
                  <p className="text-fluxon-muted mt-0.5">Save up to 5 one-click commands per project. Click the pencil or right-click a macro to edit.</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Collapsible Quick-Send Macro Bar */}
      {terminalTab === "serial" && macrosOpen && (
        <div className="px-2.5 py-1.5 bg-fluxon-surface border-t border-fluxon-border flex items-center gap-1.5 flex-wrap shrink-0">
          {serialMacros.map((macro, idx) => (
            <div
              key={`${macro.label}-${idx}`}
              onContextMenu={(e) => {
                e.preventDefault();
                handleEditMacro(idx);
              }}
              className="inline-flex items-center rounded bg-fluxon-bg border border-fluxon-border overflow-hidden"
            >
              <button
                type="button"
                disabled={!canSendToTarget}
                onClick={() => void sendRawCommand(macro.command)}
                title={`Send "${macro.command}" (right-click to edit)`}
                className="px-2 py-0.5 text-[11px] font-mono text-fluxon-text hover:bg-fluxon-elevated disabled:opacity-40"
              >
                {macro.label}
              </button>
              <button
                type="button"
                onClick={() => handleEditMacro(idx)}
                title="Edit macro"
                className="px-1 py-0.5 text-fluxon-dim hover:text-fluxon-text"
              >
                <Pencil className="w-2.5 h-2.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setSerialMacros(serialMacros.filter((_, i) => i !== idx))
                }
                title="Delete macro"
                className="px-1 py-0.5 text-fluxon-dim hover:text-fluxon-accent"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          ))}

          {serialMacros.length < 5 && !addingMacro && (
            <button
              type="button"
              onClick={() => {
                setEditingMacroIdx(null);
                setNewMacroLabel("");
                setNewMacroCmd("");
                setAddingMacro(true);
              }}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded hover:bg-fluxon-elevated text-[11px] font-mono text-fluxon-muted hover:text-fluxon-text"
            >
              <Plus className="w-3 h-3" />
              <span>Add Quick-Send Macro</span>
            </button>
          )}

          {addingMacro && (
            <form
              onSubmit={handleSaveMacro}
              className="inline-flex items-center gap-1"
            >
              <input
                type="text"
                value={newMacroLabel}
                onChange={(e) => setNewMacroLabel(e.target.value)}
                placeholder="Button label (e.g. Info)"
                className="w-36 px-1.5 py-0.5 rounded bg-fluxon-bg border border-fluxon-border text-[11px] font-mono text-fluxon-text focus:outline-none"
              />
              <input
                type="text"
                value={newMacroCmd}
                onChange={(e) => setNewMacroCmd(e.target.value)}
                placeholder="Command text (e.g. INFO)"
                className="w-40 px-1.5 py-0.5 rounded bg-fluxon-bg border border-fluxon-border text-[11px] font-mono text-fluxon-text focus:outline-none"
              />
              <button
                type="submit"
                className="px-2 py-0.5 rounded bg-fluxon-accent text-white text-[11px] font-mono"
              >
                {editingMacroIdx !== null ? "Save" : "Add"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setAddingMacro(false);
                  setEditingMacroIdx(null);
                }}
                className="p-0.5 text-fluxon-muted"
              >
                <X className="w-3 h-3" />
              </button>
            </form>
          )}
        </div>
      )}

      {/* Serial Input Bar */}
      {terminalTab === "serial" && !bottomPanelMinimized && (
        <form
          onSubmit={handleSend}
          className="h-8 px-2 bg-fluxon-surface border-t border-fluxon-border flex items-center gap-1.5 shrink-0"
        >
          <select
            value={sendTarget}
            onChange={(e) => setSendTarget(e.target.value as SendTarget)}
            title="Select target serial port(s) for outgoing commands"
            className="shrink-0 h-6 px-2 rounded bg-fluxon-bg border border-fluxon-border text-[11px] font-mono text-fluxon-text focus:outline-none"
          >
            <option value="primary">
              Send to: {selectedPort || "Primary"}
            </option>
            {(dualMode || connected2) && (
              <option value="secondary">
                Send to: {port2 || "Secondary"}
              </option>
            )}
            {(dualMode || connected2) && (
              <option value="both">Send to: Both Ports</option>
            )}
          </select>

          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            disabled={!canSendToTarget}
            placeholder={
              canSendToTarget
                ? "Send serial command..."
                : "Connect to a COM port to send data"
            }
            className="min-w-0 flex-1 px-2.5 py-1 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text placeholder:text-fluxon-dim focus:outline-none focus:border-fluxon-accent disabled:opacity-50"
          />
          <select
            value={lineEnding}
            onChange={(e) => setLineEnding(e.target.value as LineEnding)}
            className="shrink-0 px-2 py-1 rounded bg-fluxon-bg border border-fluxon-border text-[11px] font-mono text-fluxon-muted focus:outline-none"
          >
            <option value="nl">NL (\n)</option>
            <option value="cr">CR (\r)</option>
            <option value="crlf">CRLF (\r\n)</option>
            <option value="none">No Line Ending</option>
          </select>
          <button
            type="submit"
            disabled={!canSendToTarget}
            className="shrink-0 whitespace-nowrap inline-flex items-center gap-1 px-2.5 py-1 rounded bg-fluxon-accent hover:bg-fluxon-accentHover disabled:opacity-40 text-xs font-medium text-white transition-colors"
          >
            <Send className="w-3 h-3" />
            <span>Send</span>
          </button>
        </form>
      )}
    </div>
  );
}
