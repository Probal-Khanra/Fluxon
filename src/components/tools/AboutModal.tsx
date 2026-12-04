import { useEffect, useState } from "react";
import { getVersion } from "@tauri-apps/api/app";
import { open } from "@tauri-apps/plugin-shell";
import {
  Cpu,
  Download,
  ExternalLink,
  Github,
  Linkedin,
  Loader2,
  X,
} from "lucide-react";
import { checkForAppUpdate } from "@/services/updater";

const GITHUB_PROFILE_URL = "https://github.com/Probal-Khanra";
const LINKEDIN_PROFILE_URL = "https://www.linkedin.com/in/probal-khanra/";
const THIRD_PARTY_NOTICES_URL =
  "https://github.com/Probal-Khanra/Fluxon/blob/main/THIRD_PARTY_NOTICES.md";

interface AboutModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function AboutModal({ isOpen, onClose }: AboutModalProps) {
  const [version, setVersion] = useState("1.0.0");
  const [checking, setChecking] = useState(false);
  const [updateMsg, setUpdateMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setUpdateMsg(null);
    void getVersion()
      .then((v) => setVersion(v))
      .catch(() => {});
  }, [isOpen]);

  if (!isOpen) return null;

  const handleCheckUpdates = async () => {
    setChecking(true);
    setUpdateMsg(null);
    const res = await checkForAppUpdate(false);
    setChecking(false);
    if (res.error) {
      setUpdateMsg(res.error);
    } else if (res.available && res.version) {
      setUpdateMsg(`Update v${res.version} is available.`);
    } else {
      setUpdateMsg("You are on the latest version.");
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-lg bg-fluxon-surface border border-fluxon-border shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-fluxon-border flex items-center justify-between">
          <span className="text-xs font-mono uppercase tracking-wider text-fluxon-muted">
            About Fluxon
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close About Fluxon"
            className="p-1 rounded text-fluxon-muted hover:text-fluxon-text hover:bg-fluxon-elevated transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 flex flex-col items-center text-center gap-4">
          <div className="w-12 h-12 rounded-xl bg-fluxon-accent/15 border border-fluxon-accent/30 flex items-center justify-center text-fluxon-accent">
            <Cpu className="w-6 h-6" />
          </div>

          <div>
            <div className="flex items-center justify-center gap-2">
              <h2 className="text-lg font-semibold text-fluxon-text">Fluxon</h2>
              <span className="px-1.5 py-0.5 rounded bg-fluxon-elevated border border-fluxon-border text-[11px] font-mono text-fluxon-muted">
                v{version}
              </span>
            </div>
            <p className="text-xs text-fluxon-muted mt-1">
              High-Performance Embedded Systems IDE
            </p>
          </div>

          <div className="w-full pt-3 border-t border-fluxon-border flex flex-col items-center gap-2.5">
            <p className="text-xs text-fluxon-muted">Built by Probal Khanra</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void open(GITHUB_PROFILE_URL)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-fluxon-elevated border border-fluxon-border text-xs text-fluxon-text hover:border-fluxon-accent/60 transition-colors"
              >
                <Github className="w-3.5 h-3.5 text-fluxon-muted" />
                <span>GitHub</span>
                <ExternalLink className="w-3 h-3 text-fluxon-muted" />
              </button>
              <button
                type="button"
                onClick={() => void open(LINKEDIN_PROFILE_URL)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-fluxon-elevated border border-fluxon-border text-xs text-fluxon-text hover:border-fluxon-accent/60 transition-colors"
              >
                <Linkedin className="w-3.5 h-3.5 text-fluxon-muted" />
                <span>LinkedIn</span>
                <ExternalLink className="w-3 h-3 text-fluxon-muted" />
              </button>
            </div>
          </div>

          <div className="w-full pt-3 border-t border-fluxon-border flex flex-col items-center gap-2">
            <button
              type="button"
              onClick={() => void handleCheckUpdates()}
              disabled={checking}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-fluxon-accent hover:bg-fluxon-accent-hover disabled:opacity-60 text-white text-xs font-medium transition-colors"
            >
              {checking ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Download className="w-3.5 h-3.5" />
              )}
              <span>{checking ? "Checking..." : "Check for Updates"}</span>
            </button>
            {updateMsg && (
              <p className="text-[11px] font-mono text-fluxon-muted">
                {updateMsg}
              </p>
            )}
            <button
              type="button"
              onClick={() => void open(THIRD_PARTY_NOTICES_URL)}
              className="mt-1 inline-flex items-center gap-1 text-[11px] text-fluxon-muted hover:text-fluxon-text transition-colors"
            >
              <span>Open-Source Licenses</span>
              <ExternalLink className="w-2.5 h-2.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
