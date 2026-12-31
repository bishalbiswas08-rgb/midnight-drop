import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Volume2, RotateCcw, Check } from 'lucide-react';
import { audioEngine } from '../services/audioEngine';
import type { LatencyMode } from '../types/midnight';

interface CalibrationModalProps {
  open: boolean;
  onClose: () => void;
  latencyMode: LatencyMode;
  manualLatencyMs: number;
  reportedLatencyMs: number;
  onApply: (mode: LatencyMode, manualMs: number) => void;
}

/**
 * Interactive audio-visual metronome calibration tool.
 * Flashes a visual ring while firing a crisp scheduled click via Web Audio.
 * Users can tap "TAP ON SOUND" repeatedly to measure perceived Bluetooth/speaker delay,
 * or dial the slider directly — with explicit anti-double-counting mode selection.
 */
export function CalibrationModal({
  open,
  onClose,
  latencyMode,
  manualLatencyMs,
  reportedLatencyMs,
  onApply,
}: CalibrationModalProps) {
  const [running, setRunning] = useState(false);
  const [flash, setFlash] = useState(false);
  const [draftMode, setDraftMode] = useState<LatencyMode>(latencyMode);
  const [draftMs, setDraftMs] = useState<number>(manualLatencyMs);
  const [tapSamples, setTapSamples] = useState<number[]>([]);
  const lastBeatPerfRef = useRef<number>(0);
  const beatCountRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (open) {
      setDraftMode(latencyMode);
      setDraftMs(manualLatencyMs);
      setTapSamples([]);
    } else {
      setRunning(false);
    }
  }, [open, latencyMode, manualLatencyMs]);

  useEffect(() => {
    if (!running || !open) {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    const triggerPulse = () => {
      const isAccent = beatCountRef.current % 4 === 0;
      beatCountRef.current += 1;
      lastBeatPerfRef.current = performance.now();
      setFlash(true);
      try {
        audioEngine.playCalibrationClick(isAccent);
      } catch {
        // Ignore if context locked
      }
      window.setTimeout(() => setFlash(false), 110);
    };

    void audioEngine.resumeContext().then(() => {
      triggerPulse();
      timerRef.current = window.setInterval(triggerPulse, 800);
    });

    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [running, open]);

  const handleTap = () => {
    if (!running || lastBeatPerfRef.current <= 0) return;
    const rawDelta = performance.now() - lastBeatPerfRef.current;
    // Only accept reasonable human tap delays (0..500ms after visual pulse)
    if (rawDelta >= 0 && rawDelta <= 500) {
      const next = [...tapSamples.slice(-7), Math.round(rawDelta)];
      setTapSamples(next);
      // Estimate latency by trimming extreme outliers if enough samples exist
      if (next.length >= 2) {
        const sorted = [...next].sort((a, b) => a - b);
        const mid = sorted[Math.floor(sorted.length / 2)];
        // Note: tap reaction time isn't pure codec delay, so gently remind user
        setDraftMs(Math.max(0, Math.min(800, Math.round(mid))));
      }
    }
  };

  const handleSave = () => {
    setRunning(false);
    onApply(draftMode, draftMs);
    onClose();
  };

  const effectiveTotal = draftMode === 'manual-only' ? draftMs : reportedLatencyMs + draftMs;

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
          onClick={() => {
            setRunning(false);
            onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            role="dialog"
            aria-modal="true"
            aria-label="Speaker and Bluetooth Latency Calibration"
            className="glass-panel-glow relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl p-6 sm:p-7"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                onClose();
              }}
              className="absolute right-4 top-4 rounded-xl border border-white/10 bg-white/[0.04] p-2 text-white/70 hover:text-white"
              aria-label="Close calibration modal"
            >
              <X className="h-4.5 w-4.5" />
            </button>

            <span className="font-mono-tabular text-xs font-semibold uppercase tracking-[0.2em] text-[#00E5FF]">
              Speaker &amp; Bluetooth Calibration
            </span>
            <h2 className="font-display mt-1 text-2xl font-bold text-white">
              Dial in audio output delay
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-white/60">
              Start the pulse below and check whether the click lines up with the cyan ring flash.
              Bluetooth headphones typically need <strong className="text-white">60–220 ms</strong>;
              wired speakers usually need <strong className="text-white">0–20 ms</strong>.
            </p>

            {/* Pulse visual */}
            <div className="my-6 flex flex-col items-center gap-4 rounded-2xl border border-white/[0.08] bg-black/35 py-7">
              <div className="relative flex h-24 w-24 items-center justify-center">
                <span
                  className={`absolute inset-0 rounded-full border-2 transition-all duration-100 ${
                    flash
                      ? 'scale-125 border-[#00E5FF] opacity-100 shadow-[0_0_40px_rgba(0,229,255,0.75)]'
                      : 'scale-95 border-white/20 opacity-40'
                  }`}
                />
                <div
                  className={`flex h-16 w-16 items-center justify-center rounded-full transition-all duration-75 ${
                    flash
                      ? 'scale-110 bg-[#00E5FF] text-[#050508] shadow-[0_0_32px_#00E5FF]'
                      : 'bg-white/10 text-white/70'
                  }`}
                >
                  <Volume2 className="h-6 w-6" />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setRunning((prev) => !prev)}
                  className={`rounded-xl px-5 py-2.5 text-xs font-bold transition-all ${
                    running
                      ? 'border border-[#FF2D95]/50 bg-[#FF2D95]/20 text-[#ffd1e8]'
                      : 'bg-[#00E5FF] text-[#050508] hover:bg-[#5eeeff]'
                  }`}
                >
                  {running ? 'Stop Pulse' : 'Start Audio Pulse'}
                </button>

                <button
                  type="button"
                  disabled={!running}
                  onClick={handleTap}
                  className="rounded-xl border border-white/20 bg-white/[0.07] px-4 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-white/[0.15] disabled:opacity-40"
                >
                  Tap When You Hear It
                </button>
              </div>

              {tapSamples.length > 0 && (
                <p className="font-mono-tabular text-[11px] text-white/55">
                  Recent taps: {tapSamples.map((v) => `${v}ms`).join(' · ')}
                  <span className="ml-1 text-white/40">(includes reaction time — fine-tune with Test Mode!)</span>
                </p>
              )}
            </div>

            {/* Accounting mode — prevents double counting */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold text-white/80">
                Latency Accounting Mode (No Double-Counting)
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setDraftMode('auto-plus-manual')}
                  className={`rounded-xl border p-3 text-left text-xs transition-all ${
                    draftMode === 'auto-plus-manual'
                      ? 'border-[#00E5FF]/60 bg-[#00E5FF]/12 text-white'
                      : 'border-white/10 bg-white/[0.03] text-white/65 hover:border-white/25'
                  }`}
                >
                  <p className="font-semibold">Auto + Extra Manual</p>
                  <p className="mt-0.5 text-[11px] text-white/55">
                    Adds browser ({reportedLatencyMs.toFixed(1)} ms) + your extra offset.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setDraftMode('manual-only')}
                  className={`rounded-xl border p-3 text-left text-xs transition-all ${
                    draftMode === 'manual-only'
                      ? 'border-[#FF2D95]/60 bg-[#FF2D95]/12 text-white'
                      : 'border-white/10 bg-white/[0.03] text-white/65 hover:border-white/25'
                  }`}
                >
                  <p className="font-semibold">Manual Total Override</p>
                  <p className="mt-0.5 text-[11px] text-white/55">
                    Ignores browser report — prevents double-counting.
                  </p>
                </button>
              </div>
            </div>

            {/* Slider */}
            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <span className="text-white/75">
                  {draftMode === 'manual-only' ? 'Total manual latency' : 'Extra unmeasured delay'}
                </span>
                <span className="font-mono-tabular font-bold text-[#00E5FF]">{draftMs} ms</span>
              </div>
              <input
                type="range"
                min={0}
                max={600}
                step={5}
                value={draftMs}
                onChange={(e) => setDraftMs(Number(e.target.value))}
                className="neon-range w-full"
              />
              <div className="mt-2 flex flex-wrap gap-1.5">
                {[0, 20, 60, 120, 180, 250].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDraftMs(preset)}
                    className={`rounded-lg border px-2.5 py-1 font-mono-tabular text-[11px] transition-colors ${
                      draftMs === preset
                        ? 'border-[#00E5FF]/60 bg-[#00E5FF]/20 text-white'
                        : 'border-white/10 bg-white/[0.03] text-white/60 hover:text-white'
                    }`}
                  >
                    {preset}ms
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-xs">
              <span className="text-white/65">Single total compensation applied:</span>
              <span className="font-mono-tabular text-sm font-bold text-white">
                −{effectiveTotal.toFixed(1)} ms
              </span>
            </div>

            <div className="mt-6 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setDraftMode('auto-plus-manual');
                  setDraftMs(0);
                  setTapSamples([]);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/12 px-3.5 py-2.5 text-xs font-medium text-white/70 hover:bg-white/[0.08] hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
              <button
                type="button"
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#00E5FF] px-5 py-2.5 text-xs font-bold text-[#050508] transition-opacity hover:opacity-95"
              >
                <Check className="h-4 w-4" />
                Apply Compensation
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
