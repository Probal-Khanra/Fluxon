import { useEffect } from "react";
import { X } from "lucide-react";
import { tauriApi } from "@/api/tauri";
import { CommandPalette } from "@/components/common/CommandPalette";
import { ErrorBoundary } from "@/components/common/ErrorBoundary";
import { UpdateNotification } from "@/components/common/UpdateNotification";
import { StartScreen } from "@/components/hub/StartScreen";
import { AboutModal } from "@/components/tools/AboutModal";
import { ConnectionDoctorModal } from "@/components/tools/ConnectionDoctorModal";
import { DocsModal } from "@/components/tools/DocsModal";
import { ExamplesModal } from "@/components/tools/ExamplesModal";
import { HardwareCalcPanel } from "@/components/tools/HardwareCalcPanel";
import { MultiFlashModal } from "@/components/tools/MultiFlashModal";
import { PinConflictModal } from "@/components/tools/PinConflictModal";
import { PinoutViewerPanel } from "@/components/tools/PinoutViewerPanel";
import { SensorWizardModal } from "@/components/tools/SensorWizardModal";
import { SettingsModal } from "@/components/tools/SettingsModal";
import { SnapshotModal } from "@/components/tools/SnapshotModal";
import { SnippetModal } from "@/components/tools/SnippetModal";
import { WorkspaceShell } from "@/components/workspace/WorkspaceShell";
import { checkForAppUpdate } from "@/services/updater";
import { useAppStore } from "@/store/useAppStore";
import { injectCachedFontCss } from "@/styles/themes";

export default function App() {
  const view = useAppStore((s) => s.view);
  const setView = useAppStore((s) => s.setView);
  const activeModal = useAppStore((s) => s.activeModal);
  const setActiveModal = useAppStore((s) => s.setActiveModal);
  const setCustomThemes = useAppStore((s) => s.setCustomThemes);
  const applySettings = useAppStore((s) => s.applySettings);

  useEffect(() => {
    const initAppearance = async () => {
      try {
        const savedThemes = await tauriApi.settings.listSavedThemes();
        setCustomThemes(savedThemes);
      } catch {
        // Ignore if themes folder doesn't exist yet
      }

      try {
        const settings = await tauriApi.settings.get();
        applySettings(settings);
        if (settings.fontFamily) {
          const cachedCss = await tauriApi.settings
            .getCachedFontCss(settings.fontFamily)
            .catch(() => null);
          if (cachedCss) {
            injectCachedFontCss(settings.fontFamily, cachedCss);
          }
        }
      } catch {
        // Use default appearance tokens if backend settings aren't loaded yet
      }
    };

    void initAppearance();

    const updateTimer = window.setTimeout(() => {
      if (useAppStore.getState().settings.autoCheckUpdates) {
        void checkForAppUpdate(true);
      }
    }, 5000);

    return () => window.clearTimeout(updateTimer);
  }, [applySettings, setCustomThemes]);

  // Disable browser context menu (outside editors/inputs) and reload shortcuts in release builds
  useEffect(() => {
    if (import.meta.env.DEV) return;

    const handleContextMenu = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      const isEditable =
        target.closest(".monaco-editor") !== null ||
        target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.isContentEditable;
      if (!isEditable) {
        e.preventDefault();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (e.key === "F5" || ((e.ctrlKey || e.metaKey) && key === "r")) {
        e.preventDefault();
      }
    };

    window.addEventListener("contextmenu", handleContextMenu);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("contextmenu", handleContextMenu);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const closeModal = () => setActiveModal("none");

  return (
    <div className="h-screen w-screen bg-fluxon-bg text-fluxon-text flex flex-col overflow-hidden">
      <ErrorBoundary onResetView={() => setView("hub")}>
        {view === "hub" ? <StartScreen /> : <WorkspaceShell />}
      </ErrorBoundary>

      <CommandPalette />

      {/* Hub fallback modal wrappers for Pinout & Calc when not in Workspace */}
      {view === "hub" && activeModal === "pinouts" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-6">
          <div className="w-full max-w-4xl h-[82vh] rounded-lg border border-fluxon-border overflow-hidden shadow-2xl relative">
            <button
              type="button"
              onClick={closeModal}
              className="absolute top-2 right-2 z-30 p-1 rounded bg-fluxon-elevated hover:bg-fluxon-border text-fluxon-muted hover:text-fluxon-text"
            >
              <X className="w-4 h-4" />
            </button>
            <PinoutViewerPanel />
          </div>
        </div>
      )}

      {view === "hub" && activeModal === "calculator" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-6">
          <div className="w-full max-w-xl h-[420px] rounded-lg border border-fluxon-border overflow-hidden shadow-2xl relative">
            <button
              type="button"
              onClick={closeModal}
              className="absolute top-2 right-2 z-30 p-1 rounded bg-fluxon-elevated hover:bg-fluxon-border text-fluxon-muted hover:text-fluxon-text"
            >
              <X className="w-4 h-4" />
            </button>
            <HardwareCalcPanel />
          </div>
        </div>
      )}

      <ConnectionDoctorModal
        isOpen={activeModal === "doctor"}
        onClose={closeModal}
      />
      <SettingsModal
        isOpen={activeModal === "settings"}
        onClose={closeModal}
      />
      <SnippetModal
        isOpen={activeModal === "snippets"}
        onClose={closeModal}
      />
      <ExamplesModal
        isOpen={activeModal === "examples"}
        onClose={closeModal}
      />
      <PinConflictModal
        isOpen={activeModal === "pinConflicts"}
        onClose={closeModal}
      />
      <SensorWizardModal
        isOpen={activeModal === "sensors"}
        onClose={closeModal}
      />
      <DocsModal
        isOpen={activeModal === "docs"}
        onClose={closeModal}
      />
      <MultiFlashModal
        isOpen={activeModal === "multiFlash"}
        onClose={closeModal}
      />
      <SnapshotModal
        isOpen={activeModal === "snapshots"}
        onClose={closeModal}
      />
      <AboutModal
        isOpen={activeModal === "about"}
        onClose={closeModal}
      />
      <UpdateNotification />
    </div>
  );
}
