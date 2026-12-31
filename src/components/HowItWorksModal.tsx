import { motion, AnimatePresence } from 'framer-motion';
import { X, Disc3, Waves, Clock3, Radio, PartyPopper, AlertTriangle } from 'lucide-react';
import { useModalBehavior } from '../hooks/useModalBehavior';

interface HowItWorksModalProps {
  open: boolean;
  onClose: () => void;
}

export function HowItWorksModal({ open, onClose }: HowItWorksModalProps) {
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
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.22 }}
            role="dialog"
            aria-modal="true"
            aria-label="How Midnight Drop Works"
            className="glass-panel-glow relative max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-3xl p-6 sm:p-8"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              className="absolute right-4 top-4 rounded-xl border border-white/10 bg-white/[0.04] p-2 text-white/70 transition-colors hover:bg-white/[0.1] hover:text-white"
              aria-label="Close How It Works"
            >
              <X className="h-4.5 w-4.5" />
            </button>

            <span className="font-mono-tabular text-xs font-semibold uppercase tracking-[0.2em] text-[#00E5FF]">
              How Midnight Drop Works
            </span>
            <h2 className="font-display mt-1 text-2xl font-bold text-white sm:text-3xl">
              Sample-accurate timing for your favorite moment
            </h2>

            <div className="mt-6 space-y-4">
              {[
                {
                  icon: Disc3,
                  title: '1. Local Audio Decoding',
                  body: 'Your MP3, WAV, M4A, or other audio file is decoded directly in browser memory via Web Audio API. Nothing is ever uploaded to any server.',
                },
                {
                  icon: Waves,
                  title: '2. FFT Beat Drop Detection',
                  body: 'A 1024-point Hann-windowed FFT measures bass energy (25–160 Hz), mid/high buildup tension, pre-drop silence breaks, and spectral-flux onset transients to suggest the top 3 drops snapped to the exact kick transient.',
                },
                {
                  icon: Clock3,
                  title: '3. Exact Midnight Math & Calibration',
                  body: 'Playback Start = Target Midnight − Selected Drop − Audio Output Latency Compensation. The Calibration tool fires an audio click while delaying the visual flash by your offset so you can align Bluetooth/speaker delay by ear without double-counting browser-reported latency.',
                },
                {
                  icon: Radio,
                  title: '4. Hardware Audio Clock Scheduling',
                  body: 'Instead of relying on jittery JavaScript timers, Midnight Drop anchors playback with AudioBufferSourceNode.start(when, offset) directly on the hardware audio clock, while monitoring wall-clock drift and offering optional /api/time server sync.',
                },
                {
                  icon: PartyPopper,
                  title: '5. Live Audio-Reactive Celebration',
                  body: 'At 12:00:00.000 AM, real-time FFT bass & energy drive fullscreen fireworks, shockwaves, confetti, and dynamic typography while your song continues uninterrupted.',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex gap-3.5 rounded-2xl border border-white/[0.07] bg-white/[0.025] p-4"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#8B5CF6]/20 text-[#00E5FF]">
                      <Icon className="h-4.5 w-4.5" />
                    </div>
                    <div>
                      <h3 className="font-display text-sm font-bold text-white">{item.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-white/65">{item.body}</p>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-5 rounded-2xl border border-amber-400/25 bg-amber-500/[0.08] p-4 text-xs text-amber-100/85">
              <div className="mb-1.5 flex items-center gap-2 font-semibold text-amber-200">
                <AlertTriangle className="h-4 w-4 text-amber-400" />
                <span>Real-world hardware &amp; browser limits</span>
              </div>
              <ul className="list-inside list-disc space-y-1 text-amber-100/75">
                <li>Keep this tab open and your device awake — mobile lock screens suspend Web Audio.</li>
                <li>Bluetooth speakers/headphones introduce codec delay (often 40–220 ms) that browsers cannot always measure; use Test Mode or the Calibration tool.</li>
                <li>Wired speakers or studio monitors give the tightest timing consistency.</li>
                <li>Device quartz clocks can differ from atomic time by seconds; use Server Clock Sync when available.</li>
              </ul>
            </div>

            <div className="mt-6 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl bg-white/10 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-white/20"
              >
                Got it
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
