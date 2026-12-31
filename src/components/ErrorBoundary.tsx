import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw, Trash2 } from 'lucide-react';
import { Logo } from './Logo';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  public state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected error occurred.',
    };
  }

  public componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Midnight Drop runtime error:', error, info.componentStack);
  }

  private handleReload = (): void => {
    window.location.reload();
  };

  private handleResetAndReload = (): void => {
    try {
      localStorage.removeItem('midnight-drop:prefs:v1');
    } catch {
      // Ignore storage access failures
    }
    window.location.reload();
  };

  public render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#050508] px-4 py-12 text-white">
        <div className="w-full max-w-md rounded-2xl border border-white/12 bg-[#0d0d14] p-7 text-center shadow-2xl">
          <div className="mb-5 flex justify-center">
            <Logo />
          </div>
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-xl border border-red-400/30 bg-red-500/10 text-red-300">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h1 className="font-display text-xl font-bold text-white">Something went wrong</h1>
          <p className="mt-2 text-sm text-white/65">
            Midnight Drop encountered an unexpected error and paused rendering to protect your session.
          </p>
          {this.state.message && (
            <p className="mt-3 rounded-lg border border-white/10 bg-black/40 px-3 py-2 font-mono text-[11px] text-white/70 break-words">
              {this.state.message}
            </p>
          )}
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-xs font-semibold text-[#050508] transition-opacity hover:opacity-90"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reload App
            </button>
            <button
              type="button"
              onClick={this.handleResetAndReload}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.05] px-4 py-2.5 text-xs font-semibold text-white/85 transition-colors hover:bg-white/[0.12]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Reset Preferences &amp; Reload
            </button>
          </div>
        </div>
      </div>
    );
  }
}
