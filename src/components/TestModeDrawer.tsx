import { motion, AnimatePresence } from 'framer-motion';
import { X, Play, CalendarClock } from 'lucide-react';
import { useModalBehavior } from '../hooks/useModalBehavior';
import { formatDurationMs } from '../utils/time';

interface TestModeDrawerProps {
  open: boolean;
  onClose: () => void;
  hasSong: boolean;
  songTitle: string | null;
  dropMs: number;
  isDemoLoading: boolean;
  onTryDemo: () => void;
  onStartTest: (seconds: 15 | 30 | 60) => void;
  onOpenCustomEvent: () => void;
}

export function TestModeDrawer({
  open,
  onClose,
  hasSong,
  songTitle,
  dropMs,
  isDemoLoading,
  onTryDemo,
  onStartTest,
  onOpenCustomEvent,
}: TestModeDrawerProps) {
  const closeBtnRef = useModalBehavior(open, onClose);
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--md-backdrop)] p-4 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            aria-label="Test Your Drop"
            className="md-panel-elevated relative w-full max-w-lg p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              className="md-btn md-btn-ghost absolute right-4 top-4 h-8 w-8 px-0"
              aria-label="Close Test Mode"
            >
              <X className="h-4 w-4" />
            </button>

            <p className="section-kicker">Simulation</p>
            <h2 className="font-display mt-1 pr-8 text-xl font-bold tracking-[-0.02em] text-[var(--md-text)]">
              Simulate midnight right now
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--md-text-secondary)]">
              Preview the playback offset, final 10-second anticipation, cue drop, and fullscreen
              fireworks without waiting for New Year&apos;s Eve.
            </p>

            {hasSong ? (
              <div className="md-well mt-5 flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs">
                <span className="truncate font-semibold text-[var(--md-text)]">{songTitle}</span>
                <span className="font-mono-tabular text-[var(--md-drop)]">
                  Cue {formatDurationMs(dropMs)}
                </span>
              </div>
            ) : (
              <div className="mt-5 flex flex-col gap-3 rounded-[8px] border border-[var(--md-accent-border)] bg-[var(--md-accent-soft)] p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-[var(--md-text)]">
                  Load the built-in 120 BPM demo track to run a test immediately.
                </p>
                <button
                  type="button"
                  disabled={isDemoLoading}
                  onClick={onTryDemo}
                  className="md-btn md-btn-primary h-8 shrink-0 px-3.5 text-xs"
                >
                  {isDemoLoading ? 'Synthesizing…' : 'Load demo'}
                </button>
              </div>
            )}

            <div className="mt-5 grid grid-cols-3 gap-2">
              {([15, 30, 60] as const).map((sec) => {
                const startOffsetMs = Math.max(0, dropMs - sec * 1000);
                return (
                  <button
                    key={sec}
                    type="button"
                    disabled={!hasSong}
                    onClick={() => {
                      onClose();
                      onStartTest(sec);
                    }}
                    className="md-btn md-btn-secondary flex-col gap-1 py-4 hover:border-[var(--md-drop-border)] hover:bg-[var(--md-drop-soft)]"
                  >
                    <Play className="h-3.5 w-3.5 text-[var(--md-drop)]" />
                    <span className="font-mono-tabular text-lg font-bold text-[var(--md-text)]">
                      {sec}s
                    </span>
                    <span className="font-mono-tabular text-[10px] font-normal text-[var(--md-text-muted)]">
                      {hasSong
                        ? dropMs >= sec * 1000
                          ? `from ${formatDurationMs(startOffsetMs, false).slice(0, 5)}`
                          : `waits ${Math.round((sec * 1000 - dropMs) / 1000)}s`
                        : 'Countdown'}
                    </span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenCustomEvent();
              }}
              className="md-btn md-btn-ghost mt-3 h-9 w-full border border-[var(--md-border)] text-xs"
            >
              <CalendarClock className="h-3.5 w-3.5 text-[var(--md-accent)]" />
              <span>Configure a Custom Date &amp; Time</span>
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
