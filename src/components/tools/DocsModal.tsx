import { useMemo, useState } from "react";
import {
  BookOpen,
  Cpu,
  Flame,
  GitBranch,
  Keyboard,
  Search,
  Terminal,
  Wand2,
  X,
} from "lucide-react";

interface DocsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type ZoneId = "all" | "hub" | "editor" | "build" | "serial" | "hardware" | "git" | "shortcuts";

interface DocSection {
  id: Exclude<ZoneId, "all">;
  title: string;
  icon: React.ComponentType<{ className?: string }>;
  summary: string;
  entries: Array<{
    name: string;
    where: string;
    detail: string;
  }>;
}

const DOC_SECTIONS: DocSection[] = [
  {
    id: "hub",
    title: "Hub & Examples",
    icon: BookOpen,
    summary: "Project scaffolding, 22 boards, .ino import, and 10 curated examples.",
    entries: [
      {
        name: "New Project Wizard (22 Boards)",
        where: "Start Screen > New Project",
        detail:
          "Supports ESP32/S3/C3/C6, XIAO, Nano ESP32, Pico/W/2W, Uno R3/R4 WiFi, Mega 2560, Giga R1, STM32 Blue/Black Pill, Teensy 4.1, Feather M4, and micro:bit V2 with per-board framework filtering (Arduino, ESP-IDF, STM32Cube, MicroPython).",
      },
      {
        name: "Built-in Examples Browser",
        where: "WORKBENCH > FILE > Examples (Ctrl+K)",
        detail:
          "10 ready-to-flash C++ and MicroPython sketches (Blink, I2C Scanner, PWM Fade, ESP32 Wi-Fi WebServer, ESP-NOW, Deep Sleep, BLE Beacon, MicroPython Blink/I2C/Wi-Fi).",
      },
      {
        name: "Arduino .ino Importer",
        where: "Start Screen > Import .ino",
        detail:
          "Converts a standalone Arduino sketch into a full PlatformIO project with platformio.ini and src/main.cpp.",
      },
    ],
  },
  {
    id: "editor",
    title: "Editor & Generators",
    icon: Wand2,
    summary: "Monaco editor, clangd LSP, MicroPython stubs, snippets, and sensor wizard.",
    entries: [
      {
        name: "Sensor & Peripheral Code Generator",
        where: "WORKBENCH > GENERATE > Sensors",
        detail:
          "12 modules (BME280, SSD1306, MPU6050, DHT22, HC-SR04, WS2812B, DS18B20, BH1750, INA219, VL53L0X, Servo, Rotary Encoder). Auto-fills default pins from your board pinout JSON, optionally installs lib_deps, and inserts C++/MicroPython code at the cursor.",
      },
      {
        name: "Offline Hardware Snippet Vault",
        where: "WORKBENCH > GENERATE > Snippets",
        detail:
          "Quick-insert reusable non-blocking millis() timers, Wi-Fi reconnect helpers, and I2C/SPI boilerplate.",
      },
      {
        name: "clangd LSP & MicroPython Stubs",
        where: "Automatic in Editor",
        detail:
          "Generates compile_commands.json for C/C++ IntelliSense, provides offline machine/network/time completions, supports middle-click tab close, and auto-syncs light/dark editor themes.",
      },
    ],
  },
  {
    id: "build",
    title: "Build, Flash & Multi-Flash",
    icon: Flame,
    summary: "PlatformIO builds, USB/OTA flashing, Multi-Board Flash, and LittleFS.",
    entries: [
      {
        name: "Compile & Flash / MicroPython Run",
        where: "Top Utility Bar",
        detail:
          "Auto-detects USB-UART ports by VID/PID, remembers your preferred port per project, and supports clickable file:line:col errors in Build Output.",
      },
      {
        name: "Multi-Board Synced Flashing",
        where: "DEBUG & RELEASE > FLASH & DOCTOR > Multi-Flash",
        detail:
          "Compiles once and flashes 2+ selected COM ports concurrently in parallel with per-port pass/fail results.",
      },
      {
        name: "Wireless OTA (mDNS) & LittleFS",
        where: "Port Selector · WORKBENCH > HARDWARE > LittleFS",
        detail:
          "Discovers _arduino._tcp.local devices on your LAN or accepts a manual IP + OTA password, plus 1-click data/ buildfs & uploadfs.",
      },
    ],
  },
  {
    id: "serial",
    title: "Serial & Plotter",
    icon: Terminal,
    summary: "Single & Dual Side-by-Side Serial Monitor, macros, logs, and live plotter.",
    entries: [
      {
        name: "Dual Serial Monitor (Side-by-Side)",
        where: "Serial Monitor > Dual button",
        detail:
          "Opens a second independent COM port terminal side-by-side with its own port selector, baud rate, Connect toggle, and send bar.",
      },
      {
        name: "Timestamps, ASCII/HEX & .log Capture",
        where: "Serial Monitor Control Strip",
        detail:
          "Toggle [HH:MM:SS.mmm] line timestamps, inspect raw hex bytes, stream live output to .fluxon/logs/serial-*.log, or pulse DTR/RTS hard reset.",
      },
      {
        name: "Quick-Send Macros & Serial Plotter",
        where: "Serial Monitor > Macros / Serial Plotter tab",
        detail:
          "Save up to 5 one-click serial commands per project, or switch to Serial Plotter to graph key:value / CSV telemetry in real time.",
      },
    ],
  },
  {
    id: "hardware",
    title: "Hardware & Diagnostics",
    icon: Cpu,
    summary: "Pinouts, Conflict Checker, Platform/Library Managers, Size Diff & Doctor.",
    entries: [
      {
        name: "Pin Conflict & Boot Hazard Checker",
        where: "WORKBENCH > HARDWARE > Conflicts",
        detail:
          "Scans project source files against your board's pinout JSON to catch duplicate pin usage, boot strapping hazards, and input-only OUTPUT errors with clickable Monaco jumps.",
      },
      {
        name: "Pinout Viewer & Custom Board Builder",
        where: "WORKBENCH > HARDWARE > Pinouts",
        detail:
          "18 built-in zoom/pan board diagrams, bus filters (I2C/SPI/UART/ADC/PWM/Strapping), and a visual custom board creator saved to ~/.fluxon/custom-boards.json.",
      },
      {
        name: "Platform / Core Manager & Library Manager",
        where: "WORKBENCH > HARDWARE > Platforms / Libraries",
        detail:
          "Install/update PlatformIO MCU platforms (espressif32, ststm32, raspberrypi, teensy, renesas-ra, etc.) and manage project lib_deps.",
      },
      {
        name: "Memory Size Diff, Crash Decoder & Doctor",
        where: "DEBUG & RELEASE > ANALYZE",
        detail:
          "Pin any build baseline in Memory Map to inspect Flash/RAM +Δ/-Δ symbol deltas, decode ESP32 backtraces, run Hardware Calculators, or diagnose USB/Linux permissions.",
      },
    ],
  },
  {
    id: "git",
    title: "Git, Diff & Snapshots",
    icon: GitBranch,
    summary: "Explorer status badges, side-by-side Monaco DiffEditor, snapshots, and ZIP export.",
    entries: [
      {
        name: "Built-In Git Panel & Diff Viewer",
        where: "Explorer · DEBUG & RELEASE > GIT & RELEASE > Git & Diff",
        detail:
          "Shows M/U/A/D badges in Explorer, lets you stage/unstage, commit, push, and click any file to view a side-by-side Monaco DiffEditor.",
      },
      {
        name: "Firmware Snapshots & Clean ZIP",
        where: "DEBUG & RELEASE > GIT & RELEASE",
        detail:
          "Save .bin + config checkpoints before risky edits, or export a clean source archive excluding .pio build caches.",
      },
    ],
  },
  {
    id: "shortcuts",
    title: "Themes, Ribbon & Shortcuts",
    icon: Keyboard,
    summary: "Per-part theme color customizer, faded light themes, 2-tab Ribbon, and shortcuts.",
    entries: [
      {
        name: "Per-Part Theme Customizer & Faded Light Themes",
        where: "Settings Gear > Theme Studio",
        detail:
          "Customize every UI color token individually or pick eye-friendly faded light themes (Warm Paper, Soft Mist, Sage Daylight) and dark themes (Tokyo Night, Catppuccin Mocha, Forest Pine).",
      },
      {
        name: "Community Themes & JSON Hardware Packs",
        where: "Settings Gear > Community & Packs",
        detail:
          "1-click install community themes and JSON sensor packs from fluxon.probal.dpdns.org, or click Import .json Pack to load your own custom sensor templates into the Sensor Wizard.",
      },
      {
        name: "Global Shortcuts & Toolbar Style",
        where: "Anywhere · Settings > Performance & Dev",
        detail:
          "Ctrl+K: Command Palette · Ctrl+S: Save · Ctrl+B: Explorer · Ctrl+`: Bottom Drawer · Middle-Click: Close Tabs · Toggle Ribbon vs Classic in Settings.",
      },
    ],
  },
];

export function DocsModal({ isOpen, onClose }: DocsModalProps) {
  const [activeSectionId, setActiveSectionId] = useState<Exclude<ZoneId, "all">>("hub");
  const [search, setSearch] = useState("");

  const filteredSections = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return DOC_SECTIONS;
    return DOC_SECTIONS.map((sec) => ({
      ...sec,
      entries: sec.entries.filter(
        (e) =>
          e.name.toLowerCase().includes(q) ||
          e.detail.toLowerCase().includes(q) ||
          e.where.toLowerCase().includes(q)
      ),
    })).filter((sec) => sec.entries.length > 0);
  }, [search]);

  if (!isOpen) return null;

  const activeSection =
    filteredSections.find((s) => s.id === activeSectionId) ??
    filteredSections[0];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-5xl bg-fluxon-surface border border-fluxon-border rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        <div className="px-5 py-3.5 border-b border-fluxon-border flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-4 h-4 text-fluxon-accent" />
            <h2 className="text-sm font-semibold text-fluxon-text">
              Fluxon Visual Guide &amp; Documentation
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-fluxon-dim absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search any tool, board, or shortcut..."
                className="w-full h-7 pl-8 pr-2.5 rounded bg-fluxon-bg border border-fluxon-border text-xs text-fluxon-text focus:outline-none focus:border-fluxon-accent"
              />
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Interactive Mini Workspace Map */}
        <div className="px-4 py-2.5 border-b border-fluxon-border bg-fluxon-bg/60">
          <div className="text-[10px] font-mono uppercase tracking-wider text-fluxon-dim mb-1.5">
            Click a Workspace Region to Jump to Its Tools
          </div>
          <div className="grid grid-cols-12 gap-1.5 text-[10px] font-mono">
            <button
              type="button"
              onClick={() => setActiveSectionId("hub")}
              className={`col-span-12 px-2.5 py-1.5 rounded border text-left transition-colors ${
                activeSection?.id === "hub"
                  ? "border-fluxon-accent bg-fluxon-accent/15 text-fluxon-text"
                  : "border-fluxon-border bg-fluxon-surface text-fluxon-muted hover:text-fluxon-text"
              }`}
            >
              TOP RIBBON (WORKBENCH | DEBUG &amp; RELEASE · Examples · Conflicts · Port · Compile · Flash)
            </button>
            <button
              type="button"
              onClick={() => setActiveSectionId("git")}
              className={`col-span-3 px-2.5 py-2 rounded border text-left transition-colors ${
                activeSection?.id === "git"
                  ? "border-fluxon-accent bg-fluxon-accent/15 text-fluxon-text"
                  : "border-fluxon-border bg-fluxon-surface text-fluxon-muted hover:text-fluxon-text"
              }`}
            >
              EXPLORER &amp; GIT
            </button>
            <button
              type="button"
              onClick={() => setActiveSectionId("editor")}
              className={`col-span-5 px-2.5 py-2 rounded border text-left transition-colors ${
                activeSection?.id === "editor"
                  ? "border-fluxon-accent bg-fluxon-accent/15 text-fluxon-text"
                  : "border-fluxon-border bg-fluxon-surface text-fluxon-muted hover:text-fluxon-text"
              }`}
            >
              MONACO EDITOR + SENSOR GEN
            </button>
            <button
              type="button"
              onClick={() => setActiveSectionId("hardware")}
              className={`col-span-4 px-2.5 py-2 rounded border text-left transition-colors ${
                activeSection?.id === "hardware"
                  ? "border-fluxon-accent bg-fluxon-accent/15 text-fluxon-text"
                  : "border-fluxon-border bg-fluxon-surface text-fluxon-muted hover:text-fluxon-text"
              }`}
            >
              RIGHT DOCK (Pinouts · Libs · Size Diff)
            </button>
            <button
              type="button"
              onClick={() => setActiveSectionId("serial")}
              className={`col-span-12 px-2.5 py-1.5 rounded border text-left transition-colors ${
                activeSection?.id === "serial"
                  ? "border-fluxon-accent bg-fluxon-accent/15 text-fluxon-text"
                  : "border-fluxon-border bg-fluxon-surface text-fluxon-muted hover:text-fluxon-text"
              }`}
            >
              BOTTOM DRAWER (Build Output · Dual Serial Monitor · Live Plotter)
            </button>
          </div>
        </div>

        <div className="flex-1 grid grid-cols-12 overflow-hidden min-h-[340px]">
          <div className="col-span-4 border-r border-fluxon-border bg-fluxon-bg/40 overflow-y-auto p-2 space-y-1">
            {filteredSections.map((sec) => {
              const Icon = sec.icon;
              const isActive = activeSection?.id === sec.id;
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => setActiveSectionId(sec.id)}
                  className={`w-full text-left px-3 py-2.5 rounded flex items-start gap-2.5 transition-colors ${
                    isActive
                      ? "bg-fluxon-elevated text-fluxon-text"
                      : "hover:bg-fluxon-elevated/40 text-fluxon-muted"
                  }`}
                >
                  <Icon className="w-4 h-4 text-fluxon-accent shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold truncate">
                      {sec.title}
                    </div>
                    <div className="text-[11px] text-fluxon-dim line-clamp-1">
                      {sec.entries.length} topics
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          <div className="col-span-8 overflow-y-auto p-5 bg-fluxon-bg space-y-3">
            {activeSection ? (
              <>
                <div className="border-b border-fluxon-border pb-2.5">
                  <h3 className="text-sm font-semibold text-fluxon-text">
                    {activeSection.title}
                  </h3>
                  <p className="text-xs text-fluxon-muted mt-0.5">
                    {activeSection.summary}
                  </p>
                </div>
                <div className="space-y-2.5">
                  {activeSection.entries.map((entry) => (
                    <div
                      key={entry.name}
                      className="p-3 rounded border border-fluxon-border bg-fluxon-surface/70"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-fluxon-text">
                          {entry.name}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-fluxon-elevated text-[10px] font-mono text-fluxon-accent">
                          {entry.where}
                        </span>
                      </div>
                      <p className="text-xs text-fluxon-muted mt-1.5 leading-relaxed">
                        {entry.detail}
                      </p>
                    </div>
                  ))}
                </div>
              </>
            ) : (
              <div className="text-xs text-fluxon-dim py-10 text-center">
                No documentation topics match "{search}".
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
