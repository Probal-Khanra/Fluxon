import { useEffect, useState } from "react";
import {
  Check,
  Cpu,
  Download,
  FolderOpen,
  Globe,
  Loader2,
  Palette,
  Save,
  Trash2,
  Type,
  X,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import { lspClient } from "@/services/lspClient";
import { useAppStore } from "@/store/useAppStore";
import { useProjectStore } from "@/store/useProjectStore";
import {
  ACCENT_SWATCHES,
  BUILTIN_THEMES,
  COMMUNITY_THEMES,
  injectCachedFontCss,
  resolveEffectiveTokens,
  SURFACE_PRESETS,
  THEME_TOKEN_FIELDS,
} from "@/styles/themes";
import type { AppSettings, HardwarePack, ThemeDefinition } from "@/types";

const UI_FONTS = ["Inter", "IBM Plex Sans", "Space Grotesk", "system-ui"];
const MONO_FONTS = [
  "JetBrains Mono",
  "Fira Code",
  "IBM Plex Mono",
  "Cascadia Code",
  "Space Mono",
];
const EDITOR_THEMES = [
  { id: "fluxon-obsidian", label: "Fluxon Obsidian" },
  { id: "vs-dark", label: "VS Dark+" },
  { id: "vs", label: "VS Light" },
  { id: "hc-black", label: "High Contrast" },
];

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
  const settings = useAppStore((s) => s.settings);
  const customThemes = useAppStore((s) => s.customThemes);
  const setCustomThemes = useAppStore((s) => s.setCustomThemes);
  const applySettings = useAppStore((s) => s.applySettings);

  const [tab, setTab] = useState<"themes" | "community" | "fonts" | "dev">(
    "themes"
  );
  const [downloadingFont, setDownloadingFont] = useState<string | null>(null);
  const [toolbarMode, setToolbarMode] = useState<"ribbon" | "classic">(() => {
    try {
      return localStorage.getItem("fluxon:toolbar-mode") === "classic"
        ? "classic"
        : "ribbon";
    } catch {
      return "ribbon";
    }
  });
  const [customThemeName, setCustomThemeName] = useState("");
  const [remoteThemes, setRemoteThemes] = useState<ThemeDefinition[]>([]);
  const [remotePacks, setRemotePacks] = useState<HardwarePack[]>([]);
  const [installedPacks, setInstalledPacks] = useState<HardwarePack[]>([]);
  const [loadingCommunity, setLoadingCommunity] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadCommunityRegistries = async () => {
    setLoadingCommunity(true);
    try {
      const [themesRaw, packsRaw] = await Promise.all([
        tauriApi.community
          .fetchRegistry("https://fluxon.probal.dpdns.org/community/themes.json")
          .catch(() => null),
        tauriApi.community
          .fetchRegistry("https://fluxon.probal.dpdns.org/community/packs.json")
          .catch(() => null),
      ]);
      if (themesRaw) {
        const parsed = JSON.parse(themesRaw) as ThemeDefinition[];
        if (Array.isArray(parsed)) setRemoteThemes(parsed);
      }
      if (packsRaw) {
        const parsed = JSON.parse(packsRaw) as HardwarePack[];
        if (Array.isArray(parsed)) setRemotePacks(parsed);
      }
    } catch {
      // ignore offline or invalid registry JSON
    } finally {
      setLoadingCommunity(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setStatusMsg(null);
    tauriApi.settings
      .listSavedThemes()
      .then(setCustomThemes)
      .catch(() => {});
    tauriApi.packs
      .list()
      .then(setInstalledPacks)
      .catch(() => {});
    void loadCommunityRegistries();
  }, [isOpen, setCustomThemes]);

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

  const persistSettings = async (next: AppSettings) => {
    applySettings(next);
    try {
      await tauriApi.settings.save(next);
    } catch (err) {
      setError(formatTauriError(err));
    }
  };

  const handleSelectTheme = async (theme: ThemeDefinition) => {
    setError(null);
    const matchedSurface = SURFACE_PRESETS[theme.id]
      ? theme.id
      : theme.id === "nordic-slate"
      ? "nordic"
      : "";
    await persistSettings({
      ...settings,
      theme: theme.id,
      customAccent: null,
      customTokens: {},
      surfacePreset: matchedSurface,
      editorTheme: theme.isDark ? "fluxon-obsidian" : "vs",
    });
  };

  const handleSaveAsCustomTheme = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = customThemeName.trim();
    if (!name) return;
    setError(null);
    const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    const resolved = resolveEffectiveTokens(settings, customThemes);
    const newTheme: ThemeDefinition = {
      id,
      name,
      isDark: resolved.isDark,
      tokens: resolved.tokens,
    };
    try {
      await tauriApi.settings.saveCustomTheme(newTheme);
      const saved = await tauriApi.settings.listSavedThemes();
      setCustomThemes(saved);
      await persistSettings({ ...settings, theme: id });
      setCustomThemeName("");
      setStatusMsg(`Saved custom theme "${name}"`);
    } catch (err) {
      setError(formatTauriError(err));
    }
  };

  const handleExportThemeJson = () => {
    const resolved = resolveEffectiveTokens(settings, customThemes);
    const payload: ThemeDefinition = {
      id: settings.theme || "fluxon-custom",
      name: settings.theme || "Fluxon Custom",
      isDark: resolved.isDark,
      tokens: resolved.tokens,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${payload.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportThemeJson = async () => {
    setError(null);
    const path = await tauriApi.dialogs.pickJsonFile();
    if (!path) return;
    try {
      const raw = await tauriApi.project.readFile(path);
      const parsed = JSON.parse(raw) as ThemeDefinition;
      if (!parsed.id || !parsed.name || !parsed.tokens) {
        setError("Invalid theme JSON: must include id, name, and tokens.");
        return;
      }
      await tauriApi.settings.saveCustomTheme(parsed);
      const saved = await tauriApi.settings.listSavedThemes();
      setCustomThemes(saved);
      await persistSettings({ ...settings, theme: parsed.id });
      setStatusMsg(`Imported & applied "${parsed.name}"`);
    } catch (err) {
      setError(formatTauriError(err));
    }
  };

  const handleInstallCommunityTheme = async (theme: ThemeDefinition) => {
    setError(null);
    try {
      await tauriApi.settings.saveCustomTheme(theme);
      const saved = await tauriApi.settings.listSavedThemes();
      setCustomThemes(saved);
      await persistSettings({
        ...settings,
        theme: theme.id,
        customAccent: null,
        surfacePreset: "obsidian",
      });
      setStatusMsg(`Installed & applied "${theme.name}"`);
    } catch (err) {
      setError(formatTauriError(err));
    }
  };

  const handleDownloadAndApplyFont = async (fontName: string) => {
    setDownloadingFont(fontName);
    setError(null);
    setStatusMsg(null);
    try {
      const css = await tauriApi.settings.downloadAndCacheFont(fontName);
      injectCachedFontCss(fontName, css);
      await persistSettings({ ...settings, fontFamily: fontName });
      setStatusMsg(`Cached & applied "${fontName}" for offline use`);
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setDownloadingFont(null);
    }
  };

  const handleToggleMockHardware = async () => {
    const nextVal = !settings.mockHardware;
    setError(null);
    try {
      await tauriApi.settings.setMockHardware(nextVal);
      applySettings({ ...settings, mockHardware: nextVal });
      setStatusMsg(
        nextVal ? "Mock Hardware Mode enabled" : "Mock Hardware Mode disabled"
      );
    } catch (err) {
      setError(formatTauriError(err));
    }
  };

  const handleToggleLiteMode = async () => {
    const nextVal = !settings.liteMode;
    setError(null);
    await persistSettings({ ...settings, liteMode: nextVal });
    if (nextVal) {
      await lspClient.stop();
      setStatusMsg("Lite Mode enabled (clangd stopped, effects disabled)");
    } else {
      const { projectPath, projectMode } = useProjectStore.getState();
      if (projectPath && projectMode === "cpp") {
        void lspClient.startForProject(projectPath, true);
      }
      setStatusMsg("Lite Mode disabled");
    }
  };

  const allLocalThemes = [
    ...BUILTIN_THEMES,
    ...customThemes.filter(
      (ct) => !BUILTIN_THEMES.some((bt) => bt.id === ct.id)
    ),
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl bg-fluxon-surface border border-fluxon-border rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[88vh]">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-fluxon-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Palette className="w-4 h-4 text-fluxon-accent" />
            <h2 className="text-sm font-semibold text-fluxon-text">
              Live Theme Studio &amp; Settings
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Sub-Tabs */}
        <div className="px-4 border-b border-fluxon-border flex items-center gap-1 bg-fluxon-bg/40 overflow-x-auto">
          {[
            { id: "themes", label: "Theme Studio", icon: Palette },
            { id: "community", label: "Community & Packs", icon: Globe },
            { id: "fonts", label: "Fonts & Editor", icon: Type },
            { id: "dev", label: "Performance & Dev", icon: Cpu },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() =>
                  setTab(t.id as "themes" | "community" | "fonts" | "dev")
                }
                className={`px-3 py-2 inline-flex items-center gap-1.5 text-xs font-mono border-b-2 whitespace-nowrap transition-colors ${
                  tab === t.id
                    ? "border-fluxon-accent text-fluxon-text"
                    : "border-transparent text-fluxon-muted hover:text-fluxon-text"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-5 flex-1">
          {tab === "themes" && (
            <>
              {/* Presets */}
              <div>
                <div className="text-[11px] font-mono uppercase tracking-wider text-fluxon-muted mb-2">
                  Theme Presets
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                  {allLocalThemes.map((theme) => {
                    const active = settings.theme === theme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() => void handleSelectTheme(theme)}
                        className={`text-left p-3 rounded-md border transition-all flex items-center justify-between ${
                          active
                            ? "border-fluxon-accent bg-fluxon-accent/10"
                            : "border-fluxon-border bg-fluxon-bg hover:border-fluxon-dim"
                        }`}
                      >
                        <div>
                          <div className="text-xs font-semibold text-fluxon-text truncate">
                            {theme.name}
                          </div>
                          <div className="flex items-center gap-1 mt-1.5">
                            {[
                              theme.tokens["--bg-canvas"],
                              theme.tokens["--bg-panel"],
                              theme.tokens["--accent-primary"],
                              theme.tokens["--text-primary"],
                            ].map((hex, i) => (
                              <span
                                key={i}
                                className="w-3.5 h-3.5 rounded-sm border border-fluxon-border"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                        </div>
                        {active && (
                          <Check className="w-3.5 h-3.5 text-fluxon-accent shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Independent Token Controls */}
              <div className="p-4 rounded-md bg-fluxon-bg border border-fluxon-border space-y-4">
                {/* Accent Color */}
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-fluxon-muted mb-2">
                    Accent Color
                  </label>
                  <div className="flex items-center gap-2 flex-wrap">
                    {ACCENT_SWATCHES.map((sw) => {
                      const active = settings.customAccent === sw.hex;
                      return (
                        <button
                          key={sw.id}
                          type="button"
                          onClick={() =>
                            void persistSettings({
                              ...settings,
                              customAccent: sw.hex,
                            })
                          }
                          title={sw.name}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[11px] font-mono transition-colors ${
                            active
                              ? "border-fluxon-text bg-fluxon-elevated text-fluxon-text"
                              : "border-fluxon-border bg-fluxon-surface text-fluxon-muted hover:text-fluxon-text"
                          }`}
                        >
                          <span
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: sw.hex }}
                          />
                          <span>{sw.name}</span>
                        </button>
                      );
                    })}

                    <label className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded border border-fluxon-border bg-fluxon-surface text-[11px] font-mono text-fluxon-muted cursor-pointer hover:text-fluxon-text">
                      <input
                        type="color"
                        value={settings.customAccent || "#ef4444"}
                        onChange={(e) =>
                          void persistSettings({
                            ...settings,
                            customAccent: e.target.value,
                          })
                        }
                        className="w-4 h-4 bg-transparent border-0 cursor-pointer p-0"
                      />
                      <span>Custom</span>
                    </label>
                  </div>
                </div>

                {/* Surface / Base Style */}
                <div>
                  <label className="block text-[11px] font-mono uppercase tracking-wider text-fluxon-muted mb-2">
                    Surface / Base Style
                  </label>
                  <div className="flex items-center gap-2 flex-wrap">
                    {Object.entries(SURFACE_PRESETS).map(([id, sp]) => {
                      const active = settings.surfacePreset === id;
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() =>
                            void persistSettings({
                              ...settings,
                              surfacePreset: id,
                              editorTheme: sp.isDark ? "fluxon-obsidian" : "vs",
                            })
                          }
                          className={`inline-flex items-center gap-2 px-2.5 py-1 rounded border text-[11px] font-mono transition-colors ${
                            active
                              ? "border-fluxon-accent bg-fluxon-elevated text-fluxon-text"
                              : "border-fluxon-border bg-fluxon-surface text-fluxon-muted hover:text-fluxon-text"
                          }`}
                        >
                          <span
                            className="w-3 h-3 rounded-sm border border-fluxon-border"
                            style={{ backgroundColor: sp.canvas }}
                          />
                          <span>{sp.name}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Border Strength, UI Density, Corner Radius */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-mono text-fluxon-muted mb-1">
                      Border Contrast
                    </label>
                    <select
                      value={settings.borderStrength || "subtle"}
                      onChange={(e) =>
                        void persistSettings({
                          ...settings,
                          borderStrength: e.target.value,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-fluxon-surface border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none"
                    >
                      <option value="subtle">Subtle (Hairline)</option>
                      <option value="balanced">Balanced</option>
                      <option value="cad">High Contrast CAD</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-mono text-fluxon-muted mb-1">
                      UI Density
                    </label>
                    <select
                      value={settings.uiDensity || "default"}
                      onChange={(e) =>
                        void persistSettings({
                          ...settings,
                          uiDensity: e.target.value,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-fluxon-surface border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none"
                    >
                      <option value="compact">Compact (CAD)</option>
                      <option value="default">Default</option>
                      <option value="comfortable">Comfortable</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-mono text-fluxon-muted mb-1">
                      Corner Radius
                    </label>
                    <select
                      value={settings.cornerRadius || "modern"}
                      onChange={(e) =>
                        void persistSettings({
                          ...settings,
                          cornerRadius: e.target.value,
                        })
                      }
                      className="w-full px-2.5 py-1.5 rounded bg-fluxon-surface border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none"
                    >
                      <option value="sharp">Sharp (2px)</option>
                      <option value="modern">Modern (6px)</option>
                      <option value="soft">Soft (10px)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Full Per-Part Theme Color Customizer */}
              <div className="p-4 rounded-md bg-fluxon-bg border border-fluxon-border space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-mono uppercase tracking-wider text-fluxon-muted">
                      Customize Every Part
                    </div>
                    <p className="text-[11px] text-fluxon-dim mt-0.5">
                      Pick custom colors for any surface, text, border, or status token.
                    </p>
                  </div>
                  {settings.customTokens &&
                    Object.keys(settings.customTokens).length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          void persistSettings({
                            ...settings,
                            customTokens: {},
                          })
                        }
                        className="px-2.5 py-1 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-[11px] font-mono text-fluxon-muted hover:text-fluxon-text"
                      >
                        Reset Colors
                      </button>
                    )}
                </div>

                {(() => {
                  const effective = resolveEffectiveTokens(settings, customThemes);
                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                      {THEME_TOKEN_FIELDS.map((field) => {
                        const currentVal = effective.tokens[field.key] ?? "#181b22";
                        const hexVal = currentVal.startsWith("#")
                          ? currentVal.slice(0, 7)
                          : "#181b22";
                        return (
                          <div
                            key={field.key}
                            className="p-2 rounded bg-fluxon-surface border border-fluxon-border flex items-center justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-[11px] font-medium text-fluxon-text truncate">
                                {field.label}
                              </div>
                              <div className="text-[10px] font-mono text-fluxon-dim truncate">
                                {field.group}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <input
                                type="color"
                                value={hexVal}
                                onChange={(e) =>
                                  void persistSettings({
                                    ...settings,
                                    customTokens: {
                                      ...(settings.customTokens ?? {}),
                                      [field.key]: e.target.value,
                                    },
                                  })
                                }
                                className="w-6 h-6 rounded border border-fluxon-border bg-transparent cursor-pointer p-0"
                                title={`Pick ${field.label} color`}
                              />
                              <input
                                type="text"
                                value={currentVal}
                                onChange={(e) =>
                                  void persistSettings({
                                    ...settings,
                                    customTokens: {
                                      ...(settings.customTokens ?? {}),
                                      [field.key]: e.target.value,
                                    },
                                  })
                                }
                                className="w-20 px-1.5 py-0.5 rounded bg-fluxon-bg border border-fluxon-border text-[10px] font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {/* Save / Export / Import Custom Theme */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                <form
                  onSubmit={handleSaveAsCustomTheme}
                  className="flex-1 flex gap-2"
                >
                  <input
                    type="text"
                    value={customThemeName}
                    onChange={(e) => setCustomThemeName(e.target.value)}
                    placeholder="Custom theme name..."
                    className="flex-1 px-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text placeholder:text-fluxon-dim focus:outline-none focus:border-fluxon-accent"
                  />
                  <button
                    type="submit"
                    disabled={!customThemeName.trim()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-fluxon-accent hover:bg-fluxon-accentHover disabled:opacity-50 text-xs font-medium text-white shrink-0"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>Save Theme</span>
                  </button>
                </form>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleExportThemeJson}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-xs font-mono text-fluxon-text"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleImportThemeJson}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-xs font-mono text-fluxon-text"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Import</span>
                  </button>
                </div>
              </div>
            </>
          )}

          {tab === "community" && (
            <div className="space-y-5">
              {/* Community Themes */}
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-fluxon-muted">
                    1-click install community themes from{" "}
                    <span className="font-mono text-fluxon-text">
                      fluxon.probal.dpdns.org
                    </span>{" "}
                    into <span className="font-mono text-fluxon-text">app_data_dir/themes/</span>.
                  </p>
                  <button
                    type="button"
                    onClick={() => void loadCommunityRegistries()}
                    disabled={loadingCommunity}
                    className="px-2.5 py-1 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-[11px] font-mono text-fluxon-text shrink-0 inline-flex items-center gap-1"
                  >
                    {loadingCommunity && <Loader2 className="w-3 h-3 animate-spin" />}
                    <span>Refresh</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {[
                    ...remoteThemes,
                    ...COMMUNITY_THEMES.filter(
                      (ct) => !remoteThemes.some((rt) => rt.id === ct.id)
                    ),
                  ].map((theme) => {
                    const active = settings.theme === theme.id;
                    return (
                      <div
                        key={theme.id}
                        className="p-3.5 rounded-md border border-fluxon-border bg-fluxon-bg flex items-center justify-between gap-3"
                      >
                        <div>
                          <div className="text-xs font-semibold text-fluxon-text">
                            {theme.name}
                          </div>
                          <div className="flex items-center gap-1.5 mt-2">
                            {[
                              theme.tokens["--bg-canvas"],
                              theme.tokens["--bg-panel"],
                              theme.tokens["--accent-primary"],
                              theme.tokens["--text-primary"],
                            ].map((hex, i) => (
                              <span
                                key={i}
                                className="w-4 h-4 rounded-sm border border-fluxon-border"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleInstallCommunityTheme(theme)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-fluxon-accent hover:bg-fluxon-accentHover text-white text-xs font-medium shrink-0"
                        >
                          {active ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span>{active ? "Active" : "Apply"}</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* JSON Hardware Packs */}
              <div className="pt-4 border-t border-fluxon-border space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-semibold text-fluxon-text">
                      JSON Hardware Packs (Sensors &amp; Drivers)
                    </div>
                    <p className="text-[11px] text-fluxon-muted mt-0.5">
                      Add new sensors to the Sensor Wizard from local <code>.json</code> packs or the online community registry.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const picked = await tauriApi.dialogs.pickJsonFile();
                      if (!picked) return;
                      try {
                        const raw = await tauriApi.project.readFile(picked);
                        const pack = await tauriApi.packs.install(raw);
                        setInstalledPacks(await tauriApi.packs.list());
                        setStatusMsg(`Installed hardware pack "${pack.name}"`);
                      } catch (err) {
                        setError(formatTauriError(err));
                      }
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-xs font-mono text-fluxon-text shrink-0"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                    <span>Import .json Pack</span>
                  </button>
                </div>

                {installedPacks.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-fluxon-dim">
                      Installed Packs ({installedPacks.length})
                    </div>
                    {installedPacks.map((pack) => (
                      <div
                        key={pack.id}
                        className="p-2.5 rounded border border-fluxon-border bg-fluxon-bg flex items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-fluxon-text truncate">
                            {pack.name}{" "}
                            <span className="text-[10px] font-mono text-fluxon-dim">
                              ({pack.sensors.length} sensor{pack.sensors.length === 1 ? "" : "s"})
                            </span>
                          </div>
                          {pack.description && (
                            <p className="text-[11px] text-fluxon-muted truncate">
                              {pack.description}
                            </p>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await tauriApi.packs.delete(pack.id);
                            setInstalledPacks(await tauriApi.packs.list());
                            setStatusMsg(`Removed pack "${pack.name}"`);
                          }}
                          title="Remove pack"
                          className="p-1.5 rounded hover:bg-fluxon-elevated text-fluxon-dim hover:text-fluxon-accent"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {remotePacks.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-mono uppercase tracking-wider text-fluxon-dim">
                      Community Hardware Packs
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {remotePacks.map((pack) => {
                        const isInstalled = installedPacks.some((p) => p.id === pack.id);
                        return (
                          <div
                            key={pack.id}
                            className="p-3 rounded border border-fluxon-border bg-fluxon-bg flex items-start justify-between gap-2"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-fluxon-text truncate">
                                {pack.name}
                              </div>
                              <p className="text-[11px] text-fluxon-muted mt-0.5 line-clamp-2">
                                {pack.description}
                              </p>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await tauriApi.packs.install(JSON.stringify(pack));
                                  setInstalledPacks(await tauriApi.packs.list());
                                  setStatusMsg(`Installed pack "${pack.name}"`);
                                } catch (err) {
                                  setError(formatTauriError(err));
                                }
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-fluxon-accent hover:bg-fluxon-accentHover text-white text-[11px] font-medium shrink-0"
                            >
                              {isInstalled ? (
                                <Check className="w-3 h-3" />
                              ) : (
                                <Download className="w-3 h-3" />
                              )}
                              <span>{isInstalled ? "Update" : "Install"}</span>
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === "fonts" && (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-mono text-fluxon-muted mb-1">
                    UI Font Family
                  </label>
                  <select
                    value={settings.uiFontFamily}
                    onChange={(e) =>
                      void persistSettings({
                        ...settings,
                        uiFontFamily: e.target.value,
                      })
                    }
                    className="w-full px-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                  >
                    {UI_FONTS.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-mono text-fluxon-muted mb-1">
                    Monaco Syntax Theme
                  </label>
                  <select
                    value={settings.editorTheme || "fluxon-obsidian"}
                    onChange={(e) =>
                      void persistSettings({
                        ...settings,
                        editorTheme: e.target.value,
                      })
                    }
                    className="w-full px-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                  >
                    {EDITOR_THEMES.map((et) => (
                      <option key={et.id} value={et.id}>
                        {et.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-mono text-fluxon-muted mb-1">
                    Editor Font Size ({settings.fontSize}px)
                  </label>
                  <input
                    type="range"
                    min={11}
                    max={20}
                    value={settings.fontSize}
                    onChange={(e) =>
                      void persistSettings({
                        ...settings,
                        fontSize: Number(e.target.value),
                      })
                    }
                    className="w-full accent-red-500 mt-1.5"
                  />
                </div>

                <div>
                  <label className="block text-xs font-mono text-fluxon-muted mb-1">
                    Editor Line Height ({(settings.editorLineHeight || 1.5).toFixed(1)})
                  </label>
                  <input
                    type="range"
                    min={1.2}
                    max={2.0}
                    step={0.1}
                    value={settings.editorLineHeight || 1.5}
                    onChange={(e) =>
                      void persistSettings({
                        ...settings,
                        editorLineHeight: Number(e.target.value),
                      })
                    }
                    className="w-full accent-red-500 mt-1.5"
                  />
                </div>
              </div>

              <div className="p-3 rounded bg-fluxon-bg border border-fluxon-border flex items-center justify-between">
                <span className="text-xs font-mono text-fluxon-text">
                  Enable Editor Font Ligatures (e.g. -&gt;, !=, &gt;=)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    void persistSettings({
                      ...settings,
                      editorLigatures: !(settings.editorLigatures ?? true),
                    })
                  }
                  className={`px-2.5 py-1 rounded text-[11px] font-mono border ${
                    settings.editorLigatures ?? true
                      ? "bg-fluxon-accent border-fluxon-accent text-white"
                      : "bg-fluxon-elevated border-fluxon-border text-fluxon-muted"
                  }`}
                >
                  {settings.editorLigatures ?? true ? "ON" : "OFF"}
                </button>
              </div>

              <div>
                <label className="block text-xs font-mono text-fluxon-muted mb-2">
                  Editor &amp; Terminal Monospace Font (1-Click Offline Cache)
                </label>
                <div className="divide-y divide-fluxon-border border border-fluxon-border rounded bg-fluxon-bg">
                  {MONO_FONTS.map((font) => {
                    const active = settings.fontFamily === font;
                    const busy = downloadingFont === font;
                    return (
                      <div
                        key={font}
                        className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                      >
                        <div>
                          <div
                            className="text-xs font-semibold text-fluxon-text"
                            style={{ fontFamily: `"${font}", monospace` }}
                          >
                            {font}
                          </div>
                          <div
                            className="text-[11px] text-fluxon-muted mt-0.5"
                            style={{ fontFamily: `"${font}", monospace` }}
                          >
                            void setup() {"{"} Serial.begin(115200); {"}"}
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => void handleDownloadAndApplyFont(font)}
                          disabled={downloadingFont !== null}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded text-xs font-medium shrink-0 ${
                            active
                              ? "bg-fluxon-surface border border-fluxon-accent text-fluxon-accent"
                              : "bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-fluxon-text"
                          }`}
                        >
                          {busy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : active ? (
                            <Check className="w-3.5 h-3.5" />
                          ) : (
                            <Download className="w-3.5 h-3.5" />
                          )}
                          <span>
                            {busy
                              ? "Caching..."
                              : active
                              ? "Active"
                              : "Download & Apply"}
                          </span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {tab === "dev" && (
            <div className="space-y-3">
              <div className="p-4 rounded bg-fluxon-bg border border-fluxon-border flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-fluxon-text">
                    Top Toolbar Style
                  </div>
                  <p className="text-xs text-fluxon-muted mt-0.5">
                    Switch between the compact Fusion-style{" "}
                    <span className="font-mono text-fluxon-text">Ribbon</span>{" "}
                    and the traditional{" "}
                    <span className="font-mono text-fluxon-text">Classic</span>{" "}
                    menu bar.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = toolbarMode === "ribbon" ? "classic" : "ribbon";
                    setToolbarMode(next);
                    try {
                      localStorage.setItem("fluxon:toolbar-mode", next);
                    } catch {
                      // ignore
                    }
                    window.dispatchEvent(
                      new CustomEvent("fluxon:toolbar-mode-changed", {
                        detail: next,
                      })
                    );
                  }}
                  className="px-3 py-1.5 rounded text-xs font-mono border bg-fluxon-elevated border-fluxon-border text-fluxon-text hover:border-fluxon-accent transition-colors shrink-0 uppercase"
                >
                  {toolbarMode}
                </button>
              </div>

              <div className="p-4 rounded bg-fluxon-bg border border-fluxon-border flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-fluxon-text">
                    Lite Mode for Low-End PCs
                  </div>
                  <p className="text-xs text-fluxon-muted mt-0.5">
                    Disables{" "}
                    <span className="font-mono text-fluxon-text">clangd</span>{" "}
                    C++ indexing (saves ~400MB–1GB RAM), Monaco visual effects,
                    and CSS blur/transitions.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleToggleLiteMode}
                  className={`px-3 py-1.5 rounded text-xs font-mono border transition-colors shrink-0 ${
                    settings.liteMode
                      ? "bg-fluxon-accent border-fluxon-accent text-white"
                      : "bg-fluxon-elevated border-fluxon-border text-fluxon-muted hover:text-fluxon-text"
                  }`}
                >
                  {settings.liteMode ? "ENABLED" : "DISABLED"}
                </button>
              </div>

              <div className="p-4 rounded bg-fluxon-bg border border-fluxon-border flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-fluxon-text">
                    Auto-Check for Updates
                  </div>
                  <p className="text-xs text-fluxon-muted mt-0.5">
                    Silently check GitHub Releases for new Fluxon versions 5
                    seconds after startup.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    void persistSettings({
                      ...settings,
                      autoCheckUpdates: !(settings.autoCheckUpdates ?? true),
                    })
                  }
                  className={`px-3 py-1.5 rounded text-xs font-mono border transition-colors shrink-0 ${
                    settings.autoCheckUpdates ?? true
                      ? "bg-fluxon-accent border-fluxon-accent text-white"
                      : "bg-fluxon-elevated border-fluxon-border text-fluxon-muted hover:text-fluxon-text"
                  }`}
                >
                  {settings.autoCheckUpdates ?? true ? "ENABLED" : "DISABLED"}
                </button>
              </div>

              <div className="p-4 rounded bg-fluxon-bg border border-fluxon-border flex items-center justify-between gap-4">
                <div>
                  <div className="text-xs font-semibold text-fluxon-text">
                    Mock Hardware Mode
                  </div>
                  <p className="text-xs text-fluxon-muted mt-0.5">
                    Simulate a connected microcontroller board and serial telemetry
                    without physical hardware plugged in.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleToggleMockHardware}
                  className={`px-3 py-1.5 rounded text-xs font-mono border transition-colors shrink-0 ${
                    settings.mockHardware
                      ? "bg-fluxon-accent border-fluxon-accent text-white"
                      : "bg-fluxon-elevated border-fluxon-border text-fluxon-muted hover:text-fluxon-text"
                  }`}
                >
                  {settings.mockHardware ? "ENABLED" : "DISABLED"}
                </button>
              </div>
            </div>
          )}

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

          <div className="pt-3 border-t border-fluxon-border flex items-center justify-between text-[11px] text-fluxon-muted">
            <span>Fluxon · Built by Probal Khanra</span>
            <span className="font-mono">Embedded Systems IDE</span>
          </div>
        </div>
      </div>
    </div>
  );
}
