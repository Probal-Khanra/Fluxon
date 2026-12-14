import { useEffect, useMemo, useState } from "react";
import {
  ArrowDownUp,
  HardDrive,
  Loader2,
  Pin,
  RefreshCw,
  Search,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import { useProjectStore } from "@/store/useProjectStore";
import type { MemoryAnalysis } from "@/types";

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function formatDelta(delta: number): string {
  const sign = delta > 0 ? "+" : "-";
  return `${sign}${formatBytes(Math.abs(delta))}`;
}

interface SubsystemBucket {
  id: string;
  label: string;
  color: string;
  bytes: number;
}

function classifySubsystem(symName: string): string {
  const n = symName.toLowerCase();
  if (/wifi|lwip|tcp|udp|http|ssl|tls|mbedtls|eth|netif|dhcp|dns/.test(n)) {
    return "wifi";
  }
  if (/ble|nimble|bluedroid|bt_|gatt|gap|hci/.test(n)) {
    return "ble";
  }
  if (
    /freertos|xtask|xqueue|xsemaphore|esp_|hal_|adc|spi|i2c|uart|gpio|ledc|print|stream|string|arduino|wire|sd_|fs|littlefs|spiffs|nvs/.test(
      n
    )
  ) {
    return "core";
  }
  return "user";
}

function computeSubsystemBreakdown(symbols: MemoryAnalysis["symbols"]): SubsystemBucket[] {
  const totals: Record<string, number> = {
    wifi: 0,
    ble: 0,
    core: 0,
    user: 0,
  };
  for (const sym of symbols) {
    const key = classifySubsystem(sym.name);
    totals[key] = (totals[key] ?? 0) + sym.sizeBytes;
  }
  return [
    { id: "user", label: "Sketch / App", color: "#22c55e", bytes: totals.user },
    { id: "core", label: "Core & Drivers", color: "#f59e0b", bytes: totals.core },
    { id: "wifi", label: "Wi-Fi / Net", color: "#38bdf8", bytes: totals.wifi },
    { id: "ble", label: "BLE / BT", color: "#a855f7", bytes: totals.ble },
  ].filter((b) => b.bytes > 0);
}

export function MemoryMapPanel() {
  const projectPath = useProjectStore((s) => s.projectPath);
  const projectMode = useProjectStore((s) => s.projectMode);

  const [analysis, setAnalysis] = useState<MemoryAnalysis | null>(null);
  const [baseline, setBaseline] = useState<MemoryAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<"size" | "name">("size");
  const [sortAsc, setSortAsc] = useState(false);

  const baselineKey = projectPath ? `fluxon:mem-baseline:${projectPath}` : null;

  useEffect(() => {
    if (!baselineKey) {
      setBaseline(null);
      return;
    }
    try {
      const raw = localStorage.getItem(baselineKey);
      setBaseline(raw ? (JSON.parse(raw) as MemoryAnalysis) : null);
    } catch {
      setBaseline(null);
    }
  }, [baselineKey]);

  const pinBaseline = (target: MemoryAnalysis | null) => {
    if (!target || !baselineKey) return;
    setBaseline(target);
    try {
      localStorage.setItem(baselineKey, JSON.stringify(target));
    } catch {
      // ignore storage quota
    }
  };

  const runAnalysis = async () => {
    if (!projectPath || projectMode !== "cpp") return;
    setLoading(true);
    setError(null);
    try {
      const data = await tauriApi.debug.analyzeMemory(projectPath);
      setAnalysis(data);
      if (baselineKey && !localStorage.getItem(baselineKey)) {
        pinBaseline(data);
      }
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void runAnalysis();
  }, [projectPath, projectMode]);

  const filteredSymbols = useMemo(() => {
    if (!analysis) return [];
    const q = search.trim().toLowerCase();
    const list = q
      ? analysis.symbols.filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            s.section.toLowerCase().includes(q) ||
            s.region.toLowerCase().includes(q)
        )
      : [...analysis.symbols];

    list.sort((a, b) => {
      const cmp =
        sortBy === "size"
          ? a.sizeBytes - b.sizeBytes
          : a.name.localeCompare(b.name);
      return sortAsc ? cmp : -cmp;
    });
    return list;
  }, [analysis, search, sortBy, sortAsc]);

  const subsystemBreakdown = useMemo(
    () => (analysis ? computeSubsystemBreakdown(analysis.symbols) : []),
    [analysis]
  );
  const subsystemTotalBytes = useMemo(
    () => subsystemBreakdown.reduce((sum, b) => sum + b.bytes, 0),
    [subsystemBreakdown]
  );

  const toggleSort = (col: "size" | "name") => {
    if (sortBy === col) {
      setSortAsc((a) => !a);
    } else {
      setSortBy(col);
      setSortAsc(col === "name");
    }
  };

  return (
    <div className="h-full w-full bg-fluxon-surface flex flex-col overflow-hidden">
      {/* Header */}
      <div className="h-9 px-3 border-b border-fluxon-border flex items-center justify-between gap-2 shrink-0 select-none">
        <div className="flex items-center gap-2">
          <HardDrive className="w-3.5 h-3.5 text-fluxon-accent" />
          <span className="text-xs font-semibold text-fluxon-text">
            ELF Memory Map
          </span>
          {analysis && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-fluxon-bg border border-fluxon-border text-fluxon-muted">
              {analysis.envName}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => pinBaseline(analysis)}
            disabled={!analysis}
            title="Pin current build as Size Diff baseline"
            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-fluxon-elevated hover:bg-fluxon-border disabled:opacity-50 border border-fluxon-border text-[11px] font-mono text-fluxon-muted hover:text-fluxon-text"
          >
            <Pin className="w-3 h-3" />
            <span>Pin Baseline</span>
          </button>
          <button
            type="button"
            onClick={runAnalysis}
            disabled={loading || projectMode !== "cpp"}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-fluxon-elevated hover:bg-fluxon-border disabled:opacity-50 border border-fluxon-border text-[11px] font-mono text-fluxon-text"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-3 overflow-y-auto space-y-4 flex-1">
        {projectMode !== "cpp" ? (
          <div className="p-3 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-muted">
            ELF Flash/RAM analysis is only available for compiled C++ projects.
          </div>
        ) : loading && !analysis ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs font-mono text-fluxon-muted">
            <Loader2 className="w-4 h-4 animate-spin text-fluxon-accent" />
            <span>Analyzing firmware.elf &amp; symbol sizes...</span>
          </div>
        ) : error ? (
          <div className="px-3 py-2 rounded bg-fluxon-accent/10 border border-fluxon-accent/40 text-xs font-mono text-fluxon-accent">
            {error}
          </div>
        ) : analysis ? (
          <>
            {/* Flash & RAM Bars */}
            <div className="space-y-3 p-3 rounded bg-fluxon-bg border border-fluxon-border">
              <div>
                <div className="flex items-center justify-between text-xs font-mono mb-1">
                  <span className="text-fluxon-text font-semibold">Flash</span>
                  <span className="text-fluxon-muted tabular-nums">
                    {formatBytes(analysis.flashUsed)} /{" "}
                    {formatBytes(analysis.flashMax)} (
                    {analysis.flashPercent.toFixed(1)}%)
                    {baseline && analysis.flashUsed !== baseline.flashUsed && (
                      <span
                        className={`ml-1.5 ${
                          analysis.flashUsed > baseline.flashUsed
                            ? "text-fluxon-error"
                            : "text-fluxon-success"
                        }`}
                      >
                        ({formatDelta(analysis.flashUsed - baseline.flashUsed)})
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-fluxon-surface border border-fluxon-border overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      analysis.flashPercent >= 85
                        ? "bg-fluxon-accent"
                        : "bg-fluxon-success"
                    }`}
                    style={{
                      width: `${Math.min(100, Math.max(1, analysis.flashPercent))}%`,
                    }}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs font-mono mb-1">
                  <span className="text-fluxon-text font-semibold">RAM</span>
                  <span className="text-fluxon-muted tabular-nums">
                    {formatBytes(analysis.ramUsed)} /{" "}
                    {formatBytes(analysis.ramMax)} (
                    {analysis.ramPercent.toFixed(1)}%)
                    {baseline && analysis.ramUsed !== baseline.ramUsed && (
                      <span
                        className={`ml-1.5 ${
                          analysis.ramUsed > baseline.ramUsed
                            ? "text-fluxon-error"
                            : "text-fluxon-success"
                        }`}
                      >
                        ({formatDelta(analysis.ramUsed - baseline.ramUsed)})
                      </span>
                    )}
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-fluxon-surface border border-fluxon-border overflow-hidden">
                  <div
                    className={`h-full transition-all ${
                      analysis.ramPercent >= 85
                        ? "bg-fluxon-accent"
                        : "bg-sky-500"
                    }`}
                    style={{
                      width: `${Math.min(100, Math.max(1, analysis.ramPercent))}%`,
                    }}
                  />
                </div>
              </div>

              {subsystemBreakdown.length > 0 && subsystemTotalBytes > 0 && (
                <div className="pt-2 border-t border-fluxon-border space-y-1.5">
                  <div className="flex items-center justify-between text-[10px] font-mono text-fluxon-muted">
                    <span>Top Symbols Breakdown</span>
                    <span>{formatBytes(subsystemTotalBytes)}</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-fluxon-surface border border-fluxon-border overflow-hidden flex">
                    {subsystemBreakdown.map((b) => (
                      <div
                        key={b.id}
                        title={`${b.label}: ${formatBytes(b.bytes)} (${((b.bytes / subsystemTotalBytes) * 100).toFixed(1)}%)`}
                        style={{
                          width: `${Math.max(2, (b.bytes / subsystemTotalBytes) * 100)}%`,
                          backgroundColor: b.color,
                        }}
                        className="h-full border-r border-fluxon-bg/60 last:border-r-0"
                      />
                    ))}
                  </div>
                  <div className="flex items-center gap-2.5 flex-wrap">
                    {subsystemBreakdown.map((b) => (
                      <span
                        key={b.id}
                        className="inline-flex items-center gap-1 text-[10px] font-mono text-fluxon-muted"
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: b.color }}
                        />
                        <span className="text-fluxon-text">{b.label}</span>
                        <span>
                          {((b.bytes / subsystemTotalBytes) * 100).toFixed(0)}%
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Symbol Filter */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-fluxon-dim absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter top 25 symbols by name or section..."
                className="w-full pl-8 pr-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text placeholder:text-fluxon-dim focus:outline-none focus:border-fluxon-accent"
              />
            </div>

            {/* Sortable Symbols Table */}
            <div className="border border-fluxon-border rounded bg-fluxon-bg overflow-hidden">
              <div className="grid grid-cols-12 px-3 py-2 border-b border-fluxon-border bg-fluxon-elevated/60 text-[10px] font-mono uppercase text-fluxon-muted">
                <button
                  type="button"
                  onClick={() => toggleSort("name")}
                  className="col-span-7 text-left flex items-center gap-1 hover:text-fluxon-text"
                >
                  <span>Symbol</span>
                  <ArrowDownUp className="w-3 h-3" />
                </button>
                <div className="col-span-2 text-center">Region</div>
                <button
                  type="button"
                  onClick={() => toggleSort("size")}
                  className="col-span-3 text-right flex items-center justify-end gap-1 hover:text-fluxon-text"
                >
                  <span>Size</span>
                  <ArrowDownUp className="w-3 h-3" />
                </button>
              </div>

              <div className="divide-y divide-fluxon-border max-h-72 overflow-y-auto">
                {filteredSymbols.length === 0 ? (
                  <div className="p-4 text-center text-xs font-mono text-fluxon-dim">
                    No symbols found
                  </div>
                ) : (
                  filteredSymbols.map((sym, idx) => (
                    <div
                      key={`${sym.name}-${idx}`}
                      className="grid grid-cols-12 px-3 py-1.5 text-[11px] font-mono items-center hover:bg-fluxon-elevated/40"
                    >
                      <div
                        className="col-span-7 text-fluxon-text truncate pr-2"
                        title={sym.name}
                      >
                        {sym.name}
                      </div>
                      <div className="col-span-2 text-center">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] ${
                            sym.region === "RAM"
                              ? "bg-sky-500/15 text-sky-400"
                              : "bg-fluxon-surface text-fluxon-muted"
                          }`}
                        >
                          {sym.section}
                        </span>
                      </div>
                      <div className="col-span-3 text-right text-fluxon-muted tabular-nums">
                        {formatBytes(sym.sizeBytes)}
                        {(() => {
                          const prev = baseline?.symbols.find(
                            (b) => b.name === sym.name && b.section === sym.section
                          );
                          if (!prev || prev.sizeBytes === sym.sizeBytes) return null;
                          const delta = sym.sizeBytes - prev.sizeBytes;
                          return (
                            <span
                              className={`ml-1 text-[10px] ${
                                delta > 0 ? "text-fluxon-error" : "text-fluxon-success"
                              }`}
                            >
                              {formatDelta(delta)}
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </>
        ) : null}
      </div>
    </div>
  );
}
