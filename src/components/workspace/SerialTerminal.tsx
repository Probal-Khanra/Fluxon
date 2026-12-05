import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Terminal as XTerm } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  Clock,
  Columns2,
  HelpCircle,
  Pencil,
  Play,
  Plus,
  Radio,
  RotateCcw,
  Send,
  Square,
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

const BAUD_RATES = [9600, 57600, 115200, 230400, 460800, 921600];

const LINE_ENDING_MAP: Record<LineEnding, string> = {
  nl: "\n",
  cr: "\r",
  crlf: "\r\n",
  none: "",
};

function createTerminalInstance(): { term: XTerm; fit: FitAddon } {
  const term = new XTerm({
    theme: {
      background: "#0c0d10",
      foreground: "#f1f3f8",
      cursor: "#ef4444",
      selectionBackground: "#ef444444",
      black: "#0c0d10",
      red: "#ef4444",
      green: "#22c55e",
      yellow: "#eab308",
      blue: "#3b82f6",
      magenta: "#a855f7",
      cyan: "#06b6d4",
      white: "#f1f3f8",
    },
    fontFamily: '"JetBrains Mono", Consolas, monospace',
    fontSize: 12,
    lineHeight: 1.35,
    convertEol: true,
    scrollback: 5000,
    cursorBlink: true,
  });
  const fit = new FitAddon();
  term.loadAddon(fit);
  return { term, fit };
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

function highlightKeywords(text: string): string {
  if (/Guru Meditation|ERROR|\bERR\b/i.test(text)) {
    return `\x1b[31m${text}\x1b[0m`;
  }
  if (/\bWARN(?:ING)?\b/i.test(text)) {
    return `\x1b[33m${text}\x1b[0m`;
  }
  return text;
}

export function SerialTerminal() {
  const openWorkspaceTool = useAppStore((s) => s.openWorkspaceTool);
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
  const baudRate = useProjectStore((s) => s.baudRate);
  const setBaudRate = useProjectStore((s) => s.setBaudRate);
  const serialConnected = useProjectStore((s) => s.serialConnected);
  const setSerialConnected = useProjectStore((s) => s.setSerialConnected);
  const serialMacros = useProjectStore((s) => s.serialMacros);
  const setSerialMacros = useProjectStore((s) => s.setSerialMacros);
  const jumpToLocation = useProjectStore((s) => s.jumpToLocation);

  const buildContainerRef = useRef<HTMLDivElement>(null);
  const serialContainerRef = useRef<HTMLDivElement>(null);
  const buildTermRef = useRef<{ term: XTerm; fit: FitAddon } | null>(null);
  const serialTermRef = useRef<{ term: XTerm; fit: FitAddon } | null>(null);

  const [dtr, setDtr] = useState(false);
  const [rts, setRts] = useState(false);
  const [lineEnding, setLineEnding] = useState<LineEnding>("nl");
  const [inputText, setInputText] = useState("");
  const [serialError, setSerialError] = useState<string | null>(null);

  // Power-ups state
  const [showTimestamps, setShowTimestamps] = useState(false);
  const [hexMode, setHexMode] = useState(false);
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
  const [port2, setPort2] = useState("");
  const [baud2, setBaud2] = useState(115200);
  const [connected2, setConnected2] = useState(false);
  const [inputText2, setInputText2] = useState("");
  const serial2ContainerRef = useRef<HTMLDivElement>(null);
  const serial2TermRef = useRef<{ term: XTerm; fit: FitAddon } | null>(null);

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
  const recordingRef = useRef(recordingLog);
  recordingRef.current = recordingLog;
  const logFileRef = useRef(logFileName);
  logFileRef.current = logFileName;
  const projectPathRef = useRef(projectPath);
  projectPathRef.current = projectPath;

  // Initialize Secondary Serial Monitor xterm instance when Dual mode is enabled
  useEffect(() => {
    if (!dualMode || !serial2ContainerRef.current) return;
    const inst = createTerminalInstance();
    serial2TermRef.current = inst;
    inst.term.open(serial2ContainerRef.current);
    inst.fit.fit();

    let unlisten: (() => void) | null = null;
    let mounted = true;
    tauriApi.serial
      .onDataSecondary((ev) => {
        if (!mounted) return;
        const text = hexModeRef.current ? `${toHexString(ev.data)} ` : ev.data;
        inst.term.write(showTimestampsRef.current ? `${formatTimestamp()}${text}` : text);
      })
      .then((fn) => {
        if (mounted) unlisten = fn;
        else fn();
      })
      .catch(() => {});

    const observer = new ResizeObserver(() => {
      try {
        inst.fit.fit();
      } catch {
        // ignore resize before layout settles
      }
    });
    observer.observe(serial2ContainerRef.current);

    return () => {
      mounted = false;
      if (unlisten) unlisten();
      observer.disconnect();
      inst.term.dispose();
      serial2TermRef.current = null;
    };
  }, [dualMode]);

  // Initialize Build Output & Serial Monitor xterm instances
  useEffect(() => {
    const buildInst = createTerminalInstance();
    const serialInst = createTerminalInstance();
    buildTermRef.current = buildInst;
    serialTermRef.current = serialInst;

    // Clickable GCC/PlatformIO file:line:col links in Build Output
    buildInst.term.registerLinkProvider({
      provideLinks(bufferLineNumber, callback) {
        const line = buildInst.term.buffer.active
          .getLine(bufferLineNumber - 1)
          ?.translateToString(true);
        if (!line) {
          callback(undefined);
          return;
        }

        const regex = /([A-Za-z]:\\[^\s:()]+|[^\s:()]+\.(?:cpp|c|h|hpp|ino|py)):(\d+)(?::(\d+))?/g;
        const links: Array<{
          range: { start: { x: number; y: number }; end: { x: number; y: number } };
          text: string;
          activate: () => void;
        }> = [];

        let match: RegExpExecArray | null;
        while ((match = regex.exec(line)) !== null) {
          const rawPath = match[1];
          const lineNum = parseInt(match[2], 10);
          const colNum = match[3] ? parseInt(match[3], 10) : 1;
          const startX = match.index + 1;
          const endX = match.index + match[0].length;

          links.push({
            range: {
              start: { x: startX, y: bufferLineNumber },
              end: { x: endX, y: bufferLineNumber },
            },
            text: match[0],
            activate: () => {
              const proj = projectPathRef.current;
              let resolved = rawPath;
              if (
                proj &&
                !rawPath.startsWith("/") &&
                !/^[A-Za-z]:/.test(rawPath)
              ) {
                const sep = proj.includes("\\") ? "\\" : "/";
                resolved = `${proj}${sep}${rawPath.replace(/\//g, sep)}`;
              }
              void jumpToLocation(resolved, lineNum, colNum).then(() => {
                openWorkspaceTool("code");
              });
            },
          });
        }

        callback(links.length > 0 ? links : undefined);
      },
    });

    if (buildContainerRef.current) {
      buildInst.term.open(buildContainerRef.current);
      buildInst.fit.fit();
    }
    if (serialContainerRef.current) {
      serialInst.term.open(serialContainerRef.current);
      serialInst.fit.fit();
    }

    const resizeObserver = new ResizeObserver(() => {
      try {
        buildInst.fit.fit();
        serialInst.fit.fit();
      } catch {
        // Ignore resize errors while hidden
      }
    });

    if (buildContainerRef.current)
      resizeObserver.observe(buildContainerRef.current);
    if (serialContainerRef.current)
      resizeObserver.observe(serialContainerRef.current);

    return () => {
      resizeObserver.disconnect();
      buildInst.term.dispose();
      serialInst.term.dispose();
    };
  }, [jumpToLocation, openWorkspaceTool]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        if (terminalTab === "build") buildTermRef.current?.fit.fit();
        else serialTermRef.current?.fit.fit();
      } catch {
        // Ignore fit errors
      }
    }, 20);
    return () => window.clearTimeout(timer);
  }, [terminalTab, macrosOpen]);

  // Subscribe to build & serial events (StrictMode-safe with isMounted guard)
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
          const term = buildTermRef.current?.term;
          if (!term) return;
          if (ev.stream === "stderr") {
            term.writeln(`\x1b[31m${ev.line}\x1b[0m`);
          } else if (ev.stream === "system") {
            term.writeln(`\x1b[36m${ev.line}\x1b[0m`);
          } else {
            term.writeln(ev.line);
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
        await tauriApi.build.onFinished((ev) => {
          const term = buildTermRef.current?.term;
          if (!term) return;
          if (ev.success) {
            term.writeln("\x1b[32m[SUCCESS] Operation completed.\x1b[0m\r\n");
          } else {
            term.writeln(
              `\x1b[31m[FAILED] Process exited with code ${ev.exitCode ?? "unknown"}.\x1b[0m\r\n`
            );
          }
        })
      );

      register(
        await tauriApi.serial.onData((ev) => {
          const term = serialTermRef.current?.term;
          if (!term) return;

          if (recordingRef.current && projectPathRef.current && logFileRef.current) {
            void tauriApi.serial
              .appendLog(projectPathRef.current, logFileRef.current, ev.data)
              .catch(() => {});
          }

          if (hexModeRef.current) {
            const prefix = showTimestampsRef.current ? formatTimestamp() : "";
            term.writeln(`${prefix}${toHexString(ev.data)}`);
            return;
          }

          const lines = ev.data.split(/(\r?\n)/);
          for (const chunk of lines) {
            if (!chunk) continue;
            if (chunk === "\n" || chunk === "\r\n") {
              term.write(chunk);
            } else {
              const prefix = showTimestampsRef.current
                ? `\x1b[90m${formatTimestamp()}\x1b[0m`
                : "";
              term.write(`${prefix}${highlightKeywords(chunk)}`);
            }
          }
        })
      );

      register(
        await tauriApi.serial.onReconnectRequest(async (ev) => {
          try {
            await tauriApi.serial.open(ev.portName, ev.baudRate);
            setSerialConnected(true);
            serialTermRef.current?.term.writeln(
              `\r\n\x1b[36m[Fluxon] Reconnected to ${ev.portName} @ ${ev.baudRate} baud.\x1b[0m`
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
  }, [setSerialConnected]);

  const handleToggleConnect = async () => {
    setSerialError(null);
    if (serialConnected) {
      try {
        await tauriApi.serial.close();
        setSerialConnected(false);
        serialTermRef.current?.term.writeln(
          `\r\n\x1b[33m[Fluxon] Disconnected.\x1b[0m`
        );
      } catch (err) {
        setSerialError(formatTauriError(err));
      }
      return;
    }

    if (!selectedPort) {
      setSerialError("Select a COM port in the top toolbar first.");
      return;
    }

    try {
      await tauriApi.serial.open(selectedPort, baudRate);
      setSerialConnected(true);
      setTerminalTab("serial");
      serialTermRef.current?.term.writeln(
        `\x1b[32m[Fluxon] Connected to ${selectedPort} @ ${baudRate} baud.\x1b[0m`
      );
    } catch (err) {
      setSerialConnected(false);
      setSerialError(formatTauriError(err));
    }
  };

  const handleToggleRecording = () => {
    if (recordingLog) {
      setRecordingLog(false);
      serialTermRef.current?.term.writeln(
        `\r\n\x1b[36m[Fluxon] Stopped recording (.fluxon/logs/${logFileName}).\x1b[0m`
      );
      return;
    }
    if (!projectPath) return;
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const fname = `serial-${stamp}.log`;
    setLogFileName(fname);
    setRecordingLog(true);
    serialTermRef.current?.term.writeln(
      `\r\n\x1b[36m[Fluxon] Recording serial output to .fluxon/logs/${fname}\x1b[0m`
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
      serialTermRef.current?.term.writeln(
        `\r\n\x1b[36m[Fluxon] Hard reset pulse sent.\x1b[0m`
      );
    } catch (err) {
      setSerialError(formatTauriError(err));
    }
  };

  const sendRawCommand = async (cmdText: string) => {
    if (!serialConnected) return;
    const payload = `${cmdText}${LINE_ENDING_MAP[lineEnding]}`;
    try {
      await tauriApi.serial.send(payload);
    } catch (err) {
      setSerialError(formatTauriError(err));
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serialConnected) return;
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
      buildTermRef.current?.term.clear();
    } else if (terminalTab === "serial") {
      serialTermRef.current?.term.clear();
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

      {/* Row 2: Dedicated Serial Monitor Control Strip */}
      {terminalTab === "serial" && !bottomPanelMinimized && (
        <div className="px-2 py-1 bg-fluxon-surface/60 border-b border-fluxon-border flex flex-wrap items-center gap-1.5 shrink-0 select-none">
          <select
            value={baudRate}
            onChange={(e) => setBaudRate(Number(e.target.value))}
            disabled={serialConnected}
            title="Serial communication speed in bits/sec (must match Serial.begin(...))"
            className="bg-fluxon-bg border border-fluxon-border rounded px-1.5 py-0.5 text-[11px] font-mono text-fluxon-text focus:outline-none disabled:opacity-50"
          >
            {BAUD_RATES.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleToggleConnect}
            title={
              serialConnected
                ? "Disconnect active COM port"
                : "Connect to selected COM port"
            }
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-mono font-medium whitespace-nowrap transition-colors ${
              serialConnected
                ? "bg-fluxon-accent/15 text-fluxon-accent hover:bg-fluxon-accent/25"
                : "hover:bg-fluxon-elevated text-fluxon-text"
            }`}
          >
            {serialConnected ? (
              <>
                <Square className="w-3 h-3" />
                <span>Disconnect</span>
              </>
            ) : (
              <>
                <Play className="w-3 h-3 text-fluxon-success" />
                <span>Connect</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => setShowTimestamps((s) => !s)}
            title="Prepend [HH:MM:SS.mmm] arrival timestamps to each incoming line"
            className={`p-1 rounded transition-colors ${
              showTimestamps
                ? "bg-fluxon-elevated text-fluxon-accent"
                : "text-fluxon-muted hover:text-fluxon-text"
            }`}
          >
            <Clock className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => setHexMode((h) => !h)}
            title="Switch between plain text (ASCII) and raw hexadecimal byte view"
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono whitespace-nowrap transition-colors ${
              hexMode
                ? "bg-fluxon-elevated text-fluxon-accent"
                : "text-fluxon-muted hover:text-fluxon-text"
            }`}
          >
            {hexMode ? "HEX" : "ASCII"}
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
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono whitespace-nowrap transition-colors ${
              recordingLog
                ? "bg-fluxon-accent/15 text-fluxon-accent"
                : "text-fluxon-muted hover:text-fluxon-text"
            }`}
          >
            <Radio
              className={`w-3 h-3 ${recordingLog ? "animate-pulse" : ""}`}
            />
            <span>{recordingLog ? "REC" : "Log"}</span>
          </button>

          <button
            type="button"
            onClick={() => setMacrosOpen((m) => !m)}
            title="Toggle Quick-Send Macro Bar (up to 5 one-click serial commands)"
            className={`p-1 rounded transition-colors ${
              macrosOpen
                ? "bg-fluxon-elevated text-fluxon-accent"
                : "text-fluxon-muted hover:text-fluxon-text"
            }`}
          >
            <Zap className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={handleToggleDtr}
            title="Manually toggle Data Terminal Ready (DTR) control line"
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono whitespace-nowrap transition-colors ${
              dtr
                ? "bg-fluxon-elevated text-fluxon-accent"
                : "text-fluxon-muted hover:text-fluxon-text"
            }`}
          >
            DTR
          </button>

          <button
            type="button"
            onClick={handleToggleRts}
            title="Manually toggle Request To Send (RTS) control line"
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono whitespace-nowrap transition-colors ${
              rts
                ? "bg-fluxon-elevated text-fluxon-accent"
                : "text-fluxon-muted hover:text-fluxon-text"
            }`}
          >
            RTS
          </button>

          <button
            type="button"
            onClick={handleHardReset}
            disabled={!serialConnected}
            title="Toggle DTR/RTS lines to hardware-reset the connected microcontroller"
            className="p-1 rounded hover:bg-fluxon-elevated disabled:opacity-40 text-fluxon-muted hover:text-fluxon-text"
          >
            <RotateCcw className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !dualMode;
              setDualMode(next);
              if (next) {
                tauriApi.serial
                  .listPorts()
                  .then((list) => {
                    const names = list.map((p) => p.portName);
                    setPorts2(names);
                    if (!port2) {
                      const other = names.find((n) => n !== selectedPort) ?? names[0] ?? "";
                      setPort2(other);
                    }
                  })
                  .catch(() => {});
              }
            }}
            title="Toggle Dual Serial Monitor (Side-by-Side COM ports)"
            className={`px-1.5 py-0.5 rounded text-[10px] font-mono inline-flex items-center gap-1 transition-colors ${
              dualMode
                ? "bg-fluxon-elevated text-fluxon-accent"
                : "text-fluxon-muted hover:text-fluxon-text"
            }`}
          >
            <Columns2 className="w-3 h-3" />
            <span>Dual</span>
          </button>

          <button
            type="button"
            onClick={() => setGuideOpen((g) => !g)}
            title="Serial Monitor & Quick-Send Macros Guide"
            className={`p-1 rounded transition-colors ${
              guideOpen
                ? "bg-fluxon-elevated text-fluxon-accent"
                : "text-fluxon-muted hover:text-fluxon-text"
            }`}
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {serialError && terminalTab === "serial" && (
        <div className="px-3 py-1 bg-fluxon-accent/10 border-b border-fluxon-accent/30 text-[11px] font-mono text-fluxon-accent shrink-0">
          {serialError}
        </div>
      )}

      {/* xterm.js & Plotter Panels */}
      <div
        className={`flex-1 relative overflow-hidden p-1.5 select-text ${
          bottomPanelMinimized ? "hidden" : "block"
        }`}
      >
        <div
          ref={buildContainerRef}
          className={`h-full w-full ${
            terminalTab === "build" ? "block" : "hidden"
          }`}
        />
        <div
          className={`h-full w-full ${
            terminalTab === "serial"
              ? dualMode
                ? "grid grid-cols-2 gap-1.5"
                : "block"
              : "hidden"
          }`}
        >
          <div ref={serialContainerRef} className="h-full w-full min-w-0" />
          {dualMode && (
            <div className="h-full w-full min-w-0 flex flex-col border-l border-fluxon-border pl-1.5">
              <div className="h-7 px-1.5 bg-fluxon-surface/70 border-b border-fluxon-border flex items-center gap-1 shrink-0">
                <select
                  value={port2}
                  onChange={(e) => setPort2(e.target.value)}
                  disabled={connected2}
                  className="bg-fluxon-bg border border-fluxon-border rounded px-1.5 py-0.5 text-[10px] font-mono text-fluxon-text max-w-[110px]"
                >
                  <option value="">Port 2...</option>
                  {ports2.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <select
                  value={baud2}
                  onChange={(e) => setBaud2(Number(e.target.value))}
                  disabled={connected2}
                  className="bg-fluxon-bg border border-fluxon-border rounded px-1 py-0.5 text-[10px] font-mono text-fluxon-text"
                >
                  {BAUD_RATES.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={async () => {
                    setSerialError(null);
                    if (connected2) {
                      try {
                        await tauriApi.serial.closeSecondary();
                        setConnected2(false);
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
                      serial2TermRef.current?.term.writeln(
                        `\x1b[32m[Fluxon Port 2] Connected to ${port2} @ ${baud2}.\x1b[0m`
                      );
                    } catch (err) {
                      setConnected2(false);
                      setSerialError(formatTauriError(err));
                    }
                  }}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-semibold ${
                    connected2
                      ? "bg-fluxon-accent/20 text-fluxon-accent"
                      : "bg-fluxon-accent text-fluxon-bg"
                  }`}
                >
                  {connected2 ? "Disconnect" : "Connect"}
                </button>
                <button
                  type="button"
                  onClick={() => serial2TermRef.current?.term.clear()}
                  title="Clear Port 2 output"
                  className="ml-auto p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
              <div ref={serial2ContainerRef} className="flex-1 min-h-0 w-full" />
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!connected2 || !inputText2) return;
                  try {
                    await tauriApi.serial.sendSecondary(
                      `${inputText2}${LINE_ENDING_MAP[lineEnding]}`
                    );
                    setInputText2("");
                  } catch (err) {
                    setSerialError(formatTauriError(err));
                  }
                }}
                className="h-7 px-1.5 bg-fluxon-surface border-t border-fluxon-border flex items-center gap-1 shrink-0"
              >
                <input
                  type="text"
                  value={inputText2}
                  onChange={(e) => setInputText2(e.target.value)}
                  disabled={!connected2}
                  placeholder={connected2 ? "Send to Port 2..." : "Port 2 disconnected"}
                  className="flex-1 bg-transparent text-[11px] font-mono text-fluxon-text focus:outline-none disabled:opacity-50"
                />
                <button
                  type="submit"
                  disabled={!connected2 || !inputText2}
                  className="px-1.5 py-0.5 rounded bg-fluxon-elevated text-[10px] font-mono text-fluxon-text disabled:opacity-40"
                >
                  Send
                </button>
              </form>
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
                disabled={!serialConnected}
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
          <input
            type="text"
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            disabled={!serialConnected}
            placeholder={
              serialConnected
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
            disabled={!serialConnected}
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
