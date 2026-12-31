import { memo, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { ArrowRight, Upload, Play, ShieldCheck } from 'lucide-react';
import { useClockTick } from '../hooks/useClockTick';
import type { ResolvedTheme } from '../hooks/useTheme';
import { splitCountdownMs } from '../utils/time';

interface HeroSectionProps {
  nyeEpochMs: number;
  clockOffsetMs: number;
  tickEnabled: boolean;
  nyeYear: number;
  timezone: string;
  resolvedTheme: ResolvedTheme;
  onChooseSong: () => void;
  onTryDemo: () => void;
  isDemoLoading: boolean;
  hasSong: boolean;
  envelope: Float32Array | null;
}

const CHRONO_PALETTES: Record<
  ResolvedTheme,
  { base: string; accent: string; drop: string; tick: string }
> = {
  dark: {
    base: 'rgba(181, 192, 176, 0.40)',
    accent: '#F59E0B',
    drop: '#34E57A',
    tick: 'rgba(212, 230, 204, 0.18)',
  },
  light: {
    base: 'rgba(139, 117, 96, 0.30)',
    accent: '#8E603B',
    drop: '#4A7447',
    tick: 'rgba(94, 72, 50, 0.20)',
  },
};

function ChronographTimeline({
  envelope,
  resolvedTheme,
}: {
  envelope: Float32Array | null;
  resolvedTheme: ResolvedTheme;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Deterministic theme lookup avoids React child-before-parent useEffect race on theme switches.
    const palette = CHRONO_PALETTES[resolvedTheme];
    const baseColor = palette.base;
    const accentColor = palette.accent;
    const dropColor = palette.drop;
    const mutedLine = palette.tick;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const w = Math.max(1, rect.width);
    const h = Math.max(1, rect.height);
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    // Subtle ruler ticks along top edge
    ctx.fillStyle = mutedLine;
    const majorCount = 12;
    for (let i = 0; i <= majorCount * 4; i++) {
      const x = (i / (majorCount * 4)) * w;
      const isMajor = i % 4 === 0;
      ctx.fillRect(x, 0, 1, isMajor ? 7 : 3);
    }

    const dropRatio = 0.62;
    const bars = Math.max(44, Math.min(72, Math.floor(w / 6.5)));
    const gap = w / bars;
    const barW = Math.max(1.8, gap * 0.48);
    const midY = h * 0.56;

    for (let i = 0; i < bars; i++) {
      const norm = i / bars;
      let amp: number;
      if (envelope && envelope.length > 4) {
        const idx = Math.min(envelope.length - 1, Math.floor(norm * envelope.length));
        amp = Math.max(0.1, envelope[idx]);
      } else {
        // Disciplined buildup -> brief silence vacuum -> clean climax silhouette
        if (norm < 0.42) amp = 0.16 + norm * 0.5 + Math.sin(norm * 28) * 0.08;
        else if (norm < 0.56) amp = 0.36 + (norm - 0.42) * 1.9 + Math.sin(norm * 40) * 0.09;
        else if (norm < dropRatio - 0.015) amp = 0.12;
        else if (norm < 0.88) amp = 0.88 - (norm - dropRatio) * 0.85 + Math.sin(norm * 35) * 0.1;
        else amp = Math.max(0.12, 0.58 * (1 - (norm - 0.88) / 0.14));
      }

      const barH = Math.max(3, amp * (h * 0.58));
      const x = i * gap + (gap - barW) / 2;
      const y = midY - barH / 2;

      if (Math.abs(norm - dropRatio) < 0.012) {
        ctx.fillStyle = dropColor;
      } else if (norm > dropRatio) {
        ctx.fillStyle = accentColor;
      } else {
        ctx.fillStyle = baseColor;
      }
      ctx.globalAlpha = norm > dropRatio ? 0.88 : 0.72;
      ctx.beginPath();
      ctx.roundRect(x, y, barW, barH, 1.5);
      ctx.fill();
    }

    // Crisp 12:00 strike line
    const markerX = w * dropRatio;
    ctx.globalAlpha = 1;
    ctx.fillStyle = dropColor;
    ctx.fillRect(markerX - 0.75, 0, 1.5, h);
    ctx.beginPath();
    ctx.arc(markerX, 11, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }, [envelope, resolvedTheme]);

  return (
    <div className="relative">
      <div className="mb-2 flex items-center justify-between font-mono-tabular text-[10px] uppercase tracking-[0.12em] text-[var(--md-text-muted)]">
        <span>{envelope ? 'Active track profile' : 'Example buildup → drop'}</span>
        <span className="font-semibold text-[var(--md-drop)]">00:00:00.000 target</span>
      </div>
      <div className="md-well h-24 w-full overflow-hidden p-2">
        <canvas ref={canvasRef} className="h-full w-full" aria-hidden="true" />
      </div>
    </div>
  );
}

function HeroCountdownDigits({
  nyeEpochMs,
  clockOffsetMs,
  tickEnabled,
}: {
  nyeEpochMs: number;
  clockOffsetMs: number;
  tickEnabled: boolean;
}) {
  const nowMs = useClockTick(33, clockOffsetMs, tickEnabled);
  const parts = splitCountdownMs(Math.max(0, nyeEpochMs - nowMs));

  const cells = [
    ...(parts.days > 0 ? [{ label: 'DAYS', value: String(parts.days).padStart(2, '0') }] : []),
    { label: 'HRS', value: String(parts.hours).padStart(2, '0') },
    { label: 'MIN', value: String(parts.minutes).padStart(2, '0') },
    { label: 'SEC', value: String(parts.seconds).padStart(2, '0') },
    { label: 'MS', value: String(parts.milliseconds).padStart(3, '0'), isMs: true },
  ];

  return (
    <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-2 sm:gap-x-2">
      {cells.map((cell, idx) => (
        <div key={cell.label} className="flex items-baseline gap-1.5 sm:gap-2">
          <div className="flex flex-col">
            <span
              className={`font-mono-tabular font-semibold leading-none tracking-[-0.03em] ${
                cell.isMs
                  ? 'text-2xl text-[var(--md-drop)] sm:text-3xl'
                  : 'text-[2.1rem] text-[var(--md-text)] sm:text-[2.75rem]'
              }`}
            >
              {cell.value}
            </span>
            <span className="mt-1.5 font-mono-tabular text-[10px] tracking-[0.14em] text-[var(--md-text-muted)]">
              {cell.label}
            </span>
          </div>
          {idx < cells.length - 1 && (
            <span className="font-mono-tabular pb-4 text-xl text-[var(--md-text-muted)] opacity-55 sm:text-2xl">
              {cell.label === 'SEC' ? '.' : ':'}
            </span>
          )}
        </div>
      ))}
    </div>
  );
}

export const HeroSection = memo(function HeroSection({
  nyeEpochMs,
  clockOffsetMs,
  tickEnabled,
  nyeYear,
  timezone,
  resolvedTheme,
  onChooseSong,
  onTryDemo,
  isDemoLoading,
  hasSong,
  envelope,
}: HeroSectionProps) {
  return (
    <section className="relative z-10 px-4 pb-10 pt-10 sm:px-6 sm:pb-14 sm:pt-14">
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 lg:grid-cols-[1.08fr_0.92fr] lg:gap-12">
        {/* Left: Editorial lead */}
        <motion.div
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="mb-5 inline-flex items-center gap-2 font-mono-tabular text-[11px] font-medium uppercase tracking-[0.14em] text-[var(--md-text-muted)]">
            <ShieldCheck className="h-3.5 w-3.5 text-[var(--md-success)]" />
            <span>Local-first audio timing · Zero uploads</span>
          </div>

          <h1
            className="font-display max-w-xl font-bold leading-[1.04] tracking-[-0.035em] text-[var(--md-text)]"
            style={{ fontSize: 'clamp(2.35rem, 5vw, 4rem)' }}
          >
            Hit the drop at exactly midnight.
          </h1>

          <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-[var(--md-text-secondary)] sm:text-base">
            Drop in any track, pinpoint the beat drop with FFT analysis and a zoomable waveform,
            calibrate your speakers, and schedule playback on the Web Audio clock so the climax
            lands with the countdown.
          </p>

          <div className="mt-7 flex flex-col gap-2.5 sm:flex-row sm:items-center">
            <button
              type="button"
              onClick={onChooseSong}
              className="md-btn md-btn-primary h-11 px-5 text-sm"
            >
              <Upload className="h-4 w-4" />
              <span>{hasSong ? 'Open Studio Workspace' : 'Choose a song'}</span>
              <ArrowRight className="h-4 w-4 opacity-75" />
            </button>

            <button
              type="button"
              onClick={onTryDemo}
              disabled={isDemoLoading}
              className="md-btn md-btn-secondary h-11 px-5 text-sm"
            >
              <Play className={`h-3.5 w-3.5 ${isDemoLoading ? 'animate-pulse text-[var(--md-accent)]' : ''}`} />
              <span>{isDemoLoading ? 'Synthesizing demo…' : 'Try built-in demo'}</span>
            </button>
          </div>

          {/* Concise journey index */}
          <ol className="mt-8 grid max-w-lg grid-cols-2 gap-x-5 gap-y-2.5 border-t border-[var(--md-border)] pt-5 sm:grid-cols-4">
            {[
              { n: '01', t: 'Load track' },
              { n: '02', t: 'Select drop' },
              { n: '03', t: 'Calibrate' },
              { n: '04', t: 'Midnight' },
            ].map((item) => (
              <li key={item.n} className="flex items-baseline gap-2">
                <span className="font-mono-tabular text-[11px] font-medium text-[var(--md-text-muted)]">
                  {item.n}
                </span>
                <span className="text-xs font-medium text-[var(--md-text-secondary)]">
                  {item.t}
                </span>
              </li>
            ))}
          </ol>
        </motion.div>

        {/* Right: Live Precision Chronograph Card */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
          className="md-panel overflow-hidden"
        >
          <div className="flex items-center justify-between border-b border-[var(--md-border)] px-5 py-3">
            <span className="inline-flex items-center gap-2 font-mono-tabular text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--md-gold)]">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--md-gold)]" aria-hidden="true" />
              New Year {nyeYear}
            </span>
            <span className="font-mono-tabular text-[11px] text-[var(--md-text-muted)]">
              {timezone}
            </span>
          </div>

          <div className="px-5 pb-5 pt-6">
            <HeroCountdownDigits
              nyeEpochMs={nyeEpochMs}
              clockOffsetMs={clockOffsetMs}
              tickEnabled={tickEnabled}
            />

            <div className="mt-6 border-t border-[var(--md-border)] pt-5">
              <ChronographTimeline envelope={envelope} resolvedTheme={resolvedTheme} />
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-[var(--md-border)] bg-[var(--md-surface-well)] px-5 py-2.5 font-mono-tabular text-[11px] text-[var(--md-text-muted)]">
            <span>Target · Jan 1, {nyeYear} 00:00:00.000</span>
            <span>±10 ms edit step</span>
          </div>
        </motion.div>
      </div>
    </section>
  );
});
