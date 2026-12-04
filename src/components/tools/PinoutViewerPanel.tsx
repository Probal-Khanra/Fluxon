import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  Cpu,
  FolderOpen,
  Plus,
  RotateCcw,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import arduinoUno from "@/data/pinouts/arduino-uno.json";
import esp32C3 from "@/data/pinouts/esp32-c3-supermini.json";
import esp32Devkit38 from "@/data/pinouts/esp32-devkit-38pin.json";
import esp32Devkit from "@/data/pinouts/esp32-devkit-v1.json";
import esp32S3 from "@/data/pinouts/esp32-s3-devkitc.json";
import stm32Bluepill from "@/data/pinouts/stm32-bluepill.json";
import xiaoEsp32c3 from "@/data/pinouts/xiao-esp32c3.json";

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
  esp32C3 as BoardPinout,
  xiaoEsp32c3 as BoardPinout,
  stm32Bluepill as BoardPinout,
  arduinoUno as BoardPinout,
];

const CUSTOM_TEMPLATE = JSON.stringify(
  {
    id: "custom-board",
    name: "Custom Dev Board",
    mcu: "ESP32-WROOM",
    logicVoltage: "3.3V",
    leftPins: [
      { pin: 1, label: "3V3", gpio: "3V3", buses: ["power"], voltage: "3.3V" },
      { pin: 2, label: "GPIO4", gpio: "GPIO4", buses: ["adc", "pwm"], voltage: "3.3V" },
      { pin: 3, label: "GND", gpio: "GND", buses: ["power"], voltage: "0V" },
    ],
    rightPins: [
      { pin: 6, label: "GPIO21 / SDA", gpio: "GPIO21", buses: ["i2c"], voltage: "3.3V" },
      { pin: 5, label: "GPIO22 / SCL", gpio: "GPIO22", buses: ["i2c"], voltage: "3.3V" },
      { pin: 4, label: "5V", gpio: "5V", buses: ["power"], voltage: "5V" },
    ],
  },
  null,
  2
);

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
  return "#a1a1aa";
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

export function PinoutViewerPanel() {
  const [customBoards, setCustomBoards] = useState<BoardPinout[]>([]);
  const [boardId, setBoardId] = useState<string>(BUILTIN_BOARDS[0].id);
  const [busFilter, setBusFilter] = useState<BusFilter>("all");
  const [selectedPin, setSelectedPin] = useState<PinDef | null>(null);
  const [hoveredPin, setHoveredPin] = useState<PinDef | null>(null);

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [draftJson, setDraftJson] = useState(CUSTOM_TEMPLATE);
  const [saveError, setSaveError] = useState<string | null>(null);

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
      // Ignore if pinouts dir doesn't exist yet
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

  const draftValidation = useMemo(
    () => validatePinoutJson(draftJson),
    [draftJson]
  );

  const handleImportJsonFile = async () => {
    setSaveError(null);
    const path = await tauriApi.dialogs.pickJsonFile();
    if (!path) return;
    try {
      const content = await tauriApi.project.readFile(path);
      setDraftJson(content);
    } catch (err) {
      setSaveError(formatTauriError(err));
    }
  };

  const handleSaveCustomBoard = async () => {
    if (!draftValidation.board) {
      setSaveError(draftValidation.error ?? "Invalid pinout JSON");
      return;
    }
    setSaveError(null);
    try {
      const id = draftValidation.board.id;
      await tauriApi.pinouts.saveCustom(id, draftJson);
      await loadCustomPinouts();
      setBoardId(id);
      setAddModalOpen(false);
    } catch (err) {
      setSaveError(formatTauriError(err));
    }
  };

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
  const rowHeight = 24;
  const svgHeight = rows * rowHeight + 80;
  const svgWidth = 560;
  const boardX = 180;
  const boardWidth = 200;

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
            <span className="text-xs font-semibold text-fluxon-text truncate">
              Pinout Viewer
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
            <button
              type="button"
              onClick={handleDeleteCustomBoard}
              title="Delete Custom Board"
              className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-accent shrink-0"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setDraftJson(CUSTOM_TEMPLATE);
              setSaveError(null);
              setAddModalOpen(true);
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
          className="w-full h-full flex items-center justify-center transition-transform duration-75"
        >
          <svg
            viewBox={`0 0 ${svgWidth} ${svgHeight}`}
            className="w-full h-full select-none"
          >
          <rect
            x={boardX}
            y={24}
            width={boardWidth}
            height={svgHeight - 44}
            rx={10}
            fill="#111114"
            stroke="#27272a"
            strokeWidth={2}
          />
          <rect
            x={boardX + boardWidth / 2 - 26}
            y={14}
            width={52}
            height={22}
            rx={3}
            fill="#27272a"
            stroke="#52525b"
            strokeWidth={1}
          />
          <text
            x={boardX + boardWidth / 2}
            y={29}
            textAnchor="middle"
            fill="#a1a1aa"
            fontSize={9}
            fontFamily="JetBrains Mono, monospace"
          >
            USB
          </text>
          <rect
            x={boardX + 55}
            y={svgHeight / 2 - 42}
            width={110}
            height={84}
            rx={6}
            fill="#18181b"
            stroke="#3f3f46"
            strokeWidth={1.5}
          />
          <text
            x={boardX + boardWidth / 2}
            y={svgHeight / 2 - 4}
            textAnchor="middle"
            fill="#fafafa"
            fontSize={10}
            fontWeight="600"
            fontFamily="JetBrains Mono, monospace"
          >
            {board.id.toUpperCase()}
          </text>
          <text
            x={boardX + boardWidth / 2}
            y={svgHeight / 2 + 12}
            textAnchor="middle"
            fill="#71717a"
            fontSize={9}
            fontFamily="JetBrains Mono, monospace"
          >
            {board.logicVoltage}
          </text>

          {board.leftPins.map((pin, idx) => {
            const y = 56 + idx * rowHeight;
            const matches = busFilter === "all" || pin.buses.includes(busFilter);
            const color = getPinColor(pin, busFilter);
            const isSelected = activePin?.pin === pin.pin;

            return (
              <g
                key={`L-${pin.pin}-${idx}`}
                className="cursor-pointer"
                opacity={matches ? 1 : 0.25}
                onMouseEnter={() => setHoveredPin(pin)}
                onMouseLeave={() => setHoveredPin(null)}
                onClick={() => setSelectedPin(pin)}
              >
                <circle
                  cx={boardX + 14}
                  cy={y}
                  r={isSelected ? 6 : 4.5}
                  fill={color}
                  stroke={isSelected ? "#fafafa" : "#09090b"}
                  strokeWidth={1.5}
                />
                <line
                  x1={boardX - 8}
                  y1={y}
                  x2={boardX + 8}
                  y2={y}
                  stroke={color}
                  strokeWidth={1.5}
                />
                <text
                  x={boardX - 14}
                  y={y + 3.5}
                  textAnchor="end"
                  fill={isSelected ? "#fafafa" : color}
                  fontSize={11}
                  fontWeight={isSelected ? "700" : "500"}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pin.label}
                </text>
              </g>
            );
          })}

          {board.rightPins.map((pin, idx) => {
            const y = 56 + idx * rowHeight;
            const matches = busFilter === "all" || pin.buses.includes(busFilter);
            const color = getPinColor(pin, busFilter);
            const isSelected = activePin?.pin === pin.pin;

            return (
              <g
                key={`R-${pin.pin}-${idx}`}
                className="cursor-pointer"
                opacity={matches ? 1 : 0.25}
                onMouseEnter={() => setHoveredPin(pin)}
                onMouseLeave={() => setHoveredPin(null)}
                onClick={() => setSelectedPin(pin)}
              >
                <circle
                  cx={boardX + boardWidth - 14}
                  cy={y}
                  r={isSelected ? 6 : 4.5}
                  fill={color}
                  stroke={isSelected ? "#fafafa" : "#09090b"}
                  strokeWidth={1.5}
                />
                <line
                  x1={boardX + boardWidth - 8}
                  y1={y}
                  x2={boardX + boardWidth + 8}
                  y2={y}
                  stroke={color}
                  strokeWidth={1.5}
                />
                <text
                  x={boardX + boardWidth + 14}
                  y={y + 3.5}
                  textAnchor="start"
                  fill={isSelected ? "#fafafa" : color}
                  fontSize={11}
                  fontWeight={isSelected ? "700" : "500"}
                  fontFamily="JetBrains Mono, monospace"
                >
                  {pin.label}
                </text>
              </g>
            );
          })}
          </svg>
        </div>
      </div>

      {/* Pin Inspector Footer */}
      <div className="px-4 py-3 border-t border-[var(--border-subtle)] bg-[var(--bg-surface)] min-h-[84px] flex items-center shrink-0 select-text z-10">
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

      {/* Add Custom Board Drawer */}
      {addModalOpen && (
        <div className="absolute inset-0 z-20 bg-fluxon-surface flex flex-col">
          <div className="h-9 px-4 border-b border-fluxon-border flex items-center justify-between">
            <span className="text-xs font-semibold text-fluxon-text">
              Add Custom Board Pinout
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleImportJsonFile}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-[11px] font-mono text-fluxon-text"
              >
                <FolderOpen className="w-3 h-3" />
                <span>Import .json</span>
              </button>
              <button
                type="button"
                onClick={() => setAddModalOpen(false)}
                className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="p-3 flex-1 flex flex-col gap-2 overflow-hidden">
            <div className="flex items-center justify-between text-[11px] font-mono">
              {draftValidation.board ? (
                <span className="text-fluxon-success flex items-center gap-1">
                  <Check className="w-3 h-3" />
                  <span>
                    Valid: {draftValidation.board.name} (
                    {draftValidation.board.leftPins.length}L /{" "}
                    {draftValidation.board.rightPins.length}R pins)
                  </span>
                </span>
              ) : (
                <span className="text-fluxon-accent">
                  {draftValidation.error}
                </span>
              )}
            </div>

            <textarea
              value={draftJson}
              onChange={(e) => setDraftJson(e.target.value)}
              spellCheck={false}
              className="flex-1 w-full p-3 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent resize-none"
            />

            {saveError && (
              <div className="text-xs font-mono text-fluxon-accent">
                {saveError}
              </div>
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-fluxon-border flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="px-3 py-1 rounded text-xs text-fluxon-muted hover:text-fluxon-text"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveCustomBoard}
              disabled={!draftValidation.board}
              className="px-3 py-1 rounded bg-fluxon-accent hover:bg-fluxon-accentHover disabled:opacity-50 text-xs font-medium text-white"
            >
              Save Board
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
