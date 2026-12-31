import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  color: string;
}

const COLORS = ['#8B5CF6', '#00E5FF', '#FF2D95', '#FFFFFF'];

export function AmbientBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    let width = 0;
    let height = 0;
    let rafId = 0;
    let particles: Particle[] = [];

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const count = Math.min(58, Math.max(22, Math.floor((width * height) / 28000)));
      particles = Array.from({ length: count }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.16,
        vy: -0.08 - Math.random() * 0.22,
        r: 0.7 + Math.random() * 1.9,
        alpha: 0.14 + Math.random() * 0.36,
        color: COLORS[Math.floor(Math.random() * COLORS.length)],
      }));
    };

    const draw = () => {
      ctx.clearRect(0, 0, width, height);
      for (const p of particles) {
        if (!prefersReduced) {
          p.x += p.vx;
          p.y += p.vy;
          if (p.y < -10) {
            p.y = height + 10;
            p.x = Math.random() * width;
          }
          if (p.x < -10) p.x = width + 10;
          if (p.x > width + 10) p.x = -10;
        }
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fillStyle = p.color;
        ctx.globalAlpha = p.alpha;
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      if (!prefersReduced) {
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
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#050508]" aria-hidden="true">
      {/* Subtle futuristic grid */}
      <div className="stage-grid absolute inset-0 opacity-60 [mask-image:radial-gradient(ellipse_75%_65%_at_50%_20%,#000_20%,transparent_90%)]" />

      {/* Layered animated aurora gradients */}
      <div
        className="aurora-a absolute -left-[18%] -top-[22%] h-[68vh] w-[68vw] rounded-full blur-[120px]"
        style={{
          background:
            'radial-gradient(circle, rgba(139,92,246,0.52) 0%, rgba(139,92,246,0.14) 45%, transparent 72%)',
        }}
      />
      <div
        className="aurora-b absolute -right-[16%] top-[6%] h-[64vh] w-[62vw] rounded-full blur-[130px]"
        style={{
          background:
            'radial-gradient(circle, rgba(0,229,255,0.42) 0%, rgba(0,229,255,0.1) 46%, transparent 72%)',
        }}
      />
      <div
        className="aurora-c absolute -bottom-[24%] left-[22%] h-[60vh] w-[60vw] rounded-full blur-[130px]"
        style={{
          background:
            'radial-gradient(circle, rgba(255,45,149,0.38) 0%, rgba(139,92,246,0.12) 48%, transparent 74%)',
        }}
      />

      {/* Ambient floating particle canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Deep vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(circle at 50% 40%, transparent 30%, rgba(5,5,8,0.68) 100%)',
        }}
      />
    </div>
  );
}
