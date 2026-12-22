'use client';

import { useEffect, useRef, useState } from 'react';
import Image from 'next/image';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import {
  PILLARS,
  type PillarDefinition,
  type PillarId,
} from '@/src/data/featuresCatalog';
import { getCardSlotTransform, getCircularOffset } from '@/lib/noor-logic';

interface PhaseThreeShowcaseProps {
  activeIndex: number;
  isOverlayOpen: boolean;
  glideIntervalMs?: number;
  isAutoIntro?: boolean;
  onChangeIndex: (nextIndex: number) => void;
  onSelectPillar: (id: PillarId) => void;
  onOpenConstellation: () => void;
  onBackHome: () => void;
  onSkipIntro?: () => void;
}

export default function PhaseThreeShowcase({
  activeIndex,
  isOverlayOpen,
  glideIntervalMs = 2200,
  isAutoIntro = false,
  onChangeIndex,
  onSelectPillar,
  onOpenConstellation,
  onBackHome,
  onSkipIntro,
}: PhaseThreeShowcaseProps) {
  const [isHoverPaused, setIsHoverPaused] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [isCompact, setIsCompact] = useState(false);
  const pointerStartX = useRef<number | null>(null);

  const total = PILLARS.length;

  useEffect(() => {
    const updateViewport = () => {
      setIsCompact(window.innerWidth < 768);
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  // Keyboard navigation
  useEffect(() => {
    if (isOverlayOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        onChangeIndex((activeIndex + 1) % total);
      } else if (e.key === 'ArrowLeft') {
        onChangeIndex((activeIndex - 1 + total) % total);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, isOverlayOpen, onChangeIndex, total]);

  // Automatic continuous gliding (pauses naturally only while hovering, dragging, or modal open)
  useEffect(() => {
    if (isHoverPaused || isDragging || isOverlayOpen) return;
    const timer = window.setInterval(() => {
      onChangeIndex((activeIndex + 1) % total);
    }, glideIntervalMs);
    return () => window.clearInterval(timer);
  }, [isHoverPaused, isDragging, isOverlayOpen, activeIndex, onChangeIndex, total, glideIntervalMs]);

  const handleStep = (delta: number) => {
    onChangeIndex((activeIndex + delta + total) % total);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    pointerStartX.current = e.clientX;
    setIsDragging(true);
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    setIsDragging(false);
    if (pointerStartX.current === null) return;
    const diff = e.clientX - pointerStartX.current;
    pointerStartX.current = null;
    if (Math.abs(diff) > 42) {
      handleStep(diff < 0 ? 1 : -1);
    }
  };

  const handlePointerCancel = () => {
    setIsDragging(false);
    pointerStartX.current = null;
  };

  const renderPillarVisual = (pillar: PillarDefinition) => (
    <div className="flex h-full flex-col items-center justify-between text-center">
      {/* Subtle top range indicator (#01 – #10) — NEVER "60fps" */}
      <div className="flex w-full items-center justify-between text-[11px] text-white/55 tabular-nums">
        <span className="text-amber-200/75">{pillar.rangeLabel}</span>
        <span>10 outils</span>
      </div>

      {/* Centered High-Detail Transparent 3D Visual */}
      <div className="relative my-1 h-[138px] w-[148px] sm:h-[156px] sm:w-[168px]">
        <div
          aria-hidden="true"
          className="absolute inset-4 rounded-full blur-2xl"
          style={{
            background:
              pillar.accent === 'emerald'
                ? 'rgba(16, 185, 129, 0.28)'
                : pillar.accent === 'jade'
                ? 'rgba(45, 212, 191, 0.28)'
                : 'rgba(251, 191, 36, 0.26)',
          }}
        />
        <Image
          src={pillar.image}
          alt={pillar.imageAlt}
          fill
          priority={pillar.order === 1}
          sizes="168px"
          referrerPolicy="no-referrer"
          className="relative object-contain drop-shadow-[0_14px_26px_rgba(0,0,0,0.52)]"
        />
      </div>

      {/* Crisp Pillar Title + Clean 1-line Subtitle */}
      <div className="w-full">
        <h2 className="text-[18px] sm:text-[20px] font-medium leading-tight tracking-[-0.01em] text-white">
          {pillar.title}
        </h2>
        <p className="mt-1 truncate text-[11.5px] text-white/60">
          {pillar.subtitle}
        </p>
      </div>
    </div>
  );

  return (
    <motion.section
      key="phase-3-showcase"
      initial={false}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 110, scale: 0.94 }}
      transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
      className="flex w-full flex-col items-center"
      aria-label="Les 10 Piliers Noor AI"
    >
      {/* 3D Auto-Gliding 10-Pillar Vertical Frosted-Glass Carousel + Glossy Floor Reflections */}
      <div
        onMouseEnter={() => setIsHoverPaused(true)}
        onMouseLeave={() => setIsHoverPaused(false)}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerCancel}
        data-testid="pillar-carousel"
        data-autoplay="true"
        data-auto-intro={isAutoIntro ? 'true' : 'false'}
        className="relative flex h-[310px] w-full max-w-[1260px] items-start justify-center pt-1 sm:h-[346px]"
        style={{ perspective: '1250px' }}
      >
        {PILLARS.map((pillar, idx) => {
          const offset = getCircularOffset(idx, activeIndex, total);
          const slot = getCardSlotTransform(offset, isCompact);
          const isActive = offset === 0;

          return (
            <motion.div
              key={pillar.id}
              data-testid={`showcase-card-${pillar.id}`}
              data-active={isActive ? 'true' : 'false'}
              initial={false}
              animate={{
                x: slot.xOffsetPx,
                y: slot.yOffsetPx,
                scale: slot.scale,
                opacity: slot.opacity,
                rotateY: slot.rotateYDeg,
                filter: slot.blurPx > 0 ? `blur(${slot.blurPx}px)` : 'blur(0px)',
              }}
              transition={{
                type: 'spring',
                stiffness: 205,
                damping: 26,
                mass: 0.92,
              }}
              style={{
                zIndex: slot.zIndex,
                pointerEvents: slot.visible ? 'auto' : 'none',
              }}
              className="absolute w-[222px] sm:w-[252px]"
            >
              {/* Main Vertical Rounded Frosted-Glass 3D Card */}
              <button
                type="button"
                tabIndex={slot.visible ? 0 : -1}
                aria-label={
                  isActive
                    ? `Ouvrir le pilier ${pillar.title}`
                    : `Centrer le pilier ${pillar.title}`
                }
                onClick={() => {
                  if (isActive) {
                    onSelectPillar(pillar.id);
                  } else {
                    onChangeIndex(idx);
                  }
                }}
                className={`group block w-full cursor-pointer rounded-[26px] p-[1.2px] text-left transition-shadow duration-300 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/75 ${
                  isActive
                    ? 'shadow-[0_26px_70px_rgba(0,0,0,0.62),0_0_42px_rgba(251,191,36,0.18)]'
                    : 'shadow-[0_14px_38px_rgba(0,0,0,0.48)]'
                }`}
                style={{
                  background: isActive
                    ? 'linear-gradient(145deg, rgba(254,243,199,0.62) 0%, rgba(255,255,255,0.18) 44%, rgba(45,212,191,0.52) 100%)'
                    : 'linear-gradient(145deg, rgba(255,255,255,0.26) 0%, rgba(255,255,255,0.06) 100%)',
                }}
              >
                <div
                  className="h-[248px] w-full rounded-[25px] px-5 py-4 backdrop-blur-[22px] sm:h-[272px]"
                  style={{
                    background: isActive
                      ? 'linear-gradient(160deg, rgba(20, 34, 34, 0.72) 0%, rgba(34, 40, 34, 0.56) 52%, rgba(14, 26, 28, 0.76) 100%)'
                      : 'linear-gradient(160deg, rgba(14, 24, 26, 0.66) 0%, rgba(20, 26, 24, 0.54) 100%)',
                    boxShadow:
                      'inset 0 1px 0 rgba(255, 255, 255, 0.18), inset 0 -1px 0 rgba(251, 191, 36, 0.1)',
                  }}
                >
                  {renderPillarVisual(pillar)}
                </div>
              </button>

              {/* Soft Glossy Dark-Floor Mirror Reflection Directly Underneath (Video 00:01-00:05) */}
              <div
                aria-hidden="true"
                className="pointer-events-none relative mt-1.5 h-[62px] w-full overflow-hidden rounded-[24px] opacity-[0.34] blur-[1.8px]"
                style={{
                  transform: 'scaleY(-1)',
                  WebkitMaskImage:
                    'linear-gradient(to top, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.26) 48%, transparent 94%)',
                  maskImage:
                    'linear-gradient(to top, rgba(0,0,0,0.82) 0%, rgba(0,0,0,0.26) 48%, transparent 94%)',
                }}
              >
                <div
                  className="h-[248px] w-full rounded-[25px] border border-white/15 px-5 py-4 sm:h-[272px]"
                  style={{
                    background:
                      'linear-gradient(160deg, rgba(20, 34, 34, 0.6) 0%, rgba(34, 40, 34, 0.45) 55%, rgba(14, 26, 28, 0.65) 100%)',
                  }}
                >
                  {renderPillarVisual(pillar)}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Whisper-Quiet Bottom Controls (Pure Skip Chip during Automatic Intro, Interactive Nav Otherwise) */}
      {isAutoIntro ? (
        <div className="relative z-40 mt-2 flex items-center justify-center px-4">
          <button
            type="button"
            onClick={onSkipIntro ?? onBackHome}
            data-testid="skip-intro-btn"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.14] bg-[#0A1419]/65 px-4 py-1.5 text-[12px] font-medium text-white/75 backdrop-blur-xl transition-colors hover:border-amber-200/40 hover:text-white whitespace-nowrap"
          >
            <span>Passer</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      ) : (
        <div className="relative z-40 mt-1 flex flex-wrap items-center justify-center gap-2.5 px-4">
          <button
            type="button"
            onClick={() => handleStep(-1)}
            aria-label="Pilier précédent"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.13] bg-[#0A1419]/75 text-white/80 backdrop-blur-xl transition-colors hover:border-amber-200/35 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/60"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div
            className="flex items-center gap-1"
            role="tablist"
            aria-label="Choisir un pilier"
          >
            {PILLARS.map((pillar, idx) => (
              <button
                key={pillar.id}
                type="button"
                role="tab"
                aria-selected={idx === activeIndex}
                aria-label={pillar.title}
                onClick={() => onChangeIndex(idx)}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  idx === activeIndex
                    ? 'w-6 bg-gradient-to-r from-emerald-300 to-amber-200'
                    : 'w-1.5 bg-white/25 hover:bg-white/45'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={() => handleStep(1)}
            aria-label="Pilier suivant"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.13] bg-[#0A1419]/75 text-white/80 backdrop-blur-xl transition-colors hover:border-amber-200/35 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/60"
          >
            <ChevronRight className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onOpenConstellation}
            className="inline-flex items-center gap-1.5 rounded-full border border-amber-200/35 bg-gradient-to-r from-emerald-500/20 to-amber-400/20 px-3.5 py-1.5 text-[12px] font-medium text-amber-50 backdrop-blur-xl transition-all hover:border-amber-200/60 hover:brightness-110 whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            <span>100 Outils IA</span>
          </button>

          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.13] bg-[#0A1419]/70 px-3 py-1.5 text-[11.5px] font-medium text-white/80 backdrop-blur-xl transition-colors hover:border-white/30 hover:text-white whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Accueil</span>
          </button>
        </div>
      )}
    </motion.section>
  );
}
