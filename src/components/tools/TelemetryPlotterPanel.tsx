import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  Columns2,
  Download,
  Pause,
  Play,
  Trash2,
} from "lucide-react";
import { tauriApi } from "@/api/tauri";
import { useAppStore } from "@/store/useAppStore";
import { useProjectStore } from "@/store/useProjectStore";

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

interface PlotterStreamState {
  samplesRef: React.MutableRefObject<Array<Record<string, number>>>;
  channelsRef: React.MutableRefObject<string[]>;
  hiddenChannelsRef: React.MutableRefObject<Record<string, boolean>>;
  channels: string[];
  latestValues: Record<string, number>;
  hiddenChannels: Record<string, boolean>;
  toggleChannel: (ch: string) => void;
  pushSample: (sample: Record<string, number>) => void;
  clear: () => void;
}

function usePlotterStream(pausedRef: React.MutableRefObject<boolean>): PlotterStreamState {
  const [channels, setChannels] = useState<string[]>([]);
  const [hiddenChannels, setHiddenChannels] = useState<Record<string, boolean>>({});
  const [latestValues, setLatestValues] = useState<Record<string, number>>({});

  const samplesRef = useRef<Array<Record<string, number>>>([]);
  const channelsRef = useRef<string[]>([]);
  const latestValuesRef = useRef<Record<string, number>>({});
  const hiddenChannelsRef = useRef<Record<string, boolean>>({});
  const dirtyLegendRef = useRef(false);

  hiddenChannelsRef.current = hiddenChannels;

  const pushSample = useCallback(
    (sample: Record<string, number>) => {
      if (pausedRef.current) return;
      const buf = samplesRef.current;
      buf.push(sample);
      if (buf.length > 500) {
        buf.splice(0, buf.length - 500);
      }

      const chList = channelsRef.current;
      for (const k of Object.keys(sample)) {
        if (!chList.includes(k)) {
          chList.push(k);
        }
      }
      latestValuesRef.current = sample;
      dirtyLegendRef.current = true;
    },
    [pausedRef]
  );

  // Throttle React legend badge updates to ~10 Hz (100ms)
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (!dirtyLegendRef.current) return;
      dirtyLegendRef.current = false;
      setChannels([...channelsRef.current]);
      setLatestValues({ ...latestValuesRef.current });
    }, 100);
    return () => window.clearInterval(timer);
  }, []);

  const toggleChannel = useCallback((ch: string) => {
    setHiddenChannels((prev) => {
      const next = { ...prev, [ch]: !prev[ch] };
      hiddenChannelsRef.current = next;
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    samplesRef.current = [];
    channelsRef.current = [];
    latestValuesRef.current = {};
    dirtyLegendRef.current = false;
    setChannels([]);
    setLatestValues({});
  }, []);

  return {
    samplesRef,
    channelsRef,
    hiddenChannelsRef,
    channels,
    latestValues,
    hiddenChannels,
    toggleChannel,
    pushSample,
    clear,
  };
}

interface PlotterViewportProps {
  stream: PlotterStreamState;
  windowSize: 50 | 200 | 500;
  threshold: number | null;
  cardHeader?: {
    label: string;
    connected: boolean;
  };
}

function PlotterViewport({
  stream,
  windowSize,
  threshold,
  cardHeader,
}: PlotterViewportProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const windowSizeRef = useRef(windowSize);
  windowSizeRef.current = windowSize;
  const thresholdRef = useRef(threshold);
  thresholdRef.current = threshold;

  const {
    samplesRef,
    channelsRef,
    hiddenChannelsRef,
    channels,
    latestValues,
    hiddenChannels,
    toggleChannel,
  } = stream;

  const drawChart = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const rect = container.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.floor(rect.width * dpr);
    const targetH = Math.floor(rect.height * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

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
    const activeChannels = channelsRef.current;
    const hiddenMap = hiddenChannelsRef.current;
    const visibleChannels = activeChannels.filter((c) => !hiddenMap[c]);
    if (samples.length < 2 || visibleChannels.length === 0) {
      ctx.fillStyle = "#52525b";
      ctx.font = '11px "JetBrains Mono", monospace';
      ctx.textAlign = "left";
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
    const activeThreshold = thresholdRef.current;
    if (activeThreshold !== null && Number.isFinite(activeThreshold)) {
      if (activeThreshold < minY) minY = activeThreshold;
      if (activeThreshold > maxY) maxY = activeThreshold;
    }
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
      const colorIdx = activeChannels.indexOf(ch) % CHANNEL_COLORS.length;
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

    // Optional Threshold Marker Line
    if (activeThreshold !== null && Number.isFinite(activeThreshold)) {
      const ty = padTop + ((maxY - activeThreshold) / (maxY - minY)) * plotH;
      if (ty >= padTop && ty <= padTop + plotH) {
        ctx.save();
        ctx.setLineDash([5, 4]);
        ctx.strokeStyle = "#f59e0b";
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(padLeft, ty);
        ctx.lineTo(w - padRight, ty);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#fbbf24";
        ctx.font = '10px "JetBrains Mono", monospace';
        ctx.textAlign = "left";
        ctx.fillText(`THR ${activeThreshold}`, padLeft + 6, Math.max(padTop + 10, ty - 4));
        ctx.restore();
      }
    }
  }, [samplesRef, channelsRef, hiddenChannelsRef]);

  // Continuous 60 FPS requestAnimationFrame render loop reading directly from ref buffers
  useEffect(() => {
    let rafId = 0;
    const renderLoop = () => {
      drawChart();
      rafId = window.requestAnimationFrame(renderLoop);
    };
    rafId = window.requestAnimationFrame(renderLoop);
    return () => window.cancelAnimationFrame(rafId);
  }, [drawChart]);

  return (
    <div
      className={`flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden ${
        cardHeader ? "rounded border border-fluxon-border bg-fluxon-bg" : ""
      }`}
    >
      {cardHeader && (
        <div className="h-8 px-2.5 bg-fluxon-surface/75 border-b border-fluxon-border flex items-center justify-between gap-2 shrink-0 select-none">
          <div className="flex items-center gap-1.5 min-w-0">
            <span
              className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                cardHeader.connected ? "bg-fluxon-success" : "bg-fluxon-dim"
              }`}
            />
            <span className="text-[11px] font-mono font-medium text-fluxon-text truncate">
              {cardHeader.label}
            </span>
          </div>
          <span className="text-[10px] font-mono text-fluxon-muted shrink-0">
            {cardHeader.connected ? "Live" : "Disconnected"}
          </span>
        </div>
      )}

      {/* Channel Legend */}
      {channels.length > 0 && (
        <div className="px-3 py-1.5 border-b border-fluxon-border bg-fluxon-bg/50 flex items-center gap-2 flex-wrap shrink-0">
          {channels.map((ch, idx) => {
            const color = CHANNEL_COLORS[idx % CHANNEL_COLORS.length];
            const hidden = !!hiddenChannels[ch];
            const val = latestValues[ch];
            const exceeded =
              !hidden &&
              threshold !== null &&
              typeof val === "number" &&
              val > threshold;
            return (
              <button
                key={ch}
                type="button"
                onClick={() => toggleChannel(ch)}
                className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono border transition-opacity ${
                  hidden
                    ? "opacity-40 bg-fluxon-bg border-fluxon-border"
                    : exceeded
                      ? "bg-amber-500/15 border-amber-400/70"
                      : "bg-fluxon-elevated border-fluxon-border"
                }`}
              >
                <span
                  className="w-2 h-2 rounded-full"
                  style={{ backgroundColor: color }}
                />
                <span className="text-fluxon-muted">{ch}:</span>
                <span
                  className={`font-semibold tabular-nums ${
                    exceeded ? "text-amber-300" : "text-fluxon-text"
                  }`}
                >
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

function downloadSamplesCsv(
  samples: Array<Record<string, number>>,
  channels: string[],
  filename: string
) {
  if (samples.length === 0 || channels.length === 0) return;
  const header = ["sample", ...channels].join(",");
  const rows = samples.map((s, idx) =>
    [idx, ...channels.map((c) => s[c] ?? "")].join(",")
  );
  const csv = [header, ...rows].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function TelemetryPlotterPanel() {
  const mockHardware = useAppStore((s) => s.settings.mockHardware);
  const selectedPort = useProjectStore((s) => s.selectedPort);
  const baudRate = useProjectStore((s) => s.baudRate);
  const serialConnected = useProjectStore((s) => s.serialConnected);
  const secondaryPort = useProjectStore((s) => s.secondaryPort);
  const secondaryBaudRate = useProjectStore((s) => s.secondaryBaudRate);
  const secondaryConnected = useProjectStore((s) => s.secondaryConnected);

  const [paused, setPaused] = useState(false);
  const [windowSize, setWindowSize] = useState<50 | 200 | 500>(200);
  const [thresholdInput, setThresholdInput] = useState("");
  const [simulating, setSimulating] = useState(false);
  const [dualMode, setDualMode] = useState(secondaryConnected);

  const parsedThreshold = (() => {
    const trimmed = thresholdInput.trim();
    if (!trimmed) return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  })();

  const pausedRef = useRef(paused);
  pausedRef.current = paused;

  const primaryStream = usePlotterStream(pausedRef);
  const secondaryStream = usePlotterStream(pausedRef);

  const primaryLineBufferRef = useRef<string>("");
  const secondaryLineBufferRef = useRef<string>("");

  // Automatically enable Dual mode whenever a secondary port connects
  useEffect(() => {
    if (secondaryConnected) {
      setDualMode(true);
    }
  }, [secondaryConnected]);

  // Subscribe to live primary serial-data events
  useEffect(() => {
    let isMounted = true;
    let unlisten: (() => void) | undefined;

    tauriApi.serial
      .onData((ev) => {
        primaryLineBufferRef.current += ev.data;
        const lines = primaryLineBufferRef.current.split(/\r?\n/);
        primaryLineBufferRef.current = lines.pop() ?? "";
        for (const line of lines) {
          const parsed = parseTelemetryLine(line);
          if (parsed) {
            primaryStream.pushSample(parsed);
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
  }, [primaryStream.pushSample]);

  // Subscribe to live secondary serial-data-2 events
  useEffect(() => {
    let isMounted = true;
    let unlisten: (() => void) | undefined;

    tauriApi.serial
      .onDataSecondary((ev) => {
        secondaryLineBufferRef.current += ev.data;
        const lines = secondaryLineBufferRef.current.split(/\r?\n/);
        secondaryLineBufferRef.current = lines.pop() ?? "";
        for (const line of lines) {
          const parsed = parseTelemetryLine(line);
          if (parsed) {
            secondaryStream.pushSample(parsed);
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
  }, [secondaryStream.pushSample]);

  // Mock Hardware Telemetry Simulator
  useEffect(() => {
    if (!simulating) return;
    let t = 0;
    const timer = window.setInterval(() => {
      t += 0.15;
      primaryStream.pushSample({
        temp: Number((26.5 + Math.sin(t) * 2.4 + (Math.random() - 0.5) * 0.3).toFixed(2)),
        humidity: Number((54.0 + Math.cos(t * 0.6) * 5.0).toFixed(2)),
        rssi: Number((-64 + Math.sin(t * 1.3) * 6.0).toFixed(1)),
      });
      if (dualMode) {
        secondaryStream.pushSample({
          ch0: Number((3.3 + Math.sin(t * 0.9) * 0.25).toFixed(2)),
          ch1: Number((18.0 + Math.cos(t * 1.1) * 3.5).toFixed(2)),
        });
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [simulating, dualMode, primaryStream.pushSample, secondaryStream.pushSample]);

  const handleClear = useCallback(() => {
    primaryStream.clear();
    secondaryStream.clear();
  }, [primaryStream.clear, secondaryStream.clear]);

  const clearTerminalNonce = useAppStore((s) => s.clearTerminalNonce);
  useEffect(() => {
    if (clearTerminalNonce > 0) {
      handleClear();
    }
  }, [clearTerminalNonce, handleClear]);

  const handleExportCsv = () => {
    const stamp = Date.now();
    downloadSamplesCsv(
      primaryStream.samplesRef.current,
      primaryStream.channelsRef.current,
      `fluxon-telemetry-${stamp}.csv`
    );
    if (dualMode) {
      downloadSamplesCsv(
        secondaryStream.samplesRef.current,
        secondaryStream.channelsRef.current,
        `fluxon-telemetry-port2-${stamp}.csv`
      );
    }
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

          <input
            type="number"
            step="any"
            value={thresholdInput}
            onChange={(e) => setThresholdInput(e.target.value)}
            placeholder="Thr..."
            title="Optional warning threshold line (e.g. 30)"
            className="w-16 px-2 py-1 rounded bg-fluxon-bg border border-fluxon-border text-[11px] font-mono text-fluxon-text placeholder:text-fluxon-dim focus:outline-none focus:border-amber-400"
          />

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
            onClick={() => setDualMode((d) => !d)}
            title="Toggle Dual Telemetry Plotter (Side-by-Side COM ports)"
            className={`px-2 py-1 rounded text-[11px] font-mono inline-flex items-center gap-1 border transition-colors ${
              dualMode
                ? "bg-fluxon-elevated border-fluxon-accent/40 text-fluxon-accent"
                : "bg-fluxon-bg border-fluxon-border text-fluxon-muted hover:text-fluxon-text"
            }`}
          >
            <Columns2 className="w-3 h-3" />
            <span>Dual</span>
          </button>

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

      {/* Single vs Dual Plotter Viewports */}
      {dualMode ? (
        <div className="flex-1 min-h-0 p-3 grid grid-cols-2 gap-3 overflow-hidden bg-fluxon-surface">
          <PlotterViewport
            stream={primaryStream}
            windowSize={windowSize}
            threshold={parsedThreshold}
            cardHeader={{
              label: `${selectedPort || "Primary Port"} · ${baudRate}`,
              connected: serialConnected,
            }}
          />
          <PlotterViewport
            stream={secondaryStream}
            windowSize={windowSize}
            threshold={parsedThreshold}
            cardHeader={{
              label: `${secondaryPort || "Secondary Port"} · ${secondaryBaudRate}`,
              connected: secondaryConnected,
            }}
          />
        </div>
      ) : (
        <PlotterViewport
          stream={primaryStream}
          windowSize={windowSize}
          threshold={parsedThreshold}
        />
      )}
    </div>
  );
}
