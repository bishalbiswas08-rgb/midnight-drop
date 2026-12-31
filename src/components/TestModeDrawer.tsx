import { motion, AnimatePresence } from 'framer-motion';
import { X, FlaskConical, Sparkles, CalendarClock, Play } from 'lucide-react';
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-md"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 14 }}
            role="dialog"
            aria-modal="true"
            aria-label="Test Your Drop"
            className="glass-panel-glow relative w-full max-w-lg rounded-3xl p-6 sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 rounded-xl border border-white/10 bg-white/[0.04] p-2 text-white/70 hover:text-white"
              aria-label="Close Test Mode"
            >
              <X className="h-4.5 w-4.5" />
            </button>

            <div className="inline-flex items-center gap-1.5 rounded-full border border-[#FF2D95]/35 bg-[#FF2D95]/12 px-3 py-1 text-[11px] font-semibold text-[#ffd1e8]">
              <FlaskConical className="h-3.5 w-3.5" />
              Test Your Drop
            </div>

            <h2 className="font-display mt-3 text-2xl font-bold text-white">
              Simulate midnight right now
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-white/65">
              Preview the exact playback offset, final 10-second anticipation, beat drop, and
              fullscreen fireworks celebration — without waiting for New Year&apos;s Eve.
            </p>

            {hasSong ? (
              <div className="mt-5 rounded-2xl border border-white/[0.09] bg-black/35 p-3.5 text-xs">
                <span className="text-white/50">Active song: </span>
                <span className="font-semibold text-white">{songTitle}</span>
                <span className="mx-2 text-white/25">·</span>
                <span className="font-mono-tabular text-[#00E5FF]">
                  Drop {formatDurationMs(dropMs)}
                </span>
              </div>
            ) : (
              <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-[#00E5FF]/30 bg-[#00E5FF]/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-xs text-[#d6fbff]">
                  Load our original festival demo track to test immediately!
                </p>
                <button
                  type="button"
                  disabled={isDemoLoading}
                  onClick={onTryDemo}
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#00E5FF] px-4 py-2 text-xs font-bold text-[#050508] hover:bg-[#5ceeff] disabled:opacity-60"
                >
                  <Sparkles className={`h-3.5 w-3.5 ${isDemoLoading ? 'animate-spin' : ''}`} />
                  {isDemoLoading ? 'Generating...' : 'Load Demo'}
                </button>
              </div>
            )}

            <div className="mt-5 grid grid-cols-3 gap-3">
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
                    className="group flex flex-col items-center rounded-2xl border border-white/12 bg-white/[0.04] px-3 py-4 text-center transition-all hover:border-[#FF2D95] hover:bg-[#FF2D95]/18 disabled:opacity-40"
                  >
                    <Play className="mb-1.5 h-4 w-4 text-[#FF2D95] transition-transform group-hover:scale-110" />
                    <span className="font-mono-tabular text-xl font-bold text-white">{sec}s</span>
                    <span className="mt-1 font-mono-tabular text-[10px] text-white/50">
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
              className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-white/12 bg-white/[0.03] py-3 text-xs font-semibold text-white/80 transition-colors hover:border-[#8B5CF6]/50 hover:bg-[#8B5CF6]/15 hover:text-white"
            >
              <CalendarClock className="h-4 w-4 text-[#8B5CF6]" />
              <span>Use a Custom Date &amp; Time (Birthday, Party, Event)</span>
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
