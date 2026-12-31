import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Volume2, RotateCcw, Check } from 'lucide-react';
import { useModalBehavior } from '../hooks/useModalBehavior';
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
 * Phase-aligned audio-visual latency calibration studio.
 * Fires a Web Audio click at t = 0 and delays the visual flash by `draftMs`.
 * When `draftMs` matches real speaker/Bluetooth codec delay, the audible click
 * aligns directly with the ring flash without reaction-time distortion.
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

  const draftMsRef = useRef(draftMs);
  draftMsRef.current = draftMs;
  const lastAudioPerfRef = useRef<number>(0);
  const beatCountRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const timeoutsRef = useRef<Set<number>>(new Set());

  const handleClose = useCallback(() => {
    setRunning(false);
    setFlash(false);
    onClose();
  }, [onClose]);

  const closeBtnRef = useModalBehavior(open, handleClose);

  const clearScheduledTimeouts = useCallback(() => {
    timeoutsRef.current.forEach((id) => window.clearTimeout(id));
    timeoutsRef.current.clear();
  }, []);

  useEffect(() => {
    if (open) {
      setDraftMode(latencyMode);
      setDraftMs(manualLatencyMs);
      setTapSamples([]);
    } else {
      setRunning(false);
      setFlash(false);
      clearScheduledTimeouts();
    }
  }, [open, latencyMode, manualLatencyMs, clearScheduledTimeouts]);

  useEffect(() => {
    if (!running || !open) {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      clearScheduledTimeouts();
      setFlash(false);
      return;
    }

    let cancelled = false;

    const triggerPulse = () => {
      if (cancelled) return;
      const isAccent = beatCountRef.current % 4 === 0;
      beatCountRef.current += 1;
      lastAudioPerfRef.current = performance.now();
      const visualDelayMs = Math.max(0, Math.min(1000, draftMsRef.current));

      try {
        audioEngine.playCalibrationClick(isAccent);
      } catch {
        // Ignore if context is suspended/locked
      }

      const showFlash = () => {
        if (cancelled) return;
        setFlash(true);
        const offId = window.setTimeout(() => {
          timeoutsRef.current.delete(offId);
          if (!cancelled) setFlash(false);
        }, 110);
        timeoutsRef.current.add(offId);
      };

      if (visualDelayMs === 0) {
        showFlash();
      } else {
        const delayId = window.setTimeout(() => {
          timeoutsRef.current.delete(delayId);
          showFlash();
        }, visualDelayMs);
        timeoutsRef.current.add(delayId);
      }
    };

    void audioEngine
      .resumeContext()
      .then(() => {
        if (cancelled) return;
        triggerPulse();
        timerRef.current = window.setInterval(triggerPulse, 850);
      })
      .catch(() => {
        if (!cancelled) setRunning(false);
      });

    return () => {
      cancelled = true;
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
      clearScheduledTimeouts();
      setFlash(false);
    };
  }, [running, open, clearScheduledTimeouts]);

  const handleTap = () => {
    if (!running || lastAudioPerfRef.current <= 0) return;
    const rawDelta = performance.now() - lastAudioPerfRef.current;
    if (rawDelta >= 0 && rawDelta <= 700) {
      setTapSamples((prev) => [...prev.slice(-7), Math.round(rawDelta)]);
    }
  };

  const medianTapMs = (() => {
    if (tapSamples.length === 0) return null;
    const sorted = [...tapSamples].sort((a, b) => a - b);
    return sorted[Math.floor(sorted.length / 2)];
  })();

  const handleSave = () => {
    setRunning(false);
    onApply(draftMode, Math.max(0, Math.min(2000, Math.round(draftMs))));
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--md-backdrop)] p-4 backdrop-blur-sm"
          onClick={handleClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 8 }}
            transition={{ duration: 0.18 }}
            role="dialog"
            aria-modal="true"
            aria-label="Speaker and Bluetooth Latency Calibration"
            className="md-panel-elevated relative max-h-[90vh] w-full max-w-lg overflow-y-auto p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              ref={closeBtnRef}
              type="button"
              onClick={handleClose}
              className="md-btn md-btn-ghost absolute right-4 top-4 h-8 w-8 px-0"
              aria-label="Close calibration modal"
            >
              <X className="h-4 w-4" />
            </button>

            <p className="section-kicker">Audio Calibration</p>
            <h2 className="font-display mt-1 pr-8 text-xl font-bold tracking-[-0.02em] text-[var(--md-text)]">
              Speaker &amp; Bluetooth delay
            </h2>
            <p className="mt-1.5 text-xs leading-relaxed text-[var(--md-text-secondary)]">
              Start the pulse and adjust the offset until the click you{' '}
              <strong className="text-[var(--md-text)]">hear</strong> aligns with the visual flash
              (flash is delayed by your offset). Bluetooth typically adds{' '}
              <strong className="text-[var(--md-text)]">60–220 ms</strong>; wired audio{' '}
              <strong className="text-[var(--md-text)]">0–20 ms</strong>.
            </p>

            {/* Phase alignment scope */}
            <div className="md-well my-5 flex flex-col items-center gap-4 py-7">
              <div className="relative flex h-24 w-24 items-center justify-center">
                {/* Crosshair ticks */}
                <span className="absolute inset-x-0 top-1/2 h-px bg-[var(--md-border)]" aria-hidden="true" />
                <span className="absolute inset-y-0 left-1/2 w-px bg-[var(--md-border)]" aria-hidden="true" />
                <span
                  className={`absolute inset-0 rounded-full border-2 transition-all duration-100 ${
                    flash
                      ? 'scale-110 border-[var(--md-accent)] opacity-100'
                      : 'scale-95 border-[var(--md-border-strong)] opacity-60'
                  }`}
                />
                <div
                  className={`relative z-10 flex h-14 w-14 items-center justify-center rounded-full border transition-all duration-75 ${
                    flash
                      ? 'border-[var(--md-accent)] bg-[var(--md-accent)] text-white'
                      : 'border-[var(--md-border-strong)] bg-[var(--md-surface)] text-[var(--md-text-secondary)]'
                  }`}
                >
                  <Volume2 className="h-5 w-5" />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => setRunning((prev) => !prev)}
                  className={`md-btn h-9 px-4 text-xs ${
                    running ? 'md-btn-drop' : 'md-btn-primary'
                  }`}
                >
                  {running ? 'Stop Pulse' : 'Start Audio Pulse'}
                </button>

                <button
                  type="button"
                  disabled={!running}
                  onClick={handleTap}
                  className="md-btn md-btn-secondary h-9 px-4 text-xs"
                >
                  Tap On Sound (Reference)
                </button>
              </div>

              {medianTapMs !== null && (
                <p className="px-4 text-center font-mono-tabular text-[11px] text-[var(--md-text-secondary)]">
                  Median tap: <strong className="text-[var(--md-text)]">{medianTapMs} ms</strong> ({tapSamples.length} taps)
                  <span className="mt-0.5 block text-[10px] text-[var(--md-text-muted)]">
                    Includes ~150–250 ms human reaction time — align flash &amp; click directly for accuracy.
                  </span>
                </p>
              )}
            </div>

            {/* Accounting mode */}
            <div>
              <span className="mb-2 block font-mono-tabular text-[10px] font-semibold uppercase tracking-[0.12em] text-[var(--md-text-muted)]">
                Accounting Mode (Prevents Double-Counting)
              </span>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <button
                  type="button"
                  aria-pressed={draftMode === 'auto-plus-manual'}
                  onClick={() => setDraftMode('auto-plus-manual')}
                  className={`rounded-[8px] border p-3 text-left text-xs transition-colors ${
                    draftMode === 'auto-plus-manual'
                      ? 'border-[var(--md-accent-border)] bg-[var(--md-accent-soft)] text-[var(--md-text)]'
                      : 'border-[var(--md-border)] bg-[var(--md-surface-well)] text-[var(--md-text-secondary)] hover:border-[var(--md-border-strong)]'
                  }`}
                >
                  <p className="font-semibold">Auto + Extra Manual</p>
                  <p className="mt-0.5 font-mono-tabular text-[10px] text-[var(--md-text-muted)]">
                    Browser ({reportedLatencyMs.toFixed(1)} ms) + offset
                  </p>
                </button>
                <button
                  type="button"
                  aria-pressed={draftMode === 'manual-only'}
                  onClick={() => setDraftMode('manual-only')}
                  className={`rounded-[8px] border p-3 text-left text-xs transition-colors ${
                    draftMode === 'manual-only'
                      ? 'border-[var(--md-drop-border)] bg-[var(--md-drop-soft)] text-[var(--md-text)]'
                      : 'border-[var(--md-border)] bg-[var(--md-surface-well)] text-[var(--md-text-secondary)] hover:border-[var(--md-border-strong)]'
                  }`}
                >
                  <p className="font-semibold">Manual Total Override</p>
                  <p className="mt-0.5 font-mono-tabular text-[10px] text-[var(--md-text-muted)]">
                    Ignores browser latency report
                  </p>
                </button>
              </div>
            </div>

            {/* Slider + numeric input */}
            <div className="mt-5">
              <div className="mb-2 flex items-center justify-between gap-2 text-xs">
                <label htmlFor="calib-latency-input" className="text-[var(--md-text-secondary)]">
                  {draftMode === 'manual-only' ? 'Total manual latency' : 'Extra unmeasured delay'}
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    id="calib-latency-input"
                    type="number"
                    min={0}
                    max={2000}
                    step={5}
                    value={draftMs}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      if (Number.isFinite(val)) {
                        setDraftMs(Math.max(0, Math.min(2000, Math.round(val))));
                      }
                    }}
                    className="md-input font-mono-tabular h-8 w-20 px-2 text-right text-xs font-semibold"
                  />
                  <span className="font-mono-tabular text-[var(--md-text-muted)]">ms</span>
                </div>
              </div>
              <input
                type="range"
                min={0}
                max={1000}
                step={5}
                value={Math.min(1000, draftMs)}
                onChange={(e) => setDraftMs(Number(e.target.value))}
                aria-label="Calibration latency offset in milliseconds"
                className="studio-range w-full"
              />
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                {[0, 20, 60, 120, 180, 250, 400].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setDraftMs(preset)}
                    className={`rounded-[5px] border px-2 py-1 font-mono-tabular text-[11px] transition-colors ${
                      draftMs === preset
                        ? 'border-[var(--md-accent-border)] bg-[var(--md-accent-soft)] text-[var(--md-accent)]'
                        : 'border-[var(--md-border)] bg-[var(--md-surface-well)] text-[var(--md-text-secondary)] hover:text-[var(--md-text)]'
                    }`}
                  >
                    {preset}ms
                  </button>
                ))}
              </div>
            </div>

            <div className="md-well mt-5 flex items-center justify-between px-4 py-3 text-xs">
              <span className="text-[var(--md-text-secondary)]">Single total compensation applied</span>
              <span className="font-mono-tabular text-sm font-bold text-[var(--md-text)]">
                −{effectiveTotal.toFixed(1)} ms
              </span>
            </div>

            <div className="mt-5 flex items-center justify-between gap-2 border-t border-[var(--md-border)] pt-4">
              <button
                type="button"
                onClick={() => {
                  setDraftMode('auto-plus-manual');
                  setDraftMs(0);
                  setTapSamples([]);
                }}
                className="md-btn md-btn-secondary h-9 px-3.5 text-xs"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset
              </button>
              <button type="button" onClick={handleSave} className="md-btn md-btn-primary h-9 px-4 text-xs">
                <Check className="h-3.5 w-3.5" />
                Apply Compensation
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
