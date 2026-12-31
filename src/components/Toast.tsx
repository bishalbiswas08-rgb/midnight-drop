import { AnimatePresence, motion } from 'framer-motion';
import { X, CheckCircle2, AlertTriangle, Info } from 'lucide-react';

export interface ToastMessage {
  id: number;
  message: string;
  tone: 'info' | 'success' | 'warn';
}

interface ToastProps {
  toast: ToastMessage | null;
  onDismiss: () => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  return (
    <div
      className="pointer-events-none fixed bottom-4 right-4 z-[80] max-w-sm"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            className="md-panel-elevated pointer-events-auto flex items-start gap-2.5 px-3.5 py-3 text-xs font-medium text-[var(--md-text)]"
          >
            {toast.tone === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[var(--md-success)]" />
            ) : toast.tone === 'warn' ? (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--md-warning)]" />
            ) : (
              <Info className="mt-0.5 h-4 w-4 shrink-0 text-[var(--md-accent)]" />
            )}
            <span className="flex-1 leading-relaxed">{toast.message}</span>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="-mr-1 -mt-0.5 rounded-[5px] p-1 text-[var(--md-text-muted)] transition-colors hover:bg-[var(--md-hover-surface)] hover:text-[var(--md-text)]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
