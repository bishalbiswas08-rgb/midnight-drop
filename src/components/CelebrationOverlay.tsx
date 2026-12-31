import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw, ArrowLeft, Volume2, VolumeX, SlidersHorizontal } from 'lucide-react';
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

// Refined luxury pyrotechnic palette: champagne gold, warm ivory, cerulean, coral-vermilion, soft silver-violet
const PALETTE = ['#F5D08A', '#FFF6E0', '#5EA8FF', '#FF5C4D', '#D6CEFF', '#E5B96F'];
const MAX_SPARKS = 540;
const MAX_SHOCKWAVES = 16;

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

  // Lock body scroll and focus Back to Studio when overlay opens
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

  // Subtle opening gold-ivory horizon flash (disabled under prefers-reduced-motion)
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

    const drawReducedStill = () => {
      ctx.fillStyle = '#040507';
      ctx.fillRect(0, 0, width, height);
      const glow = ctx.createRadialGradient(
        width / 2,
        height / 2,
        0,
        width / 2,
        height / 2,
        Math.max(width, height) * 0.55
      );
      glow.addColorStop(0, 'rgba(229, 185, 111, 0.22)');
      glow.addColorStop(0.45, 'rgba(94, 168, 255, 0.08)');
      glow.addColorStop(1, 'rgba(4, 5, 7, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);

      // Static elegant radial burst lines
      [
        { cx: width * 0.22, cy: height * 0.3, r: 90, color: '#F5D08A' },
        { cx: width * 0.78, cy: height * 0.28, r: 105, color: '#5EA8FF' },
        { cx: width * 0.5, cy: height * 0.38, r: 130, color: '#FFF6E0' },
      ].forEach((b) => {
        ctx.save();
        ctx.strokeStyle = b.color;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 1.5;
        for (let i = 0; i < 20; i++) {
          const a = (Math.PI * 2 * i) / 20;
          ctx.beginPath();
          ctx.moveTo(b.cx + Math.cos(a) * 18, b.cy + Math.sin(a) * 18);
          ctx.lineTo(b.cx + Math.cos(a) * b.r, b.cy + Math.sin(a) * b.r);
          ctx.stroke();
        }
        ctx.restore();
      });
    };

    resize();
    ctx.fillStyle = '#040507';
    ctx.fillRect(0, 0, width, height);
    window.addEventListener('resize', resize);

    if (prefersReduced) {
      drawReducedStill();
      const onResizeReduced = () => {
        resize();
        drawReducedStill();
      };
      window.removeEventListener('resize', resize);
      window.addEventListener('resize', onResizeReduced);
      return () => {
        window.removeEventListener('resize', onResizeReduced);
      };
    }

    const explode = (x: number, y: number, color: string, power = 1) => {
      if (sparks.length > MAX_SPARKS - 45) return;
      const count = Math.min(82, Math.floor(36 + power * 30));
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.2;
        const speed = (1.3 + Math.random() * 4.8) * power;
        sparks.push({
          x,
          y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 1,
          maxLife: 54 + Math.random() * 46,
          size: 1.4 + Math.random() * 2.2,
          color: Math.random() > 0.28 ? color : '#FFF6E0',
          gravity: 0.042 + Math.random() * 0.022,
        });
      }
      if (shockwaves.length < MAX_SHOCKWAVES) {
        shockwaves.push({
          x,
          y,
          radius: 10,
          maxRadius: 110 + power * 130,
          alpha: 0.55,
          color,
        });
      }
    };

    const launchRocket = (power = 1) => {
      const x = width * (0.14 + Math.random() * 0.72);
      const color = PALETTE[Math.floor(Math.random() * PALETTE.length)];
      rockets.push({
        x,
        y: height + 10,
        vx: (Math.random() - 0.5) * 1.9,
        vy: -(8.2 + Math.random() * 4.8) * Math.min(1.22, 0.85 + power * 0.18),
        targetY: height * (0.14 + Math.random() * 0.34),
        color,
        trail: [],
      });
    };

    const spawnConfettiBurst = (count: number) => {
      for (let i = 0; i < count; i++) {
        confetti.push({
          x: Math.random() * width,
          y: -18 - Math.random() * 140,
          vx: (Math.random() - 0.5) * 2.4,
          vy: 1.8 + Math.random() * 3.1,
          w: 5 + Math.random() * 6,
          h: 2.5 + Math.random() * 3.5,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.14,
          color: i % 3 === 0 ? '#F5D08A' : i % 3 === 1 ? '#FFF6E0' : '#FF5C4D',
        });
      }
    };

    // Choreographed opening salvo right on the target instant
    explode(width * 0.5, height * 0.36, '#F5D08A', 1.38);
    explode(width * 0.25, height * 0.30, '#5EA8FF', 1.12);
    explode(width * 0.75, height * 0.28, '#FF5C4D', 1.14);
    spawnConfettiBurst(85);
    shockwaves.push({
      x: width / 2,
      y: height / 2,
      radius: 20,
      maxRadius: Math.max(width, height) * 0.75,
      alpha: 0.65,
      color: '#F5D08A',
    });

    const render = () => {
      frame += 1;
      const metrics = audioEngine.getRealTimeMetrics();

      if (metrics.isBeat) {
        flashDecay = Math.max(flashDecay, 0.38 + metrics.beatStrength * 0.52);
        if (shockwaves.length < MAX_SHOCKWAVES) {
          shockwaves.push({
            x: width / 2,
            y: height / 2,
            radius: 36,
            maxRadius: Math.min(width, height) * (0.42 + metrics.beatStrength * 0.36),
            alpha: 0.26 + metrics.beatStrength * 0.22,
            color: metrics.bass > 0.65 ? '#FF5C4D' : '#F5D08A',
          });
        }
        if (rockets.length < 6) {
          launchRocket(0.88 + metrics.beatStrength * 0.42);
        }
        if (confetti.length < 130 && metrics.bass > 0.5) {
          spawnConfettiBurst(6);
        }
      } else {
        flashDecay *= 0.92;
      }

      // Update headline directly via DOM ref — zero React re-renders per frame
      if (headlineRef.current) {
        const scale = 1 + metrics.bass * 0.055 + flashDecay * 0.035;
        headlineRef.current.style.transform = `scale(${scale.toFixed(4)})`;
        headlineRef.current.style.textShadow = `0 0 ${Math.round(22 + metrics.bass * 36)}px rgba(245,208,138,0.55), 0 0 ${Math.round(44 + flashDecay * 42)}px rgba(255,92,77,0.32)`;
      }

      // Long soft trail clear for silky willow arcs
      ctx.fillStyle = 'rgba(4, 5, 7, 0.19)';
      ctx.fillRect(0, 0, width, height);

      // Subtle bass-reactive midnight horizon bloom
      const glowRadius = Math.max(width, height) * (0.34 + metrics.bass * 0.22);
      const bgGlow = ctx.createRadialGradient(width / 2, height / 2, 0, width / 2, height / 2, glowRadius);
      bgGlow.addColorStop(0, `rgba(229, 185, 111, ${0.10 + metrics.bass * 0.18})`);
      bgGlow.addColorStop(0.55, `rgba(94, 168, 255, ${0.04 + metrics.mid * 0.09})`);
      bgGlow.addColorStop(1, 'rgba(4, 5, 7, 0)');
      ctx.fillStyle = bgGlow;
      ctx.fillRect(0, 0, width, height);

      // Steady ambient launches
      const now = performance.now();
      const cadence = 1050 - Math.min(460, metrics.rms * 520);
      if (now - lastAutoLaunch > cadence) {
        launchRocket(0.85 + metrics.bass * 0.45);
        lastAutoLaunch = now;
      }

      // Shockwaves
      for (let i = shockwaves.length - 1; i >= 0; i--) {
        const sw = shockwaves[i];
        sw.radius += (sw.maxRadius - sw.radius) * 0.075 + 2.5;
        sw.alpha *= 0.945;
        if (sw.alpha < 0.02 || sw.radius >= sw.maxRadius) {
          shockwaves.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.beginPath();
        ctx.arc(sw.x, sw.y, sw.radius, 0, Math.PI * 2);
        ctx.strokeStyle = sw.color;
        ctx.globalAlpha = sw.alpha;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }

      // Rockets
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        r.trail.push({ x: r.x, y: r.y });
        if (r.trail.length > 9) r.trail.shift();
        r.x += r.vx;
        r.y += r.vy;
        r.vy += 0.11;

        ctx.save();
        ctx.beginPath();
        r.trail.forEach((pt, idx) => {
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 1.6;
        ctx.globalAlpha = 0.65;
        ctx.stroke();
        ctx.fillStyle = '#FFF6E0';
        ctx.globalAlpha = 1;
        ctx.beginPath();
        ctx.arc(r.x, r.y, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (r.y <= r.targetY || r.vy >= -0.5) {
          explode(r.x, r.y, r.color, 0.85 + metrics.bass * 0.5);
          rockets.splice(i, 1);
        }
      }

      // Sparks
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vy += s.gravity;
        s.vx *= 0.986;
        s.vy *= 0.986;
        s.life += 1;
        const alpha = Math.max(0, 1 - s.life / s.maxLife);
        if (alpha <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.size * alpha + 0.35, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Confetti
      for (let i = confetti.length - 1; i >= 0; i--) {
        const c = confetti[i];
        c.x += c.vx + Math.sin(frame * 0.035 + i) * 0.4;
        c.y += c.vy;
        c.rot += c.vrot;
        if (c.y > height + 30) {
          if (confetti.length > 100) {
            confetti.splice(i, 1);
            continue;
          }
          c.y = -18;
          c.x = Math.random() * width;
        }
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = c.color;
        ctx.globalAlpha = 0.72;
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
          transition={{ duration: 0.14 }}
          className="fixed inset-0 z-[70] flex flex-col items-center justify-center overflow-hidden bg-[#040507] text-[#F3F4F6]"
          role="dialog"
          aria-modal="true"
          aria-label={headline}
        >
          <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

          {/* Subtle champagne opening bloom */}
          <AnimatePresence>
            {initialBurst && (
              <motion.div
                initial={{ opacity: 0.55 }}
                animate={{ opacity: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.85, ease: 'easeOut' }}
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(255,246,224,0.85)_0%,rgba(229,185,111,0.35)_32%,transparent_72%)]"
              />
            )}
          </AnimatePresence>

          {/* Typography focal point */}
          <div className="pointer-events-none relative z-10 flex flex-col items-center px-6 text-center">
            <motion.p
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 }}
              className="font-mono-tabular mb-4 text-[11px] font-semibold uppercase tracking-[0.26em] text-[#F5D08A]"
            >
              {isTestMode ? 'Test drop simulation' : 'Synchronized to midnight'}
            </motion.p>

            <motion.h1
              ref={headlineRef}
              initial={{ scale: 0.88, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 220, damping: 24 }}
              className="font-display max-w-5xl font-bold leading-[0.98] tracking-[-0.035em] text-[#FFFDF7] will-change-transform"
              style={{
                fontSize: 'clamp(2.8rem, 8.5vw, 6.2rem)',
                textShadow: '0 0 28px rgba(245,208,138,0.45)',
              }}
            >
              {headline}
            </motion.h1>

            <p className="mt-5 max-w-xl text-sm font-medium text-white/75 sm:text-base">
              {subtitle}
            </p>
          </div>

          {/* Minimal translucent bottom control bar */}
          <div className="fixed bottom-5 left-1/2 z-20 flex w-[calc(100%-1.5rem)] max-w-xl -translate-x-1/2 flex-col gap-2.5 rounded-[10px] border border-white/14 bg-[#0A0B0D]/80 p-3 backdrop-blur-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  ref={exitBtnRef}
                  type="button"
                  onClick={onExit}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[6px] border border-white/15 bg-white/[0.06] px-3 text-xs font-medium text-white hover:bg-white/[0.14]"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Back to Studio
                </button>
                <button
                  type="button"
                  onClick={onReplay}
                  className="inline-flex h-8 items-center gap-1.5 rounded-[6px] bg-[#F5D08A] px-3.5 text-xs font-bold text-[#0A0B0D] hover:bg-[#fae0aa]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Replay
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onToggleMute}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-white/12 bg-white/[0.05] text-white/85 hover:bg-white/[0.12]"
                  aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                >
                  {muted || volume === 0 ? (
                    <VolumeX className="h-4 w-4 text-[#FF6459]" />
                  ) : (
                    <Volume2 className="h-4 w-4" />
                  )}
                </button>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={muted ? 0 : volume}
                  onChange={(e) => onChangeVolume(Number(e.target.value))}
                  className="studio-range w-24"
                  aria-label="Celebration volume"
                />
              </div>
            </div>

            {isTestMode && (
              <div className="flex flex-wrap items-center justify-center gap-1.5 border-t border-white/10 pt-2.5 text-[11px]">
                <span className="inline-flex items-center gap-1 font-mono-tabular text-white/60">
                  <SlidersHorizontal className="h-3 w-3 text-[#F5D08A]" />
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
                    className="rounded-[5px] border border-white/15 bg-white/[0.06] px-2 py-1 font-mono-tabular text-[11px] font-medium text-white/90 transition-colors hover:border-[#F5D08A]/60 hover:bg-[#F5D08A]/15"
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
