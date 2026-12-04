import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Cpu,
  FileCode2,
  FilePlus,
  Folder,
  FolderOpen,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import { useProjectStore } from "@/store/useProjectStore";
import type { FileNode, MpyFileEntry } from "@/types";

interface TreeItemProps {
  node: FileNode;
  depth: number;
  activeTabPath: string | null;
  onSelectFile: (node: FileNode) => void;
  onDeleteNode: (node: FileNode) => void;
}

function TreeItem({
  node,
  depth,
  activeTabPath,
  onSelectFile,
  onDeleteNode,
}: TreeItemProps) {
  const [expanded, setExpanded] = useState(depth < 1);
  const isSelected = !node.isDir && node.path === activeTabPath;

  const handleClick = () => {
    if (node.isDir) {
      setExpanded((prev) => !prev);
    } else {
      onSelectFile(node);
    }
  };

  return (
    <div>
      <div
        className={`group flex items-center justify-between pr-2 py-1 cursor-pointer text-xs select-none transition-colors ${
          isSelected
            ? "bg-fluxon-accent/15 text-fluxon-text"
            : "text-fluxon-muted hover:bg-fluxon-elevated/70 hover:text-fluxon-text"
        }`}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
        onClick={handleClick}
      >
        <div className="flex items-center gap-1.5 min-w-0">
          {node.isDir ? (
            <>
              {expanded ? (
                <ChevronDown className="w-3.5 h-3.5 shrink-0 text-fluxon-dim" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 shrink-0 text-fluxon-dim" />
              )}
              {expanded ? (
                <FolderOpen className="w-3.5 h-3.5 shrink-0 text-fluxon-accent" />
              ) : (
                <Folder className="w-3.5 h-3.5 shrink-0 text-fluxon-muted" />
              )}
            </>
          ) : (
            <>
              <span className="w-3.5 shrink-0" />
              <FileCode2
                className={`w-3.5 h-3.5 shrink-0 ${
                  isSelected ? "text-fluxon-accent" : "text-fluxon-dim"
                }`}
              />
            </>
          )}
          <span className="truncate font-mono text-[12px]">{node.name}</span>
        </div>

        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onDeleteNode(node);
          }}
          title={`Delete ${node.name}`}
          className="opacity-0 group-hover:opacity-100 p-0.5 rounded hover:bg-fluxon-border text-fluxon-dim hover:text-fluxon-accent transition-opacity"
        >
          <Trash2 className="w-3 h-3" />
        </button>
      </div>

      {node.isDir && expanded && node.children && (
        <div>
          {node.children.map((child) => (
            <TreeItem
              key={child.path}
              node={child}
              depth={depth + 1}
              activeTabPath={activeTabPath}
              onSelectFile={onSelectFile}
              onDeleteNode={onDeleteNode}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function FileTree() {
  const projectPath = useProjectStore((s) => s.projectPath);
  const projectMode = useProjectStore((s) => s.projectMode);
  const selectedPort = useProjectStore((s) => s.selectedPort);
  const fileTree = useProjectStore((s) => s.fileTree);
  const activeTabPath = useProjectStore((s) => s.activeTabPath);
  const openFile = useProjectStore((s) => s.openFile);
  const closeTab = useProjectStore((s) => s.closeTab);
  const refreshFileTree = useProjectStore((s) => s.refreshFileTree);

  const [creatingFile, setCreatingFile] = useState(false);
  const [newFileName, setNewFileName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const [onBoardOpen, setOnBoardOpen] = useState(true);
  const [onBoardFiles, setOnBoardFiles] = useState<MpyFileEntry[]>([]);
  const [loadingOnBoard, setLoadingOnBoard] = useState(false);
  const [onBoardError, setOnBoardError] = useState<string | null>(null);

  const refreshOnBoardFiles = async () => {
    if (!selectedPort) {
      setOnBoardError("Select a COM port first");
      return;
    }
    setLoadingOnBoard(true);
    setOnBoardError(null);
    try {
      const files = await tauriApi.mpy.listFiles(selectedPort);
      setOnBoardFiles(files);
    } catch (err) {
      setOnBoardError(formatTauriError(err));
    } finally {
      setLoadingOnBoard(false);
    }
  };

  const handleCreateFile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectPath || !newFileName.trim()) return;
    setError(null);

    const sep = projectPath.includes("\\") ? "\\" : "/";
    const cleanRel = newFileName.trim().replace(/^[/\\]+/, "");
    const targetPath = `${projectPath}${sep}${cleanRel}`;

    try {
      await tauriApi.project.createFile(targetPath);
      setNewFileName("");
      setCreatingFile(false);
      await refreshFileTree();
      const baseName = cleanRel.split(/[/\\]/).pop() || cleanRel;
      await openFile(targetPath, baseName);
    } catch (err) {
      setError(formatTauriError(err));
    }
  };

  const handleDeleteNode = async (node: FileNode) => {
    setError(null);
    try {
      await tauriApi.project.deleteFile(node.path);
      closeTab(node.path);
      await refreshFileTree();
    } catch (err) {
      setError(formatTauriError(err));
    }
  };

  return (
    <div className="h-full w-full bg-fluxon-surface flex flex-col overflow-hidden">
      <div className="h-8 px-3 border-b border-fluxon-border flex items-center justify-between shrink-0">
        <span className="text-[11px] font-mono uppercase tracking-wider text-fluxon-muted font-semibold">
          Explorer
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setCreatingFile((prev) => !prev);
              setError(null);
            }}
            title="New File (e.g. src/helper.h)"
            className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
          >
            <FilePlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => void refreshFileTree()}
            title="Refresh Explorer"
            className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {creatingFile && (
        <form
          onSubmit={handleCreateFile}
          className="p-2 border-b border-fluxon-border bg-fluxon-bg/60"
        >
          <input
            type="text"
            autoFocus
            value={newFileName}
            onChange={(e) => setNewFileName(e.target.value)}
            placeholder="src/new_file.h"
            onKeyDown={(e) => {
              if (e.key === "Escape") setCreatingFile(false);
            }}
            className="w-full px-2 py-1 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text placeholder:text-fluxon-dim focus:outline-none focus:border-fluxon-accent"
          />
        </form>
      )}

      {error && (
        <div className="px-2.5 py-1.5 text-[11px] font-mono text-fluxon-accent bg-fluxon-accent/10 border-b border-fluxon-accent/30">
          {error}
        </div>
      )}

      <div className="flex-1 overflow-y-auto py-1">
        {fileTree.length === 0 ? (
          <div className="p-4 text-xs text-fluxon-dim font-mono text-center">
            No files found
          </div>
        ) : (
          fileTree.map((node) => (
            <TreeItem
              key={node.path}
              node={node}
              depth={0}
              activeTabPath={activeTabPath}
              onSelectFile={(n) => void openFile(n.path, n.name)}
              onDeleteNode={(n) => void handleDeleteNode(n)}
            />
          ))
        )}
      </div>

      {/* MicroPython On-Board Files */}
      {projectMode === "micropython" && (
        <div className="border-t border-fluxon-border flex flex-col max-h-48 shrink-0">
          <div
            onClick={() => setOnBoardOpen((prev) => !prev)}
            className="h-8 px-3 flex items-center justify-between cursor-pointer hover:bg-fluxon-elevated/60 select-none"
          >
            <div className="flex items-center gap-1.5">
              {onBoardOpen ? (
                <ChevronDown className="w-3.5 h-3.5 text-fluxon-dim" />
              ) : (
                <ChevronRight className="w-3.5 h-3.5 text-fluxon-dim" />
              )}
              <Cpu className="w-3.5 h-3.5 text-fluxon-accent" />
              <span className="text-[11px] font-mono uppercase tracking-wider text-fluxon-muted font-semibold">
                On-Board Files
              </span>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void refreshOnBoardFiles();
              }}
              title="List files on MicroPython board"
              className="p-1 rounded hover:bg-fluxon-border text-fluxon-muted hover:text-fluxon-text"
            >
              {loadingOnBoard ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <RefreshCw className="w-3 h-3" />
              )}
            </button>
          </div>

          {onBoardOpen && (
            <div className="overflow-y-auto px-3 pb-2 space-y-1">
              {onBoardError ? (
                <div className="text-[11px] font-mono text-fluxon-accent py-1">
                  {onBoardError}
                </div>
              ) : onBoardFiles.length === 0 ? (
                <div className="text-[11px] font-mono text-fluxon-dim py-1">
                  Click refresh to inspect board flash
                </div>
              ) : (
                onBoardFiles.map((f) => (
                  <div
                    key={f.name}
                    className="flex items-center justify-between text-[11px] font-mono text-fluxon-muted py-0.5"
                  >
                    <span className="truncate">{f.name}</span>
                    {f.size !== null && (
                      <span className="text-fluxon-dim">{f.size}B</span>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
