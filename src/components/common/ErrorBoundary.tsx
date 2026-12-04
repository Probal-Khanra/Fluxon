import { Component, type ErrorInfo, type ReactNode } from "react";
import { AlertTriangle, Check, Copy, RotateCcw } from "lucide-react";

interface ErrorBoundaryProps {
  children: ReactNode;
  onResetView?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  componentStack: string;
  copied: boolean;
}

export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = {
      hasError: false,
      error: null,
      componentStack: "",
      copied: false,
    };
  }

  static getDerivedStateFromError(error: Error): Partial<ErrorBoundaryState> {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    this.setState({
      error,
      componentStack: info.componentStack ?? "",
    });
  }

  private handleCopyCrashReport = async () => {
    const { error, componentStack } = this.state;
    const report = [
      "# Fluxon UI Crash Report",
      "",
      `**Error:** ${error?.name ?? "Error"}: ${error?.message ?? "Unknown error"}`,
      "",
      "## Stack Trace",
      "```",
      error?.stack ?? "(no stack)",
      "```",
      "",
      "## Component Stack",
      "```",
      componentStack.trim() || "(no component stack)",
      "```",
    ].join("\n");

    try {
      await navigator.clipboard.writeText(report);
      this.setState({ copied: true });
      window.setTimeout(() => this.setState({ copied: false }), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts
    }
  };

  private handleResetView = () => {
    this.props.onResetView?.();
    this.setState({
      hasError: false,
      error: null,
      componentStack: "",
      copied: false,
    });
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { error, componentStack, copied } = this.state;

    return (
      <div className="h-full w-full bg-fluxon-bg text-fluxon-text flex items-center justify-center p-6">
        <div className="w-full max-w-2xl bg-fluxon-surface border border-fluxon-border rounded-lg shadow-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-fluxon-border flex items-center gap-3 bg-fluxon-accent/10">
            <AlertTriangle className="w-5 h-5 text-fluxon-accent shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-fluxon-text">
                Unexpected UI Error
              </h2>
              <p className="text-xs text-fluxon-muted mt-0.5">
                Fluxon caught a rendering crash. You can copy the crash report
                or reset to the Start Screen.
              </p>
            </div>
          </div>

          <div className="p-5 space-y-4">
            <div className="px-3 py-2 rounded bg-fluxon-bg border border-fluxon-border text-xs font-mono text-fluxon-accent">
              {error?.name ?? "Error"}: {error?.message ?? "Unknown error"}
            </div>

            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-fluxon-muted mb-1.5">
                Component Stack Trace
              </div>
              <pre className="max-h-56 overflow-auto p-3 rounded bg-fluxon-bg border border-fluxon-border text-[11px] font-mono text-fluxon-muted whitespace-pre-wrap">
                {componentStack.trim() ||
                  error?.stack ||
                  "No stack trace available."}
              </pre>
            </div>
          </div>

          <div className="px-5 py-3.5 border-t border-fluxon-border bg-fluxon-bg/50 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={this.handleCopyCrashReport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-fluxon-elevated hover:bg-fluxon-border border border-fluxon-border text-xs font-medium text-fluxon-text transition-colors"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5 text-fluxon-success" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copied ? "Copied" : "Copy Crash Report"}</span>
            </button>
            <button
              type="button"
              onClick={this.handleResetView}
              className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded bg-fluxon-accent hover:bg-fluxon-accentHover text-white text-xs font-medium transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset View</span>
            </button>
          </div>
        </div>
      </div>
    );
  }
}
