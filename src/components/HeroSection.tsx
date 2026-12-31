import { memo, useEffect, useRef } from 'react';
import { motion } from 'framer-motion';
import { Upload, Sparkles, Radio, ChevronDown } from 'lucide-react';
import { useClockTick } from '../hooks/useClockTick';
import { splitCountdownMs } from '../utils/time';

interface HeroSectionProps {
  nyeEpochMs: number;
  clockOffsetMs: number;
  tickEnabled: boolean;
  nyeYear: number;
  timezone: string;
  onChooseSong: () => void;
  onTryDemo: () => void;
  isDemoLoading: boolean;
  hasSong: boolean;
  envelope: Float32Array | null;
}

function HeroWaveform({ envelope }: { envelope: Float32Array | null }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let rafId = 0;
    let phase = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      if (w <= 0 || h <= 0) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      ctx.clearRect(0, 0, w, h);
      const bars = Math.max(46, Math.min(96, Math.floor(w / 10)));
      const gap = w / bars;
      const barW = Math.max(2, gap * 0.52);
      const centerY = h / 2;

      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, '#00E5FF');
      grad.addColorStop(0.5, '#8B5CF6');
      grad.addColorStop(1, '#FF2D95');

      const dropRatio = 0.56;

      for (let i = 0; i < bars; i++) {
        const norm = i / bars;
        let amp: number;
        if (envelope && envelope.length > 4) {
          const idx = Math.min(envelope.length - 1, Math.floor(norm * envelope.length));
          const shimmer = prefersReduced ? 1 : 0.84 + 0.16 * Math.sin(phase * 1.9 + i * 0.32);
          amp = Math.max(0.12, envelope[idx] * shimmer);
        } else {
          // Dramatic festival waveform silhouette with rising buildup & huge drop past 56%
          const wave = Math.sin(norm * 14 + phase) * 0.16 + Math.sin(norm * 31 - phase * 1.3) * 0.12;
          let contour = 0.25 + norm * 0.32;
          if (norm > 0.48 && norm < 0.55) {
            contour = 0.16; // Pre-drop breath
          } else if (norm >= 0.55 && norm < 0.86) {
            contour = 0.82 - (norm - 0.55) * 0.35; // Drop explosion
          } else if (norm >= 0.86) {
            contour = 0.55 * (1 - (norm - 0.86) / 0.18);
          }
          amp = Math.max(0.1, Math.min(0.96, contour + (prefersReduced ? 0 : wave)));
        }

        const barH = Math.max(4, amp * (h * 0.82));
        const x = i * gap + (gap - barW) / 2;
        const y = centerY - barH / 2;

        ctx.fillStyle = grad;
        ctx.globalAlpha = norm >= dropRatio - 0.02 && norm <= dropRatio + 0.02 ? 1 : 0.48 + amp * 0.45;
        ctx.beginPath();
        ctx.roundRect(x, y, barW, barH, barW / 2);
        ctx.fill();
      }

      // Highlight glowing midnight drop line
      const markerX = w * dropRatio;
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.5;
      ctx.shadowColor = '#FF2D95';
      ctx.shadowBlur = 14;
      ctx.beginPath();
      ctx.moveTo(markerX, 4);
      ctx.lineTo(markerX, h - 4);
      ctx.stroke();
      ctx.shadowBlur = 0;

      // Glowing node on top of line
      ctx.fillStyle = '#FF2D95';
      ctx.beginPath();
      ctx.arc(markerX, 7, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;

      if (!prefersReduced) {
        phase += 0.032;
        rafId = requestAnimationFrame(draw);
      }
    };

    resize();
    draw();
    window.addEventListener('resize', resize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [envelope]);

  return (
    <div className="relative h-20 w-full sm:h-24">
      <canvas ref={canvasRef} className="h-full w-full" aria-hidden="true" />
      <div className="pointer-events-none absolute left-[56%] top-0 -translate-x-1/2 -translate-y-6 whitespace-nowrap rounded-full border border-[#FF2D95]/45 bg-[#FF2D95]/15 px-2.5 py-0.5 font-mono-tabular text-[10px] font-semibold uppercase tracking-wider text-[#ffc2e2] backdrop-blur-md">
        12:00:00 AM Drop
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

  const segments = [
    ...(parts.days > 0 ? [{ label: 'DAYS', value: String(parts.days).padStart(2, '0') }] : []),
    { label: 'HRS', value: String(parts.hours).padStart(2, '0') },
    { label: 'MIN', value: String(parts.minutes).padStart(2, '0') },
    { label: 'SEC', value: String(parts.seconds).padStart(2, '0') },
    { label: 'MS', value: String(parts.milliseconds).padStart(3, '0'), accent: true },
  ];

  return (
    <div className="flex flex-wrap items-baseline justify-center gap-2 sm:gap-4">
      {segments.map((seg, i) => (
        <div key={seg.label} className="flex items-baseline gap-2 sm:gap-4">
          <div className="flex flex-col items-center">
            <span
              className={`font-mono-tabular font-bold leading-none tracking-tight ${
                seg.accent
                  ? 'text-2xl text-[#00E5FF] sm:text-4xl'
                  : 'text-3xl text-white sm:text-6xl'
              }`}
            >
              {seg.value}
            </span>
            <span className="mt-1.5 font-mono-tabular text-[10px] tracking-[0.2em] text-white/45 sm:text-[11px]">
              {seg.label}
            </span>
          </div>
          {i < segments.length - 1 && (
            <span
              className={`font-mono-tabular pb-4 text-xl text-white/25 sm:text-4xl ${
                seg.label === 'SEC' ? 'text-[#00E5FF]/50' : ''
              }`}
            >
              {seg.label === 'SEC' ? '.' : ':'}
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
  onChooseSong,
  onTryDemo,
  isDemoLoading,
  hasSong,
  envelope,
}: HeroSectionProps) {

  return (
    <section className="relative z-10 px-4 pb-10 pt-10 sm:px-6 sm:pb-16 sm:pt-14">
      <div className="mx-auto max-w-5xl text-center">
        {/* Eyebrow badge */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-4 py-1.5 text-xs font-medium text-white/80 backdrop-blur-md"
        >
          <Radio className="h-3.5 w-3.5 text-[#00E5FF]" />
          <span>Precision Web Audio Sync · 100% Local &amp; Private</span>
        </motion.div>

        {/* Hero Headline */}
        <motion.h1
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.05 }}
          className="font-display mx-auto max-w-4xl text-4xl font-bold leading-[1.03] tracking-[-0.03em] text-white sm:text-6xl lg:text-7xl"
        >
          DROP THE BEAT.
          <span className="text-neon-gradient mt-1 block">RIGHT AT MIDNIGHT.</span>
        </motion.h1>

        {/* Supporting text */}
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.12 }}
          className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-white/68 sm:text-lg"
        >
          Pick your song. Choose your moment. Let the beat drop exactly when the New Year begins.
        </motion.p>

        {/* CTAs */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55, delay: 0.18 }}
          className="mt-8 flex flex-col items-center justify-center gap-3.5 sm:flex-row"
        >
          <button
            type="button"
            onClick={onChooseSong}
            className="group inline-flex w-full items-center justify-center gap-2.5 rounded-2xl bg-gradient-to-r from-[#8B5CF6] via-[#a855f7] to-[#FF2D95] px-7 py-4 font-display text-base font-bold text-white shadow-[0_12px_40px_-8px_rgba(139,92,246,0.65)] transition-all duration-200 hover:scale-[1.02] hover:shadow-[0_16px_48px_-6px_rgba(255,45,149,0.55)] active:scale-[0.99] sm:w-auto"
          >
            <Upload className="h-5 w-5 transition-transform group-hover:-translate-y-0.5" />
            <span>{hasSong ? 'Edit Your Song & Drop' : 'Choose Your Song'}</span>
          </button>

          <button
            type="button"
            onClick={onTryDemo}
            disabled={isDemoLoading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl border border-[#00E5FF]/35 bg-[#00E5FF]/[0.07] px-7 py-4 font-display text-base font-semibold text-[#d6fbff] backdrop-blur-md transition-all duration-200 hover:border-[#00E5FF]/70 hover:bg-[#00E5FF]/[0.14] disabled:opacity-60 sm:w-auto"
          >
            <Sparkles className={`h-4.5 w-4.5 text-[#00E5FF] ${isDemoLoading ? 'animate-spin' : ''}`} />
            <span>{isDemoLoading ? 'Synthesizing Demo...' : 'Try a Demo'}</span>
          </button>
        </motion.div>

        {/* Live countdown to next New Year + animated audio waveform */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.26 }}
          className="glass-panel-glow mx-auto mt-12 rounded-3xl p-5 sm:p-8"
        >
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2 text-xs text-white/60">
            <span className="inline-flex items-center gap-2 font-medium uppercase tracking-[0.16em] text-[#00E5FF]">
              <span className="h-2 w-2 rounded-full bg-[#00E5FF] shadow-[0_0_10px_#00E5FF]" />
              Countdown to {nyeYear}
            </span>
            <span className="font-mono-tabular text-white/50">{timezone}</span>
          </div>

          <HeroCountdownDigits
            nyeEpochMs={nyeEpochMs}
            clockOffsetMs={clockOffsetMs}
            tickEnabled={tickEnabled}
          />

          <div className="mt-9 border-t border-white/[0.08] pt-8">
            <HeroWaveform envelope={envelope} />
          </div>

          <div className="mt-4 flex items-center justify-center gap-1.5 text-xs text-white/45">
            <ChevronDown className="h-3.5 w-3.5" />
            <span>Follow the 5 steps below to lock in your midnight moment</span>
          </div>
        </motion.div>
      </div>
    </section>
  );
});
