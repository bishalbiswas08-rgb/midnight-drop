import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  RotateCcw,
  ArrowLeft,
  Volume2,
  VolumeX,
  Sparkles,
  SlidersHorizontal,
} from 'lucide-react';
import { audioEngine } from '../services/audioEngine';

interface CelebrationOverlayProps {
  open: boolean;
  headline: string;
  subtitle: string;
  isTestMode: boolean;
  volume: number;
  muted: boolean;
  onChangeVolume: (v: number) => void;
  onToggleMute: () => void;
  onReplay: () => void;
  onExit: () => void;
  onFineTuneDrop: (deltaMs: number) => void;
  currentDropMs: number;
}

interface FireworkRocket {
  x: number;
  y: number;
  vx: number;
  vy: number;
  targetY: number;
  color: string;
  trail: Array<{ x: number; y: number }>;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  gravity: number;
}

interface Confetti {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  rot: number;
  vrot: number;
  color: string;
}

interface Shockwave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

const PALETTE = ['#00E5FF', '#8B5CF6', '#FF2D95', '#FDE047', '#FFFFFF', '#A855F7', '#38BDF8'];
const MAX_SPARKS = 550;
const MAX_SHOCKWAVES = 20;

export function CelebrationOverlay({
  open,
  headline,
  subtitle,
  isTestMode,
  volume,
  muted,
  onChangeVolume,
  onToggleMute,
  onReplay,
  onExit,
  onFineTuneDrop,
  currentDropMs,
}: CelebrationOverlayProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const headlineRef = useRef<HTMLHeadingElement | null>(null);
  const exitBtnRef = useRef<HTMLButtonElement | null>(null);
  const [initialBurst, setInitialBurst] = useState(false);

  // Lock body scroll and focus exit button when celebration opens
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const focusId = window.setTimeout(() => exitBtnRef.current?.focus(), 0);
    return () => {
      window.clearTimeout(focusId);
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) {
      setInitialBurst(false);
      return;
    }
    setInitialBurst(true);
    const t = window.setTimeout(() => setInitialBurst(false), 900);
    return () => window.clearTimeout(t);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let rafId = 0;
    let frame = 0;
    let lastAutoLaunch = 0;
    let flashDecay = 1;

    const rockets: FireworkRocket[] = [];
    const sparks: Spark[] = [];
    const confetti: Confetti[] = [];
    const shockwaves: Shockwave[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const explode = (x: number, y: number, color: string, power = 1) => {
      if (sparks.length > MAX_SPARKS - 40) return;
      const count = prefersReduced ? 18 : Math.min(85, Math.floor(38 + power * 32));
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const speed = (1.6 + Math.random() * 5.2) * power;
        sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 1,
          maxLife: 48 + Math.random() * 44,
          size: 1.6 + Math.random() * 2.8,
          color: Math.random() > 0.22 ? color : PALETTE[Math.floor(Math.random() * PALETTE.length)],
          gravity: 0.055 + Math.random() * 0.025,
        });
      }
      if (shockwaves.length < MAX_SHOCKWAVES) {
        shockwaves.push({
          x,
          y,
          radius: 12,
          maxRadius: 120 + power * 140,
          alpha: 0.8,
          color,
        });
      }
    };

    const launchRocket = (power = 1) => {
      const x = width * (0.12 + Math.random() * 0.76);
      const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
      rockets.push({
        x,
        y: height + 10,
        vx: (Math.random() - 0.5) * 2.2,
        vy: -(8.5 + Math.random() * 5.2) * Math.min(1.25, 0.85 + power * 0.2),
        targetY: height * (0.14 + Math.random() * 0.36),
        color,
        trail: [],
      });
    };

    const spawnConfettiBurst = (count: number) => {
      for (let i = 0; i < count; i++) {
        confetti.push({
          x: Math.random() * width,
          y: -20 - Math.random() * 140,
          vx: (Math.random() - 0.5) * 3.2,
          vy: 2.2 + Math.random() * 3.8,
          w: 6 + Math.random() * 7,
          h: 3 + Math.random() * 5,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.18,
          color: PALETTE[Math.floor(Math.random() * PALETTE.length)],
        });
      }
    };

    resize();
    window.addEventListener('resize', resize);

    // Massive opening salvo RIGHT at midnight drop!
    explode(width * 0.5, height * 0.38, '#FF2D95', 1.45);
    explode(width * 0.26, height * 0.32, '#00E5FF', 1.2);
    explode(width * 0.74, height * 0.3, '#8B5CF6', 1.25);
    spawnConfettiBurst(prefersReduced ? 30 : 120);
    shockwaves.push({
      x: width / 2,
      y: height / 2,
      radius: 24,
      maxRadius: Math.max(width, height) * 0.82,
      alpha: 0.95,
      color: '#00E5FF',
    });

    const render = () => {
      frame += 1;
      const metrics = audioEngine.getRealTimeMetrics();

      if (metrics.isBeat && !prefersReduced) {
        flashDecay = Math.max(flashDecay, 0.45 + metrics.beatStrength * 0.55);
        if (shockwaves.length < MAX_SHOCKWAVES) {
          shockwaves.push({
            x: width / 2,
            y: height / 2,
            radius: 40,
            maxRadius: Math.min(width, height) * (0.45 + metrics.beatStrength * 0.4),
            alpha: 0.35 + metrics.beatStrength * 0.3,
            color: metrics.bass > 0.65 ? '#FF2D95' : '#00E5FF',
          });
        }
        if (rockets.length < 7) {
          launchRocket(0.9 + metrics.beatStrength * 0.45);
        }
        if (confetti.length < 180 && metrics.bass > 0.48) {
          spawnConfettiBurst(10);
        }
      } else {
        flashDecay *= 0.91;
      }

      // Mutate headline transform/glow directly to avoid 30fps React re-renders
      if (headlineRef.current && !prefersReduced) {
        const scale = 1 + metrics.bass * 0.08 + flashDecay * 0.05;
        headlineRef.current.style.transform = `scale(${scale.toFixed(4)})`;
        headlineRef.current.style.textShadow = `0 0 ${Math.round(24 + metrics.bass * 45)}px rgba(0,229,255,0.85), 0 0 ${Math.round(48 + flashDecay * 55)}px rgba(255,45,149,0.75)`;
      }

      // Soft motion trail clear
      ctx.fillStyle = prefersReduced ? 'rgba(5, 5, 10, 0.35)' : 'rgba(5, 5, 10, 0.2)';
      ctx.fillRect(0, 0, width, height);

      // Audio-reactive central aurora glow
      const glowRadius = Math.max(width, height) * (0.34 + metrics.bass * 0.26);
      const bgGlow = ctx.createRadialGradient(
        width / 2,
        height / 2,
        0,
        width / 2,
        height / 2,
        glowRadius
      );
      bgGlow.addColorStop(0, `rgba(139, 92, 246, ${0.18 + metrics.bass * 0.26})`);
      bgGlow.addColorStop(0.5, `rgba(255, 45, 149, ${0.09 + metrics.mid * 0.14})`);
      bgGlow.addColorStop(1, 'rgba(5, 5, 10, 0)');
      ctx.fillStyle = bgGlow;
      ctx.fillRect(0, 0, width, height);

      // Auto launch fireworks steadily even during quieter song sections
      const now = performance.now();
      const cadence = prefersReduced ? 1700 : 950 - Math.min(480, metrics.rms * 550);
      if (now - lastAutoLaunch > cadence) {
        launchRocket(0.85 + metrics.bass * 0.5);
        lastAutoLaunch = now;
      }

      // Shockwaves
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.radius += (sw.maxRadius - sw.radius) * 0.08 + 3;
        sw.alpha *= 0.94;
        if (sw.alpha < 0.02 || sw.radius >= sw.maxRadius) {
          shockwaves.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.strokeStyle = sw.color;
        ctx.globalAlpha = sw.alpha;
        ctx.lineWidth = 2.5;
        ctx.stroke();
        ctx.restore();
      }

      // Rockets
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 8) r.trail.shift();
        r.x += r.vx;
        r.y += r.vy;
        r.vy += 0.12;

        ctx.save();
        ctx.beginPath();
        r.trail.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 2;
        ctx.globalAlpha = 0.7;
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (r.y <= r.targetY || r.vy >= -0.6) {
          explode(r.x, r.y, r.color, 0.9 + metrics.bass * 0.55);
          rockets.splice(i, 1);
        }
      }

      // Sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vy += s.gravity;
        s.vx *= 0.985;
        s.vy *= 0.985;
        s.life += 1;
        const alpha = Math.max(0, 1 - s.life / s.maxLife);
        if (alpha <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        ctx.shadowColor = s.color;
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * alpha + 0.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Confetti ribbons
      for (let i = confetti.length - 1; i >= 0; i--) {
        const c = confetti[i];
        c.x += c.vx + Math.sin(frame * 0.04 + i) * 0.45;
        c.y += c.vy;
        c.rot += c.vrot;
        if (c.y > height + 30) {
          if (confetti.length > 140) {
            confetti.splice(i, 1);
            continue;
          }
          c.y = -20;
          c.x = Math.random() * width;
        }
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    render();
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [open]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[70] flex flex-col items-center justify-center overflow-hidden bg-[#05050a]"
          role="dialog"
          aria-modal="true"
          aria-label={headline}
        >
          {/* Fullscreen fireworks & confetti canvas */}
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

          {/* Opening cinematic drop flash */}
          <AnimatePresence>
            {initialBurst && (
              <motion.div
                initial={{ opacity: 0.72 }}
                animate={{ opacity: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.85, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,#ffffff_0%,#00E5FF_32%,#FF2D95_68%,transparent_100%)]"
              />
            )}
          </AnimatePresence>

          {/* Main dynamic headline */}
          <div className="pointer-events-none relative z-10 flex flex-col items-center px-6 text-center">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/25 bg-black/45 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.22em] text-[#00E5FF] backdrop-blur-md"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{isTestMode ? 'Test Drop Celebration' : 'Right On The Beat'}</span>
            </motion.div>

            <motion.h1
              ref={headlineRef}
              initial={{ scale: 0.72, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 260, damping: 20 }}
              className="font-display max-w-5xl text-5xl font-bold leading-[0.98] tracking-[-0.03em] text-white will-change-transform sm:text-7xl lg:text-8xl"
              style={{
                textShadow: '0 0 28px rgba(0,229,255,0.8), 0 0 52px rgba(255,45,149,0.7)',
              }}
            >
              {headline}
            </motion.h1>

            <p className="mt-5 max-w-xl text-sm font-medium text-white/80 sm:text-lg">
              {subtitle}
            </p>
          </div>

          {/* Floating bottom control bar */}
          <div className="fixed bottom-6 left-1/2 z-20 flex w-[calc(100%-2rem)] max-w-2xl -translate-x-1/2 flex-col items-center gap-3 rounded-2xl border border-white/15 bg-[#05050a]/75 p-3.5 backdrop-blur-xl sm:p-4">
            <div className="flex w-full flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-2">
                <button
                  ref={exitBtnRef}
                  type="button"
                  onClick={onExit}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 py-2 text-xs font-semibold text-white hover:bg-white/[0.15]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Studio
                </button>
                <button
                  type="button"
                  onClick={onReplay}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#8B5CF6] to-[#FF2D95] px-4 py-2 text-xs font-bold text-white hover:opacity-95"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Replay
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="rounded-lg border border-white/12 bg-white/[0.05] p-2 text-white/80 hover:text-white"
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="h-4 w-4 text-red-300" />
                  ) : (
                    <Volume2 className="h-4 w-4 text-[#00E5FF]" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={muted ? 0 : volume}
                  onChange={(e) => onChangeVolume(Number(e.target.value))}
                  className="neon-range w-24"
                  aria-label="Celebration volume"
                />
              </div>
            </div>

            {/* Post-test timing fine-tune bar */}
            {isTestMode && (
              <div className="flex w-full flex-wrap items-center justify-center gap-2 border-t border-white/[0.08] pt-2.5 text-[11px]">
                <span className="inline-flex items-center gap-1 text-white/60">
                  <SlidersHorizontal className="h-3 w-3 text-[#00E5FF]" />
                  Fine-tune drop ({(currentDropMs / 1000).toFixed(3)}s):
                </span>
                {/* Playback start = Target - dropMs - latency: larger dropMs starts song earlier (fixes late drop). */}
                {[
                  { delta: 50, label: 'Late? +50ms' },
                  { delta: 20, label: '+20ms' },
                  { delta: -20, label: '−20ms' },
                  { delta: -50, label: 'Early? −50ms' },
                ].map((b) => (
                  <button
                    key={b.delta}
                    type="button"
                    onClick={() => onFineTuneDrop(b.delta)}
                    className="font-mono-tabular rounded-lg border border-white/15 bg-white/[0.05] px-2.5 py-1 font-semibold text-white/85 transition-colors hover:border-[#00E5FF]/60 hover:bg-[#00E5FF]/15"
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
