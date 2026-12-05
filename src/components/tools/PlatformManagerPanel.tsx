import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, Cpu, Download, Loader2, RefreshCw } from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import type { PioPlatformInfo } from "@/types";

interface CuratedPlatform {
  id: string;
  title: string;
  description: string;
}

const CURATED_PLATFORMS: CuratedPlatform[] = [
  {
    id: "espressif32",
    title: "Espressif 32",
    description: "ESP32, ESP32-S3, ESP32-C3, ESP32-C6 (Arduino & ESP-IDF)",
  },
  {
    id: "espressif8266",
    title: "Espressif 8266",
    description: "NodeMCU, Wemos D1 Mini, ESP-12E/F",
  },
  {
    id: "ststm32",
    title: "ST STM32",
    description: "STM32F1/F4 Blue Pill, Black Pill, Nucleo, Giga R1",
  },
  {
    id: "raspberrypi",
    title: "Raspberry Pi RP2040 / RP2350",
    description: "Raspberry Pi Pico, Pico W, Pico 2, Pico 2 W",
  },
  {
    id: "atmelavr",
    title: "Atmel AVR",
    description: "Arduino Uno R3, Nano, Mega 2560, Pro Mini",
  },
  {
    id: "teensy",
    title: "Teensy",
    description: "PJRC Teensy 4.0, 4.1, 3.x",
  },
  {
    id: "nordicnrf52",
    title: "Nordic nRF52",
    description: "BBC micro:bit V2, Feather nRF52840, XIAO nRF52840",
  },
  {
    id: "atmelsam",
    title: "Atmel SAM",
    description: "Adafruit Feather M4, Arduino Zero, Due",
  },
  {
    id: "renesas-ra",
    title: "Renesas RA",
    description: "Arduino Uno R4 Minima & Uno R4 WiFi",
  },
];

export function PlatformManagerPanel() {
  const [installed, setInstalled] = useState<PioPlatformInfo[]>([]);
  const [loading, setLoading] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [customPlatform, setCustomPlatform] = useState("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadPlatforms = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await tauriApi.platforms.list();
      setInstalled(list);
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPlatforms();
  }, [loadPlatforms]);

  const handleInstall = async (platformId: string) => {
    const clean = platformId.trim();
    if (!clean) return;
    setBusyId(clean);
    setError(null);
    setStatusMessage(null);
    try {
      await tauriApi.platforms.install(clean);
      setStatusMessage(`Installed platform '${clean}'.`);
      await loadPlatforms();
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateAll = async () => {
    setBusyId("__update_all__");
    setError(null);
    setStatusMessage(null);
    try {
      const ok = await tauriApi.platforms.updateAll();
      setStatusMessage(
        ok
          ? "All installed PlatformIO platforms are up to date."
          : "Platform update finished with warnings."
      );
      await loadPlatforms();
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setBusyId(null);
    }
  };

  const installedMap = new Map(installed.map((p) => [p.name, p]));

  return (
    <div className="h-full w-full bg-fluxon-surface flex flex-col overflow-hidden text-xs">
      <div className="px-3 py-2.5 border-b border-fluxon-border flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Cpu className="w-3.5 h-3.5 text-fluxon-accent" />
          <span className="font-semibold text-fluxon-text">
            Platform / Core Manager
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={handleUpdateAll}
            disabled={busyId !== null}
            className="h-7 px-2 rounded bg-fluxon-elevated hover:bg-fluxon-border disabled:opacity-50 text-fluxon-text flex items-center gap-1"
            title="Update all installed platforms"
          >
            {busyId === "__update_all__" ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <RefreshCw className="w-3 h-3" />
            )}
            Update All
          </button>
          <button
            type="button"
            onClick={loadPlatforms}
            disabled={loading}
            className="h-7 px-2 rounded bg-fluxon-elevated hover:bg-fluxon-border disabled:opacity-50 text-fluxon-muted hover:text-fluxon-text"
            title="Refresh installed platforms"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      <div className="p-3 border-b border-fluxon-border flex gap-1.5 bg-fluxon-bg/40">
        <input
          type="text"
          value={customPlatform}
          onChange={(e) => setCustomPlatform(e.target.value)}
          placeholder="Install custom platform (e.g. espressif32@6.5.0)..."
          className="flex-1 h-7 px-2.5 rounded bg-fluxon-bg border border-fluxon-border text-xs text-fluxon-text focus:outline-none focus:border-fluxon-accent"
        />
        <button
          type="button"
          onClick={() => handleInstall(customPlatform)}
          disabled={!customPlatform.trim() || busyId !== null}
          className="h-7 px-2.5 rounded bg-fluxon-accent hover:bg-fluxon-accent-hover disabled:opacity-50 text-fluxon-bg font-semibold flex items-center gap-1"
        >
          {busyId === customPlatform.trim() ? (
            <Loader2 className="w-3 h-3 animate-spin" />
          ) : (
            <Download className="w-3 h-3" />
          )}
          Install
        </button>
      </div>

      {statusMessage && (
        <div className="mx-3 mt-2.5 px-2.5 py-1.5 rounded bg-fluxon-success/15 border border-fluxon-success/40 text-[11px] text-fluxon-success">
          {statusMessage}
        </div>
      )}
      {error && (
        <div className="mx-3 mt-2.5 px-2.5 py-1.5 rounded bg-fluxon-error/15 border border-fluxon-error/40 text-[11px] text-fluxon-error">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-3 space-y-2">
        <div className="text-[10px] font-semibold uppercase tracking-wider text-fluxon-dim">
          Popular MCU Cores ({installed.length} installed)
        </div>
        {CURATED_PLATFORMS.map((plat) => {
          const info = installedMap.get(plat.id);
          const isBusy = busyId === plat.id;
          return (
            <div
              key={plat.id}
              className="p-2.5 rounded border border-fluxon-border bg-fluxon-bg/50 flex items-start justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-fluxon-text truncate">
                    {plat.title}
                  </span>
                  <span className="text-[10px] font-mono text-fluxon-dim">
                    {plat.id}
                  </span>
                </div>
                <p className="text-[11px] text-fluxon-muted mt-0.5">
                  {plat.description}
                </p>
                {info && (
                  <div className="mt-1 inline-flex items-center gap-1 text-[10px] font-mono text-fluxon-success">
                    <CheckCircle2 className="w-3 h-3" />
                    v{info.version || "installed"}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleInstall(plat.id)}
                disabled={busyId !== null}
                className={`shrink-0 h-7 px-2.5 rounded text-[11px] font-medium flex items-center gap-1 ${
                  info
                    ? "bg-fluxon-elevated hover:bg-fluxon-border text-fluxon-muted hover:text-fluxon-text"
                    : "bg-fluxon-accent hover:bg-fluxon-accent-hover text-fluxon-bg font-semibold"
                } disabled:opacity-50`}
              >
                {isBusy ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Download className="w-3 h-3" />
                )}
                {info ? "Reinstall" : "Install"}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
