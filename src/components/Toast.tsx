import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';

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
      className="pointer-events-none fixed bottom-5 right-5 z-[80] max-w-sm"
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      <AnimatePresence>
        {toast && (
          <motion.div
            key={toast.id}
            initial={{ opacity: 0, y: 18, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.96 }}
            transition={{ duration: 0.18 }}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-2xl backdrop-blur-xl ${
              toast.tone === 'success'
                ? 'border-emerald-400/40 bg-[#071912]/95 text-emerald-100'
                : toast.tone === 'warn'
                  ? 'border-amber-400/45 bg-[#1b1407]/95 text-amber-100'
                  : 'border-white/20 bg-[#0d1018]/95 text-white/90'
            }`}
          >
            <span className="flex-1 leading-relaxed">{toast.message}</span>
            <button
              type="button"
              onClick={onDismiss}
              aria-label="Dismiss notification"
              className="-mr-1 -mt-0.5 rounded-md p-0.5 text-current opacity-60 transition-opacity hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
