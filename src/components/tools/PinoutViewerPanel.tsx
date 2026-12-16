import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Cpu,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { tauriApi } from "@/api/tauri";
import { useProjectStore } from "@/store/useProjectStore";
import type { FileNode } from "@/types";
import {
  PinoutBuilderModal,
  type BuilderBoardPinout,
} from "@/components/tools/PinoutBuilderModal";
import adafruitFeatherM4 from "@/data/pinouts/adafruit-feather-m4.json";
import arduinoGigaR1 from "@/data/pinouts/arduino-giga-r1-wifi.json";
import arduinoMega from "@/data/pinouts/arduino-mega-2560.json";
import arduinoNanoEsp32 from "@/data/pinouts/arduino-nano-esp32.json";
import arduinoUno from "@/data/pinouts/arduino-uno.json";
import arduinoUnoR4Wifi from "@/data/pinouts/arduino-uno-r4-wifi.json";
import bbcMicrobitV2 from "@/data/pinouts/bbc-microbit-v2.json";
import esp32C3 from "@/data/pinouts/esp32-c3-supermini.json";
import esp32C6 from "@/data/pinouts/esp32-c6-devkit.json";
import esp32Devkit38 from "@/data/pinouts/esp32-devkit-38pin.json";
import esp32Devkit from "@/data/pinouts/esp32-devkit-v1.json";
import esp32S3 from "@/data/pinouts/esp32-s3-devkitc.json";
import picoPinout from "@/data/pinouts/raspberry-pi-pico.json";
import stm32Blackpill from "@/data/pinouts/stm32-blackpill-f411.json";
import stm32Bluepill from "@/data/pinouts/stm32-bluepill.json";
import teensy41 from "@/data/pinouts/teensy-41.json";
import xiaoEsp32c3 from "@/data/pinouts/xiao-esp32c3.json";
import xiaoEsp32s3 from "@/data/pinouts/xiao-esp32s3.json";

type BusFilter =
  | "all"
  | "i2c"
  | "spi"
  | "uart"
  | "adc"
  | "pwm"
  | "power"
  | "strapping";

interface PinDef {
  pin: number;
  label: string;
  gpio: string;
  buses: string[];
  voltage: string;
  warning?: string;
}

interface BoardPinout {
  id: string;
  name: string;
  mcu: string;
  logicVoltage: string;
  leftPins: PinDef[];
  rightPins: PinDef[];
  isCustom?: boolean;
}

const BUILTIN_BOARDS: BoardPinout[] = [
  esp32Devkit as BoardPinout,
  esp32Devkit38 as BoardPinout,
  esp32S3 as BoardPinout,
  esp32C6 as BoardPinout,
  esp32C3 as BoardPinout,
  xiaoEsp32s3 as BoardPinout,
  xiaoEsp32c3 as BoardPinout,
  arduinoNanoEsp32 as BoardPinout,
  picoPinout as BoardPinout,
  stm32Blackpill as BoardPinout,
  stm32Bluepill as BoardPinout,
  teensy41 as BoardPinout,
  adafruitFeatherM4 as BoardPinout,
  arduinoUno as BoardPinout,
  arduinoUnoR4Wifi as BoardPinout,
  arduinoMega as BoardPinout,
  arduinoGigaR1 as BoardPinout,
  bbcMicrobitV2 as BoardPinout,
];

const BUS_FILTERS: Array<{ id: BusFilter; label: string; color: string }> = [
  { id: "all", label: "All", color: "#a1a1aa" },
  { id: "i2c", label: "I2C", color: "#38bdf8" },
  { id: "spi", label: "SPI", color: "#a855f7" },
  { id: "uart", label: "UART", color: "#22c55e" },
  { id: "adc", label: "ADC", color: "#f59e0b" },
  { id: "pwm", label: "PWM", color: "#ec4899" },
  { id: "power", label: "Power/GND", color: "#eab308" },
  { id: "strapping", label: "Strapping/Warn", color: "#ef4444" },
];

function getPinColor(pin: PinDef, filter: BusFilter): string {
  if (filter !== "all") {
    return pin.buses.includes(filter)
      ? BUS_FILTERS.find((b) => b.id === filter)?.color ?? "#ef4444"
      : "#3f3f46";
  }
  if (pin.buses.includes("strapping")) return "#ef4444";
  if (pin.buses.includes("power")) return "#eab308";
  if (pin.buses.includes("i2c")) return "#38bdf8";
  if (pin.buses.includes("spi")) return "#a855f7";
  if (pin.buses.includes("uart")) return "#22c55e";
  if (pin.buses.includes("adc")) return "#f59e0b";
  if (pin.buses.includes("pwm")) return "#ec4899";
  return "#a1a1aa";
}

interface PinPill {
  text: string;
  bg: string;
  border: string;
  fg: string;
  width: number;
}

const BUS_PILL_STYLE: Record<string, { bg: string; border: string; fg: string }> = {
  i2c: { bg: "#0c2d48", border: "#38bdf8", fg: "#7dd3fc" },
  spi: { bg: "#2e1065", border: "#a855f7", fg: "#d8b4fe" },
  uart: { bg: "#052e16", border: "#22c55e", fg: "#86efac" },
  adc: { bg: "#451a03", border: "#f59e0b", fg: "#fcd34d" },
  pwm: { bg: "#500724", border: "#ec4899", fg: "#f9a8d4" },
  power: { bg: "#3b2306", border: "#eab308", fg: "#fde047" },
  strapping: { bg: "#450a0a", border: "#ef4444", fg: "#fca5a5" },
};

function getSilkscreenLabel(pin: PinDef): string {
  const first = pin.label.split("/")[0]?.trim() || pin.gpio || String(pin.pin);
  return first.length > 6 ? first.slice(0, 6) : first;
}

function buildPinPills(pin: PinDef): PinPill[] {
  const measure = (text: string) => Math.max(36, text.length * 6.2 + 12);
  const upperGpio = (pin.gpio || pin.label).toUpperCase();

  // Power / GND pins get a single bold pill
  if (
    pin.buses.includes("power") ||
    upperGpio === "GND" ||
    upperGpio === "3V3" ||
    upperGpio === "3.3V" ||
    upperGpio === "5V" ||
    upperGpio === "VIN" ||
    upperGpio === "VBUS"
  ) {
    const isGnd = upperGpio === "GND";
    const text = pin.gpio || pin.label;
    return [
      {
        text,
        bg: isGnd ? "#09090b" : "#3f1d1d",
        border: isGnd ? "#52525b" : "#ef4444",
        fg: isGnd ? "#f4f4f5" : "#fca5a5",
        width: measure(text),
      },
    ];
  }

  const pills: PinPill[] = [];
  const gpioText = pin.gpio || pin.label.split("/")[0]?.trim() || `P${pin.pin}`;
  pills.push({
    text: gpioText,
    bg: "#1e2430",
    border: "#475569",
    fg: "#f1f5f9",
    width: measure(gpioText),
  });

  // Extract explicit secondary tag from label (e.g. "D22 / SCL" -> "SCL")
  const parts = pin.label.split("/").map((s) => s.trim()).filter(Boolean);
  const extraLabel = parts.length > 1 ? parts[1] : null;
  if (extraLabel && extraLabel.toUpperCase() !== gpioText.toUpperCase()) {
    const primaryBus = pin.buses.find((b) => b !== "pwm") ?? pin.buses[0] ?? "i2c";
    const st = BUS_PILL_STYLE[primaryBus] ?? {
      bg: "#1e293b",
      border: "#64748b",
      fg: "#e2e8f0",
    };
    pills.push({
      text: extraLabel.slice(0, 7),
      bg: st.bg,
      border: st.border,
      fg: st.fg,
      width: measure(extraLabel.slice(0, 7)),
    });
  }

  // Add up to 1-2 key bus/warning badges (total max 3 pills per pin)
  const busPriority = ["strapping", "i2c", "spi", "uart", "adc", "pwm"];
  for (const bus of busPriority) {
    if (pills.length >= 3) break;
    if (!pin.buses.includes(bus)) continue;
    const label = bus === "strapping" ? "BOOT" : bus.toUpperCase();
    if (pills.some((p) => p.text.toUpperCase() === label)) continue;
    const st = BUS_PILL_STYLE[bus];
    pills.push({
      text: label,
      bg: st.bg,
      border: st.border,
      fg: st.fg,
      width: measure(label),
    });
  }

  return pills;
}

function validatePinoutJson(raw: string): { board: BoardPinout | null; error: string | null } {
  try {
    const parsed = JSON.parse(raw) as Partial<BoardPinout>;
    if (!parsed.id || !parsed.name) {
      return { board: null, error: "JSON must include 'id' and 'name' fields." };
    }
    if (!Array.isArray(parsed.leftPins) || !Array.isArray(parsed.rightPins)) {
      return { board: null, error: "JSON must include 'leftPins' and 'rightPins' arrays." };
    }
    return {
      board: {
        id: parsed.id,
        name: parsed.name,
        mcu: parsed.mcu ?? "Custom MCU",
        logicVoltage: parsed.logicVoltage ?? "3.3V",
        leftPins: parsed.leftPins,
        rightPins: parsed.rightPins,
        isCustom: true,
      },
      error: null,
    };
  } catch (err) {
    return {
      board: null,
      error: err instanceof Error ? err.message : "Invalid JSON",
    };
  }
}

interface PinUsageInfo {
  locations: string[];
  snippets: string[];
}

const SOURCE_FILE_RE = /\.(?:cpp|cc|cxx|c|h|hpp|ino|py)$/i;
const IGNORED_DIRS = new Set([".pio", ".git", "node_modules", "build", ".vscode"]);

function collectSourceFiles(nodes: FileNode[]): Array<{ path: string; name: string }> {
  const result: Array<{ path: string; name: string }> = [];
  const walk = (items: FileNode[]) => {
    for (const node of items) {
      if (node.isDir) {
        if (!IGNORED_DIRS.has(node.name)) {
          if (node.children) walk(node.children);
        }
      } else if (SOURCE_FILE_RE.test(node.name)) {
        result.push({ path: node.path, name: node.name });
      }
    }
  };
  walk(nodes);
  return result;
}

function matchPinToken(pin: PinDef, token: string): boolean {
  const clean = token.trim().toUpperCase();
  const gpio = (pin.gpio || "").toUpperCase();
  const silk = (pin.label.split("/")[0] || "").trim().toUpperCase();
  if (clean === gpio || clean === silk) return true;
  if (/^\d+$/.test(clean)) {
    const gpioNum = gpio.match(/^(?:GPIO|GP|P)?(\d+)$/)?.[1];
    if (gpioNum === clean) return true;
    const silkNum = silk.match(/^D?(\d+)$/)?.[1];
    if (silkNum === clean) return true;
  }
  return false;
}

function extractUsedPinMap(
  files: Array<{ name: string; content: string }>,
  pins: PinDef[]
): Map<number, PinUsageInfo> {
  const usage = new Map<number, PinUsageInfo>();
  if (files.length === 0) return usage;

  const constPinRe =
    /(?:constexpr|const)\s+[A-Za-z0-9_:*&\s]+\b([A-Za-z0-9_]*(?:PIN|LED|SDA|SCL|RX|TX|CS|SCK|MISO|MOSI|NSS|RST|DIO\d*|TRIG|ECHO|PWM|BTN|BUTTON|RELAY|SENSOR|BUZZER)[A-Za-z0-9_]*)\s*=\s*(\d+|D\d+|A\d+|GPIO_NUM_\d+)\b/i;
  const definePinRe =
    /^\s*#define\s+([A-Za-z0-9_]*(?:PIN|LED|SDA|SCL|RX|TX|CS|SCK|MISO|MOSI|NSS|RST|DIO\d*|TRIG|ECHO|PWM|BTN|BUTTON|RELAY|SENSOR|BUZZER)[A-Za-z0-9_]*)\s+(\d+|D\d+|A\d+|GPIO_NUM_\d+)\b/i;

  // Pass 1: build cross-file symbol table (#define / constexpr / const)
  const symbolMap = new Map<string, string>();
  for (const file of files) {
    const lines = file.content.split(/\r?\n/);
    for (const rawLine of lines) {
      const cleanLine = rawLine.replace(/\/\/.*$/, "");
      const constMatch = cleanLine.match(constPinRe);
      if (constMatch?.[1] && constMatch?.[2]) {
        symbolMap.set(
          constMatch[1].toUpperCase(),
          constMatch[2].replace(/^GPIO_NUM_/i, "")
        );
      }
      const defMatch = rawLine.match(definePinRe);
      if (defMatch?.[1] && defMatch?.[2]) {
        symbolMap.set(
          defMatch[1].toUpperCase(),
          defMatch[2].replace(/^GPIO_NUM_/i, "")
        );
      }
    }
  }

  const recordToken = (
    token: string,
    fileName: string,
    lineNum: number,
    snippet: string
  ) => {
    const resolved = symbolMap.get(token.trim().toUpperCase()) ?? token;
    const loc = `${fileName}:${lineNum}`;
    for (const pin of pins) {
      if (pin.buses.includes("power")) continue;
      if (matchPinToken(pin, resolved)) {
        const prev = usage.get(pin.pin) ?? { locations: [], snippets: [] };
        if (!prev.locations.includes(loc)) {
          prev.locations.push(loc);
          prev.snippets.push(`${loc}  ${snippet.trim()}`);
        }
        usage.set(pin.pin, prev);
      }
    }
  };

  const singleArgFnRe =
    /\b(?:pinMode|digitalWrite|digitalRead|analogRead|analogWrite|ledcAttach|ledcAttachPin|Pin|PWM|ADC)\s*\(\s*(?:Pin\s*\(\s*)?([A-Za-z0-9_]+)/g;
  const wireBeginRe = /\bWire\.begin\s*\(\s*([A-Za-z0-9_]+)\s*,\s*([A-Za-z0-9_]+)/g;
  const gpioNumRe = /\bGPIO_NUM_(\d+)\b/g;

  // Pass 2: scan all project files for pin usages
  for (const file of files) {
    const lines = file.content.split(/\r?\n/);
    lines.forEach((rawLine, idx) => {
      const lineNum = idx + 1;
      const line = rawLine.replace(/\/\/.*$/, "").replace(/#.*$/, (m) =>
        rawLine.trimStart().startsWith("#define") ? m : ""
      );
      if (!line.trim()) return;

      let m: RegExpExecArray | null;
      singleArgFnRe.lastIndex = 0;
      while ((m = singleArgFnRe.exec(line)) !== null) {
        recordToken(m[1], file.name, lineNum, rawLine);
      }

      wireBeginRe.lastIndex = 0;
      while ((m = wireBeginRe.exec(line)) !== null) {
        recordToken(m[1], file.name, lineNum, rawLine);
        recordToken(m[2], file.name, lineNum, rawLine);
      }

      gpioNumRe.lastIndex = 0;
      while ((m = gpioNumRe.exec(line)) !== null) {
        recordToken(m[1], file.name, lineNum, rawLine);
      }

      const constMatch = line.match(constPinRe);
      if (constMatch?.[2]) {
        recordToken(constMatch[2].replace(/^GPIO_NUM_/i, ""), file.name, lineNum, rawLine);
      }

      const defMatch = rawLine.match(definePinRe);
      if (defMatch?.[2]) {
        recordToken(defMatch[2].replace(/^GPIO_NUM_/i, ""), file.name, lineNum, rawLine);
      }
    });
  }

  return usage;
}

export function PinoutViewerPanel() {
  const openTabs = useProjectStore((s) => s.openTabs);
  const fileTree = useProjectStore((s) => s.fileTree);
  const projectPath = useProjectStore((s) => s.projectPath);
  const [diskFilesContent, setDiskFilesContent] = useState<Record<string, string>>({});

  const [customBoards, setCustomBoards] = useState<BoardPinout[]>([]);
  const [boardId, setBoardId] = useState<string>(BUILTIN_BOARDS[0].id);
  const [busFilter, setBusFilter] = useState<BusFilter>("all");
  const [highlightUsed, setHighlightUsed] = useState(true);
  const [selectedPin, setSelectedPin] = useState<PinDef | null>(null);
  const [hoveredPin, setHoveredPin] = useState<PinDef | null>(null);

  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingBoard, setEditingBoard] = useState<BuilderBoardPinout | null>(
    null
  );

  const loadCustomPinouts = async () => {
    try {
      const entries = await tauriApi.pinouts.listCustom();
      const parsed: BoardPinout[] = [];
      for (const entry of entries) {
        const res = validatePinoutJson(entry.jsonContent);
        if (res.board) {
          parsed.push({ ...res.board, id: entry.id, isCustom: true });
        }
      }
      setCustomBoards(parsed);
    } catch {
      // Ignore if custom-boards.json doesn't exist yet
    }
  };

  useEffect(() => {
    void loadCustomPinouts();
  }, []);

  const allBoards = useMemo(
    () => [...BUILTIN_BOARDS, ...customBoards],
    [customBoards]
  );

  const board = useMemo(
    () => allBoards.find((b) => b.id === boardId) ?? BUILTIN_BOARDS[0],
    [allBoards, boardId]
  );

  const sourceNodes = useMemo(() => collectSourceFiles(fileTree), [fileTree]);

  useEffect(() => {
    let cancelled = false;
    if (!projectPath || sourceNodes.length === 0) {
      setDiskFilesContent({});
      return;
    }

    const loadAll = async () => {
      const next: Record<string, string> = {};
      await Promise.all(
        sourceNodes.map(async (node) => {
          try {
            next[node.path] = await tauriApi.project.readFile(node.path);
          } catch {
            // Ignore unreadable or deleted files
          }
        })
      );
      if (!cancelled) {
        setDiskFilesContent(next);
      }
    };

    void loadAll();
    const onFocus = () => void loadAll();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      window.removeEventListener("focus", onFocus);
    };
  }, [projectPath, sourceNodes]);

  const projectSourceFiles = useMemo(() => {
    const byPath = new Map<string, { name: string; content: string }>();
    for (const node of sourceNodes) {
      const disk = diskFilesContent[node.path];
      if (disk !== undefined) {
        byPath.set(node.path, { name: node.name, content: disk });
      }
    }
    for (const tab of openTabs) {
      if (SOURCE_FILE_RE.test(tab.name)) {
        byPath.set(tab.path, { name: tab.name, content: tab.content });
      }
    }
    return Array.from(byPath.values());
  }, [sourceNodes, diskFilesContent, openTabs]);

  const usedPinMap = useMemo(
    () => extractUsedPinMap(projectSourceFiles, [...board.leftPins, ...board.rightPins]),
    [projectSourceFiles, board]
  );

  const handleDeleteCustomBoard = async () => {
    if (!board.isCustom) return;
    try {
      await tauriApi.pinouts.deleteCustom(board.id);
      await loadCustomPinouts();
      setBoardId(BUILTIN_BOARDS[0].id);
    } catch {
      // Ignore delete error
    }
  };

  const activePin = hoveredPin ?? selectedPin;
  const rows = Math.max(board.leftPins.length, board.rightPins.length);
  const rowHeight = 25;
  const svgHeight = rows * rowHeight + 84;
  const boardWidth = 176;
  const { svgWidth, boardX } = useMemo(() => {
    const pillRowWidth = (pins: PinDef[]) => {
      let maxW = 80;
      for (const p of pins) {
        const pills = buildPinPills(p);
        const w =
          pills.reduce((acc, item) => acc + item.width, 0) +
          Math.max(0, pills.length - 1) * 4;
        if (w > maxW) maxW = w;
      }
      return maxW;
    };
    const leftW = board.leftPins.length > 0 ? pillRowWidth(board.leftPins) + 32 : 40;
    const rightW = board.rightPins.length > 0 ? pillRowWidth(board.rightPins) + 32 : 40;
    const sidePad = Math.max(leftW, rightW);
    return {
      svgWidth: Math.max(720, sidePad * 2 + boardWidth),
      boardX: Math.max(sidePad, (Math.max(720, sidePad * 2 + boardWidth) - boardWidth) / 2),
    };
  }, [board]);

  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; y: number; panX: number; panY: number }>({
    x: 0,
    y: 0,
    panX: 0,
    panY: 0,
  });
  const viewportRef = useRef<HTMLDivElement>(null);

  const clampZoom = (z: number) => Math.max(0.5, Math.min(3, Number(z.toFixed(2))));

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.88;
    const nextZoom = clampZoom(zoom * factor);
    if (nextZoom === zoom) return;
    const rect = viewportRef.current?.getBoundingClientRect();
    if (rect) {
      const cx = e.clientX - rect.left - rect.width / 2;
      const cy = e.clientY - rect.top - rect.height / 2;
      const ratio = nextZoom / zoom;
      setPan({
        x: cx - (cx - pan.x) * ratio,
        y: cy - (cy - pan.y) * ratio,
      });
    }
    setZoom(nextZoom);
  };

  const handleResetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  return (
    <div className="h-full w-full bg-fluxon-surface flex flex-col overflow-hidden relative">
      {/* Two-Row Compact Header */}
      <div className="px-3 py-2 border-b border-fluxon-border space-y-1.5 shrink-0">
        {/* Row 1: Title + MCU badge + Zoom Controls */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <Cpu className="w-3.5 h-3.5 text-fluxon-accent shrink-0" />
            <span className="text-xs font-semibold text-fluxon-text whitespace-nowrap shrink-0">
              Pinout
            </span>
            <span className="text-[11px] font-mono text-fluxon-muted truncate">
              {board.mcu} · {board.logicVoltage}
            </span>
          </div>

          <div className="flex items-center gap-0.5 px-1 py-0.5 rounded bg-fluxon-bg border border-fluxon-border select-none shrink-0">
            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z - 0.25))}
              title="Zoom Out"
              className="p-0.5 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
            >
              <ZoomOut className="w-3 h-3" />
            </button>
            <span className="px-1 text-[10px] font-mono text-fluxon-text tabular-nums min-w-[34px] text-center">
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              onClick={() => setZoom((z) => clampZoom(z + 0.25))}
              title="Zoom In"
              className="p-0.5 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
            >
              <ZoomIn className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={handleResetView}
              title="Fit / Reset View"
              className="px-1 py-0.5 rounded hover:bg-fluxon-elevated text-[10px] font-mono text-fluxon-muted hover:text-fluxon-text border-l border-fluxon-border ml-0.5 pl-1 inline-flex items-center gap-0.5"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>Fit</span>
            </button>
          </div>
        </div>

        {/* Row 2: Full-width Board Selector + Add Board */}
        <div className="flex items-center gap-1.5">
          <select
            value={board.id}
            onChange={(e) => {
              setBoardId(e.target.value);
              setSelectedPin(null);
              setHoveredPin(null);
            }}
            className="flex-1 min-w-0 truncate px-2 py-1 rounded bg-fluxon-bg border border-fluxon-border text-[11px] font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
          >
            <optgroup label="Built-in Boards">
              {BUILTIN_BOARDS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </optgroup>
            {customBoards.length > 0 && (
              <optgroup label="Custom Boards">
                {customBoards.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </optgroup>
            )}
          </select>

          {board.isCustom && (
            <>
              <button
                type="button"
                onClick={() => {
                  setEditingBoard(board);
                  setBuilderOpen(true);
                }}
                title="Edit Custom Board"
                className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleDeleteCustomBoard}
                title="Delete Custom Board"
                className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-accent shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setEditingBoard(null);
              setBuilderOpen(true);
            }}
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-[11px] font-mono text-fluxon-text shrink-0 whitespace-nowrap"
          >
            <Plus className="w-3 h-3 text-fluxon-accent" />
            <span>Board</span>
          </button>
        </div>
      </div>

      {/* Bus Filter Bar */}
      <div className="px-3 py-2 border-b border-fluxon-border bg-fluxon-bg/50 flex items-center gap-1 flex-wrap shrink-0">
        {BUS_FILTERS.map((f) => {
          const active = busFilter === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setBusFilter(f.id)}
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono border transition-colors ${
                active
                  ? "bg-fluxon-elevated border-fluxon-accent text-fluxon-text"
                  : "bg-fluxon-bg border-fluxon-border text-fluxon-muted hover:text-fluxon-text"
              }`}
            >
              <span
                className="w-1.5 h-1.5 rounded-full"
                style={{ backgroundColor: f.color }}
              />
              <span>{f.label}</span>
            </button>
          );
        })}
        {usedPinMap.size > 0 && (
          <button
            type="button"
            onClick={() => setHighlightUsed((v) => !v)}
            title="Highlight pins referenced in the active editor tab"
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono border transition-colors ${
              highlightUsed
                ? "bg-cyan-500/15 border-cyan-400/60 text-cyan-300"
                : "bg-fluxon-bg border-fluxon-border text-fluxon-muted hover:text-fluxon-text"
            }`}
          >
            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" />
            <span>Used in Code ({usedPinMap.size})</span>
          </button>
        )}
      </div>

      {/* Interactive Zoomable & Pannable SVG Diagram */}
      <div
        ref={viewportRef}
        onWheel={handleWheel}
        onMouseDown={(e) => {
          if (e.button !== 0) return;
          setDragging(true);
          dragStartRef.current = {
            x: e.clientX,
            y: e.clientY,
            panX: pan.x,
            panY: pan.y,
          };
        }}
        onMouseMove={(e) => {
          if (!dragging) return;
          setPan({
            x: dragStartRef.current.panX + (e.clientX - dragStartRef.current.x),
            y: dragStartRef.current.panY + (e.clientY - dragStartRef.current.y),
          });
        }}
        onMouseUp={() => setDragging(false)}
        onMouseLeave={() => setDragging(false)}
        className={`flex-1 relative overflow-hidden p-3 bg-fluxon-bg flex items-center justify-center ${
          dragging ? "cursor-grabbing" : "cursor-grab"
        }`}
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: "center center",
          }}
          className={`w-full h-full flex items-center justify-center ${
            dragging ? "" : "transition-transform duration-75"
          }`}
        >
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            preserveAspectRatio="xMidYMid meet"
            className="w-full h-full select-none"
          >
          <rect
            x={boardX}
            y={24}
            width={boardWidth}
            height={svgHeight - 44}
            rx={12}
            fill="#111318"
            stroke="#2e3442"
            strokeWidth={2}
          />
          {/* 4 Corner Mounting Holes */}
          {[
            [boardX + 12, 36],
            [boardX + boardWidth - 12, 36],
            [boardX + 12, svgHeight - 32],
            [boardX + boardWidth - 12, svgHeight - 32],
          ].map(([hx, hy], i) => (
            <g key={`hole-${i}`}>
              <circle cx={hx} cy={hy} r={4.5} fill="#090a0d" stroke="#3f4656" strokeWidth={1.2} />
            </g>
          ))}
          <rect
            x={boardX + boardWidth / 2 - 24}
            y={14}
            width={48}
            height={20}
            rx={3}
            fill="#27272a"
            stroke="#52525b"
            strokeWidth={1}
          />
          <text
            x={boardX + boardWidth / 2}
            y={27.5}
            textAnchor="middle"
            fill="#d4d4d8"
            fontSize={9}
            fontWeight="600"
            fontFamily="JetBrains Mono, monospace"
          >
            USB
          </text>
          <rect
            x={boardX + 36}
            y={svgHeight / 2 - 38}
            width={boardWidth - 72}
            height={76}
            rx={6}
            fill="#181b22"
            stroke="#333a4a"
            strokeWidth={1.5}
          />
          <text
            x={boardX + boardWidth / 2}
            y={svgHeight / 2 - 4}
            textAnchor="middle"
            fill="#fafafa"
            fontSize={9.5}
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {board.id.toUpperCase()}
          </text>
          <text
            x={boardX + boardWidth / 2}
            y={svgHeight / 2 + 12}
            textAnchor="middle"
            fill="#8b92a5"
            fontSize={8.5}
            fontFamily="JetBrains Mono, monospace"
          >
            {board.logicVoltage}
          </text>

          {board.leftPins.map((pin, idx) => {
            const y = 58 + idx * rowHeight;
            const matches = busFilter === "all" || pin.buses.includes(busFilter);
            const color = getPinColor(pin, busFilter);
            const isSelected = activePin?.pin === pin.pin;
            const isUsed = highlightUsed && usedPinMap.has(pin.pin);
            const silk = getSilkscreenLabel(pin);
            const pills = buildPinPills(pin);
            const pillGap = 4;

            // Compute chained pill x positions going outward to the left
            let cursorX = boardX - 14;
            const placedPills = pills.map((p) => {
              const x = cursorX - p.width;
              cursorX = x - pillGap;
              return { ...p, x };
            });
            const outerX = placedPills.length > 0 ? placedPills[placedPills.length - 1].x : boardX - 14;

            return (
              <g
                key={`L-${pin.pin}-${idx}`}
                className="cursor-pointer"
                opacity={matches ? 1 : 0.2}
                onMouseEnter={() => setHoveredPin(pin)}
                onMouseLeave={() => setHoveredPin(null)}
                onClick={() => setSelectedPin(pin)}
              >
                <line
                  x1={outerX}
                  y1={y}
                  x2={boardX + 10}
                  y2={y}
                  stroke={isSelected ? "#fafafa" : color}
                  strokeWidth={1.5}
                />
                <circle
                  cx={boardX + 12}
                  cy={y}
                  r={isSelected ? 5.5 : 4}
                  fill={color}
                  stroke={isSelected ? "#fafafa" : "#09090b"}
                  strokeWidth={1.5}
                />
                {isUsed && (
                  <circle
                    cx={boardX + 12}
                    cy={y}
                    r={7.5}
                    fill="none"
                    stroke={pin.buses.includes("strapping") ? "#ef4444" : "#22d3ee"}
                    strokeWidth={1.5}
                  />
                )}
                <text
                  x={boardX + 20}
                  y={y + 3}
                  textAnchor="start"
                  fill={isSelected ? "#ffffff" : "#9ca3af"}
                  fontSize={8.5}
                  fontWeight={isSelected ? "700" : "500"}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {silk}
                </text>
                {placedPills.map((p, pIdx) => (
                  <g key={`Lp-${pIdx}`}>
                    <rect
                      x={p.x}
                      y={y - 8}
                      width={p.width}
                      height={16}
                      rx={4}
                      fill={p.bg}
                      stroke={isSelected ? "#fafafa" : p.border}
                      strokeWidth={isSelected ? 1.4 : 1}
                    />
                    <text
                      x={p.x + p.width / 2}
                      y={y + 3}
                      textAnchor="middle"
                      fill={p.fg}
                      fontSize={9}
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {p.text}
                    </text>
                  </g>
                ))}
              </g>
            );
          })}

          {board.rightPins.map((pin, idx) => {
            const y = 58 + idx * rowHeight;
            const matches = busFilter === "all" || pin.buses.includes(busFilter);
            const color = getPinColor(pin, busFilter);
            const isSelected = activePin?.pin === pin.pin;
            const isUsed = highlightUsed && usedPinMap.has(pin.pin);
            const silk = getSilkscreenLabel(pin);
            const pills = buildPinPills(pin);
            const pillGap = 4;

            let cursorX = boardX + boardWidth + 14;
            const placedPills = pills.map((p) => {
              const x = cursorX;
              cursorX = x + p.width + pillGap;
              return { ...p, x };
            });
            const outerX =
              placedPills.length > 0
                ? placedPills[placedPills.length - 1].x +
                  placedPills[placedPills.length - 1].width
                : boardX + boardWidth + 14;

            return (
              <g
                key={`R-${pin.pin}-${idx}`}
                className="cursor-pointer"
                opacity={matches ? 1 : 0.2}
                onMouseEnter={() => setHoveredPin(pin)}
                onMouseLeave={() => setHoveredPin(null)}
                onClick={() => setSelectedPin(pin)}
              >
                <line
                  x1={boardX + boardWidth - 10}
                  y1={y}
                  x2={outerX}
                  y2={y}
                  stroke={isSelected ? "#fafafa" : color}
                  strokeWidth={1.5}
                />
                <circle
                  cx={boardX + boardWidth - 12}
                  cy={y}
                  r={isSelected ? 5.5 : 4}
                  fill={color}
                  stroke={isSelected ? "#fafafa" : "#09090b"}
                  strokeWidth={1.5}
                />
                {isUsed && (
                  <circle
                    cx={boardX + boardWidth - 12}
                    cy={y}
                    r={7.5}
                    fill="none"
                    stroke={pin.buses.includes("strapping") ? "#ef4444" : "#22d3ee"}
                    strokeWidth={1.5}
                  />
                )}
                <text
                  x={boardX + boardWidth - 20}
                  y={y + 3}
                  textAnchor="end"
                  fill={isSelected ? "#ffffff" : "#9ca3af"}
                  fontSize={8.5}
                  fontWeight={isSelected ? "700" : "500"}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {silk}
                </text>
                {placedPills.map((p, pIdx) => (
                  <g key={`Rp-${pIdx}`}>
                    <rect
                      x={p.x}
                      y={y - 8}
                      width={p.width}
                      height={16}
                      rx={4}
                      fill={p.bg}
                      stroke={isSelected ? "#fafafa" : p.border}
                      strokeWidth={isSelected ? 1.4 : 1}
                    />
                    <text
                      x={p.x + p.width / 2}
                      y={y + 3}
                      textAnchor="middle"
                      fill={p.fg}
                      fontSize={9}
                      fontWeight="600"
                      fontFamily="JetBrains Mono, monospace"
                    >
                      {p.text}
                    </text>
                  </g>
                ))}
              </g>
            );
          })}
          </svg>
        </div>
      </div>

      {/* Pin Inspector Footer */}
      <div className="px-4 py-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] h-[96px] overflow-y-auto flex items-center shrink-0 select-text z-10">
        {activePin !== null ? (
          <div className="w-full space-y-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-xs font-mono font-semibold text-fluxon-text">
                Pin {activePin.pin} · {activePin.label} ({activePin.gpio})
              </span>
              <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-fluxon-bg border border-fluxon-border text-fluxon-muted">
                {activePin.voltage}
              </span>
              {activePin.buses.map((b) => (
                <span
                  key={b}
                  className="px-1.5 py-0.5 rounded text-[10px] font-mono uppercase bg-fluxon-elevated border border-fluxon-border text-fluxon-text"
                >
                  {b}
                </span>
              ))}
            </div>
            {usedPinMap.get(activePin.pin) && (
              <p className="text-[11px] font-mono text-cyan-300 truncate">
                Used in code (
                {usedPinMap.get(activePin.pin)!.locations.slice(0, 4).join(", ")}
                {usedPinMap.get(activePin.pin)!.locations.length > 4
                  ? ` +${usedPinMap.get(activePin.pin)!.locations.length - 4}`
                  : ""}
                ):{" "}
                <span className="text-fluxon-muted">
                  {usedPinMap.get(activePin.pin)!.snippets[0]}
                </span>
              </p>
            )}
            {activePin.warning && (
              <p className="text-[11px] text-fluxon-warning flex items-center gap-1.5">
                <AlertTriangle className="w-3 h-3 shrink-0" />
                <span>{activePin.warning}</span>
              </p>
            )}
          </div>
        ) : (
          <span className="text-[11px] font-mono text-fluxon-dim">
            Hover or click any pin to inspect GPIO, voltage tolerance, and warnings.
          </span>
        )}
      </div>

      <PinoutBuilderModal
        isOpen={builderOpen}
        initialBoard={editingBoard}
        onClose={() => setBuilderOpen(false)}
        onSaved={async (savedId) => {
          await loadCustomPinouts();
          setBoardId(savedId);
        }}
      />
    </div>
  );
}
