import { useEffect, useMemo, useState } from "react";
import { Check, Copy, FolderOpen, Save, X } from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";

export interface BuilderPinDef {
  pin: number;
  label: string;
  gpio: string;
  buses: string[];
  voltage: string;
  warning?: string;
}

export interface BuilderBoardPinout {
  id: string;
  name: string;
  mcu: string;
  logicVoltage: string;
  layout?: "dual-dip" | "single-row";
  leftPins: BuilderPinDef[];
  rightPins: BuilderPinDef[];
  isCustom?: boolean;
}

const PIN_CATEGORIES = [
  { id: "gpio", label: "GPIO", color: "#a1a1aa" },
  { id: "power", label: "Power/GND", color: "#eab308" },
  { id: "i2c", label: "I2C", color: "#38bdf8" },
  { id: "spi", label: "SPI", color: "#a855f7" },
  { id: "uart", label: "UART", color: "#22c55e" },
  { id: "adc", label: "ADC", color: "#f59e0b" },
  { id: "pwm", label: "PWM", color: "#ec4899" },
  { id: "strapping", label: "Strapping/Warn", color: "#ef4444" },
];

function slugifyId(name: string): string {
  return (
    name
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "") || "custom-board"
  );
}

function getCategoryColor(buses: string[]): string {
  for (const cat of PIN_CATEGORIES) {
    if (cat.id !== "gpio" && buses.includes(cat.id)) {
      return cat.color;
    }
  }
  return "#a1a1aa";
}

function createDefaultPin(pinNum: number, voltage: string): BuilderPinDef {
  return {
    pin: pinNum,
    label: `D${pinNum}`,
    gpio: `GPIO${pinNum}`,
    buses: ["gpio"],
    voltage,
  };
}

function resizePins(
  left: BuilderPinDef[],
  right: BuilderPinDef[],
  totalCount: number,
  layout: "dual-dip" | "single-row",
  voltage: string
): { leftPins: BuilderPinDef[]; rightPins: BuilderPinDef[] } {
  const combined = [...left, ...right];
  const makePin = (idx: number): BuilderPinDef => {
    const existing = combined[idx];
    if (existing) {
      return { ...existing, pin: idx + 1 };
    }
    return createDefaultPin(idx + 1, voltage);
  };

  if (layout === "single-row") {
    return {
      leftPins: Array.from({ length: totalCount }, (_, i) => makePin(i)),
      rightPins: [],
    };
  }

  const half = Math.ceil(totalCount / 2);
  return {
    leftPins: Array.from({ length: half }, (_, i) => makePin(i)),
    rightPins: Array.from({ length: totalCount - half }, (_, i) =>
      makePin(half + i)
    ),
  };
}

interface PinoutBuilderModalProps {
  isOpen: boolean;
  initialBoard?: BuilderBoardPinout | null;
  onClose: () => void;
  onSaved: (boardId: string) => Promise<void>;
}

export function PinoutBuilderModal({
  isOpen,
  initialBoard,
  onClose,
  onSaved,
}: PinoutBuilderModalProps) {
  const [tab, setTab] = useState<"visual" | "json">("visual");
  const [name, setName] = useState("Custom Dev Board");
  const [boardId, setBoardId] = useState("custom-dev-board");
  const [mcu, setMcu] = useState("ESP32-S3");
  const [logicVoltage, setLogicVoltage] = useState("3.3V");
  const [layout, setLayout] = useState<"dual-dip" | "single-row">("dual-dip");
  const [pinCount, setPinCount] = useState(16);
  const [leftPins, setLeftPins] = useState<BuilderPinDef[]>([]);
  const [rightPins, setRightPins] = useState<BuilderPinDef[]>([]);
  const [jsonDraft, setJsonDraft] = useState("");
  const [copiedJson, setCopiedJson] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setTab("visual");
    setError(null);
    if (initialBoard) {
      const total =
        (initialBoard.leftPins?.length || 0) +
        (initialBoard.rightPins?.length || 0);
      const inferredLayout =
        initialBoard.layout ??
        (initialBoard.rightPins.length === 0 ? "single-row" : "dual-dip");
      setName(initialBoard.name);
      setBoardId(initialBoard.id);
      setMcu(initialBoard.mcu || "ESP32-S3");
      setLogicVoltage(initialBoard.logicVoltage || "3.3V");
      setLayout(inferredLayout);
      setPinCount(Math.max(4, Math.min(48, total || 16)));
      setLeftPins(initialBoard.leftPins || []);
      setRightPins(initialBoard.rightPins || []);
    } else {
      setName("Custom Dev Board");
      setBoardId("custom-dev-board");
      setMcu("ESP32-S3");
      setLogicVoltage("3.3V");
      setLayout("dual-dip");
      setPinCount(16);
      const resized = resizePins([], [], 16, "dual-dip", "3.3V");
      setLeftPins(resized.leftPins);
      setRightPins(resized.rightPins);
    }
  }, [isOpen, initialBoard]);

  const builtBoard: BuilderBoardPinout = useMemo(
    () => ({
      id: initialBoard ? boardId : slugifyId(name),
      name: name.trim() || "Custom Board",
      mcu: mcu.trim() || "Custom MCU",
      logicVoltage,
      layout,
      leftPins,
      rightPins,
    }),
    [initialBoard, boardId, name, mcu, logicVoltage, layout, leftPins, rightPins]
  );

  useEffect(() => {
    if (tab === "json") {
      setJsonDraft(JSON.stringify(builtBoard, null, 2));
    }
  }, [tab, builtBoard]);

  if (!isOpen) return null;

  const handlePinCountChange = (nextCount: number) => {
    const clamped = Math.max(4, Math.min(48, nextCount));
    setPinCount(clamped);
    const resized = resizePins(leftPins, rightPins, clamped, layout, logicVoltage);
    setLeftPins(resized.leftPins);
    setRightPins(resized.rightPins);
  };

  const handleLayoutChange = (nextLayout: "dual-dip" | "single-row") => {
    setLayout(nextLayout);
    const resized = resizePins(
      leftPins,
      rightPins,
      pinCount,
      nextLayout,
      logicVoltage
    );
    setLeftPins(resized.leftPins);
    setRightPins(resized.rightPins);
  };

  const updatePin = (
    side: "left" | "right",
    index: number,
    patch: Partial<BuilderPinDef>
  ) => {
    if (side === "left") {
      setLeftPins((prev) =>
        prev.map((p, i) => (i === index ? { ...p, ...patch } : p))
      );
    } else {
      setRightPins((prev) =>
        prev.map((p, i) => (i === index ? { ...p, ...patch } : p))
      );
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      let finalBoard = builtBoard;
      if (tab === "json") {
        const parsed = JSON.parse(jsonDraft) as BuilderBoardPinout;
        if (
          !parsed.name ||
          !Array.isArray(parsed.leftPins) ||
          !Array.isArray(parsed.rightPins)
        ) {
          throw new Error(
            "JSON must include 'name', 'leftPins', and 'rightPins'."
          );
        }
        finalBoard = {
          ...parsed,
          id: parsed.id ? slugifyId(parsed.id) : slugifyId(parsed.name),
        };
      }

      await tauriApi.pinouts.saveCustom(
        finalBoard.id,
        JSON.stringify(finalBoard, null, 2)
      );
      await onSaved(finalBoard.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : formatTauriError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleImportFile = async () => {
    const path = await tauriApi.dialogs.pickJsonFile();
    if (!path) return;
    const raw = await tauriApi.project.readFile(path);
    setJsonDraft(raw);
    try {
      const parsed = JSON.parse(raw) as Partial<BuilderBoardPinout>;
      if (parsed.name) setName(parsed.name);
      if (parsed.id) setBoardId(parsed.id);
      if (parsed.mcu) setMcu(parsed.mcu);
      if (parsed.logicVoltage) setLogicVoltage(parsed.logicVoltage);
      if (Array.isArray(parsed.leftPins) && Array.isArray(parsed.rightPins)) {
        setLeftPins(parsed.leftPins);
        setRightPins(parsed.rightPins);
        setPinCount(parsed.leftPins.length + parsed.rightPins.length);
        setLayout(parsed.rightPins.length === 0 ? "single-row" : "dual-dip");
      }
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Invalid JSON file");
    }
  };

  const previewRows = Math.max(leftPins.length, rightPins.length, 4);
  const previewHeight = previewRows * 16 + 44;

  const renderPinRows = (pins: BuilderPinDef[], side: "left" | "right", title: string) => (
    <div className="space-y-1.5">
      <div className="text-[10px] font-mono uppercase tracking-wider text-fluxon-muted">
        {title}
      </div>
      <div className="border border-fluxon-border rounded bg-fluxon-bg divide-y divide-fluxon-border/60">
        {pins.map((p, idx) => {
          const activeCat =
            PIN_CATEGORIES.find((c) => c.id !== "gpio" && p.buses.includes(c.id))
              ?.id ?? "gpio";
          return (
            <div
              key={`${side}-${idx}`}
              className="grid grid-cols-12 gap-1.5 p-1.5 items-center text-[11px] font-mono"
            >
              <input
                type="number"
                value={p.pin}
                onChange={(e) =>
                  updatePin(side, idx, { pin: Number(e.target.value) || 1 })
                }
                title="Physical Pin #"
                className="col-span-1 px-1 py-1 rounded bg-fluxon-surface border border-fluxon-border text-fluxon-text text-center"
              />
              <input
                type="text"
                value={p.label}
                onChange={(e) => updatePin(side, idx, { label: e.target.value })}
                placeholder="D21 / SDA"
                title="Primary Label"
                className="col-span-3 px-1.5 py-1 rounded bg-fluxon-surface border border-fluxon-border text-fluxon-text"
              />
              <input
                type="text"
                value={p.gpio}
                onChange={(e) => updatePin(side, idx, { gpio: e.target.value })}
                placeholder="GPIO21"
                title="GPIO Number"
                className="col-span-2 px-1.5 py-1 rounded bg-fluxon-surface border border-fluxon-border text-fluxon-text"
              />
              <select
                value={activeCat}
                onChange={(e) =>
                  updatePin(side, idx, { buses: [e.target.value] })
                }
                title="Category / Color"
                className="col-span-3 px-1.5 py-1 rounded bg-fluxon-surface border border-fluxon-border text-fluxon-text"
              >
                {PIN_CATEGORIES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={p.warning ?? ""}
                onChange={(e) =>
                  updatePin(side, idx, {
                    warning: e.target.value || undefined,
                  })
                }
                placeholder="Optional note / warning"
                title="Notes / Boot Warning"
                className="col-span-3 px-1.5 py-1 rounded bg-fluxon-surface border border-fluxon-border text-fluxon-muted"
              />
            </div>
          );
        })}
      </div>
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[88vh] rounded-lg bg-fluxon-surface border border-fluxon-border shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3 border-b border-fluxon-border flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <span className="text-sm font-semibold text-fluxon-text">
              {initialBoard ? `Edit Board: ${initialBoard.name}` : "Custom Board Pinout Builder"}
            </span>
            <div className="flex items-center gap-1 bg-fluxon-bg border border-fluxon-border rounded p-0.5">
              <button
                type="button"
                onClick={() => setTab("visual")}
                className={`px-2.5 py-0.5 rounded text-[11px] font-mono transition-colors ${
                  tab === "visual"
                    ? "bg-fluxon-elevated text-fluxon-text"
                    : "text-fluxon-muted hover:text-fluxon-text"
                }`}
              >
                Visual Builder
              </button>
              <button
                type="button"
                onClick={() => setTab("json")}
                className={`px-2.5 py-0.5 rounded text-[11px] font-mono transition-colors ${
                  tab === "json"
                    ? "bg-fluxon-elevated text-fluxon-text"
                    : "text-fluxon-muted hover:text-fluxon-text"
                }`}
              >
                Import / Export JSON
              </button>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        {tab === "visual" ? (
          <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-12">
            {/* Left: Metadata + Pin Table */}
            <div className="lg:col-span-8 p-4 overflow-y-auto space-y-4 border-r border-fluxon-border">
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                <div className="col-span-2">
                  <label className="block text-[10px] font-mono uppercase text-fluxon-muted mb-1">
                    Board Name
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onFocus={(e) => e.target.select()}
                    onMouseDown={(e) => e.stopPropagation()}
                    placeholder="ESP32-S3 SuperMini"
                    className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-fluxon-muted mb-1">
                    MCU / Arch
                  </label>
                  <input
                    type="text"
                    value={mcu}
                    onChange={(e) => setMcu(e.target.value)}
                    placeholder="ESP32-S3"
                    className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-fluxon-muted mb-1">
                    Voltage
                  </label>
                  <select
                    value={logicVoltage}
                    onChange={(e) => setLogicVoltage(e.target.value)}
                    className="w-full px-2 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text"
                  >
                    <option value="3.3V">3.3V</option>
                    <option value="5V">5V</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono uppercase text-fluxon-muted mb-1">
                    Pins ({pinCount})
                  </label>
                  <input
                    type="number"
                    min={4}
                    max={48}
                    step={layout === "dual-dip" ? 2 : 1}
                    value={pinCount}
                    onChange={(e) => handlePinCountChange(Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="text-[10px] font-mono uppercase text-fluxon-muted">
                  Package Layout:
                </span>
                {(["dual-dip", "single-row"] as const).map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => handleLayoutChange(l)}
                    className={`px-2.5 py-1 rounded text-[11px] font-mono border transition-colors ${
                      layout === l
                        ? "bg-fluxon-elevated border-fluxon-accent text-fluxon-text"
                        : "bg-fluxon-bg border-fluxon-border text-fluxon-muted hover:text-fluxon-text"
                    }`}
                  >
                    {l === "dual-dip" ? "Dual-Row DIP" : "Single-Row Header"}
                  </button>
                ))}
              </div>

              {renderPinRows(
                leftPins,
                "left",
                layout === "dual-dip"
                  ? `Left Side (Pins 1–${leftPins.length})`
                  : `Pins 1–${leftPins.length}`
              )}

              {layout === "dual-dip" &&
                rightPins.length > 0 &&
                renderPinRows(
                  rightPins,
                  "right",
                  `Right Side (Pins ${leftPins.length + 1}–${
                    leftPins.length + rightPins.length
                  })`
                )}
            </div>

            {/* Right: Live Miniature SVG Preview */}
            <div className="lg:col-span-4 p-4 bg-fluxon-bg flex flex-col items-center justify-center overflow-y-auto">
              <div className="text-[10px] font-mono uppercase tracking-wider text-fluxon-dim mb-2">
                Live Board Preview
              </div>
              <svg
                viewBox={`0 0 320 ${previewHeight}`}
                className="w-full max-w-[280px] h-auto select-none"
              >
                <rect
                  x={100}
                  y={16}
                  width={120}
                  height={previewHeight - 28}
                  rx={8}
                  fill="#111114"
                  stroke="#27272a"
                  strokeWidth={1.5}
                />
                <text
                  x={160}
                  y={previewHeight / 2}
                  textAnchor="middle"
                  fill="#fafafa"
                  fontSize={8}
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {mcu.toUpperCase()}
                </text>
                {leftPins.map((p, idx) => {
                  const y = 34 + idx * 16;
                  const c = getCategoryColor(p.buses);
                  return (
                    <g key={`pl-${idx}`}>
                      <circle cx={110} cy={y} r={3} fill={c} />
                      <text
                        x={94}
                        y={y + 3}
                        textAnchor="end"
                        fill={c}
                        fontSize={8}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {p.label}
                      </text>
                    </g>
                  );
                })}
                {rightPins.map((p, idx) => {
                  const y = 34 + idx * 16;
                  const c = getCategoryColor(p.buses);
                  return (
                    <g key={`pr-${idx}`}>
                      <circle cx={210} cy={y} r={3} fill={c} />
                      <text
                        x={226}
                        y={y + 3}
                        textAnchor="start"
                        fill={c}
                        fontSize={8}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {p.label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          </div>
        ) : (
          <div className="flex-1 p-4 flex flex-col gap-2 overflow-hidden">
            <div className="flex items-center justify-between">
              <span className="text-xs font-mono text-fluxon-muted">
                Edit raw JSON or import/export a board definition
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleImportFile()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-[11px] font-mono text-fluxon-text"
                >
                  <FolderOpen className="w-3 h-3" />
                  <span>Import .json</span>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    await navigator.clipboard.writeText(jsonDraft);
                    setCopiedJson(true);
                    window.setTimeout(() => setCopiedJson(false), 1800);
                  }}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-[11px] font-mono text-fluxon-text"
                >
                  {copiedJson ? (
                    <Check className="w-3 h-3 text-fluxon-success" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedJson ? "Copied" : "Copy JSON"}</span>
                </button>
              </div>
            </div>
            <textarea
              value={jsonDraft}
              onChange={(e) => setJsonDraft(e.target.value)}
              spellCheck={false}
              className="flex-1 p-3 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent resize-none"
            />
          </div>
        )}

        {/* Footer */}
        <div className="px-4 py-3 border-t border-fluxon-border flex items-center justify-between gap-3 shrink-0 bg-fluxon-surface">
          <div className="text-xs font-mono text-fluxon-accent truncate">
            {error || (
              <span className="text-fluxon-dim">
                Saved permanently to ~/.fluxon/custom-boards.json
              </span>
            )}
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-xs font-medium text-fluxon-text"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded bg-fluxon-accent hover:bg-fluxon-accentHover disabled:opacity-50 text-xs font-medium text-white"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? "Saving..." : "Save Board"}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
