import { useEffect, useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Cpu,
  Eye,
  EyeOff,
  FileCode2,
  FilePlus,
  Folder,
  FolderOpen,
  FolderPlus,
  Loader2,
  RefreshCw,
  Trash2,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import { useAppStore } from "@/store/useAppStore";
import { useProjectStore } from "@/store/useProjectStore";
import type { FileNode, MpyFileEntry } from "@/types";

interface TreeItemProps {
  node: FileNode;
  depth: number;
  activeTabPath: string | null;
  selectedFolderPath: string | null;
  renamingPath: string | null;
  renameValue: string;
  onRenameChange: (val: string) => void;
  onRenameSubmit: (node: FileNode) => void;
  onRenameCancel: () => void;
  onSelectFile: (node: FileNode) => void;
  onSelectFolder: (node: FileNode) => void;
  onDeleteNode: (node: FileNode) => void;
  onContextMenu: (e: React.MouseEvent, node: FileNode) => void;
  gitStatusMap: Map<string, string>;
  projectPath: string | null;
  draggedPath: string | null;
  dropTargetDir: string | null;
  onDragStartEntry: (path: string) => void;
  onDragEndEntry: () => void;
  onDragOverDir: (e: React.DragEvent, dirPath: string) => void;
  onDragLeaveDir: (dirPath: string) => void;
  onDropOnDir: (e: React.DragEvent, dirPath: string) => void;
}

function TreeItem({
  node,
  depth,
  activeTabPath,
  selectedFolderPath,
  renamingPath,
  renameValue,
  onRenameChange,
  onRenameSubmit,
  onRenameCancel,
  onSelectFile,
  onSelectFolder,
  onDeleteNode,
  onContextMenu,
  gitStatusMap,
  projectPath,
  draggedPath,
  dropTargetDir,
  onDragStartEntry,
  onDragEndEntry,
  onDragOverDir,
  onDragLeaveDir,
  onDropOnDir,
}: TreeItemProps) {
  const [expanded, setExpanded] = useState(
    depth === 0 && node.isDir && node.name.toLowerCase() === "src"
  );
  const isFileSelected = !node.isDir && node.path === activeTabPath;
  const isFolderSelected = node.isDir && node.path === selectedFolderPath;
  const isRenaming = renamingPath === node.path;
  const isDropTarget = node.isDir && dropTargetDir === node.path;
  const isDragging = draggedPath === node.path;

  const gitBadge = (() => {
    if (node.isDir || !projectPath) return null;
    const rel = node.path
      .slice(projectPath.length)
      .replace(/^[/\\]+/, "")
      .replace(/\\/g, "/");
    return gitStatusMap.get(rel) ?? null;
  })();

  const handleClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (node.isDir) {
      setExpanded((prev) => !prev);
      onSelectFolder(node);
    } else {
      onSelectFile(node);
    }
  };

  return (
    <div>
      <div
        draggable={!isRenaming}
        onDragStart={(e) => {
          e.stopPropagation();
          e.dataTransfer.effectAllowed = "move";
          e.dataTransfer.setData("text/plain", node.path);
          onDragStartEntry(node.path);
        }}
        onDragEnd={() => onDragEndEntry()}
        onDragOver={(e) => {
          if (node.isDir) {
            onDragOverDir(e, node.path);
          }
        }}
        onDragLeave={() => {
          if (node.isDir) {
            onDragLeaveDir(node.path);
          }
        }}
        onDrop={(e) => {
          if (node.isDir) {
            onDropOnDir(e, node.path);
          }
        }}
        className={`group flex items-center justify-between pr-2 py-1 cursor-pointer text-xs select-none transition-colors border-l-2 ${
          isDropTarget
            ? "bg-[#38bdf8]/15 border-[#38bdf8] ring-1 ring-inset ring-[#38bdf8]/60 text-fluxon-text"
            : isFileSelected
            ? "bg-fluxon-accent/15 border-fluxon-accent text-fluxon-text"
            : isFolderSelected
            ? "bg-fluxon-accent/10 border-fluxon-accent/70 text-fluxon-text"
            : "border-transparent text-fluxon-muted hover:bg-fluxon-elevated/70 hover:text-fluxon-text"
        } ${isDragging ? "opacity-50" : ""}`}
        style={{ paddingLeft: `${depth * 12 + 8}px` }}
        onClick={handleClick}
        onContextMenu={(e) => onContextMenu(e, node)}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-1">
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
                  isFileSelected ? "text-fluxon-accent" : "text-fluxon-dim"
                }`}
              />
            </>
          )}
          {isRenaming ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                onRenameSubmit(node);
              }}
              onClick={(e) => e.stopPropagation()}
              className="flex-1 min-w-0"
            >
              <input
                type="text"
                autoFocus
                value={renameValue}
                onChange={(e) => onRenameChange(e.target.value)}
                onFocus={(e) => e.target.select()}
                onMouseDown={(e) => e.stopPropagation()}
                onBlur={onRenameCancel}
                onKeyDown={(e) => {
                  if (e.key === "Escape") onRenameCancel();
                }}
                className="w-full px-1.5 py-0.5 rounded bg-fluxon-bg border border-fluxon-accent text-[12px] font-mono text-fluxon-text focus:outline-none"
              />
            </form>
          ) : (
            <span className="truncate font-mono text-[12px]">{node.name}</span>
          )}
        </div>

        {!isRenaming && (
          <div className="flex items-center gap-1 shrink-0">
            {gitBadge && (
              <span
                className={`text-[10px] font-mono font-bold ${
                  gitBadge === "M"
                    ? "text-amber-400"
                    : gitBadge === "D"
                    ? "text-fluxon-error"
                    : "text-fluxon-success"
                }`}
              >
                {gitBadge}
              </span>
            )}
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
        )}
      </div>

      {node.isDir && expanded && node.children && (
        <div>
          {node.children.map((child) => (
            <TreeItem
              key={child.path}
              node={child}
              depth={depth + 1}
              activeTabPath={activeTabPath}
              selectedFolderPath={selectedFolderPath}
              renamingPath={renamingPath}
              renameValue={renameValue}
              onRenameChange={onRenameChange}
              onRenameSubmit={onRenameSubmit}
              onRenameCancel={onRenameCancel}
              onSelectFile={onSelectFile}
              onSelectFolder={onSelectFolder}
              onDeleteNode={onDeleteNode}
              onContextMenu={onContextMenu}
              gitStatusMap={gitStatusMap}
              projectPath={projectPath}
              draggedPath={draggedPath}
              dropTargetDir={dropTargetDir}
              onDragStartEntry={onDragStartEntry}
              onDragEndEntry={onDragEndEntry}
              onDragOverDir={onDragOverDir}
              onDragLeaveDir={onDragLeaveDir}
              onDropOnDir={onDropOnDir}
            />
          ))}
        </div>
      )}
    </div>
  );
}

export function FileTree() {
  const openWorkspaceTool = useAppStore((s) => s.openWorkspaceTool);
  const projectPath = useProjectStore((s) => s.projectPath);
  const projectMode = useProjectStore((s) => s.projectMode);
  const selectedPort = useProjectStore((s) => s.selectedPort);
  const fileTree = useProjectStore((s) => s.fileTree);
  const activeTabPath = useProjectStore((s) => s.activeTabPath);
  const openFile = useProjectStore((s) => s.openFile);
  const closeTab = useProjectStore((s) => s.closeTab);
  const updateMovedEntryTabs = useProjectStore((s) => s.updateMovedEntryTabs);
  const refreshFileTree = useProjectStore((s) => s.refreshFileTree);

  const [creatingMode, setCreatingMode] = useState<"file" | "folder" | null>(
    null
  );
  const [newItemName, setNewItemName] = useState("");
  const [selectedFolderPath, setSelectedFolderPath] = useState<string | null>(
    null
  );
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [contextMenu, setContextMenu] = useState<{
    x: number;
    y: number;
    node: FileNode;
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gitStatusMap, setGitStatusMap] = useState<Map<string, string>>(new Map());
  const [draggedPath, setDraggedPath] = useState<string | null>(null);
  const [dropTargetDir, setDropTargetDir] = useState<string | null>(null);
  const [showHiddenFolders, setShowHiddenFolders] = useState(false);

  useEffect(() => {
    if (!projectPath) {
      setGitStatusMap(new Map());
      return;
    }
    let active = true;
    tauriApi.git
      .status(projectPath)
      .then((res) => {
        if (!active || !res.isRepo) return;
        const map = new Map<string, string>();
        for (const f of res.files) {
          map.set(f.path.replace(/\\/g, "/"), f.status);
        }
        setGitStatusMap(map);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [projectPath, fileTree]);

  useEffect(() => {
    const closeMenu = () => setContextMenu(null);
    const onNewFileEvent = () => {
      setCreatingMode("file");
      setNewItemName("");
      setError(null);
    };
    window.addEventListener("click", closeMenu);
    window.addEventListener("fluxon:new-file", onNewFileEvent);
    return () => {
      window.removeEventListener("click", closeMenu);
      window.removeEventListener("fluxon:new-file", onNewFileEvent);
    };
  }, []);

  const targetDir = selectedFolderPath || projectPath;
  const targetDirLabel = (() => {
    if (!projectPath || !selectedFolderPath) return "root";
    const rel = selectedFolderPath
      .slice(projectPath.length)
      .replace(/^[/\\]+/, "")
      .replace(/\\/g, "/");
    return rel ? `${rel}/` : "root";
  })();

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

  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetDir || !newItemName.trim() || !creatingMode) return;
    setError(null);

    const sep = targetDir.includes("\\") ? "\\" : "/";
    const cleanRel = newItemName.trim().replace(/^[/\\]+/, "");
    const targetPath = `${targetDir}${sep}${cleanRel}`;

    try {
      if (creatingMode === "folder") {
        await tauriApi.project.createFolder(targetPath);
        setSelectedFolderPath(targetPath);
      } else {
        await tauriApi.project.createFile(targetPath);
        const baseName = cleanRel.split(/[/\\]/).pop() || cleanRel;
        await openFile(targetPath, baseName);
      }
      setNewItemName("");
      setCreatingMode(null);
      await refreshFileTree();
    } catch (err) {
      setError(formatTauriError(err));
    }
  };

  const handleRenameSubmit = async (node: FileNode) => {
    const nextName = renameValue.trim();
    setRenamingPath(null);
    if (!nextName || nextName === node.name) return;
    const sep = node.path.includes("\\") ? "\\" : "/";
    const lastSep = Math.max(node.path.lastIndexOf("\\"), node.path.lastIndexOf("/"));
    const parent = lastSep > 0 ? node.path.slice(0, lastSep) : "";
    const newPath = parent ? `${parent}${sep}${nextName}` : nextName;
    try {
      await tauriApi.project.renameFile(node.path, newPath);
      closeTab(node.path);
      if (selectedFolderPath === node.path) {
        setSelectedFolderPath(newPath);
      }
      await refreshFileTree();
    } catch (err) {
      setError(formatTauriError(err));
    }
  };

  const handleDeleteNode = async (node: FileNode) => {
    setError(null);
    try {
      await tauriApi.project.deleteFile(node.path);
      closeTab(node.path);
      if (selectedFolderPath === node.path) {
        setSelectedFolderPath(null);
      }
      await refreshFileTree();
    } catch (err) {
      setError(formatTauriError(err));
    }
  };

  const getParentDir = (fullPath: string): string => {
    const lastSep = Math.max(fullPath.lastIndexOf("\\"), fullPath.lastIndexOf("/"));
    return lastSep > 0 ? fullPath.slice(0, lastSep) : projectPath || "";
  };

  const handleDragOverDir = (e: React.DragEvent, dirPath: string) => {
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = "move";
    if (dropTargetDir !== dirPath) {
      setDropTargetDir(dirPath);
    }
  };

  const handleDragLeaveDir = (dirPath: string) => {
    if (dropTargetDir === dirPath) {
      setDropTargetDir(null);
    }
  };

  const handleDropOnDir = async (e: React.DragEvent, targetDirPath: string) => {
    e.preventDefault();
    e.stopPropagation();
    setDropTargetDir(null);
    const sourcePath = e.dataTransfer.getData("text/plain") || draggedPath;
    setDraggedPath(null);
    if (!sourcePath || sourcePath === targetDirPath) return;
    if (getParentDir(sourcePath) === targetDirPath) return;

    setError(null);
    try {
      const nextPath = await tauriApi.project.moveWorkspaceEntry(
        sourcePath,
        targetDirPath
      );
      updateMovedEntryTabs(sourcePath, nextPath);
      if (selectedFolderPath === sourcePath) {
        setSelectedFolderPath(nextPath);
      }
      await refreshFileTree();
    } catch (err) {
      setError(formatTauriError(err));
    }
  };

  return (
    <div className="h-full w-full bg-fluxon-surface flex flex-col overflow-hidden relative">
      <div className="h-8 px-3 border-b border-fluxon-border flex items-center justify-between shrink-0">
        <span className="text-[11px] font-mono uppercase tracking-wider text-fluxon-muted font-semibold">
          Explorer
        </span>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => {
              setCreatingMode((prev) => (prev === "file" ? null : "file"));
              setNewItemName("");
              setError(null);
            }}
            title={`New File in ${targetDirLabel}`}
            className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
          >
            <FilePlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => {
              setCreatingMode((prev) => (prev === "folder" ? null : "folder"));
              setNewItemName("");
              setError(null);
            }}
            title={`New Folder in ${targetDirLabel}`}
            className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setShowHiddenFolders((v) => !v)}
            title={
              showHiddenFolders
                ? "Hide dotfiles & empty PlatformIO folders"
                : "Show hidden / PlatformIO folders"
            }
            className={`p-1 rounded hover:bg-fluxon-elevated transition-colors ${
              showHiddenFolders
                ? "text-fluxon-accent"
                : "text-fluxon-muted hover:text-fluxon-text"
            }`}
          >
            {showHiddenFolders ? (
              <Eye className="w-3.5 h-3.5" />
            ) : (
              <EyeOff className="w-3.5 h-3.5" />
            )}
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

      {creatingMode && (
        <form
          onSubmit={handleCreateItem}
          className="p-2 border-b border-fluxon-border bg-fluxon-bg/60 space-y-1"
        >
          <div className="text-[10px] font-mono text-fluxon-dim truncate">
            {creatingMode === "folder" ? "New folder in" : "New file in"}{" "}
            <span className="text-fluxon-muted">{targetDirLabel}</span>
          </div>
          <input
            type="text"
            autoFocus
            value={newItemName}
            onChange={(e) => setNewItemName(e.target.value)}
            onFocus={(e) => e.target.select()}
            onMouseDown={(e) => e.stopPropagation()}
            placeholder={
              creatingMode === "folder" ? "folder_name" : "new_file.h"
            }
            onKeyDown={(e) => {
              if (e.key === "Escape") setCreatingMode(null);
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

      <div
        className={`flex-1 overflow-y-auto py-1 transition-colors ${
          projectPath && dropTargetDir === projectPath
            ? "ring-1 ring-inset ring-[#38bdf8]/60 bg-[#38bdf8]/5"
            : ""
        }`}
        onClick={() => setSelectedFolderPath(null)}
        onDragOver={(e) => {
          if (projectPath) handleDragOverDir(e, projectPath);
        }}
        onDragLeave={() => {
          if (projectPath) handleDragLeaveDir(projectPath);
        }}
        onDrop={(e) => {
          if (projectPath) void handleDropOnDir(e, projectPath);
        }}
      >
        {(() => {
          const visibleTree = showHiddenFolders
            ? fileTree
            : fileTree.filter((node) => {
                const lower = node.name.toLowerCase();
                if (lower.startsWith(".")) return false;
                if (
                  node.isDir &&
                  (lower === "include" || lower === "lib" || lower === "test") &&
                  (!node.children || node.children.length === 0)
                ) {
                  return false;
                }
                return true;
              });
          return visibleTree.length === 0 ? (
            <div className="p-4 text-xs text-fluxon-dim font-mono text-center">
              No files found
            </div>
          ) : (
            visibleTree.map((node) => (
            <TreeItem
              key={node.path}
              node={node}
              depth={0}
              activeTabPath={activeTabPath}
              selectedFolderPath={selectedFolderPath}
              renamingPath={renamingPath}
              renameValue={renameValue}
              onRenameChange={setRenameValue}
              onRenameSubmit={(n) => void handleRenameSubmit(n)}
              onRenameCancel={() => setRenamingPath(null)}
              onSelectFile={(n) => {
                void openFile(n.path, n.name);
                openWorkspaceTool("code");
              }}
              onSelectFolder={(n) => setSelectedFolderPath(n.path)}
              onDeleteNode={(n) => void handleDeleteNode(n)}
              gitStatusMap={gitStatusMap}
              projectPath={projectPath}
              draggedPath={draggedPath}
              dropTargetDir={dropTargetDir}
              onDragStartEntry={setDraggedPath}
              onDragEndEntry={() => {
                setDraggedPath(null);
                setDropTargetDir(null);
              }}
              onDragOverDir={handleDragOverDir}
              onDragLeaveDir={handleDragLeaveDir}
              onDropOnDir={(e, dir) => void handleDropOnDir(e, dir)}
              onContextMenu={(e, n) => {
                e.preventDefault();
                e.stopPropagation();
                setContextMenu({ x: e.clientX, y: e.clientY, node: n });
              }}
            />
          ))
          );
        })()}
      </div>

      {contextMenu && (
        <div
          style={{
            left: Math.min(contextMenu.x, window.innerWidth - 180),
            top: Math.min(contextMenu.y, window.innerHeight - 190),
          }}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 w-44 py-1 rounded-md bg-fluxon-surface border border-fluxon-border shadow-2xl text-xs"
        >
          <button
            type="button"
            onClick={() => {
              const folder = contextMenu.node.isDir
                ? contextMenu.node.path
                : getParentDir(contextMenu.node.path);
              setSelectedFolderPath(folder);
              setCreatingMode("file");
              setNewItemName("");
              setContextMenu(null);
            }}
            className="w-full text-left px-3 py-1.5 text-fluxon-text hover:bg-fluxon-elevated"
          >
            New File
          </button>
          <button
            type="button"
            onClick={() => {
              const folder = contextMenu.node.isDir
                ? contextMenu.node.path
                : getParentDir(contextMenu.node.path);
              setSelectedFolderPath(folder);
              setCreatingMode("folder");
              setNewItemName("");
              setContextMenu(null);
            }}
            className="w-full text-left px-3 py-1.5 text-fluxon-text hover:bg-fluxon-elevated"
          >
            New Folder
          </button>
          <button
            type="button"
            onClick={() => {
              setRenamingPath(contextMenu.node.path);
              setRenameValue(contextMenu.node.name);
              setContextMenu(null);
            }}
            className="w-full text-left px-3 py-1.5 text-fluxon-text hover:bg-fluxon-elevated"
          >
            Rename
          </button>
          <button
            type="button"
            onClick={() => {
              const node = contextMenu.node;
              setContextMenu(null);
              void handleDeleteNode(node);
            }}
            className="w-full text-left px-3 py-1.5 text-fluxon-accent hover:bg-fluxon-elevated"
          >
            Delete
          </button>
          <div className="my-1 border-t border-fluxon-border" />
          <button
            type="button"
            onClick={() => {
              const target = contextMenu.node.path;
              setContextMenu(null);
              void tauriApi.project.revealInExplorer(target);
            }}
            className="w-full text-left px-3 py-1.5 text-fluxon-muted hover:text-fluxon-text hover:bg-fluxon-elevated"
          >
            Reveal in Explorer
          </button>
        </div>
      )}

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
