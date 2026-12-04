import type * as Monaco from "monaco-editor";
import { tauriApi } from "@/api/tauri";
import { MPY_MODULE_STUBS, MPY_TOP_MODULES } from "@/data/mpyStubs";
import { useAppStore } from "@/store/useAppStore";
import { useProjectStore } from "@/store/useProjectStore";

export function pathToFileUri(fsPath: string): string {
  const normalized = fsPath.replace(/\\/g, "/");
  if (/^[a-zA-Z]:\//.test(normalized)) {
    return `file:///${normalized}`;
  }
  if (normalized.startsWith("/")) {
    return `file://${normalized}`;
  }
  return `file:///${normalized}`;
}

export function fileUriToPath(uri: string): string {
  let path = decodeURIComponent(uri.replace(/^file:\/\//i, ""));
  if (/^\/[a-zA-Z]:\//.test(path)) {
    path = path.slice(1);
  }
  if (navigator.userAgent.includes("Windows")) {
    path = path.replace(/\//g, "\\");
  }
  return path;
}

interface PendingRequest {
  resolve: (result: unknown) => void;
  reject: (err: Error) => void;
  timer: number;
}

class LspClient {
  private nextId = 1;
  private initialized = false;
  private running = false;
  private unlisten: (() => void) | null = null;
  private pending = new Map<number, PendingRequest>();
  private docVersions = new Map<string, number>();
  private monacoRef: typeof Monaco | null = null;
  private providersRegistered = false;

  setMonaco(monaco: typeof Monaco) {
    this.monacoRef = monaco;
    if (!this.providersRegistered) {
      this.providersRegistered = true;
      this.registerProviders(monaco);
    }
  }

  async startForProject(projectPath: string, hasCompileDb: boolean): Promise<void> {
    await this.stop();
    const { setLspState, setClangdStatus, settings } = useAppStore.getState();
    if (settings.liteMode) {
      setLspState("idle");
      return;
    }

    try {
      const status = await tauriApi.lsp.checkClangdStatus();
      setClangdStatus(status);
      if (!status.available) {
        setLspState("missing");
        return;
      }

      if (!hasCompileDb) {
        setLspState("indexing");
        try {
          await tauriApi.lsp.generateCompileDb(projectPath);
        } catch {
          // Continue starting clangd even if compiledb fails (user can regenerate later)
        }
      }

      this.unlisten = await tauriApi.lsp.onMessage((raw) => {
        this.handleIncomingMessage(raw);
      });

      await tauriApi.lsp.start(projectPath);
      this.running = true;

      const rootUri = pathToFileUri(projectPath);
      await this.request("initialize", {
        processId: null,
        rootUri,
        capabilities: {
          textDocument: {
            synchronization: {
              didSave: true,
              willSave: false,
              willSaveWaitUntil: false,
            },
            completion: {
              completionItem: {
                snippetSupport: true,
                documentationFormat: ["plaintext", "markdown"],
              },
            },
            hover: {
              contentFormat: ["markdown", "plaintext"],
            },
            definition: {
              linkSupport: false,
            },
            publishDiagnostics: {
              relatedInformation: false,
            },
          },
        },
      });

      this.notify("initialized", {});
      this.initialized = true;
      setLspState("ready");

      // Sync any already-open C/C++ tabs
      for (const tab of useProjectStore.getState().openTabs) {
        if (tab.language === "cpp" || tab.language === "c") {
          this.didOpen(tab.path, tab.language, tab.content);
        }
      }
    } catch {
      setLspState("error");
      this.running = false;
      this.initialized = false;
    }
  }

  async stop(): Promise<void> {
    this.initialized = false;
    this.running = false;
    this.docVersions.clear();

    if (this.unlisten) {
      this.unlisten();
      this.unlisten = null;
    }

    for (const [, req] of this.pending) {
      window.clearTimeout(req.timer);
      req.reject(new Error("LSP stopped"));
    }
    this.pending.clear();

    await tauriApi.lsp.stop().catch(() => {});
    useAppStore.getState().setLspState("idle");
  }

  didOpen(path: string, languageId: string, text: string) {
    if (!this.initialized) return;
    const uri = pathToFileUri(path);
    const version = 1;
    this.docVersions.set(uri, version);
    this.notify("textDocument/didOpen", {
      textDocument: { uri, languageId, version, text },
    });
  }

  didChange(path: string, text: string) {
    if (!this.initialized) return;
    const uri = pathToFileUri(path);
    const version = (this.docVersions.get(uri) ?? 1) + 1;
    this.docVersions.set(uri, version);
    this.notify("textDocument/didChange", {
      textDocument: { uri, version },
      contentChanges: [{ text }],
    });
  }

  didSave(path: string, text: string) {
    if (!this.initialized) return;
    const uri = pathToFileUri(path);
    this.notify("textDocument/didSave", {
      textDocument: { uri },
      text,
    });
  }

  private notify(method: string, params: unknown) {
    if (!this.running) return;
    const payload = JSON.stringify({ jsonrpc: "2.0", method, params });
    void tauriApi.lsp.send(payload).catch(() => {});
  }

  private request(method: string, params: unknown): Promise<unknown> {
    if (!this.running) {
      return Promise.reject(new Error("LSP not running"));
    }
    const id = this.nextId++;
    const payload = JSON.stringify({ jsonrpc: "2.0", id, method, params });

    return new Promise((resolve, reject) => {
      const timer = window.setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`LSP request ${method} timed out`));
      }, 3000);

      this.pending.set(id, { resolve, reject, timer });
      tauriApi.lsp.send(payload).catch((err) => {
        window.clearTimeout(timer);
        this.pending.delete(id);
        reject(err instanceof Error ? err : new Error(String(err)));
      });
    });
  }

  private handleIncomingMessage(raw: string) {
    try {
      const msg = JSON.parse(raw) as {
        id?: number;
        method?: string;
        params?: unknown;
        result?: unknown;
        error?: { message?: string };
      };

      if (typeof msg.id === "number") {
        const req = this.pending.get(msg.id);
        if (req) {
          window.clearTimeout(req.timer);
          this.pending.delete(msg.id);
          if (msg.error) {
            req.reject(new Error(msg.error.message ?? "LSP error"));
          } else {
            req.resolve(msg.result);
          }
        }
        return;
      }

      if (msg.method === "textDocument/publishDiagnostics" && msg.params) {
        this.applyDiagnostics(
          msg.params as {
            uri: string;
            diagnostics: Array<{
              range: {
                start: { line: number; character: number };
                end: { line: number; character: number };
              };
              severity?: number;
              message: string;
            }>;
          }
        );
      }
    } catch {
      // Ignore malformed JSON-RPC frame
    }
  }

  private applyDiagnostics(params: {
    uri: string;
    diagnostics: Array<{
      range: {
        start: { line: number; character: number };
        end: { line: number; character: number };
      };
      severity?: number;
      message: string;
    }>;
  }) {
    const monaco = this.monacoRef;
    if (!monaco) return;

    const fsPath = fileUriToPath(params.uri).toLowerCase();
    const model = monaco.editor
      .getModels()
      .find((m) => fileUriToPath(m.uri.toString()).toLowerCase() === fsPath);

    if (!model) return;

    const markers: Monaco.editor.IMarkerData[] = params.diagnostics.map((d) => ({
      severity:
        d.severity === 1
          ? monaco.MarkerSeverity.Error
          : d.severity === 2
          ? monaco.MarkerSeverity.Warning
          : d.severity === 3
          ? monaco.MarkerSeverity.Info
          : monaco.MarkerSeverity.Hint,
      startLineNumber: d.range.start.line + 1,
      startColumn: d.range.start.character + 1,
      endLineNumber: d.range.end.line + 1,
      endColumn: d.range.end.character + 1,
      message: d.message,
      source: "clangd",
    }));

    monaco.editor.setModelMarkers(model, "clangd", markers);
  }

  private registerProviders(monaco: typeof Monaco) {
    // Handle Ctrl+Click cross-file Go to Definition in Monaco
    monaco.editor.registerEditorOpener({
      openCodeEditor: async (_source, resource, selectionOrPosition) => {
        const targetPath = fileUriToPath(resource.toString());
        let line = 1;
        if (selectionOrPosition && "startLineNumber" in selectionOrPosition) {
          line = selectionOrPosition.startLineNumber;
        } else if (selectionOrPosition && "lineNumber" in selectionOrPosition) {
          line = selectionOrPosition.lineNumber;
        }
        await useProjectStore.getState().jumpToLocation(targetPath, line);
        return true;
      },
    });

    const cppLangs = ["cpp", "c"];
    for (const lang of cppLangs) {
      monaco.languages.registerCompletionItemProvider(lang, {
        triggerCharacters: [".", ">", ":"],
        provideCompletionItems: async (model, position) => {
          if (!this.initialized) return { suggestions: [] };
          const activePath = useProjectStore.getState().activeTabPath;
          if (!activePath) return { suggestions: [] };

          try {
            const res = (await this.request("textDocument/completion", {
              textDocument: { uri: pathToFileUri(activePath) },
              position: {
                line: position.lineNumber - 1,
                character: position.column - 1,
              },
            })) as
              | { items?: Array<{ label: string; detail?: string; insertText?: string; kind?: number; documentation?: string | { value: string } }> }
              | Array<{ label: string; detail?: string; insertText?: string; kind?: number; documentation?: string | { value: string } }>
              | null;

            const items = Array.isArray(res) ? res : res?.items ?? [];
            const word = model.getWordUntilPosition(position);
            const range = {
              startLineNumber: position.lineNumber,
              endLineNumber: position.lineNumber,
              startColumn: word.startColumn,
              endColumn: word.endColumn,
            };

            return {
              suggestions: items.slice(0, 80).map((item) => ({
                label: item.label,
                kind: monaco.languages.CompletionItemKind.Function,
                detail: item.detail,
                documentation:
                  typeof item.documentation === "string"
                    ? item.documentation
                    : item.documentation?.value,
                insertText: item.insertText ?? item.label,
                range,
              })),
            };
          } catch {
            return { suggestions: [] };
          }
        },
      });

      monaco.languages.registerHoverProvider(lang, {
        provideHover: async (_model, position) => {
          if (!this.initialized) return null;
          const activePath = useProjectStore.getState().activeTabPath;
          if (!activePath) return null;

          try {
            const res = (await this.request("textDocument/hover", {
              textDocument: { uri: pathToFileUri(activePath) },
              position: {
                line: position.lineNumber - 1,
                character: position.column - 1,
              },
            })) as {
              contents?: string | { value: string } | Array<string | { value: string }>;
            } | null;

            if (!res || !res.contents) return null;
            const parts = Array.isArray(res.contents)
              ? res.contents
              : [res.contents];
            const contents = parts.map((p) => ({
              value: typeof p === "string" ? p : p.value,
            }));
            return { contents };
          } catch {
            return null;
          }
        },
      });

      monaco.languages.registerDefinitionProvider(lang, {
        provideDefinition: async (_model, position) => {
          if (!this.initialized) return null;
          const activePath = useProjectStore.getState().activeTabPath;
          if (!activePath) return null;

          try {
            const res = (await this.request("textDocument/definition", {
              textDocument: { uri: pathToFileUri(activePath) },
              position: {
                line: position.lineNumber - 1,
                character: position.column - 1,
              },
            })) as
              | {
                  uri: string;
                  range: {
                    start: { line: number; character: number };
                    end: { line: number; character: number };
                  };
                }
              | Array<{
                  uri: string;
                  range: {
                    start: { line: number; character: number };
                    end: { line: number; character: number };
                  };
                }>
              | null;

            if (!res) return null;
            const locs = Array.isArray(res) ? res : [res];
            return locs.map((l) => ({
              uri: monaco.Uri.parse(l.uri),
              range: {
                startLineNumber: l.range.start.line + 1,
                startColumn: l.range.start.character + 1,
                endLineNumber: l.range.end.line + 1,
                endColumn: l.range.end.character + 1,
              },
            }));
          } catch {
            return null;
          }
        },
      });
    }

    // MicroPython Offline Stubs for .py files
    monaco.languages.registerCompletionItemProvider("python", {
      triggerCharacters: ["."],
      provideCompletionItems: (model, position) => {
        if (useProjectStore.getState().projectMode !== "micropython") {
          return { suggestions: [] };
        }

        const linePrefix = model
          .getLineContent(position.lineNumber)
          .slice(0, position.column - 1);
        const word = model.getWordUntilPosition(position);
        const range = {
          startLineNumber: position.lineNumber,
          endLineNumber: position.lineNumber,
          startColumn: word.startColumn,
          endColumn: word.endColumn,
        };

        const dotMatch = linePrefix.match(/([a-zA-Z_][a-zA-Z0-9_]*)\.\w*$/);
        const items = dotMatch
          ? MPY_MODULE_STUBS[dotMatch[1]] ?? []
          : MPY_TOP_MODULES;

        return {
          suggestions: items.map((item) => ({
            label: item.label,
            kind:
              item.kind === "class"
                ? monaco.languages.CompletionItemKind.Class
                : item.kind === "function"
                ? monaco.languages.CompletionItemKind.Function
                : item.kind === "constant"
                ? monaco.languages.CompletionItemKind.Constant
                : monaco.languages.CompletionItemKind.Module,
            detail: item.detail,
            documentation: item.documentation,
            insertText: item.insertText,
            insertTextRules:
              monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            range,
          })),
        };
      },
    });

    monaco.languages.registerHoverProvider("python", {
      provideHover: (model, position) => {
        if (useProjectStore.getState().projectMode !== "micropython") {
          return null;
        }
        const word = model.getWordAtPosition(position);
        if (!word) return null;

        for (const modItems of [MPY_TOP_MODULES, ...Object.values(MPY_MODULE_STUBS)]) {
          const hit = modItems.find((i) => i.label === word.word);
          if (hit) {
            return {
              contents: [
                { value: `\`\`\`python\n${hit.detail}\n\`\`\`` },
                { value: hit.documentation },
              ],
            };
          }
        }
        return null;
      },
    });
  }
}

export const lspClient = new LspClient();
