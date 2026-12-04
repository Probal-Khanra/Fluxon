import { useEffect, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronRight,
  Download,
  GitBranch,
  Loader2,
  Package,
  Search,
  Trash2,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import { useProjectStore } from "@/store/useProjectStore";
import type { InstalledLibraryGroup, LibrarySearchResult } from "@/types";

export function LibraryManagerPanel() {
  const projectPath = useProjectStore((s) => s.projectPath);
  const projectMode = useProjectStore((s) => s.projectMode);

  const [tab, setTab] = useState<"search" | "installed">("search");
  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<LibrarySearchResult[]>([]);
  const [installedGroups, setInstalledGroups] = useState<InstalledLibraryGroup[]>([]);
  const [expandedDeps, setExpandedDeps] = useState<Record<string, boolean>>({});
  const [githubUrl, setGithubUrl] = useState("");
  const [installingPackages, setInstallingPackages] = useState<
    Record<string, boolean>
  >({});
  const [removingPackages, setRemovingPackages] = useState<
    Record<string, boolean>
  >({});
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadInstalled = async () => {
    if (!projectPath) return;
    try {
      const list = await tauriApi.libraries.listInstalledGrouped(projectPath);
      setInstalledGroups(list);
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
    if (!projectPath || installingPackages[libSpec]) return;
    setInstallingPackages((prev) => ({ ...prev, [libSpec]: true }));
    setError(null);
    try {
      await tauriApi.libraries.install(projectPath, libSpec);
      setStatusMsg(`Installed ${libSpec}`);
      await loadInstalled();
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setInstallingPackages((prev) => {
        const next = { ...prev };
        delete next[libSpec];
        return next;
      });
    }
  };

  const handleInstallGithub = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = githubUrl.trim();
    if (!url) return;
    setGithubUrl("");
    await handleInstall(url);
  };

  const handleUninstall = async (libName: string) => {
    if (!projectPath || removingPackages[libName]) return;
    setRemovingPackages((prev) => ({ ...prev, [libName]: true }));
    setError(null);
    try {
      await tauriApi.libraries.uninstall(projectPath, libName);
      setStatusMsg(`Removed ${libName}`);
      await loadInstalled();
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setRemovingPackages((prev) => {
        const next = { ...prev };
        delete next[libName];
        return next;
      });
    }
  };

  const toggleGroupExpand = (key: string) => {
    setExpandedDeps((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <div className="h-full w-full bg-fluxon-surface flex flex-col overflow-hidden">
      {/* Header */}
      <div className="h-9 px-3 border-b border-fluxon-border flex items-center justify-between shrink-0">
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
            className={`px-2 py-1 rounded text-[11px] font-mono transition-colors ${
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
            className={`px-2 py-1 rounded text-[11px] font-mono transition-colors ${
              tab === "installed"
                ? "bg-fluxon-elevated text-fluxon-text"
                : "text-fluxon-muted hover:text-fluxon-text"
            }`}
          >
            Installed ({installedGroups.length})
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-3 overflow-y-auto space-y-3 flex-1 select-text">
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
                disabled={!githubUrl.trim() || Boolean(installingPackages[githubUrl.trim()])}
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
                  const isInstalled = installedGroups.some(
                    (g) =>
                      g.name.toLowerCase() === lib.name.toLowerCase() ||
                      g.spec.toLowerCase().includes(lib.name.toLowerCase())
                  );
                  const isBusy = Boolean(installingPackages[spec]);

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
                        onClick={() => void handleInstall(spec)}
                        disabled={isBusy}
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
            {installedGroups.length === 0 ? (
              <div className="p-6 text-center text-xs font-mono text-fluxon-dim">
                No libraries listed in platformio.ini lib_deps yet.
              </div>
            ) : (
              installedGroups.map((group) => {
                const hasDeps = group.dependencies.length > 0;
                const isExpanded = Boolean(expandedDeps[group.spec]);
                const isRemoving = Boolean(removingPackages[group.spec]);

                return (
                  <div key={group.spec}>
                    <div
                      onDoubleClick={() => {
                        if (hasDeps) toggleGroupExpand(group.spec);
                      }}
                      className="px-3 py-2.5 flex items-center justify-between gap-2 hover:bg-fluxon-elevated/40"
                    >
                      <div className="flex items-center gap-1.5 min-w-0 flex-1">
                        {hasDeps ? (
                          <button
                            type="button"
                            onClick={() => toggleGroupExpand(group.spec)}
                            className="p-0.5 rounded hover:bg-fluxon-elevated text-fluxon-dim hover:text-fluxon-text shrink-0"
                          >
                            {isExpanded ? (
                              <ChevronDown className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronRight className="w-3.5 h-3.5" />
                            )}
                          </button>
                        ) : (
                          <span className="w-4 shrink-0" />
                        )}

                        <span className="text-xs font-mono text-fluxon-text truncate">
                          {group.spec}
                        </span>

                        {hasDeps && (
                          <button
                            type="button"
                            onClick={() => toggleGroupExpand(group.spec)}
                            className="px-1.5 py-0.5 rounded bg-fluxon-surface border border-fluxon-border text-[10px] font-mono text-fluxon-muted hover:text-fluxon-text shrink-0"
                          >
                            +{group.dependencies.length} dependencies
                          </button>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleUninstall(group.spec)}
                        disabled={isRemoving}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-[11px] text-fluxon-muted hover:text-fluxon-accent shrink-0"
                      >
                        {isRemoving ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Trash2 className="w-3 h-3" />
                        )}
                        <span>Remove</span>
                      </button>
                    </div>

                    {hasDeps && isExpanded && (
                      <div className="pl-9 pr-3 pb-2 space-y-1 bg-fluxon-surface/40 border-t border-fluxon-border/50">
                        {group.dependencies.map((dep) => (
                          <div
                            key={dep}
                            className="py-1 text-[11px] font-mono text-fluxon-muted flex items-center gap-2"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-fluxon-dim shrink-0" />
                            <span className="truncate">{dep}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })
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
