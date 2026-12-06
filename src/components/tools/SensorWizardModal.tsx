import { useEffect, useMemo, useState } from "react";
import { Cpu, Loader2, Plus, Search, Wand2, X } from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import { SENSOR_RECIPES, type SensorRecipe } from "@/data/sensorRecipes";
import {
  extractDefaultBoardPins,
  resolveBoardPinout,
  type DefaultBoardPins,
} from "@/services/boardPinouts";
import { useProjectStore } from "@/store/useProjectStore";
import type { HardwarePack } from "@/types";

interface SensorWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SensorWizardModal({ isOpen, onClose }: SensorWizardModalProps) {
  const projectPath = useProjectStore((s) => s.projectPath);
  const projectMode = useProjectStore((s) => s.projectMode);
  const activeTabPath = useProjectStore((s) => s.activeTabPath);
  const insertCodeAtCursor = useProjectStore((s) => s.insertCodeAtCursor);

  const [boardId, setBoardId] = useState<string | undefined>(undefined);
  const [packRecipes, setPackRecipes] = useState<SensorRecipe[]>([]);
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(SENSOR_RECIPES[0].id);
  const [paramValues, setParamValues] = useState<Record<string, string>>({});
  const [installLib, setInstallLib] = useState(true);
  const [installing, setInstalling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !projectPath || projectMode !== "cpp") return;
    let active = true;
    tauriApi.config
      .readPio(projectPath)
      .then((cfg) => {
        if (active) setBoardId(cfg.board);
      })
      .catch(() => {
        if (active) setBoardId(undefined);
      });
    return () => {
      active = false;
    };
  }, [isOpen, projectPath, projectMode]);

  useEffect(() => {
    if (!isOpen) return;
    tauriApi.packs
      .list()
      .then((packs: HardwarePack[]) => {
        const converted: SensorRecipe[] = [];
        for (const pack of packs) {
          for (const s of pack.sensors) {
            converted.push({
              id: s.id,
              name: s.name,
              category: (s.category as SensorRecipe["category"]) || "Environmental",
              bus: (s.bus as SensorRecipe["bus"]) || "GPIO",
              description: `${s.description} (${pack.name})`,
              libDep: s.libDep,
              params: s.params.map((p) => ({
                key: p.key,
                label: p.label,
                boardDefault: p.boardDefault as keyof DefaultBoardPins | undefined,
                literalDefault: p.literalDefault,
              })),
              generate: (kind, vals) => {
                const tpl =
                  kind === "micropython" && s.mpyTemplate
                    ? s.mpyTemplate
                    : s.cppTemplate;
                return tpl.replace(/\{\{(\w+)\}\}/g, (_, k) => vals[k] ?? "");
              },
            });
          }
        }
        setPackRecipes(converted);
      })
      .catch(() => setPackRecipes([]));
  }, [isOpen]);

  const allRecipes = useMemo(
    () => [...SENSOR_RECIPES, ...packRecipes],
    [packRecipes]
  );

  const defaultPins = useMemo(() => extractDefaultBoardPins(boardId), [boardId]);
  const boardPinout = useMemo(() => resolveBoardPinout(boardId), [boardId]);

  const filteredRecipes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return allRecipes;
    return allRecipes.filter(
      (r) =>
        r.name.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q) ||
        r.bus.toLowerCase().includes(q)
    );
  }, [search, allRecipes]);

  const selected: SensorRecipe =
    filteredRecipes.find((r) => r.id === selectedId) ??
    filteredRecipes[0] ??
    SENSOR_RECIPES[0];

  useEffect(() => {
    const initial: Record<string, string> = {};
    for (const p of selected.params) {
      if (p.boardDefault) {
        initial[p.key] = defaultPins[p.boardDefault];
      } else {
        initial[p.key] = p.literalDefault ?? "";
      }
    }
    setParamValues(initial);
    setError(null);
  }, [selected, defaultPins]);

  if (!isOpen) return null;

  const generatedCode = selected.generate(projectMode, paramValues);

  const handleInsert = async () => {
    setError(null);
    if (
      projectMode === "cpp" &&
      installLib &&
      selected.libDep &&
      projectPath
    ) {
      setInstalling(true);
      try {
        await tauriApi.libraries.install(projectPath, selected.libDep);
      } catch (err) {
        setError(formatTauriError(err));
        setInstalling(false);
        return;
      }
      setInstalling(false);
    }
    insertCodeAtCursor(generatedCode);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl bg-fluxon-surface border border-fluxon-border rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[86vh]">
        <div className="px-5 py-3.5 border-b border-fluxon-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Wand2 className="w-4 h-4 text-fluxon-accent" />
            <h2 className="text-sm font-semibold text-fluxon-text">
              Sensor & Peripheral Code Generator
            </h2>
            <span className="px-2 py-0.5 rounded bg-fluxon-elevated text-[10px] font-mono text-fluxon-muted flex items-center gap-1">
              <Cpu className="w-3 h-3" />
              {boardPinout.name}
            </span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 grid grid-cols-12 overflow-hidden min-h-[380px]">
          <div className="col-span-5 border-r border-fluxon-border flex flex-col overflow-hidden bg-fluxon-bg/40">
            <div className="p-2.5 border-b border-fluxon-border relative">
              <Search className="w-3.5 h-3.5 text-fluxon-dim absolute left-5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search sensors (BME280, OLED, Servo)..."
                className="w-full h-7 pl-8 pr-2.5 rounded bg-fluxon-bg border border-fluxon-border text-xs text-fluxon-text focus:outline-none focus:border-fluxon-accent"
              />
            </div>
            <div className="flex-1 overflow-y-auto divide-y divide-fluxon-border/60">
              {filteredRecipes.map((recipe) => {
                const active = recipe.id === selected.id;
                return (
                  <button
                    key={recipe.id}
                    type="button"
                    onClick={() => setSelectedId(recipe.id)}
                    className={`w-full text-left p-3 transition-colors ${
                      active
                        ? "bg-fluxon-elevated text-fluxon-text"
                        : "hover:bg-fluxon-elevated/40 text-fluxon-muted"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-fluxon-text truncate">
                        {recipe.name}
                      </span>
                      <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-fluxon-accent/15 text-fluxon-accent">
                        {recipe.bus}
                      </span>
                    </div>
                    <p className="text-[11px] text-fluxon-muted mt-1 line-clamp-2">
                      {recipe.description}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="col-span-7 flex flex-col overflow-hidden bg-fluxon-bg">
            <div className="p-3.5 border-b border-fluxon-border bg-fluxon-surface/50 space-y-2.5">
              <div className="grid grid-cols-3 gap-2">
                {selected.params.map((p) => (
                  <div key={p.key}>
                    <label className="block text-[10px] font-medium text-fluxon-muted mb-1">
                      {p.label}
                    </label>
                    <input
                      type="text"
                      value={paramValues[p.key] ?? ""}
                      onChange={(e) =>
                        setParamValues((prev) => ({
                          ...prev,
                          [p.key]: e.target.value,
                        }))
                      }
                      className="w-full h-7 px-2 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                    />
                  </div>
                ))}
              </div>
              {projectMode === "cpp" && selected.libDep && (
                <label className="flex items-center gap-2 text-[11px] text-fluxon-muted cursor-pointer">
                  <input
                    type="checkbox"
                    checked={installLib}
                    onChange={(e) => setInstallLib(e.target.checked)}
                    className="rounded border-fluxon-border"
                  />
                  <span>
                    Install PlatformIO library:{" "}
                    <code className="text-fluxon-accent font-mono">
                      {selected.libDep}
                    </code>
                  </span>
                </label>
              )}
              {error && (
                <div className="px-2.5 py-1.5 rounded bg-fluxon-error/15 border border-fluxon-error/40 text-[11px] text-fluxon-error">
                  {error}
                </div>
              )}
            </div>

            <pre className="flex-1 p-4 text-[11px] font-mono text-fluxon-text overflow-auto leading-relaxed">
              <code>{generatedCode}</code>
            </pre>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-fluxon-border flex items-center justify-between bg-fluxon-surface">
          <span className="text-[11px] text-fluxon-dim">
            {activeTabPath
              ? `Auto-filled from ${boardPinout.name} pinout (${projectMode === "micropython" ? "MicroPython" : "Arduino C++"})`
              : "Open a file in the editor to insert generated code"}
          </span>
          <button
            type="button"
            disabled={!activeTabPath || installing}
            onClick={handleInsert}
            className="h-8 px-4 rounded bg-fluxon-accent hover:bg-fluxon-accent-hover disabled:opacity-50 text-fluxon-bg font-semibold text-xs flex items-center gap-1.5"
          >
            {installing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Plus className="w-3.5 h-3.5" />
            )}
            {installing ? "Installing Library..." : "Insert at Cursor"}
          </button>
        </div>
      </div>
    </div>
  );
}
