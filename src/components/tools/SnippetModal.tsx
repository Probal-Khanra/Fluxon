import { useState } from "react";
import { Code2, Plus, X } from "lucide-react";
import { HW_SNIPPETS } from "@/data/hwSnippets";
import { useProjectStore } from "@/store/useProjectStore";

interface SnippetModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SnippetModal({ isOpen, onClose }: SnippetModalProps) {
  const projectMode = useProjectStore((s) => s.projectMode);
  const activeTabPath = useProjectStore((s) => s.activeTabPath);
  const insertCodeAtCursor = useProjectStore((s) => s.insertCodeAtCursor);
  const [selectedId, setSelectedId] = useState(HW_SNIPPETS[0].id);

  if (!isOpen) return null;

  const selected =
    HW_SNIPPETS.find((s) => s.id === selectedId) ?? HW_SNIPPETS[0];

  const handleInsert = () => {
    insertCodeAtCursor(selected.code);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-3xl bg-fluxon-surface border border-fluxon-border rounded-lg shadow-2xl overflow-hidden flex flex-col max-h-[82vh]">
        <div className="px-5 py-3.5 border-b border-fluxon-border flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Code2 className="w-4 h-4 text-fluxon-accent" />
            <h2 className="text-sm font-semibold text-fluxon-text">
              Offline Hardware Snippet Vault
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

        <div className="flex-1 grid grid-cols-12 overflow-hidden min-h-[340px]">
          <div className="col-span-5 border-r border-fluxon-border overflow-y-auto divide-y divide-fluxon-border/60 bg-fluxon-bg/40">
            {HW_SNIPPETS.map((snippet) => {
              const active = snippet.id === selected.id;
              const matchesMode =
                (projectMode === "micropython" && snippet.language === "python") ||
                (projectMode === "cpp" && snippet.language === "cpp");
              return (
                <button
                  key={snippet.id}
                  type="button"
                  onClick={() => setSelectedId(snippet.id)}
                  className={`w-full text-left p-3 transition-colors ${
                    active
                      ? "bg-fluxon-elevated text-fluxon-text"
                      : "hover:bg-fluxon-elevated/40 text-fluxon-muted"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-fluxon-text truncate">
                      {snippet.title}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                        matchesMode
                          ? "bg-fluxon-accent/15 text-fluxon-accent"
                          : "bg-fluxon-surface text-fluxon-dim"
                      }`}
                    >
                      {snippet.language}
                    </span>
                  </div>
                  <p className="text-[11px] text-fluxon-muted mt-1 line-clamp-2">
                    {snippet.description}
                  </p>
                </button>
              );
            })}
          </div>

          <div className="col-span-7 flex flex-col overflow-hidden bg-fluxon-bg">
            <pre className="flex-1 p-4 overflow-auto text-xs font-mono text-fluxon-text whitespace-pre">
              {selected.code}
            </pre>
            <div className="px-4 py-3 border-t border-fluxon-border bg-fluxon-surface flex items-center justify-between">
              <span className="text-[11px] font-mono text-fluxon-muted">
                {activeTabPath
                  ? "Inserts at active Monaco cursor"
                  : "Open a file in Editor first"}
              </span>
              <button
                type="button"
                onClick={handleInsert}
                disabled={!activeTabPath}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-fluxon-accent hover:bg-fluxon-accentHover disabled:opacity-40 text-white text-xs font-medium"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Insert at Cursor</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
