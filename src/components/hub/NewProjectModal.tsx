import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Code2,
  Cpu,
  FolderOpen,
  Loader2,
  Search,
  Terminal,
  X,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import type { ProjectKind, ProjectSummary } from "@/types";

interface BoardOption {
  id: string;
  label: string;
  mcu: string;
  frameworks: string[];
  defaultFramework: string;
  supportsCpp: boolean;
  supportsMicropython: boolean;
}

const BOARD_OPTIONS: BoardOption[] = [
  {
    id: "esp32dev",
    label: "ESP32 DevKit V1",
    mcu: "ESP32 · Xtensa LX6",
    frameworks: ["arduino", "espidf"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: true,
  },
  {
    id: "esp32-s3-devkitc-1",
    label: "ESP32-S3 DevKitC-1",
    mcu: "ESP32-S3 · Dual Core",
    frameworks: ["arduino", "espidf"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: true,
  },
  {
    id: "esp32-c3-devkitm-1",
    label: "ESP32-C3 SuperMini / DevKitM",
    mcu: "ESP32-C3 · RISC-V",
    frameworks: ["arduino", "espidf"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: true,
  },
  {
    id: "esp32-c6-devkitc-1",
    label: "ESP32-C6 DevKit",
    mcu: "ESP32-C6 · RISC-V Wi-Fi 6",
    frameworks: ["arduino", "espidf"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: true,
  },
  {
    id: "seeed_xiao_esp32s3",
    label: "Seeed Studio XIAO ESP32S3",
    mcu: "ESP32-S3 · Compact",
    frameworks: ["arduino", "espidf"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: true,
  },
  {
    id: "seeed_xiao_esp32c3",
    label: "Seeed Studio XIAO ESP32C3",
    mcu: "ESP32-C3 · Compact",
    frameworks: ["arduino", "espidf"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: true,
  },
  {
    id: "arduino_nano_esp32",
    label: "Arduino Nano ESP32",
    mcu: "ESP32-S3 · Nano Form",
    frameworks: ["arduino", "espidf"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: true,
  },
  {
    id: "pico",
    label: "Raspberry Pi Pico",
    mcu: "RP2040 · Cortex-M0+",
    frameworks: ["arduino"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: true,
  },
  {
    id: "rpipicow",
    label: "Raspberry Pi Pico W",
    mcu: "RP2040 · Wi-Fi",
    frameworks: ["arduino"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: true,
  },
  {
    id: "rpipico2w",
    label: "Raspberry Pi Pico 2 W",
    mcu: "RP2350 · Cortex-M33 Wi-Fi",
    frameworks: ["arduino"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: true,
  },
  {
    id: "uno",
    label: "Arduino Uno R3",
    mcu: "ATmega328P · AVR",
    frameworks: ["arduino"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: false,
  },
  {
    id: "uno_r4_wifi",
    label: "Arduino Uno R4 WiFi",
    mcu: "RA4M1 + ESP32-S3",
    frameworks: ["arduino"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: false,
  },
  {
    id: "megaatmega2560",
    label: "Arduino Mega 2560",
    mcu: "ATmega2560 · AVR",
    frameworks: ["arduino"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: false,
  },
  {
    id: "nanoatmega328",
    label: "Arduino Nano",
    mcu: "ATmega328P · AVR",
    frameworks: ["arduino"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: false,
  },
  {
    id: "giga_r1_m7",
    label: "Arduino Giga R1 WiFi",
    mcu: "STM32H747 · Dual Core",
    frameworks: ["arduino"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: false,
  },
  {
    id: "blackpill_f411ce",
    label: "WeAct STM32F411 Black Pill",
    mcu: "STM32F411CE · Cortex-M4",
    frameworks: ["arduino", "stm32cube"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: true,
  },
  {
    id: "bluepill_f103c8",
    label: "STM32F103 Blue Pill",
    mcu: "STM32F103C8 · Cortex-M3",
    frameworks: ["arduino", "stm32cube"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: false,
  },
  {
    id: "nucleo_f401re",
    label: "STM32 Nucleo-64 (F401RE)",
    mcu: "STM32F401 · Cortex-M4",
    frameworks: ["stm32cube", "arduino"],
    defaultFramework: "stm32cube",
    supportsCpp: true,
    supportsMicropython: false,
  },
  {
    id: "teensy41",
    label: "PJRC Teensy 4.1",
    mcu: "i.MX RT1062 · Cortex-M7",
    frameworks: ["arduino"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: false,
  },
  {
    id: "adafruit_feather_m4",
    label: "Adafruit Feather M4 Express",
    mcu: "SAMD51 · Cortex-M4",
    frameworks: ["arduino"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: false,
  },
  {
    id: "bbcmicrobit_v2",
    label: "BBC micro:bit V2",
    mcu: "nRF52833 · Cortex-M4",
    frameworks: ["arduino"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: true,
  },
  {
    id: "esp12e",
    label: "ESP8266 NodeMCU v2",
    mcu: "ESP8266 · L106",
    frameworks: ["arduino"],
    defaultFramework: "arduino",
    supportsCpp: true,
    supportsMicropython: true,
  },
];

interface NewProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreated: (project: ProjectSummary) => void;
}

export function NewProjectModal({
  isOpen,
  onClose,
  onCreated,
}: NewProjectModalProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [kind, setKind] = useState<ProjectKind>("cpp");
  const [board, setBoard] = useState<string>("esp32dev");
  const [boardSearch, setBoardSearch] = useState<string>("");
  const [customBoard, setCustomBoard] = useState<string>("");
  const [framework, setFramework] = useState<string>("arduino");
  const [mpyTemplate, setMpyTemplate] = useState<"blink" | "wifi-telemetry">("blink");
  const [name, setName] = useState<string>("blink-firmware");
  const [parentDir, setParentDir] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredBoards = useMemo(() => {
    const q = boardSearch.trim().toLowerCase();
    return BOARD_OPTIONS.filter((b) => {
      const modeOk = kind === "cpp" ? b.supportsCpp : b.supportsMicropython;
      if (!modeOk) return false;
      if (!q) return true;
      return (
        b.label.toLowerCase().includes(q) ||
        b.id.toLowerCase().includes(q) ||
        b.mcu.toLowerCase().includes(q)
      );
    });
  }, [kind, boardSearch]);

  const activeBoardObj = BOARD_OPTIONS.find((b) => b.id === board);
  const availableFrameworks =
    customBoard.trim() || !activeBoardObj
      ? ["arduino", "espidf", "stm32cube"]
      : activeBoardObj.frameworks;

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSelectMode = (selectedKind: ProjectKind) => {
    setKind(selectedKind);
    const validBoards = BOARD_OPTIONS.filter((b) =>
      selectedKind === "cpp" ? b.supportsCpp : b.supportsMicropython
    );
    if (!validBoards.some((b) => b.id === board) && validBoards.length > 0) {
      setBoard(validBoards[0].id);
      setFramework(validBoards[0].defaultFramework ?? "arduino");
    }
    setError(null);
  };

  const handleSelectBoard = (option: BoardOption) => {
    setBoard(option.id);
    setCustomBoard("");
    if (option.defaultFramework) {
      setFramework(option.defaultFramework);
    }
  };

  const handlePickFolder = async () => {
    const picked = await tauriApi.dialogs.pickFolder("Select Parent Directory");
    if (picked) {
      setParentDir(picked);
      setError(null);
    }
  };

  const handleCreate = async () => {
    const resolvedBoard = customBoard.trim() || board;
    if (!name.trim()) {
      setError("Please enter a project name.");
      return;
    }
    if (!parentDir.trim()) {
      setError("Please select a parent folder.");
      return;
    }
    if (!resolvedBoard) {
      setError("Please select or enter a board ID.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const project = await tauriApi.project.create({
        name: name.trim(),
        parentDir: parentDir.trim(),
        kind,
        board: resolvedBoard,
        framework:
          kind === "cpp"
            ? framework
            : mpyTemplate === "wifi-telemetry"
            ? "micropython-wifi"
            : "micropython",
      });
      onCreated(project);
      onClose();
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-xl bg-fluxon-surface border border-fluxon-border rounded-lg shadow-2xl overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-5 py-4 border-b border-fluxon-border flex items-center justify-between">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-mono uppercase tracking-wider text-fluxon-accent">
                Step {step} of 2
              </span>
              <span className="text-fluxon-dim">·</span>
              <span className="text-xs font-mono text-fluxon-muted">
                {step === 1 ? "Select Runtime Mode" : "Select Target Board"}
              </span>
            </div>
            <h2 className="text-base font-semibold text-fluxon-text mt-0.5">
              New Embedded Project
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          {step === 1 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => handleSelectMode("cpp")}
                className={`text-left p-4 rounded-md border transition-all ${
                  kind === "cpp"
                    ? "border-fluxon-accent bg-fluxon-accent/10"
                    : "border-fluxon-border bg-fluxon-bg hover:border-fluxon-dim"
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="p-2 rounded bg-fluxon-elevated border border-fluxon-border">
                    <Code2 className="w-5 h-5 text-fluxon-accent" />
                  </div>
                  {kind === "cpp" && (
                    <Check className="w-4 h-4 text-fluxon-accent" />
                  )}
                </div>
                <div className="font-semibold text-sm text-fluxon-text">
                  C++ (PlatformIO)
                </div>
                <p className="text-xs text-fluxon-muted mt-1 leading-relaxed">
                  Compiled firmware via PlatformIO Core. Supports Arduino,
                  ESP-IDF, and STM32 HAL.
                </p>
              </button>

              <button
                type="button"
                onClick={() => handleSelectMode("micropython")}
                className={`text-left p-4 rounded-md border transition-all ${
                  kind === "micropython"
                    ? "border-fluxon-accent bg-fluxon-accent/10"
                    : "border-fluxon-border bg-fluxon-bg hover:border-fluxon-dim"
                }`}
              >
                <div className="flex items-center justify-between mb-3">
                  <div className="p-2 rounded bg-fluxon-elevated border border-fluxon-border">
                    <Terminal className="w-5 h-5 text-fluxon-accent" />
                  </div>
                  {kind === "micropython" && (
                    <Check className="w-4 h-4 text-fluxon-accent" />
                  )}
                </div>
                <div className="font-semibold text-sm text-fluxon-text">
                  MicroPython
                </div>
                <p className="text-xs text-fluxon-muted mt-1 leading-relaxed">
                  Instant Python scripting with{" "}
                  <span className="font-mono text-fluxon-text">boot.py</span>{" "}
                  and{" "}
                  <span className="font-mono text-fluxon-text">main.py</span>{" "}
                  synced via mpremote.
                </p>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Board Grid */}
              <div>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <label className="block text-xs font-mono uppercase tracking-wider text-fluxon-muted">
                    Target Board ({filteredBoards.length})
                  </label>
                  <div className="relative w-48">
                    <Search className="w-3 h-3 text-fluxon-dim absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={boardSearch}
                      onChange={(e) => setBoardSearch(e.target.value)}
                      placeholder="Filter boards..."
                      className="w-full pl-7 pr-2 py-1 rounded bg-fluxon-bg border border-fluxon-border text-[11px] font-mono text-fluxon-text placeholder:text-fluxon-dim focus:outline-none focus:border-fluxon-accent"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 max-h-44 overflow-y-auto pr-1">
                  {filteredBoards.map((option) => {
                    const selected =
                      !customBoard.trim() && board === option.id;
                    return (
                      <button
                        key={option.id}
                        type="button"
                        onClick={() => handleSelectBoard(option)}
                        className={`text-left p-2.5 rounded border transition-all ${
                          selected
                            ? "border-fluxon-accent bg-fluxon-accent/10"
                            : "border-fluxon-border bg-fluxon-bg hover:border-fluxon-dim"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-medium text-fluxon-text truncate">
                            {option.label}
                          </span>
                          <Cpu className="w-3.5 h-3.5 text-fluxon-muted shrink-0" />
                        </div>
                        <div className="text-[11px] font-mono text-fluxon-muted mt-0.5 truncate">
                          {option.mcu}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Custom board ID + framework */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-mono text-fluxon-muted mb-1">
                    Custom Board ID (optional)
                  </label>
                  <input
                    type="text"
                    value={customBoard}
                    onChange={(e) => setCustomBoard(e.target.value)}
                    placeholder={board}
                    className="w-full px-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text placeholder:text-fluxon-dim focus:outline-none focus:border-fluxon-accent"
                  />
                </div>
                {kind === "cpp" ? (
                  <div>
                    <label className="block text-xs font-mono text-fluxon-muted mb-1">
                      Framework
                    </label>
                    <select
                      value={framework}
                      onChange={(e) => setFramework(e.target.value)}
                      className="w-full px-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                    >
                      {availableFrameworks.map((fw) => (
                        <option key={fw} value={fw}>
                          {fw === "stm32cube"
                            ? "stm32cube (HAL)"
                            : fw === "espidf"
                            ? "espidf (ESP-IDF)"
                            : "arduino"}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="block text-xs font-mono text-fluxon-muted mb-1">
                      Starter Template
                    </label>
                    <select
                      value={mpyTemplate}
                      onChange={(e) =>
                        setMpyTemplate(
                          e.target.value === "wifi-telemetry"
                            ? "wifi-telemetry"
                            : "blink"
                        )
                      }
                      className="w-full px-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                    >
                      <option value="blink">Blink Starter</option>
                      <option value="wifi-telemetry">Wi-Fi + Telemetry Starter</option>
                    </select>
                  </div>
                )}
              </div>

              {/* Name & Parent Directory */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-mono text-fluxon-muted mb-1">
                    Project Name
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      onFocus={(e) => e.target.select()}
                      onMouseDown={(e) => e.stopPropagation()}
                      placeholder="my-firmware"
                      className="w-full pl-3 pr-7 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text placeholder:text-fluxon-dim focus:outline-none focus:border-fluxon-accent"
                    />
                    {name && (
                      <button
                        type="button"
                        onClick={() => setName("")}
                        onMouseDown={(e) => e.stopPropagation()}
                        title="Clear project name"
                        className="absolute right-2 text-fluxon-dim hover:text-fluxon-text transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-mono text-fluxon-muted mb-1">
                    Location
                  </label>
                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={parentDir}
                      onChange={(e) => setParentDir(e.target.value)}
                      onFocus={(e) => e.target.select()}
                      onMouseDown={(e) => e.stopPropagation()}
                      placeholder="Choose folder..."
                      className="flex-1 min-w-0 px-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text placeholder:text-fluxon-dim focus:outline-none focus:border-fluxon-accent"
                    />
                    <button
                      type="button"
                      onClick={handlePickFolder}
                      className="px-2.5 py-1.5 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-fluxon-text transition-colors"
                      title="Browse folder"
                    >
                      <FolderOpen className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {error && (
            <div className="px-3 py-2 rounded bg-fluxon-accent/10 border border-fluxon-accent/40 text-xs text-fluxon-accent font-mono">
              {error}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-fluxon-border bg-fluxon-bg/50 flex items-center justify-between">
          {step === 2 ? (
            <button
              type="button"
              onClick={() => {
                setStep(1);
                setError(null);
              }}
              disabled={submitting}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium text-fluxon-muted hover:text-fluxon-text hover:bg-fluxon-elevated transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          ) : (
            <div />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-3 py-1.5 rounded text-xs font-medium text-fluxon-muted hover:text-fluxon-text hover:bg-fluxon-elevated transition-colors"
            >
              Cancel
            </button>
            {step === 1 ? (
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-fluxon-accent hover:bg-fluxon-accentHover text-white text-xs font-medium transition-colors"
              >
                <span>Next: Board</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCreate}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-fluxon-accent hover:bg-fluxon-accentHover disabled:opacity-60 text-white text-xs font-medium transition-colors"
              >
                {submitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{submitting ? "Creating..." : "Create Project"}</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
