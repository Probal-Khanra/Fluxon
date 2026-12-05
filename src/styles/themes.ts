import { tauriApi } from "@/api/tauri";
import type { AppSettings, ThemeDefinition } from "@/types";

export const ACCENT_SWATCHES = [
  { id: "signal-red", name: "Signal Red", hex: "#ef4444", hover: "#dc2626" },
  { id: "cobalt-blue", name: "Cobalt Blue", hex: "#3b82f6", hover: "#2563eb" },
  { id: "scope-amber", name: "Scope Amber", hex: "#f59e0b", hover: "#d97706" },
  { id: "phosphor-green", name: "Phosphor Green", hex: "#22c55e", hover: "#16a34a" },
  { id: "laser-violet", name: "Laser Violet", hex: "#a855f7", hover: "#9333ea" },
  { id: "mono-silver", name: "Monochrome Silver", hex: "#a1a1aa", hover: "#71717a" },
];

export const SURFACE_PRESETS: Record<
  string,
  {
    name: string;
    isDark: boolean;
    canvas: string;
    panel: string;
    elevated: string;
    textPrimary: string;
    textMuted: string;
    textDim: string;
  }
> = {
  obsidian: {
    name: "Obsidian",
    isDark: true,
    canvas: "#0c0d10",
    panel: "#111318",
    elevated: "#181b22",
    textPrimary: "#f1f3f8",
    textMuted: "#8b92a5",
    textDim: "#565c6e",
  },
  oled: {
    name: "OLED Pitch",
    isDark: true,
    canvas: "#000000",
    panel: "#08090c",
    elevated: "#111318",
    textPrimary: "#f4f4f5",
    textMuted: "#8b92a5",
    textDim: "#52525b",
  },
  nordic: {
    name: "Nordic Slate",
    isDark: true,
    canvas: "#12161f",
    panel: "#181e2a",
    elevated: "#202838",
    textPrimary: "#eceff4",
    textMuted: "#94a3b8",
    textDim: "#64748b",
  },
  charcoal: {
    name: "Warm Charcoal",
    isDark: true,
    canvas: "#141312",
    panel: "#1b1917",
    elevated: "#262320",
    textPrimary: "#f5f5f4",
    textMuted: "#a8a29e",
    textDim: "#78716c",
  },
  "carbon-light": {
    name: "Carbon Light",
    isDark: false,
    canvas: "#f6f7f9",
    panel: "#ffffff",
    elevated: "#eceff4",
    textPrimary: "#0f172a",
    textMuted: "#475569",
    textDim: "#94a3b8",
  },
  "warm-paper": {
    name: "Warm Paper (Faded)",
    isDark: false,
    canvas: "#f4f1ea",
    panel: "#ebe7de",
    elevated: "#e2ddd2",
    textPrimary: "#1f2328",
    textMuted: "#57534e",
    textDim: "#8c857b",
  },
  "soft-mist": {
    name: "Soft Mist (Faded)",
    isDark: false,
    canvas: "#eef1f5",
    panel: "#e5e9f0",
    elevated: "#dbe1eb",
    textPrimary: "#1e293b",
    textMuted: "#475569",
    textDim: "#7c8ba1",
  },
  "sage-daylight": {
    name: "Sage Daylight (Faded)",
    isDark: false,
    canvas: "#edf2ee",
    panel: "#e3ebe5",
    elevated: "#d7e2da",
    textPrimary: "#1b2a22",
    textMuted: "#475e52",
    textDim: "#768d80",
  },
  "tokyo-night": {
    name: "Tokyo Night",
    isDark: true,
    canvas: "#1a1b26",
    panel: "#1f2335",
    elevated: "#292e42",
    textPrimary: "#c0caf5",
    textMuted: "#828bb8",
    textDim: "#565f89",
  },
  "catppuccin-mocha": {
    name: "Catppuccin Mocha",
    isDark: true,
    canvas: "#1e1e2e",
    panel: "#181825",
    elevated: "#313244",
    textPrimary: "#cdd6f4",
    textMuted: "#a6adc8",
    textDim: "#6c7086",
  },
  "forest-pine": {
    name: "Forest Pine",
    isDark: true,
    canvas: "#0d1512",
    panel: "#121e19",
    elevated: "#1a2b24",
    textPrimary: "#e2f5ec",
    textMuted: "#86b39d",
    textDim: "#4b7562",
  },
};

export const BORDER_STRENGTH_MAP: Record<string, { dark: string; light: string }> = {
  subtle: { dark: "rgba(255, 255, 255, 0.06)", light: "rgba(15, 23, 42, 0.08)" },
  balanced: { dark: "rgba(255, 255, 255, 0.12)", light: "rgba(15, 23, 42, 0.15)" },
  cad: { dark: "rgba(255, 255, 255, 0.24)", light: "rgba(15, 23, 42, 0.28)" },
};

export const DENSITY_MAP: Record<string, string> = {
  compact: "0.88",
  default: "1",
  comfortable: "1.12",
};

export const RADIUS_MAP: Record<string, { sm: string; md: string }> = {
  sharp: { sm: "2px", md: "2px" },
  modern: { sm: "4px", md: "6px" },
  soft: { sm: "8px", md: "10px" },
};

export const BUILTIN_THEMES: ThemeDefinition[] = [
  {
    id: "fluxon-obsidian",
    name: "Fluxon Obsidian",
    isDark: true,
    tokens: {
      "--bg-canvas": "#0c0d10",
      "--bg-panel": "#111318",
      "--bg-elevated": "#181b22",
      "--border-subtle": "rgba(255, 255, 255, 0.06)",
      "--text-primary": "#f1f3f8",
      "--text-muted": "#8b92a5",
      "--text-dim": "#565c6e",
      "--accent-primary": "#ef4444",
      "--accent-hover": "#dc2626",
      "--status-success": "#22c55e",
      "--status-warning": "#eab308",
    },
  },
  {
    id: "carbon-light",
    name: "Carbon Light",
    isDark: false,
    tokens: {
      "--bg-canvas": "#f6f7f9",
      "--bg-panel": "#ffffff",
      "--bg-elevated": "#eceff4",
      "--border-subtle": "rgba(15, 23, 42, 0.08)",
      "--text-primary": "#0f172a",
      "--text-muted": "#475569",
      "--text-dim": "#94a3b8",
      "--accent-primary": "#dc2626",
      "--accent-hover": "#b91c1c",
      "--status-success": "#16a34a",
      "--status-warning": "#ca8a04",
    },
  },
  {
    id: "warm-paper",
    name: "Warm Paper (Faded Light)",
    isDark: false,
    tokens: {
      "--bg-canvas": "#f4f1ea",
      "--bg-panel": "#ebe7de",
      "--bg-elevated": "#e2ddd2",
      "--border-subtle": "rgba(31, 35, 40, 0.09)",
      "--text-primary": "#1f2328",
      "--text-muted": "#57534e",
      "--text-dim": "#8c857b",
      "--accent-primary": "#c2410c",
      "--accent-hover": "#9a3412",
      "--status-success": "#15803d",
      "--status-warning": "#b45309",
    },
  },
  {
    id: "soft-mist",
    name: "Soft Mist (Faded Light)",
    isDark: false,
    tokens: {
      "--bg-canvas": "#eef1f5",
      "--bg-panel": "#e5e9f0",
      "--bg-elevated": "#dbe1eb",
      "--border-subtle": "rgba(30, 41, 59, 0.09)",
      "--text-primary": "#1e293b",
      "--text-muted": "#475569",
      "--text-dim": "#7c8ba1",
      "--accent-primary": "#2563eb",
      "--accent-hover": "#1d4ed8",
      "--status-success": "#16a34a",
      "--status-warning": "#ca8a04",
    },
  },
  {
    id: "sage-daylight",
    name: "Sage Daylight (Faded Light)",
    isDark: false,
    tokens: {
      "--bg-canvas": "#edf2ee",
      "--bg-panel": "#e3ebe5",
      "--bg-elevated": "#d7e2da",
      "--border-subtle": "rgba(27, 42, 34, 0.09)",
      "--text-primary": "#1b2a22",
      "--text-muted": "#475e52",
      "--text-dim": "#768d80",
      "--accent-primary": "#15803d",
      "--accent-hover": "#166534",
      "--status-success": "#16a34a",
      "--status-warning": "#b45309",
    },
  },
  {
    id: "tokyo-night",
    name: "Tokyo Night",
    isDark: true,
    tokens: {
      "--bg-canvas": "#1a1b26",
      "--bg-panel": "#1f2335",
      "--bg-elevated": "#292e42",
      "--border-subtle": "rgba(192, 202, 245, 0.08)",
      "--text-primary": "#c0caf5",
      "--text-muted": "#828bb8",
      "--text-dim": "#565f89",
      "--accent-primary": "#7aa2f7",
      "--accent-hover": "#5b8af5",
      "--status-success": "#9ece6a",
      "--status-warning": "#e0af68",
    },
  },
  {
    id: "catppuccin-mocha",
    name: "Catppuccin Mocha",
    isDark: true,
    tokens: {
      "--bg-canvas": "#1e1e2e",
      "--bg-panel": "#181825",
      "--bg-elevated": "#313244",
      "--border-subtle": "rgba(205, 214, 244, 0.08)",
      "--text-primary": "#cdd6f4",
      "--text-muted": "#a6adc8",
      "--text-dim": "#6c7086",
      "--accent-primary": "#f38ba8",
      "--accent-hover": "#eb6f92",
      "--status-success": "#a6e3a1",
      "--status-warning": "#f9e2af",
    },
  },
  {
    id: "forest-pine",
    name: "Forest Pine",
    isDark: true,
    tokens: {
      "--bg-canvas": "#0d1512",
      "--bg-panel": "#121e19",
      "--bg-elevated": "#1a2b24",
      "--border-subtle": "rgba(226, 245, 236, 0.08)",
      "--text-primary": "#e2f5ec",
      "--text-muted": "#86b39d",
      "--text-dim": "#4b7562",
      "--accent-primary": "#34d399",
      "--accent-hover": "#10b981",
      "--status-success": "#4ade80",
      "--status-warning": "#fbbf24",
    },
  },
  {
    id: "nordic-slate",
    name: "Nordic Slate",
    isDark: true,
    tokens: {
      "--bg-canvas": "#12161f",
      "--bg-panel": "#181e2a",
      "--bg-elevated": "#202838",
      "--border-subtle": "rgba(255, 255, 255, 0.08)",
      "--text-primary": "#eceff4",
      "--text-muted": "#94a3b8",
      "--text-dim": "#64748b",
      "--accent-primary": "#38bdf8",
      "--accent-hover": "#0ea5e9",
      "--status-success": "#4ade80",
      "--status-warning": "#facc15",
    },
  },
  {
    id: "phosphor-green",
    name: "Phosphor Green",
    isDark: true,
    tokens: {
      "--bg-canvas": "#040b06",
      "--bg-panel": "#09140c",
      "--bg-elevated": "#102115",
      "--border-subtle": "#1b3823",
      "--text-primary": "#d9fbe2",
      "--text-muted": "#7bc48e",
      "--text-dim": "#3c754b",
      "--accent-primary": "#22c55e",
      "--accent-hover": "#16a34a",
      "--status-success": "#4ade80",
      "--status-warning": "#eab308",
    },
  },
  {
    id: "amber-scope",
    name: "Amber Scope",
    isDark: true,
    tokens: {
      "--bg-canvas": "#0b0804",
      "--bg-panel": "#140f08",
      "--bg-elevated": "#21190d",
      "--border-subtle": "#382a16",
      "--text-primary": "#fef3c7",
      "--text-muted": "#d4a86a",
      "--text-dim": "#785c35",
      "--accent-primary": "#f59e0b",
      "--accent-hover": "#d97706",
      "--status-success": "#22c55e",
      "--status-warning": "#fbbf24",
    },
  },
];

export const COMMUNITY_THEMES: ThemeDefinition[] = [
  {
    id: "tokyo-midnight",
    name: "Tokyo Midnight",
    isDark: true,
    tokens: {
      "--bg-canvas": "#13141c",
      "--bg-panel": "#1a1b26",
      "--bg-elevated": "#24283b",
      "--border-subtle": "#2f354d",
      "--text-primary": "#c0caf5",
      "--text-muted": "#7aa2f7",
      "--text-dim": "#565f89",
      "--accent-primary": "#f7768e",
      "--accent-hover": "#e05a74",
      "--status-success": "#9ece6a",
      "--status-warning": "#e0af68",
    },
  },
  {
    id: "cobalt-bench",
    name: "Cobalt Bench",
    isDark: true,
    tokens: {
      "--bg-canvas": "#0b1524",
      "--bg-panel": "#101e33",
      "--bg-elevated": "#172a45",
      "--border-subtle": "#233c61",
      "--text-primary": "#e2e8f0",
      "--text-muted": "#94a3b8",
      "--text-dim": "#475569",
      "--accent-primary": "#fb923c",
      "--accent-hover": "#f97316",
      "--status-success": "#34d399",
      "--status-warning": "#fbbf24",
    },
  },
];

export const THEME_TOKEN_FIELDS: Array<{
  key: string;
  label: string;
  group: "Surfaces" | "Text" | "Accents & Status";
}> = [
  { key: "--bg-canvas", label: "Main Canvas", group: "Surfaces" },
  { key: "--bg-panel", label: "Panels & Sidebars", group: "Surfaces" },
  { key: "--bg-elevated", label: "Elevated & Menus", group: "Surfaces" },
  { key: "--border-subtle", label: "Borders", group: "Surfaces" },
  { key: "--text-primary", label: "Primary Text", group: "Text" },
  { key: "--text-muted", label: "Muted Text", group: "Text" },
  { key: "--text-dim", label: "Dim Hints", group: "Text" },
  { key: "--accent-primary", label: "Primary Accent", group: "Accents & Status" },
  { key: "--accent-hover", label: "Accent Hover", group: "Accents & Status" },
  { key: "--status-success", label: "Success", group: "Accents & Status" },
  { key: "--status-warning", label: "Warning", group: "Accents & Status" },
];

export function resolveEffectiveTokens(
  settings: AppSettings,
  customThemes: ThemeDefinition[]
): { isDark: boolean; tokens: Record<string, string> } {
  const allThemes = [...BUILTIN_THEMES, ...COMMUNITY_THEMES, ...customThemes];
  const base = allThemes.find((t) => t.id === settings.theme) ?? BUILTIN_THEMES[0];

  const tokens: Record<string, string> = { ...base.tokens };
  let isDark = base.isDark;

  if (settings.surfacePreset && SURFACE_PRESETS[settings.surfacePreset]) {
    const sp = SURFACE_PRESETS[settings.surfacePreset];
    isDark = sp.isDark;
    tokens["--bg-canvas"] = sp.canvas;
    tokens["--bg-panel"] = sp.panel;
    tokens["--bg-elevated"] = sp.elevated;
    tokens["--text-primary"] = sp.textPrimary;
    tokens["--text-muted"] = sp.textMuted;
    tokens["--text-dim"] = sp.textDim;
  }

  if (settings.customAccent) {
    tokens["--accent-primary"] = settings.customAccent;
    tokens["--accent-hover"] = settings.customAccent;
  }

  const borderDef =
    BORDER_STRENGTH_MAP[settings.borderStrength || "subtle"] ??
    BORDER_STRENGTH_MAP.subtle;
  tokens["--border-subtle"] = isDark ? borderDef.dark : borderDef.light;

  tokens["--ui-density"] = DENSITY_MAP[settings.uiDensity || "default"] ?? "1";
  const rad = RADIUS_MAP[settings.cornerRadius || "modern"] ?? RADIUS_MAP.modern;
  tokens["--radius-sm"] = rad.sm;
  tokens["--radius-md"] = rad.md;

  if (settings.customTokens) {
    for (const [k, v] of Object.entries(settings.customTokens)) {
      if (v && v.trim()) {
        tokens[k] = v.trim();
      }
    }
  }

  return { isDark, tokens };
}

export function applyThemeDefinition(theme: ThemeDefinition): void {
  const root = document.documentElement;
  for (const [key, value] of Object.entries(theme.tokens)) {
    root.style.setProperty(key, value);
  }
  root.dataset.theme = theme.id;
  if (theme.isDark) {
    root.classList.add("dark");
  } else {
    root.classList.remove("dark");
  }
  const canvasHex = theme.tokens["--bg-canvas"];
  if (canvasHex) {
    void tauriApi.settings.setWindowCaptionColor(canvasHex).catch(() => {});
  }
}

export function injectCachedFontCss(fontName: string, css: string): void {
  const styleId = `fluxon-font-${fontName.toLowerCase().replace(/[^a-z0-9]/g, "-")}`;
  let el = document.getElementById(styleId) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement("style");
    el.id = styleId;
    document.head.appendChild(el);
  }
  el.textContent = css;
}
