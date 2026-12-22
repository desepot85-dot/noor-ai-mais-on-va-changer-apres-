'use client';

import { useEffect, useRef } from 'react';
import Image from 'next/image';
import { motion } from 'motion/react';

interface MascotOrbitalProps {
  visible: boolean;
  isThinking: boolean;
  isCompact?: boolean;
  instant?: boolean;
  onMascotClick?: () => void;
}

interface OrbitSpec {
  rx: number;
  ry: number;
  tilt: number;
  speed: number;
  phase: number;
  colorCore: string;
  colorGlow: string;
  direction: 1 | -1;
}

export default function MascotOrbital({
  visible,
  isThinking,
  isCompact = false,
  instant = false,
  onMascotClick,
}: MascotOrbitalProps) {
  const backCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const frontCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const thinkingRef = useRef(isThinking);
  const compactRef = useRef(isCompact);

  useEffect(() => {
    thinkingRef.current = isThinking;
    compactRef.current = isCompact;
  }, [isThinking, isCompact]);

  useEffect(() => {
    const backCanvas = backCanvasRef.current;
    const frontCanvas = frontCanvasRef.current;
    if (!backCanvas || !frontCanvas) return;

    const backCtx = backCanvas.getContext('2d');
    const frontCtx = frontCanvas.getContext('2d');
    if (!backCtx || !frontCtx) return;

    const reducedMotion = window.matchMedia(
      '(prefers-reduced-motion: reduce)'
    ).matches;

    const W = 420;
    const H = 260;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    [backCanvas, frontCanvas].forEach((c) => {
      c.width = W * dpr;
      c.height = H * dpr;
    });
    backCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    frontCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const orbits: OrbitSpec[] = [
      {
        rx: 158,
        ry: 46,
        tilt: -0.24,
        speed: 0.0155,
        phase: 0.4,
        colorCore: '#5EEAD4',
        colorGlow: 'rgba(45, 212, 191, 0.92)',
        direction: 1,
      },
      {
        rx: 150,
        ry: 42,
        tilt: 0.28,
        speed: 0.0135,
        phase: 3.4,
        colorCore: '#FDE68A',
        colorGlow: 'rgba(251, 191, 36, 0.92)',
        direction: -1,
      },
    ];

    const cx = W / 2;
    const cy = H / 2 + 4;
    let rafId = 0;

    const drawHalfRing = (
      ctx: CanvasRenderingContext2D,
      orbit: OrbitSpec,
      frontOnly: boolean,
      scaleFactor: number,
      glowBoost: number
    ) => {
      const rx = orbit.rx * scaleFactor;
      const ry = orbit.ry * scaleFactor;
      const cosT = Math.cos(orbit.tilt);
      const sinT = Math.sin(orbit.tilt);

      const project = (angle: number) => {
        const lx = Math.cos(angle) * rx;
        const ly = Math.sin(angle) * ry;
        return {
          x: cx + lx * cosT - ly * sinT,
          y: cy + lx * sinT + ly * cosT,
          depth: Math.sin(angle),
        };
      };

      const startAngle = frontOnly ? 0 : Math.PI;
      const endAngle = frontOnly ? Math.PI : Math.PI * 2;
      const segments = 64;

      // Soft wide outer ring glow
      ctx.save();
      ctx.beginPath();
      for (let i = 0; i <= segments; i++) {
        const a = startAngle + ((endAngle - startAngle) * i) / segments;
        const pt = project(a);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.strokeStyle = orbit.colorGlow;
      ctx.globalAlpha = frontOnly ? 0.32 * glowBoost : 0.16 * glowBoost;
      ctx.lineWidth = frontOnly ? 6 : 4;
      ctx.shadowColor = orbit.colorCore;
      ctx.shadowBlur = frontOnly ? 16 : 8;
      ctx.stroke();

      // Ultra-thin crisp luminous ring filament
      ctx.beginPath();
      for (let i = 0; i <= segments; i++) {
        const a = startAngle + ((endAngle - startAngle) * i) / segments;
        const pt = project(a);
        if (i === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      }
      ctx.strokeStyle = orbit.colorCore;
      ctx.globalAlpha = frontOnly ? 0.88 : 0.45;
      ctx.lineWidth = frontOnly ? 1.65 : 1.15;
      ctx.shadowBlur = frontOnly ? 10 : 4;
      ctx.stroke();
      ctx.restore();

      // Orbiting comet head & luminous trailing tail
      const normPhase =
        ((orbit.phase % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
      const cometInFront = normPhase >= 0 && normPhase <= Math.PI;

      if (cometInFront === frontOnly) {
        const tailSteps = 22;
        const tailArc = 0.72;
        ctx.save();
        for (let s = 1; s <= tailSteps; s++) {
          const t0 = normPhase - orbit.direction * ((s - 1) / tailSteps) * tailArc;
          const t1 = normPhase - orbit.direction * (s / tailSteps) * tailArc;
          const p0 = project(t0);
          const p1 = project(t1);
          const inCorrectHalf = frontOnly ? p0.depth >= -0.05 : p0.depth <= 0.05;
          if (!inCorrectHalf) continue;

          const frac = 1 - s / tailSteps;
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.strokeStyle = '#FFFFFF';
          ctx.globalAlpha = frac * frac * (frontOnly ? 0.92 : 0.5);
          ctx.lineWidth = 1.2 + frac * 2.4;
          ctx.lineCap = 'round';
          ctx.stroke();
        }

        const head = project(normPhase);
        const glintRadius = (frontOnly ? 11 : 7) * glowBoost;
        const grad = ctx.createRadialGradient(
          head.x,
          head.y,
          0,
          head.x,
          head.y,
          glintRadius
        );
        grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
        grad.addColorStop(0.35, orbit.colorGlow);
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = grad;
        ctx.globalAlpha = frontOnly ? 1 : 0.65;
        ctx.beginPath();
        ctx.arc(head.x, head.y, glintRadius, 0, Math.PI * 2);
        ctx.fill();

        // Crisp 4-point star sparkle on front comet head
        if (frontOnly) {
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.moveTo(head.x - 8, head.y);
          ctx.lineTo(head.x + 8, head.y);
          ctx.moveTo(head.x, head.y - 8);
          ctx.lineTo(head.x, head.y + 8);
          ctx.stroke();
        }
        ctx.restore();
      }
    };

    const draw = () => {
      backCtx.clearRect(0, 0, W, H);
      frontCtx.clearRect(0, 0, W, H);

      const speedBoost = thinkingRef.current ? 3.1 : 1;
      const glowBoost = thinkingRef.current ? 1.35 : 1;
      const scaleFactor = compactRef.current ? 0.88 : 1;

      for (const orbit of orbits) {
        if (!reducedMotion) {
          orbit.phase += orbit.speed * orbit.direction * speedBoost;
        }
        drawHalfRing(backCtx, orbit, false, scaleFactor, glowBoost);
        drawHalfRing(frontCtx, orbit, true, scaleFactor, glowBoost);
      }

      if (!reducedMotion) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <motion.div
      initial={false}
      animate={
        visible
          ? { opacity: 1, scale: isCompact ? 0.88 : 1 }
          : { opacity: 0, scale: 0.78 }
      }
      transition={{
        duration: instant ? 0 : 0.45,
        ease: [0.16, 1, 0.3, 1],
      }}
      className="relative flex items-center justify-center"
      style={{
        width: isCompact ? 310 : 380,
        height: isCompact ? 186 : 226,
      }}
    >
      {/* Golden pulse aura behind mascot when thinking */}
      <motion.div
        aria-hidden="true"
        animate={
          isThinking
            ? { scale: [1, 1.28, 1], opacity: [0.42, 0.88, 0.42] }
            : { scale: 1, opacity: 0.38 }
        }
        transition={{
          duration: isThinking ? 1.15 : 0.6,
          repeat: isThinking ? Infinity : 0,
          ease: 'easeInOut',
        }}
        className="pointer-events-none absolute h-44 w-44 rounded-full blur-3xl"
        style={{
          background:
            'radial-gradient(circle, rgba(253,230,138,0.65) 0%, rgba(45,212,191,0.34) 55%, transparent 80%)',
        }}
      />

      {/* BACK HALF of dual 3D orbital rings (behind mascot) */}
      <canvas
        ref={backCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 z-10 h-[230px] w-[370px] -translate-x-1/2 -translate-y-1/2 sm:h-[250px] sm:w-[404px]"
      />

      {/* CENTER FLOATING 3D PEARL-GOLD MASCOT (middle depth layer) */}
      <button
        type="button"
        onClick={onMascotClick}
        aria-label="Noor AI — Retour à l'accueil"
        className="animate-noor-float group relative z-20 flex items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/70"
      >
        <div className="relative h-[146px] w-[146px] sm:h-[172px] sm:w-[172px] transition-transform duration-300 group-hover:scale-[1.03]">
          <Image
            src="/images/noor-mascot.png"
            alt="Mascotte étoile 3D perle et or Noor AI"
            fill
            priority
            sizes="184px"
            referrerPolicy="no-referrer"
            className="object-contain drop-shadow-[0_12px_28px_rgba(251,191,36,0.34)]"
          />
        </div>
      </button>

      {/* FRONT HALF of dual 3D orbital rings & comet glints (in front of mascot) */}
      <canvas
        ref={frontCanvasRef}
        data-testid="mascot-orbital-front"
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-1/2 z-30 h-[230px] w-[370px] -translate-x-1/2 -translate-y-1/2 sm:h-[250px] sm:w-[404px]"
      />
    </motion.div>
  );
}
