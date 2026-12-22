'use client';

import { useEffect, useRef } from 'react';

interface StarParticle {
  x: number;
  y: number;
  radius: number;
  vx: number;
  vy: number;
  baseAlpha: number;
  twinklePhase: number;
  twinkleSpeed: number;
  warm: boolean;
}

interface LightStreak {
  x: number;
  y: number;
  cx: number;
  cy: number;
  ex: number;
  ey: number;
  progress: number;
  speed: number;
  warm: boolean;
}

interface AuroraCanvasProps {
  intensity?: 'idle' | 'thinking' | 'showcase';
}

export default function AuroraCanvas({
  intensity = 'idle',
}: AuroraCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const intensityRef = useRef(intensity);

  useEffect(() => {
    intensityRef.current = intensity;
  }, [intensity]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const particleCount = width < 640 ? 64 : 112;
    const particles: StarParticle[] = Array.from(
      { length: particleCount },
      (_, idx) => ({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: 0.65 + Math.random() * 1.9,
        vx: (Math.random() - 0.5) * 0.14,
        vy: -(0.06 + Math.random() * 0.18),
        baseAlpha: 0.22 + Math.random() * 0.68,
        twinklePhase: (idx * 0.73) % (Math.PI * 2),
        twinkleSpeed: 0.012 + Math.random() * 0.025,
        warm: Math.random() > 0.24,
      })
    );

    const spawnStreak = (): LightStreak => {
      const fromRight = Math.random() > 0.45;
      const startX = fromRight
        ? width * (0.72 + Math.random() * 0.25)
        : width * (0.04 + Math.random() * 0.24);
      const startY = height * (0.14 + Math.random() * 0.42);
      const dx = (fromRight ? -1 : 1) * (120 + Math.random() * 180);
      const dy = 70 + Math.random() * 130;
      return {
        x: startX,
        y: startY,
        cx: startX + dx * 0.45,
        cy: startY + dy * 0.25 - 35,
        ex: startX + dx,
        ey: startY + dy,
        progress: 0,
        speed: 0.0042 + Math.random() * 0.0038,
        warm: Math.random() > 0.22,
      };
    };

    const streaks: LightStreak[] = [spawnStreak(), spawnStreak()];
    streaks[1].progress = 0.52;

    let rafId = 0;

    const renderFrame = () => {
      ctx.clearRect(0, 0, width, height);

      const speedMul =
        intensityRef.current === 'thinking'
          ? 1.9
          : intensityRef.current === 'showcase'
          ? 1.25
          : 1;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!reducedMotion) {
          p.x += p.vx * speedMul;
          p.y += p.vy * speedMul;
          p.twinklePhase += p.twinkleSpeed * speedMul;

          if (p.y < -12) {
            p.y = height + 12;
            p.x = Math.random() * width;
          }
          if (p.x < -12) p.x = width + 12;
          if (p.x > width + 12) p.x = -12;
        }

        const twinkle = 0.55 + 0.45 * Math.sin(p.twinklePhase);
        const alpha = Math.min(1, p.baseAlpha * twinkle);

        if (p.radius > 1.45) {
          const halo = ctx.createRadialGradient(
            p.x,
            p.y,
            0,
            p.x,
            p.y,
            p.radius * 3.8
          );
          if (p.warm) {
            halo.addColorStop(0, `rgba(254, 240, 199, ${alpha})`);
            halo.addColorStop(0.4, `rgba(245, 190, 72, ${alpha * 0.45})`);
            halo.addColorStop(1, 'rgba(245, 190, 72, 0)');
          } else {
            halo.addColorStop(0, `rgba(167, 243, 208, ${alpha})`);
            halo.addColorStop(0.4, `rgba(45, 212, 191, ${alpha * 0.4})`);
            halo.addColorStop(1, 'rgba(45, 212, 191, 0)');
          }
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * 3.8, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = p.warm
            ? `rgba(253, 230, 138, ${alpha})`
            : `rgba(153, 246, 228, ${alpha})`;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!reducedMotion) {
        for (let i = 0; i < streaks.length; i++) {
          const s = streaks[i];
          s.progress += s.speed * speedMul;
          if (s.progress > 1.35) {
            streaks[i] = spawnStreak();
            continue;
          }
          const headT = Math.min(1, s.progress);
          const tailT = Math.max(0, s.progress - 0.34);
          if (headT <= tailT) continue;

          const fade =
            s.progress < 0.2
              ? s.progress / 0.2
              : s.progress > 0.95
              ? Math.max(0, (1.35 - s.progress) / 0.4)
              : 1;

          const pointAt = (t: number) => {
            const mt = 1 - t;
            return {
              x: mt * mt * s.x + 2 * mt * t * s.cx + t * t * s.ex,
              y: mt * mt * s.y + 2 * mt * t * s.cy + t * t * s.ey,
            };
          };

          const head = pointAt(headT);
          const tail = pointAt(tailT);
          const grad = ctx.createLinearGradient(tail.x, tail.y, head.x, head.y);
          if (s.warm) {
            grad.addColorStop(0, 'rgba(251, 191, 36, 0)');
            grad.addColorStop(0.65, `rgba(251, 191, 36, ${0.35 * fade})`);
            grad.addColorStop(1, `rgba(255, 251, 235, ${0.85 * fade})`);
          } else {
            grad.addColorStop(0, 'rgba(45, 212, 191, 0)');
            grad.addColorStop(0.65, `rgba(45, 212, 191, ${0.32 * fade})`);
            grad.addColorStop(1, `rgba(204, 251, 241, ${0.8 * fade})`);
          }

          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          const steps = 16;
          for (let step = 0; step <= steps; step++) {
            const t = tailT + ((headT - tailT) * step) / steps;
            const pt = pointAt(t);
            if (step === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          }
          ctx.stroke();

          ctx.fillStyle = s.warm
            ? `rgba(255, 251, 235, ${0.8 * fade})`
            : `rgba(204, 251, 241, ${0.75 * fade})`;
          ctx.beginPath();
          ctx.arc(head.x, head.y, 1.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    renderFrame();

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      className="pointer-events-none fixed inset-0 overflow-hidden bg-[#050A10]"
      aria-hidden="true"
    >
      {/* Subtle deep obsidian ambient vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse 90% 80% at 50% 40%, rgba(11, 36, 39, 0.45) 0%, rgba(5, 10, 16, 0.96) 72%, #04080D 100%)',
        }}
      />

      {/* Giant circular luminous Emerald (left) to Champagne-Gold (right) Aurora Halo */}
      <div
        className="animate-aurora-breathe absolute left-1/2 top-[38%] h-[460px] w-[460px] sm:h-[600px] sm:w-[600px] md:h-[650px] md:w-[650px]"
        style={{
          transform: 'translate3d(-50%, -50%, 0)',
        }}
      >
        {/* Wide atmospheric emerald-to-gold nebula bloom */}
        <div
          className="absolute inset-[-10%] rounded-full blur-[68px]"
          style={{
            background:
              'conic-gradient(from 195deg at 50% 50%, rgba(16, 185, 129, 0.34) 0deg, rgba(20, 184, 166, 0.46) 95deg, rgba(245, 158, 11, 0.44) 215deg, rgba(253, 230, 138, 0.30) 275deg, rgba(16, 185, 129, 0.22) 360deg)',
            opacity: intensity === 'thinking' ? 0.92 : 0.72,
            transition: 'opacity 600ms ease',
          }}
        />

        {/* Velvety diffused circular aurora halo ring (matches 00:00-00:05 video silhouette) */}
        <div
          className="absolute inset-[5%] rounded-full"
          style={{
            background:
              'conic-gradient(from 195deg at 50% 50%, rgba(16, 185, 129, 0.14) 0deg, rgba(20, 184, 166, 0.78) 78deg, rgba(45, 212, 191, 0.82) 136deg, rgba(251, 191, 36, 0.78) 222deg, rgba(253, 230, 138, 0.56) 274deg, rgba(16, 185, 129, 0.14) 360deg)',
            WebkitMaskImage:
              'radial-gradient(circle, transparent 42%, rgba(0,0,0,0.45) 58%, rgba(0,0,0,0.92) 69%, rgba(0,0,0,0.42) 82%, transparent 97%)',
            maskImage:
              'radial-gradient(circle, transparent 42%, rgba(0,0,0,0.45) 58%, rgba(0,0,0,0.92) 69%, rgba(0,0,0,0.42) 82%, transparent 97%)',
            filter: 'blur(28px)',
            opacity: intensity === 'thinking' ? 0.96 : 0.8,
            transition: 'opacity 600ms ease',
          }}
        />

        {/* Soft inner obsidian-teal mist core */}
        <div
          className="absolute inset-[16%] rounded-full blur-[22px]"
          style={{
            background:
              'radial-gradient(circle at 48% 48%, rgba(20, 184, 166, 0.16) 0%, rgba(10, 26, 30, 0.36) 56%, transparent 100%)',
          }}
        />
      </div>

      {/* 60 FPS GPU Stardust & Curved Golden Shooting Streaks */}
      <canvas
        ref={canvasRef}
        data-testid="aurora-stardust-canvas"
        className="absolute inset-0 h-full w-full"
      />

      {/* Exact Curved Golden Horizon Arc at the Bottom Edge */}
      <div className="absolute inset-x-0 bottom-0 h-28 overflow-hidden">
        <svg
          viewBox="0 0 1440 120"
          preserveAspectRatio="none"
          className="h-full w-full"
        >
          <defs>
            <linearGradient id="horizonGold" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0" />
              <stop offset="22%" stopColor="#F59E0B" stopOpacity="0.42" />
              <stop offset="50%" stopColor="#FEF3C7" stopOpacity="0.92" />
              <stop offset="78%" stopColor="#F59E0B" stopOpacity="0.42" />
              <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
            </linearGradient>
            <linearGradient id="horizonSoft" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#14B8A6" stopOpacity="0" />
              <stop offset="35%" stopColor="#FBBF24" stopOpacity="0.28" />
              <stop offset="50%" stopColor="#FDE68A" stopOpacity="0.52" />
              <stop offset="65%" stopColor="#FBBF24" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#14B8A6" stopOpacity="0" />
            </linearGradient>
            <radialGradient id="horizonUnderGlow" cx="50%" cy="100%" r="55%">
              <stop offset="0%" stopColor="#F59E0B" stopOpacity="0.24" />
              <stop offset="55%" stopColor="#D97706" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#050A10" stopOpacity="0" />
            </radialGradient>
            <filter id="horizonBlur" x="-10%" y="-80%" width="120%" height="260%">
              <feGaussianBlur stdDeviation="4" />
            </filter>
          </defs>
          <rect x="0" y="0" width="1440" height="120" fill="url(#horizonUnderGlow)" />
          {/* Soft atmospheric glow ribbon */}
          <path
            d="M 110 118 Q 720 42 1330 118"
            fill="none"
            stroke="url(#horizonSoft)"
            strokeWidth="7"
            filter="url(#horizonBlur)"
          />
          {/* Crisp primary golden horizon filament */}
          <path
            d="M 130 118 Q 720 48 1310 118"
            fill="none"
            stroke="url(#horizonGold)"
            strokeWidth="1.8"
          />
          {/* Secondary delicate counter-arc */}
          <path
            d="M 240 120 Q 720 62 1200 120"
            fill="none"
            stroke="url(#horizonSoft)"
            strokeWidth="1"
          />
        </svg>
      </div>
    </div>
  );
}
