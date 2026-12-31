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
      localStorage.removeItem('midnight-drop:theme:v1');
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
      <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--md-bg)] px-4 py-12 text-[var(--md-text)]">
        <div className="md-panel-elevated w-full max-w-md p-7 text-center">
          <div className="mb-5 flex justify-center">
            <Logo size="lg" />
          </div>
          <div className="mx-auto mb-4 flex h-11 w-11 items-center justify-center rounded-[8px] border border-[var(--md-error-border)] bg-[var(--md-error-soft)] text-[var(--md-error)]">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <h1 className="font-display text-xl font-bold text-[var(--md-text)]">
            Something went wrong
          </h1>
          <p className="mt-2 text-sm text-[var(--md-text-secondary)]">
            Midnight Drop paused rendering after an unexpected error to protect your session.
          </p>
          {this.state.message && (
            <p className="md-well mt-3 break-words px-3 py-2 font-mono text-[11px] text-[var(--md-text-secondary)]">
              {this.state.message}
            </p>
          )}
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:justify-center">
            <button type="button" onClick={this.handleReload} className="md-btn md-btn-primary px-4 py-2.5 text-xs">
              <RotateCcw className="h-3.5 w-3.5" />
              Reload App
            </button>
            <button
              type="button"
              onClick={this.handleResetAndReload}
              className="md-btn md-btn-secondary px-4 py-2.5 text-xs"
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
