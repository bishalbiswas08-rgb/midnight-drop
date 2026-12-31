import { motion, AnimatePresence } from 'framer-motion';
import { X, AlertTriangle } from 'lucide-react';
import { useModalBehavior } from '../hooks/useModalBehavior';

interface HowItWorksModalProps {
  open: boolean;
  onClose: () => void;
}

const STEPS = [
  {
    num: '01',
    title: 'Local Audio Decoding',
    body: 'Your MP3, WAV, M4A, or other audio file is decoded directly in browser memory via Web Audio API. Zero audio bytes leave your device.',
  },
  {
    num: '02',
    title: 'FFT Beat-Drop Analysis',
    body: 'A 1024-point Hann-windowed FFT measures bass energy (25–160 Hz), buildup tension, pre-drop silence breaks, and onset transients to surface the top three moments.',
  },
  {
    num: '03',
    title: 'Exact Midnight Math & Calibration',
    body: 'Playback Start = Target Midnight − Selected Drop − Audio Output Latency Compensation. The Calibration tool fires an audio click while delaying the visual flash by your offset so you can align Bluetooth/speaker delay by ear without double-counting browser-reported latency.',
  },
  {
    num: '04',
    title: 'Hardware Audio Clock Scheduling',
    body: 'Instead of relying on jittery JavaScript timers, playback is committed via AudioBufferSourceNode.start(when, offset) directly on the Web Audio clock, paired with optional 5-sample /api/time server sync.',
  },
  {
    num: '05',
    title: 'Bass-Reactive Midnight Experience',
    body: 'At the target instant, fullscreen fireworks and ambient shockwaves react to real-time FFT bass and energy while your track continues uninterrupted.',
  },
];

export function HowItWorksModal({ open, onClose }: HowItWorksModalProps) {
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
            aria-label="How Midnight Drop Works"
            className="md-panel-elevated relative max-h-[88vh] w-full max-w-2xl overflow-y-auto p-6 sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              className="md-btn md-btn-ghost absolute right-4 top-4 h-8 w-8 px-0"
              aria-label="Close How It Works"
            >
              <X className="h-4 w-4" />
            </button>

            <p className="section-kicker">Architecture Guide</p>
            <h2 className="font-display mt-1 pr-8 text-2xl font-bold tracking-[-0.025em] text-[var(--md-text)]">
              How Midnight Drop works
            </h2>

            <div className="mt-5 divide-y divide-[var(--md-border)] border-y border-[var(--md-border)]">
              {STEPS.map((item) => (
                <div key={item.num} className="grid grid-cols-[2.25rem_1fr] gap-3 py-4">
                  <span className="font-mono-tabular text-xs font-semibold text-[var(--md-accent)]">
                    {item.num}
                  </span>
                  <div>
                    <h3 className="font-display text-sm font-bold text-[var(--md-text)]">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--md-text-secondary)]">
                      {item.body}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <div className="mt-5 rounded-[8px] border border-[var(--md-warning-border)] bg-[var(--md-warning-soft)] p-4 text-xs text-[var(--md-text)]">
              <div className="mb-1.5 flex items-center gap-2 font-semibold text-[var(--md-warning)]">
                <AlertTriangle className="h-4 w-4" />
                <span>Real-world hardware &amp; browser limits</span>
              </div>
              <ul className="list-inside list-disc space-y-1 text-[var(--md-text-secondary)]">
                <li>Keep this tab open and awake — mobile lock screens suspend Web Audio.</li>
                <li>Bluetooth speakers/headphones introduce codec delay (often 40–220 ms); calibrate and test before midnight.</li>
                <li>Editor adjustment resolution is ±10 ms; final room timing depends on DAC, speaker, and device clock accuracy.</li>
              </ul>
            </div>

            <div className="mt-5 flex justify-end">
              <button type="button" onClick={onClose} className="md-btn md-btn-primary h-9 px-4 text-xs">
                Got it
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
