import { useMemo, useState } from "react";
import { BookOpen, FolderOpen, Loader2, Play, Search, X } from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import { BUILTIN_EXAMPLES, type BuiltinExample } from "@/data/examples";
import { useProjectStore } from "@/store/useProjectStore";

interface ExamplesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const CATEGORIES = ["All", "Basics", "Connectivity", "Power & BLE", "MicroPython"] as const;

export function ExamplesModal({ isOpen, onClose }: ExamplesModalProps) {
  const loadProject = useProjectStore((s) => s.loadProject);

  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("All");
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(BUILTIN_EXAMPLES[0].id);
  const [board, setBoard] = useState(BUILTIN_EXAMPLES[0].defaultBoard);
  const [projectName, setProjectName] = useState(`example-${BUILTIN_EXAMPLES[0].id}`);
  const [parentDir, setParentDir] = useState("");
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return BUILTIN_EXAMPLES.filter((ex) => {
      if (category !== "All" && ex.category !== category) return false;
      if (!q) return true;
      return (
        ex.title.toLowerCase().includes(q) ||
        ex.description.toLowerCase().includes(q) ||
        ex.category.toLowerCase().includes(q)
      );
    });
  }, [category, search]);

  if (!isOpen) return null;

  const selected: BuiltinExample =
    filtered.find((e) => e.id === selectedId) ?? filtered[0] ?? BUILTIN_EXAMPLES[0];

  const handleSelectExample = (ex: BuiltinExample) => {
    setSelectedId(ex.id);
    setProjectName(`example-${ex.id}`);
    setBoard(ex.defaultBoard);
    setError(null);
  };

  const handlePickFolder = async () => {
    const picked = await tauriApi.dialogs.pickFolder("Select Parent Directory for Example");
    if (picked) {
      setParentDir(picked);
      setError(null);
    }
  };

  const handleCreateExample = async () => {
    if (!projectName.trim()) {
      setError("Please enter a project name.");
      return;
    }
    if (!parentDir.trim()) {
      setError("Please select a parent folder.");
      return;
    }
    setCreating(true);
    setError(null);
    try {
      const created = await tauriApi.project.create({
        name: projectName.trim(),
        parentDir: parentDir.trim(),
        kind: selected.kind,
        board: board.trim() || selected.defaultBoard,
        framework: selected.framework,
      });

      const sep = created.path.includes("\\") ? "\\" : "/";
      const targetFile =
        selected.kind === "micropython"
          ? `${created.path}${sep}main.py`
          : `${created.path}${sep}src${sep}main.cpp`;
      await tauriApi.project.writeFile(targetFile, selected.code);

      await loadProject(created);
      onClose();
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl bg-fluxon-surface border border-fluxon-border rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[86vh]">
        <div className="px-5 py-3.5 border-b border-fluxon-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-4 h-4 text-fluxon-accent" />
            <h2 className="text-sm font-semibold text-fluxon-text">
              Built-in Examples Browser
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

        <div className="px-4 py-2.5 border-b border-fluxon-border flex flex-wrap items-center gap-2 bg-fluxon-bg/40">
          <div className="flex items-center gap-1.5 flex-wrap">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategory(cat)}
                className={`px-2.5 py-1 rounded text-xs transition-colors ${
                  category === cat
                    ? "bg-fluxon-accent text-fluxon-bg font-semibold"
                    : "bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
          <div className="ml-auto relative w-56">
            <Search className="w-3.5 h-3.5 text-fluxon-dim absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search examples..."
              className="w-full h-7 pl-8 pr-2.5 rounded bg-fluxon-bg border border-fluxon-border text-xs text-fluxon-text focus:outline-none focus:border-fluxon-accent"
            />
          </div>
        </div>

        <div className="flex-1 grid grid-cols-12 overflow-hidden min-h-[360px]">
          <div className="col-span-5 border-r border-fluxon-border overflow-y-auto divide-y divide-fluxon-border/60 bg-fluxon-bg/30">
            {filtered.map((ex) => {
              const active = ex.id === selected.id;
              return (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => handleSelectExample(ex)}
                  className={`w-full text-left p-3 transition-colors ${
                    active
                      ? "bg-fluxon-elevated text-fluxon-text"
                      : "hover:bg-fluxon-elevated/40 text-fluxon-muted"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-fluxon-text truncate">
                      {ex.title}
                    </span>
                    <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-fluxon-accent/15 text-fluxon-accent">
                      {ex.kind === "micropython" ? "py" : "cpp"}
                    </span>
                  </div>
                  <p className="text-[11px] text-fluxon-muted mt-1 line-clamp-2">
                    {ex.description}
                  </p>
                </button>
              );
            })}
            {filtered.length === 0 && (
              <div className="p-6 text-center text-xs text-fluxon-dim">
                No examples match your filter.
              </div>
            )}
          </div>

          <div className="col-span-7 flex flex-col overflow-hidden bg-fluxon-bg">
            <div className="px-4 py-2.5 border-b border-fluxon-border bg-fluxon-surface/50 flex items-center justify-between">
              <div className="text-xs font-semibold text-fluxon-text">
                {selected.title}
              </div>
              <span className="text-[11px] text-fluxon-dim font-mono">
                {selected.category} · {selected.framework}
              </span>
            </div>
            <pre className="flex-1 p-4 text-[11px] font-mono text-fluxon-text overflow-auto leading-relaxed">
              <code>{selected.code}</code>
            </pre>
          </div>
        </div>

        <div className="px-5 py-3 border-t border-fluxon-border bg-fluxon-surface flex flex-col gap-2.5">
          {error && (
            <div className="px-3 py-1.5 rounded bg-fluxon-error/15 border border-fluxon-error/40 text-xs text-fluxon-error">
              {error}
            </div>
          )}
          <div className="grid grid-cols-12 gap-2.5 items-end">
            <div className="col-span-3">
              <label className="block text-[11px] text-fluxon-muted mb-1">
                Target Board ID
              </label>
              <input
                type="text"
                value={board}
                onChange={(e) => setBoard(e.target.value)}
                className="w-full h-8 px-2.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text focus:outline-none focus:border-fluxon-accent"
              />
            </div>
            <div className="col-span-3">
              <label className="block text-[11px] text-fluxon-muted mb-1">
                Project Name
              </label>
              <input
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                className="w-full h-8 px-2.5 rounded bg-fluxon-bg border border-fluxon-border text-xs text-fluxon-text focus:outline-none focus:border-fluxon-accent"
              />
            </div>
            <div className="col-span-4">
              <label className="block text-[11px] text-fluxon-muted mb-1">
                Parent Folder
              </label>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={parentDir}
                  onChange={(e) => setParentDir(e.target.value)}
                  placeholder="Select folder..."
                  className="flex-1 h-8 px-2.5 rounded bg-fluxon-bg border border-fluxon-border text-xs text-fluxon-text focus:outline-none focus:border-fluxon-accent"
                />
                <button
                  type="button"
                  onClick={handlePickFolder}
                  className="h-8 px-2.5 rounded bg-fluxon-elevated hover:bg-fluxon-border text-xs text-fluxon-text flex items-center gap-1"
                >
                  <FolderOpen className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="col-span-2 flex justify-end">
              <button
                type="button"
                onClick={handleCreateExample}
                disabled={creating}
                className="w-full h-8 px-3 rounded bg-fluxon-accent hover:bg-fluxon-accent-hover disabled:opacity-50 text-fluxon-bg font-semibold text-xs flex items-center justify-center gap-1.5"
              >
                {creating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Play className="w-3.5 h-3.5" />
                )}
                Open
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
