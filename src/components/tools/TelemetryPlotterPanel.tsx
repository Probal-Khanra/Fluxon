import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  Download,
  Pause,
  Play,
  Trash2,
} from "lucide-react";
import { tauriApi } from "@/api/tauri";
import { useAppStore } from "@/store/useAppStore";

const CHANNEL_COLORS = [
  "#ef4444",
  "#38bdf8",
  "#22c55e",
  "#eab308",
  "#a855f7",
  "#ec4899",
];

function parseTelemetryLine(raw: string): Record<string, number> | null {
  const line = raw.trim();
  if (!line) return null;

  // 1. JSON object: {"temp": 28.4, "pm25": 42}
  if (line.startsWith("{") && line.endsWith("}")) {
    try {
      const obj = JSON.parse(line) as Record<string, unknown>;
      const out: Record<string, number> = {};
      for (const [k, v] of Object.entries(obj)) {
        if (typeof v === "number" && Number.isFinite(v)) {
          out[k] = v;
        }
      }
      return Object.keys(out).length > 0 ? out : null;
    } catch {
      // Fall through to KV/CSV
    }
  }

  // 2. Key-value pairs: temp:28.4, pm25:42 or temp=28.4 pm25=42
  if (line.includes(":") || line.includes("=")) {
    const out: Record<string, number> = {};
    const parts = line.split(/[,\s]+/);
    for (const part of parts) {
      const m = part.match(/^([a-zA-Z_][a-zA-Z0-9_.-]*)[:=](-?\d+(?:\.\d+)?)$/);
      if (m) {
        const val = parseFloat(m[2]);
        if (Number.isFinite(val)) {
          out[m[1]] = val;
        }
      }
    }
    if (Object.keys(out).length > 0) return out;
  }

  // 3. Pure CSV numbers: 28.4, 42, -68
  const csvParts = line.split(",").map((s) => s.trim());
  if (csvParts.length >= 1 && csvParts.every((p) => /^-?\d+(?:\.\d+)?$/.test(p))) {
    const out: Record<string, number> = {};
    csvParts.forEach((p, idx) => {
      out[`ch${idx}`] = parseFloat(p);
    });
    return out;
  }

  return null;
}

export function TelemetryPlotterPanel() {
  const mockHardware = useAppStore((s) => s.settings.mockHardware);

  const [paused, setPaused] = useState(false);
  const [windowSize, setWindowSize] = useState<50 | 200 | 500>(200);
  const [simulating, setSimulating] = useState(false);
  const [channels, setChannels] = useState<string[]>([]);
  const [hiddenChannels, setHiddenChannels] = useState<Record<string, boolean>>({});
  const [latestValues, setLatestValues] = useState<Record<string, number>>({});

  const samplesRef = useRef<Array<Record<string, number>>>([]);
  const lineBufferRef = useRef<string>("");
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const windowSizeRef = useRef(windowSize);
  windowSizeRef.current = windowSize;

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const drawChart = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const w = rect.width;
    const h = rect.height;
    const padLeft = 48;
    const padRight = 12;
    const padTop = 12;
    const padBottom = 20;
    const plotW = Math.max(10, w - padLeft - padRight);
    const plotH = Math.max(10, h - padTop - padBottom);

    ctx.clearRect(0, 0, w, h);

    // Background grid
    ctx.strokeStyle = "#27272a";
    ctx.lineWidth = 1;
    for (let i = 0; i <= 4; i++) {
      const y = padTop + (plotH * i) / 4;
      ctx.beginPath();
      ctx.moveTo(padLeft, y);
      ctx.lineTo(w - padRight, y);
      ctx.stroke();
    }

    const samples = samplesRef.current;
    const visibleChannels = channels.filter((c) => !hiddenChannels[c]);
    if (samples.length < 2 || visibleChannels.length === 0) {
      ctx.fillStyle = "#52525b";
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.fillText("Waiting for numeric serial telemetry...", padLeft + 8, padTop + 20);
      return;
    }

    let minY = Infinity;
    let maxY = -Infinity;
    for (const s of samples) {
      for (const ch of visibleChannels) {
        const v = s[ch];
        if (typeof v === "number") {
          if (v < minY) minY = v;
          if (v > maxY) maxY = v;
        }
      }
    }

    if (!Number.isFinite(minY) || !Number.isFinite(maxY)) return;
    if (minY === maxY) {
      minY -= 1;
      maxY += 1;
    } else {
      const pad = (maxY - minY) * 0.1;
      minY -= pad;
      maxY += pad;
    }

    // Y-axis labels
    ctx.fillStyle = "#71717a";
    ctx.font = '10px "JetBrains Mono", monospace';
    ctx.textAlign = "right";
    for (let i = 0; i <= 4; i++) {
      const val = maxY - ((maxY - minY) * i) / 4;
      const y = padTop + (plotH * i) / 4 + 3;
      ctx.fillText(val.toFixed(1), padLeft - 6, y);
    }

    const maxPoints = windowSizeRef.current;
    const startIdx = Math.max(0, samples.length - maxPoints);
    const slice = samples.slice(startIdx);

    visibleChannels.forEach((ch) => {
      const colorIdx = channels.indexOf(ch) % CHANNEL_COLORS.length;
      ctx.strokeStyle = CHANNEL_COLORS[colorIdx];
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      let started = false;

      slice.forEach((s, idx) => {
        const v = s[ch];
        if (typeof v !== "number") return;
        const x =
          padLeft +
          (slice.length > 1 ? (idx / (slice.length - 1)) * plotW : plotW);
        const y = padTop + ((maxY - v) / (maxY - minY)) * plotH;
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      });
      ctx.stroke();
    });
  }, [channels, hiddenChannels]);

  const pushSample = useCallback(
    (sample: Record<string, number>) => {
      if (pausedRef.current) return;
      const buf = samplesRef.current;
      buf.push(sample);
      if (buf.length > 500) {
        buf.splice(0, buf.length - 500);
      }

      setChannels((prev) => {
        const next = [...prev];
        let changed = false;
        for (const k of Object.keys(sample)) {
          if (!next.includes(k)) {
            next.push(k);
            changed = true;
          }
        }
        return changed ? next : prev;
      });
      setLatestValues(sample);
    },
    []
  );

  // Redraw when data, windowSize, or visibility changes
  useEffect(() => {
    drawChart();
  }, [latestValues, windowSize, hiddenChannels, drawChart]);

  // ResizeObserver for crisp canvas sizing
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => drawChart());
    ro.observe(el);
    return () => ro.disconnect();
  }, [drawChart]);

  // Subscribe to live serial-data events
  useEffect(() => {
    let isMounted = true;
    let unlisten: (() => void) | undefined;

    tauriApi.serial
      .onData((ev) => {
        lineBufferRef.current += ev.data;
        const lines = lineBufferRef.current.split(/\r?\n/);
        lineBufferRef.current = lines.pop() ?? "";
        for (const line of lines) {
          const parsed = parseTelemetryLine(line);
          if (parsed) {
            pushSample(parsed);
          }
        }
      })
      .then((fn) => {
        if (isMounted) unlisten = fn;
        else fn();
      });

    return () => {
      isMounted = false;
      unlisten?.();
    };
  }, [pushSample]);

  // Mock Hardware Telemetry Simulator
  useEffect(() => {
    if (!simulating) return;
    let t = 0;
    const timer = window.setInterval(() => {
      t += 0.15;
      pushSample({
        temp: Number((26.5 + Math.sin(t) * 2.4 + (Math.random() - 0.5) * 0.3).toFixed(2)),
        humidity: Number((54.0 + Math.cos(t * 0.6) * 5.0).toFixed(2)),
        rssi: Number((-64 + Math.sin(t * 1.3) * 6.0).toFixed(1)),
      });
    }, 100);
    return () => window.clearInterval(timer);
  }, [simulating, pushSample]);

  const handleClear = useCallback(() => {
    samplesRef.current = [];
    setChannels([]);
    setLatestValues({});
    drawChart();
  }, [drawChart]);

  const clearTerminalNonce = useAppStore((s) => s.clearTerminalNonce);
  useEffect(() => {
    if (clearTerminalNonce > 0) {
      handleClear();
    }
  }, [clearTerminalNonce, handleClear]);

  const handleExportCsv = () => {
    if (samplesRef.current.length === 0 || channels.length === 0) return;
    const header = ["sample", ...channels].join(",");
    const rows = samplesRef.current.map((s, idx) =>
      [idx, ...channels.map((c) => s[c] ?? "")].join(",")
    );
    const csv = [header, ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fluxon-telemetry-${Date.now()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="h-full w-full bg-fluxon-surface flex flex-col overflow-hidden">
      {/* Header */}
      <div className="h-9 px-3 border-b border-fluxon-border flex items-center justify-between gap-2 shrink-0 select-none">
        <div className="flex items-center gap-2">
          <Activity className="w-3.5 h-3.5 text-fluxon-accent" />
          <span className="text-xs font-semibold text-fluxon-text">
            Serial Telemetry Plotter
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {mockHardware && (
            <button
              type="button"
              onClick={() => setSimulating((s) => !s)}
              className={`px-2 py-1 rounded text-[11px] font-mono border transition-colors ${
                simulating
                  ? "bg-fluxon-accent/15 border-fluxon-accent text-fluxon-accent"
                  : "bg-fluxon-bg border-fluxon-border text-fluxon-muted hover:text-fluxon-text"
              }`}
            >
              {simulating ? "Stop Sim" : "Simulate Telemetry"}
            </button>
          )}

          <select
            value={windowSize}
            onChange={(e) => setWindowSize(Number(e.target.value) as 50 | 200 | 500)}
            className="px-2 py-1 rounded bg-fluxon-bg border border-fluxon-border text-[11px] font-mono text-fluxon-text focus:outline-none"
          >
            <option value={50}>50 pts</option>
            <option value={200}>200 pts</option>
            <option value={500}>500 pts</option>
          </select>

          <button
            type="button"
            onClick={() => setPaused((p) => !p)}
            title={paused ? "Resume" : "Pause"}
            className="p-1.5 rounded bg-fluxon-bg hover:bg-fluxon-elevated border border-fluxon-border text-fluxon-text"
          >
            {paused ? (
              <Play className="w-3 h-3 text-fluxon-success" />
            ) : (
              <Pause className="w-3 h-3" />
            )}
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            title="Export CSV"
            className="p-1.5 rounded bg-fluxon-bg hover:bg-fluxon-elevated border border-fluxon-border text-fluxon-muted hover:text-fluxon-text"
          >
            <Download className="w-3 h-3" />
          </button>

          <button
            type="button"
            onClick={handleClear}
            title="Clear Plot"
            className="p-1.5 rounded bg-fluxon-bg hover:bg-fluxon-elevated border border-fluxon-border text-fluxon-muted hover:text-fluxon-accent"
          >
            <Trash2 className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Channel Legend */}
      {channels.length > 0 && (
        <div className="px-3 py-1.5 border-b border-fluxon-border bg-fluxon-bg/50 flex items-center gap-2 flex-wrap shrink-0">
          {channels.map((ch, idx) => {
            const color = CHANNEL_COLORS[idx % CHANNEL_COLORS.length];
            const hidden = !!hiddenChannels[ch];
            const val = latestValues[ch];
            return (
              <button
                key={ch}
                type="button"
                onClick={() =>
                  setHiddenChannels((prev) => ({ ...prev, [ch]: !prev[ch] }))
                }
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono border transition-opacity ${
                  hidden
                    ? "opacity-40 bg-fluxon-bg border-fluxon-border"
                    : "bg-fluxon-elevated border-fluxon-border"
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span className="text-fluxon-muted">{ch}:</span>
                <span className="text-fluxon-text font-semibold tabular-nums">
                  {typeof val === "number" ? val.toFixed(2) : "--"}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Canvas Plot */}
      <div ref={containerRef} className="flex-1 bg-fluxon-bg relative overflow-hidden">
        <canvas ref={canvasRef} className="block w-full h-full" />
      </div>
    </div>
  );
}
