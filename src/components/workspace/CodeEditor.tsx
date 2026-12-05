import { useEffect, useRef } from "react";
import Editor, { type BeforeMount, type OnMount } from "@monaco-editor/react";
import { Braces, FileCode2, Save, Wand2, X } from "lucide-react";
import { lspClient, pathToFileUri } from "@/services/lspClient";
import { useAppStore } from "@/store/useAppStore";
import { useProjectStore } from "@/store/useProjectStore";

export function CodeEditor() {
  const settings = useAppStore((s) => s.settings);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const setCursorPosition = useAppStore((s) => s.setCursorPosition);
  const openTabs = useProjectStore((s) => s.openTabs);
  const activeTabPath = useProjectStore((s) => s.activeTabPath);
  const setActiveTabPath = useProjectStore((s) => s.setActiveTabPath);
  const closeTab = useProjectStore((s) => s.closeTab);
  const updateTabContent = useProjectStore((s) => s.updateTabContent);
  const saveTab = useProjectStore((s) => s.saveTab);
  const jumpRequest = useProjectStore((s) => s.jumpRequest);
  const insertSnippetRequest = useProjectStore((s) => s.insertSnippetRequest);

  const activeTab = openTabs.find((t) => t.path === activeTabPath) ?? null;
  const activeTabPathRef = useRef<string | null>(activeTabPath);
  activeTabPathRef.current = activeTabPath;
  const editorRef = useRef<Parameters<OnMount>[0] | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        if (activeTabPathRef.current) {
          void saveTab(activeTabPathRef.current);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [saveTab]);

  useEffect(() => {
    const onEditorAction = (e: Event) => {
      const detail = (e as CustomEvent<{ action: string }>).detail;
      const editor = editorRef.current;
      if (!editor || !detail?.action) return;
      editor.focus();
      switch (detail.action) {
        case "undo":
          editor.trigger("menu", "undo", null);
          break;
        case "redo":
          editor.trigger("menu", "redo", null);
          break;
        case "find":
          void editor.getAction("actions.find")?.run();
          break;
        case "replace":
          void editor.getAction("editor.action.startFindReplaceAction")?.run();
          break;
        case "format":
          void editor.getAction("editor.action.formatDocument")?.run();
          break;
      }
    };
    window.addEventListener("fluxon:editor-action", onEditorAction);
    return () =>
      window.removeEventListener("fluxon:editor-action", onEditorAction);
  }, []);

  const handleBeforeMount: BeforeMount = (monaco) => {
    lspClient.setMonaco(monaco);
    monaco.editor.defineTheme("fluxon-obsidian", {
      base: "vs-dark",
      inherit: true,
      rules: [
        { token: "comment", foreground: "6B7280", fontStyle: "italic" },
        { token: "keyword", foreground: "EF4444" },
        { token: "string", foreground: "22C55E" },
        { token: "number", foreground: "F59E0B" },
        { token: "type", foreground: "38BDF8" },
      ],
      colors: {
        "editor.background": "#0c0d10",
        "editor.foreground": "#f1f3f8",
        "editor.lineHighlightBackground": "#111318",
        "editorLineNumber.foreground": "#565c6e",
        "editorLineNumber.activeForeground": "#f1f3f8",
        "editorCursor.foreground": "#ef4444",
        "editor.selectionBackground": "#ef444433",
        "editorIndentGuide.background1": "#181b22",
        "editorWidget.background": "#111318",
        "editorWidget.border": "#181b22",
      },
    });
  };

  const handleMount: OnMount = (editor, monaco) => {
    editorRef.current = editor;
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
      if (activeTabPathRef.current) {
        void saveTab(activeTabPathRef.current);
      }
    });
    editor.onDidChangeCursorPosition((e) => {
      setCursorPosition({
        line: e.position.lineNumber,
        column: e.position.column,
      });
    });
    if (jumpRequest && jumpRequest.path === activeTabPathRef.current) {
      editor.revealLineInCenter(jumpRequest.line);
      editor.setPosition({
        lineNumber: jumpRequest.line,
        column: jumpRequest.column ?? 1,
      });
      editor.focus();
    }
  };

  useEffect(() => {
    if (!jumpRequest || !editorRef.current) return;
    if (jumpRequest.path === activeTabPath) {
      editorRef.current.revealLineInCenter(jumpRequest.line);
      editorRef.current.setPosition({
        lineNumber: jumpRequest.line,
        column: jumpRequest.column ?? 1,
      });
      editorRef.current.focus();
    }
  }, [jumpRequest, activeTabPath]);

  useEffect(() => {
    if (!insertSnippetRequest || !editorRef.current || !activeTabPath) return;
    const editor = editorRef.current;
    const sel = editor.getSelection();
    if (!sel) return;
    editor.executeEdits("fluxon-snippet", [
      {
        range: sel,
        text: insertSnippetRequest.code,
        forceMoveMarkers: true,
      },
    ]);
    editor.focus();
  }, [insertSnippetRequest, activeTabPath]);

  return (
    <div className="h-full w-full bg-fluxon-bg flex flex-col overflow-hidden">
      {/* File Tabs Bar */}
      <div className="h-8 bg-fluxon-surface border-b border-fluxon-border flex items-center justify-between overflow-x-auto shrink-0">
        <div className="flex items-center h-full">
          {openTabs.map((tab) => {
            const isActive = tab.path === activeTabPath;
            return (
              <div
                key={tab.path}
                onClick={() => setActiveTabPath(tab.path)}
                onMouseDown={(e) => {
                  if (e.button === 1) {
                    e.preventDefault();
                    e.stopPropagation();
                    closeTab(tab.path);
                  }
                }}
                className={`group h-full flex items-center gap-2 px-3 border-r border-fluxon-border cursor-pointer text-[11px] font-mono select-none transition-colors ${
                  isActive
                    ? "bg-fluxon-bg text-fluxon-text border-t-2 border-t-fluxon-accent"
                    : "bg-fluxon-surface text-fluxon-muted hover:bg-fluxon-elevated/50 hover:text-fluxon-text"
                }`}
              >
                <span className="truncate max-w-[160px]">{tab.name}</span>
                {tab.isDirty && (
                  <span
                    className="w-2 h-2 rounded-full bg-fluxon-accent shrink-0"
                    title="Unsaved changes"
                  />
                )}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeTab(tab.path);
                  }}
                  title="Close tab"
                  className="p-0.5 rounded hover:bg-fluxon-elevated text-fluxon-dim hover:text-fluxon-text opacity-60 group-hover:opacity-100"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
        </div>

        <div className="flex items-center gap-1 pr-2 shrink-0">
          {activeTab?.isDirty && (
            <button
              type="button"
              onClick={() => void saveTab(activeTab.path)}
              title="Save (Ctrl+S)"
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-[11px] font-mono text-fluxon-text shrink-0"
            >
              <Save className="w-3 h-3 text-fluxon-accent" />
              <span>Save</span>
            </button>
          )}
          {activeTab && (
            <>
              <button
                type="button"
                onClick={() => setActiveModal("snippets")}
                title="Insert Hardware Snippet"
                className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text transition-colors"
              >
                <Braces className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  void editorRef.current
                    ?.getAction("editor.action.formatDocument")
                    ?.run()
                }
                title="Format Document"
                className="p-1 rounded hover:bg-fluxon-elevated text-fluxon-muted hover:text-fluxon-text transition-colors"
              >
                <Wand2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Monaco Editor Surface */}
      <div className="flex-1 overflow-hidden">
        {activeTab ? (
          <Editor
            key={activeTab.path}
            path={pathToFileUri(activeTab.path)}
            height="100%"
            language={activeTab.language}
            value={activeTab.content}
            theme={settings.editorTheme || "fluxon-obsidian"}
            beforeMount={handleBeforeMount}
            onMount={handleMount}
            onChange={(val) => updateTabContent(activeTab.path, val ?? "")}
            options={{
              fontFamily: `"${settings.fontFamily}", "JetBrains Mono", Consolas, monospace`,
              fontSize: settings.fontSize || 13,
              lineHeight: settings.editorLineHeight || 1.5,
              minimap: { enabled: false },
              scrollBeyondLastLine: false,
              automaticLayout: true,
              tabSize: 4,
              renderLineHighlight: settings.liteMode ? "none" : "line",
              smoothScrolling: !settings.liteMode,
              cursorBlinking: settings.liteMode ? "solid" : "blink",
              cursorSmoothCaretAnimation: settings.liteMode ? "off" : "on",
              bracketPairColorization: { enabled: !settings.liteMode },
              fontLigatures: !settings.liteMode && (settings.editorLigatures ?? true),
              padding: { top: 10 },
            }}
          />
        ) : (
          <div className="h-full w-full flex flex-col items-center justify-center text-fluxon-dim select-none">
            <FileCode2 className="w-10 h-10 mb-2.5 opacity-30" />
            <p className="text-xs font-mono text-fluxon-muted">
              Select a file from the Explorer to start editing
            </p>
            <p className="text-[11px] font-mono text-fluxon-dim mt-1">
              Ctrl+S to save · Compile &amp; Flash auto-save dirty tabs
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
