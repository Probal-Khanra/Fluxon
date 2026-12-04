import { useEffect, useState } from "react";
import {
  Check,
  Download,
  GitBranch,
  Loader2,
  Package,
  Search,
  Trash2,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import { useProjectStore } from "@/store/useProjectStore";
import type { LibrarySearchResult } from "@/types";

export function LibraryManagerPanel() {
  const projectPath = useProjectStore((s) => s.projectPath);
  const projectMode = useProjectStore((s) => s.projectMode);

  const [tab, setTab] = useState<"search" | "installed">("search");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<LibrarySearchResult[]>([]);
  const [installed, setInstalled] = useState<string[]>([]);
  const [githubUrl, setGithubUrl] = useState("");
  const [busySpec, setBusySpec] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadInstalled = async () => {
    if (!projectPath) return;
    try {
      const list = await tauriApi.libraries.listInstalled(projectPath);
      setInstalled(list);
    } catch (err) {
      setError(formatTauriError(err));
    }
  };

  useEffect(() => {
    if (projectPath && projectMode === "cpp") {
      setError(null);
      setStatusMsg(null);
      void loadInstalled();
    }
  }, [projectPath, projectMode]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!query.trim()) return;
    setSearching(true);
    setError(null);
    setStatusMsg(null);
    try {
      const list = await tauriApi.libraries.search(query.trim());
      setResults(list);
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setSearching(false);
    }
  };

  const handleInstall = async (libSpec: string) => {
    if (!projectPath) return;
    setBusySpec(libSpec);
    setError(null);
    setStatusMsg(null);
    try {
      await tauriApi.libraries.install(projectPath, libSpec);
      setStatusMsg(`Installed ${libSpec}`);
      await loadInstalled();
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setBusySpec(null);
    }
  };

  const handleInstallGithub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!githubUrl.trim()) return;
    await handleInstall(githubUrl.trim());
    setGithubUrl("");
  };

  const handleUninstall = async (libName: string) => {
    if (!projectPath) return;
    setBusySpec(libName);
    setError(null);
    setStatusMsg(null);
    try {
      await tauriApi.libraries.uninstall(projectPath, libName);
      setStatusMsg(`Removed ${libName}`);
      await loadInstalled();
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setBusySpec(null);
    }
  };

  return (
    <div className="h-full w-full bg-fluxon-surface flex flex-col overflow-hidden">
      {/* Header */}
      <div className="h-9 px-4 border-b border-fluxon-border flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <Package className="w-3.5 h-3.5 text-fluxon-accent" />
          <span className="text-xs font-semibold text-fluxon-text">
            Library Manager
          </span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setTab("search")}
            className={`px-2.5 py-1 rounded text-[11px] font-mono transition-colors ${
              tab === "search"
                ? "bg-fluxon-elevated text-fluxon-text"
                : "text-fluxon-muted hover:text-fluxon-text"
            }`}
          >
            Registry
          </button>
          <button
            type="button"
            onClick={() => setTab("installed")}
            className={`px-2.5 py-1 rounded text-[11px] font-mono transition-colors ${
              tab === "installed"
                ? "bg-fluxon-elevated text-fluxon-text"
                : "text-fluxon-muted hover:text-fluxon-text"
            }`}
          >
            Installed ({installed.length})
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-4 overflow-y-auto space-y-3 flex-1">
        {projectMode !== "cpp" ? (
          <div className="p-4 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-muted">
            PlatformIO Library Manager is only available for C++ projects.
          </div>
        ) : tab === "search" ? (
          <>
            <form onSubmit={handleSearch} className="flex gap-2">
              <div className="relative flex-1">
                <Search className="w-3.5 h-3.5 text-fluxon-dim absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search registry (e.g. FastLED, ArduinoJson)..."
                  className="w-full pl-8 pr-3 py-1.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text placeholder:text-fluxon-dim focus:outline-none focus:border-fluxon-accent"
                />
              </div>
              <button
                type="submit"
                disabled={searching}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-fluxon-accent hover:bg-fluxon-accentHover disabled:opacity-50 text-xs font-medium text-white"
              >
                {searching && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>Search</span>
              </button>
            </form>

            <form
              onSubmit={handleInstallGithub}
              className="p-2.5 rounded bg-fluxon-bg border border-fluxon-border flex items-center gap-2"
            >
              <GitBranch className="w-3.5 h-3.5 text-fluxon-muted shrink-0" />
              <input
                type="text"
                value={githubUrl}
                onChange={(e) => setGithubUrl(e.target.value)}
                placeholder="GitHub URL (https://github.com/user/repo.git)"
                className="flex-1 bg-transparent text-xs font-mono text-fluxon-text placeholder:text-fluxon-dim focus:outline-none min-w-0"
              />
              <button
                type="submit"
                disabled={busySpec !== null || !githubUrl.trim()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-fluxon-elevated hover:bg-fluxon-border disabled:opacity-40 border border-fluxon-border text-[11px] font-medium text-fluxon-text shrink-0"
              >
                <Download className="w-3 h-3" />
                <span>Add URL</span>
              </button>
            </form>

            <div className="divide-y divide-fluxon-border border border-fluxon-border rounded bg-fluxon-bg">
              {results.length === 0 ? (
                <div className="p-6 text-center text-xs font-mono text-fluxon-dim">
                  {searching
                    ? "Querying PlatformIO registry..."
                    : "Enter a library name above to search."}
                </div>
              ) : (
                results.map((lib) => {
                  const spec = lib.owner
                    ? `${lib.owner}/${lib.name}`
                    : lib.name;
                  const isInstalled = installed.some((i) =>
                    i.toLowerCase().includes(lib.name.toLowerCase())
                  );
                  const isBusy = busySpec === spec;

                  return (
                    <div
                      key={`${spec}-${lib.version}`}
                      className="p-3 flex items-start justify-between gap-3 hover:bg-fluxon-elevated/40"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-semibold text-fluxon-text">
                            {lib.name}
                          </span>
                          {lib.owner && (
                            <span className="text-[11px] font-mono text-fluxon-muted">
                              by {lib.owner}
                            </span>
                          )}
                          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-fluxon-surface border border-fluxon-border text-fluxon-muted">
                            v{lib.version}
                          </span>
                        </div>
                        <p className="text-[11px] text-fluxon-muted mt-1 line-clamp-2">
                          {lib.description || "No description provided."}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleInstall(spec)}
                        disabled={busySpec !== null}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium shrink-0 transition-colors ${
                          isInstalled
                            ? "bg-fluxon-surface border border-fluxon-border text-fluxon-success"
                            : "bg-fluxon-accent hover:bg-fluxon-accentHover text-white"
                        }`}
                      >
                        {isBusy ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : isInstalled ? (
                          <Check className="w-3 h-3" />
                        ) : (
                          <Download className="w-3 h-3" />
                        )}
                        <span>
                          {isBusy
                            ? "Installing..."
                            : isInstalled
                            ? "Installed"
                            : "Install"}
                        </span>
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </>
        ) : (
          <div className="divide-y divide-fluxon-border border border-fluxon-border rounded bg-fluxon-bg">
            {installed.length === 0 ? (
              <div className="p-6 text-center text-xs font-mono text-fluxon-dim">
                No libraries listed in platformio.ini lib_deps yet.
              </div>
            ) : (
              installed.map((lib) => (
                <div
                  key={lib}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <span className="text-xs font-mono text-fluxon-text truncate">
                    {lib}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleUninstall(lib)}
                    disabled={busySpec !== null}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-[11px] text-fluxon-muted hover:text-fluxon-accent"
                  >
                    {busySpec === lib ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <Trash2 className="w-3 h-3" />
                    )}
                    <span>Remove</span>
                  </button>
                </div>
              ))
            )}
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
      </div>
    </div>
  );
}
