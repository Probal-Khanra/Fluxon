import { useState } from "react";
import {
  ArrowUpRight,
  Bug,
  Loader2,
  Play,
} from "lucide-react";
import { formatTauriError, tauriApi } from "@/api/tauri";
import { useAppStore } from "@/store/useAppStore";
import { useProjectStore } from "@/store/useProjectStore";
import type { DecodedFrame } from "@/types";

const MOCK_CRASH_DUMP = `Guru Meditation Error: Core  1 panic'ed (LoadProhibited). Exception was unhandled.
Core  1 register dump:
PC      : 0x400d1234  PS      : 0x00060d30  A0      : 0x800d12a8  A1      : 0x3ffb2210

Backtrace: 0x400d1234:0x3ffb2210 0x400d12a8:0x3ffb2230 0x400d4512:0x3ffb2250`;

export function CrashDecoderPanel() {
  const mockHardware = useAppStore((s) => s.settings.mockHardware);
  const openWorkspaceTool = useAppStore((s) => s.openWorkspaceTool);
  const projectPath = useProjectStore((s) => s.projectPath);
  const projectMode = useProjectStore((s) => s.projectMode);
  const jumpToLocation = useProjectStore((s) => s.jumpToLocation);

  const [dumpText, setDumpText] = useState("");
  const [decoding, setDecoding] = useState(false);
  const [frames, setFrames] = useState<DecodedFrame[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handleDecode = async () => {
    if (!projectPath || !dumpText.trim()) return;
    setDecoding(true);
    setError(null);
    try {
      const decoded = await tauriApi.debug.decodeBacktrace(
        projectPath,
        dumpText
      );
      setFrames(decoded);
    } catch (err) {
      setError(formatTauriError(err));
    } finally {
      setDecoding(false);
    }
  };

  const handleJump = async (frame: DecodedFrame) => {
    if (!frame.inProject || !frame.line) return;
    await jumpToLocation(frame.file, frame.line);
    openWorkspaceTool("code");
  };

  return (
    <div className="h-full w-full bg-fluxon-surface flex flex-col overflow-hidden select-text">
      {/* Header */}
      <div className="h-9 px-3 border-b border-fluxon-border flex items-center justify-between gap-2 shrink-0 select-none">
        <div className="flex items-center gap-2">
          <Bug className="w-3.5 h-3.5 text-fluxon-accent" />
          <span className="text-xs font-semibold text-fluxon-text">
            ESP32 Crash Decoder
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          {mockHardware && (
            <button
              type="button"
              onClick={() => {
                setDumpText(MOCK_CRASH_DUMP);
                setError(null);
              }}
              className="px-2 py-1 rounded bg-fluxon-bg hover:bg-fluxon-elevated border border-fluxon-border text-[11px] font-mono text-fluxon-muted hover:text-fluxon-text"
            >
              Load Mock Crash
            </button>
          )}
          <button
            type="button"
            onClick={handleDecode}
            disabled={decoding || !projectPath || !dumpText.trim()}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-fluxon-accent hover:bg-fluxon-accentHover disabled:opacity-50 text-[11px] font-medium text-white"
          >
            {decoding ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : (
              <Play className="w-3 h-3" />
            )}
            <span>Decode</span>
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="p-3 overflow-y-auto space-y-3 flex-1">
        {projectMode !== "cpp" ? (
          <div className="p-3 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-muted">
            ELF Backtrace decoding is only applicable to compiled C++ projects.
          </div>
        ) : (
          <>
            <div>
              <label className="block text-[11px] font-mono text-fluxon-muted mb-1">
                Paste Guru Meditation Error / Backtrace Dump
              </label>
              <textarea
                rows={4}
                value={dumpText}
                onChange={(e) => setDumpText(e.target.value)}
                placeholder="Backtrace: 0x400d1234:0x3ffb2210 0x400d12a8:0x3ffb2230 ..."
                spellCheck={false}
                className="w-full p-2.5 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-text placeholder:text-fluxon-dim focus:outline-none focus:border-fluxon-accent resize-y"
              />
            </div>

            {error && (
              <div className="px-3 py-2 rounded bg-fluxon-accent/10 border border-fluxon-accent/40 text-xs font-mono text-fluxon-accent">
                {error}
              </div>
            )}

            <div className="divide-y divide-fluxon-border border border-fluxon-border rounded bg-fluxon-bg">
              {frames.length === 0 ? (
                <div className="p-6 text-center text-xs font-mono text-fluxon-dim">
                  Decoded stack frames will appear here. Click any project frame
                  to jump to that line in Monaco.
                </div>
              ) : (
                frames.map((frame, idx) => {
                  const clickable = frame.inProject && frame.line !== null;
                  return (
                    <button
                      key={`${frame.address}-${idx}`}
                      type="button"
                      disabled={!clickable}
                      onClick={() => void handleJump(frame)}
                      className={`w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                        clickable
                          ? "hover:bg-fluxon-elevated cursor-pointer"
                          : "opacity-75 cursor-default"
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-mono text-fluxon-accent">
                            {frame.address}
                          </span>
                          <span className="text-xs font-mono font-semibold text-fluxon-text truncate">
                            {frame.function}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-fluxon-muted truncate mt-0.5">
                          {frame.file}
                          {frame.line !== null ? `:${frame.line}` : ""}
                        </div>
                      </div>
                      {clickable && (
                        <ArrowUpRight className="w-3.5 h-3.5 text-fluxon-accent shrink-0" />
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
