import { useEffect, useState } from "react";
import {
  Check,
  Loader2,
  Plus,
  Save,
  Sliders,
  Trash2,
  X,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import { useProjectStore } from "@/store/useProjectStore";
import type { PioConfig } from "@/types";

const PLATFORM_PRESETS = [
  { label: "Espressif 32 (Official)", value: "espressif32" },
  {
    label: "pioarduino ESP32 (Community)",
    value:
      "https://github.com/pioarduino/platform-espressif32/releases/download/stable/platform-espressif32.zip",
  },
  { label: "STMicroelectronics STM32", value: "ststm32" },
  { label: "Atmel AVR", value: "atmelavr" },
  { label: "Raspberry Pi RP2040", value: "raspberrypi" },
];

export function PioConfigPanel() {
  const projectPath = useProjectStore((s) => s.projectPath);
  const projectMode = useProjectStore((s) => s.projectMode);

  const [config, setConfig] = useState<PioConfig | null>(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cleaning, setCleaning] = useState(false);
  const [newFlag, setNewFlag] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!projectPath || projectMode !== "cpp") return;
    setLoading(true);
    setError(null);
    setStatusMsg(null);
    tauriApi.config
      .readPio(projectPath)
      .then(setConfig)
      .catch((err) => setError(formatTauriError(err)))
      .finally(() => setLoading(false));
  }, [projectPath, projectMode]);

  const handleSave = async () => {
    if (!projectPath || !config) return;
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      await tauriApi.config.writePio(projectPath, config);
      setStatusMsg("Saved platformio.ini");
      window.setTimeout(() => setStatusMsg(null), 2500);
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setSaving(false);
    }
  };

  const handleCleanCache = async () => {
    if (!projectPath) return;
    setCleaning(true);
    setError(null);
    setStatusMsg(null);
    try {
      const reclaimedMb = await tauriApi.config.cleanBuildCache(projectPath);
      setStatusMsg(`Cleaned .pio/build (${reclaimedMb.toFixed(2)} MB reclaimed)`);
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setCleaning(false);
    }
  };

  const handleAddFlag = (e: React.FormEvent) => {
    e.preventDefault();
    const flag = newFlag.trim();
    if (!flag || !config) return;
    if (!config.buildFlags.includes(flag)) {
      setConfig({ ...config, buildFlags: [...config.buildFlags, flag] });
    }
    setNewFlag("");
  };

  const handleRemoveFlag = (flag: string) => {
    if (!config) return;
    setConfig({
      ...config,
      buildFlags: config.buildFlags.filter((f) => f !== flag),
    });
  };

  return (
    <div className="h-full w-full bg-fluxon-surface flex flex-col overflow-hidden">
      {/* Header */}
      <div className="h-9 px-4 border-b border-fluxon-border flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Sliders className="w-3.5 h-3.5 text-fluxon-accent" />
          <span className="text-xs font-semibold text-fluxon-text">
            PlatformIO Config
          </span>
          {config && (
            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-fluxon-bg border border-fluxon-border text-fluxon-muted">
              [env:{config.envName}]
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleCleanCache}
            disabled={cleaning || !projectPath || projectMode !== "cpp"}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-fluxon-elevated hover:bg-fluxon-border disabled:opacity-50 border border-fluxon-border text-[11px] font-medium text-fluxon-text transition-colors"
          >
            {cleaning ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Trash2 className="w-3 h-3 text-fluxon-accent" />
            )}
            <span>Clean Cache</span>
          </button>
          {projectMode === "cpp" && config && (
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1 px-3 py-1 rounded bg-fluxon-accent hover:bg-fluxon-accentHover disabled:opacity-60 text-white text-[11px] font-medium transition-colors"
            >
              {saving ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Save className="w-3 h-3" />
              )}
              <span>Save</span>
            </button>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="p-4 overflow-y-auto space-y-4 flex-1">
        {projectMode !== "cpp" ? (
          <div className="p-4 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-muted">
            Visual <span className="text-fluxon-text">platformio.ini</span>{" "}
            configuration is only applicable to C++ (PlatformIO) projects.
          </div>
        ) : loading ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs font-mono text-fluxon-muted">
            <Loader2 className="w-4 h-4 animate-spin text-fluxon-accent" />
            <span>Reading platformio.ini...</span>
          </div>
        ) : config ? (
          <>
            <div>
              <label className="block text-xs font-mono text-fluxon-muted mb-1.5">
                Platform Source
              </label>
              <div className="grid grid-cols-1 gap-2">
                <select
                  value={
                    PLATFORM_PRESETS.some((p) => p.value === config.platform)
                      ? config.platform
                      : "__custom__"
                  }
                  onChange={(e) => {
                    if (e.target.value !== "__custom__") {
                      setConfig({ ...config, platform: e.target.value });
                    }
                  }}
                  className="px-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                >
                  {PLATFORM_PRESETS.map((p) => (
                    <option key={p.value} value={p.value}>
                      {p.label}
                    </option>
                  ))}
                  <option value="__custom__">Custom Platform / URL</option>
                </select>
                <input
                  type="text"
                  value={config.platform}
                  onChange={(e) =>
                    setConfig({ ...config, platform: e.target.value })
                  }
                  placeholder="espressif32 or https://..."
                  className="px-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-mono text-fluxon-muted mb-1">
                  Board
                </label>
                <input
                  type="text"
                  value={config.board}
                  onChange={(e) =>
                    setConfig({ ...config, board: e.target.value })
                  }
                  className="w-full px-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-mono text-fluxon-muted mb-1">
                  Framework
                </label>
                <select
                  value={config.framework}
                  onChange={(e) =>
                    setConfig({ ...config, framework: e.target.value })
                  }
                  className="w-full px-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                >
                  <option value="arduino">arduino</option>
                  <option value="espidf">espidf</option>
                  <option value="stm32cube">stm32cube</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-mono text-fluxon-muted mb-1">
                  Upload Speed
                </label>
                <input
                  type="text"
                  value={config.uploadSpeed ?? ""}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      uploadSpeed: e.target.value || null,
                    })
                  }
                  placeholder="921600"
                  className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-mono text-fluxon-muted mb-1">
                  Monitor Speed
                </label>
                <input
                  type="text"
                  value={config.monitorSpeed ?? ""}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      monitorSpeed: e.target.value || null,
                    })
                  }
                  placeholder="115200"
                  className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-mono text-fluxon-muted mb-1">
                  CPU Freq
                </label>
                <input
                  type="text"
                  value={config.cpuFreq ?? ""}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      cpuFreq: e.target.value || null,
                    })
                  }
                  placeholder="240000000L"
                  className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
              </div>
              <div>
                <label className="block text-xs font-mono text-fluxon-muted mb-1">
                  LDF Mode
                </label>
                <select
                  value={config.libLdfMode ?? "chain+"}
                  onChange={(e) =>
                    setConfig({
                      ...config,
                      libLdfMode: e.target.value,
                    })
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                >
                  <option value="chain+">chain+ (default)</option>
                  <option value="deep+">deep+</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-mono text-fluxon-muted mb-1.5">
                Build Flags
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {config.buildFlags.length === 0 ? (
                  <span className="text-xs font-mono text-fluxon-dim">
                    No custom build flags
                  </span>
                ) : (
                  config.buildFlags.map((flag) => (
                    <span
                      key={flag}
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text"
                    >
                      <span>{flag}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveFlag(flag)}
                        className="text-fluxon-dim hover:text-fluxon-accent"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))
                )}
              </div>
              <form onSubmit={handleAddFlag} className="flex gap-2">
                <input
                  type="text"
                  value={newFlag}
                  onChange={(e) => setNewFlag(e.target.value)}
                  placeholder="-DDEBUG=1"
                  className="flex-1 px-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text placeholder:text-fluxon-dim focus:outline-none focus:border-fluxon-accent"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-xs font-medium text-fluxon-text"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </form>
            </div>
          </>
        ) : null}

        {error && (
          <div className="px-3 py-2 rounded bg-fluxon-accent/10 border border-fluxon-accent/40 text-xs font-mono text-fluxon-accent">
            {error}
          </div>
        )}
        {statusMsg && (
          <div className="px-3 py-2 rounded bg-fluxon-success/10 border border-fluxon-success/40 text-xs font-mono text-fluxon-success flex items-center gap-2">
            <Check className="w-3.5 h-3.5" />
            <span>{statusMsg}</span>
          </div>
        )}
      </div>
    </div>
  );
}
