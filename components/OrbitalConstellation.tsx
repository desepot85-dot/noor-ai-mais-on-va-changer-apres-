'use client';

import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, Layers, Search, Sparkles } from 'lucide-react';
import {
  FEATURES_CATALOG,
  type FeatureCatalogItem,
} from '@/src/data/featuresCatalog';
import { generateOrbitalCapsules } from '@/lib/noor-logic';

interface OrbitalConstellationProps {
  isAutoIntro?: boolean;
  onSelectFeature: (feature: FeatureCatalogItem) => void;
  onOpenExplorer: () => void;
  onShowPillars: () => void;
  onBackHome: () => void;
  onSkipIntro?: () => void;
}

const RING_ANIM_CLASSES = [
  'animate-orbit-cw-slow',
  'animate-orbit-ccw-slow',
  'animate-orbit-cw-med',
  'animate-orbit-ccw-med',
] as const;

const RING_RADII = [132, 194, 262, 334] as const;

export default function OrbitalConstellation({
  isAutoIntro = false,
  onSelectFeature,
  onOpenExplorer,
  onShowPillars,
  onBackHome,
  onSkipIntro,
}: OrbitalConstellationProps) {
  const [activeCount, setActiveCount] = useState(1);
  const [hoveredFeature, setHoveredFeature] =
    useState<FeatureCatalogItem | null>(null);
  const [ringScale, setRingScale] = useState(1);

  const capsules = useMemo(() => generateOrbitalCapsules(100), []);
  const featureById = useMemo(() => {
    const map = new Map<number, FeatureCatalogItem>();
    for (const f of FEATURES_CATALOG) map.set(f.id, f);
    return map;
  }, []);

  const capsulesByRing = useMemo(() => {
    return [0, 1, 2, 3].map((ringIdx) =>
      capsules.filter((c) => c.ringIndex === ringIdx)
    );
  }, [capsules]);

  // Responsive scale so the 100 capsules fit gracefully on mobile & desktop without crowding
  useEffect(() => {
    const updateScale = () => {
      const minDim = Math.min(window.innerWidth, window.innerHeight);
      if (minDim < 520) setRingScale(0.56);
      else if (minDim < 760) setRingScale(0.78);
      else setRingScale(1);
    };
    updateScale();
    window.addEventListener('resize', updateScale);
    return () => window.removeEventListener('resize', updateScale);
  }, []);

  // Live animated counter: 1 -> 100 Outils Actifs
  useEffect(() => {
    let rafId = 0;
    const durationMs = 1750;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      const eased = 1 - Math.pow(1 - t, 3);
      const nextVal = Math.max(1, Math.min(100, Math.round(1 + eased * 99)));
      setActiveCount(nextVal);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  const getCapsuleStyle = (tone: 'emerald' | 'gold' | 'pearl') => {
    if (tone === 'emerald') {
      return {
        background:
          'linear-gradient(90deg, rgba(16,185,129,0.22) 0%, rgba(45,212,191,0.72) 55%, rgba(209,250,229,0.95) 100%)',
        border: '1px solid rgba(167, 243, 208, 0.58)',
        boxShadow:
          '0 0 14px rgba(45, 212, 191, 0.45), inset 0 1px 1px rgba(255,255,255,0.55)',
      };
    }
    if (tone === 'gold') {
      return {
        background:
          'linear-gradient(90deg, rgba(245,158,11,0.2) 0%, rgba(251,191,36,0.68) 55%, rgba(254,243,199,0.95) 100%)',
        border: '1px solid rgba(253, 230, 138, 0.58)',
        boxShadow:
          '0 0 14px rgba(251, 191, 36, 0.42), inset 0 1px 1px rgba(255,255,255,0.55)',
      };
    }
    return {
      background:
        'linear-gradient(90deg, rgba(255,255,255,0.14) 0%, rgba(226,252,243,0.48) 55%, rgba(255,251,235,0.92) 100%)',
      border: '1px solid rgba(255, 255, 255, 0.44)',
      boxShadow:
        '0 0 12px rgba(254, 243, 199, 0.36), inset 0 1px 1px rgba(255,255,255,0.6)',
    };
  };

  return (
    <div className="animate-stage-fade flex w-full flex-col items-center">
      {/* RADIAL 100-CAPSULE 3D ORBITAL CONSTELLATION CENTERED BEHIND/AROUND THE MASCOT */}
      <div
        data-testid="orbital-constellation"
        className="pointer-events-none fixed left-1/2 top-[39%] z-10 h-[760px] w-[760px] transition-transform duration-500 sm:left-[calc(50%+26px)]"
        style={{
          perspective: '1200px',
          transform: `translate(-50%, -50%) scale(${ringScale})`,
        }}
      >
        {/* Subtle concentric golden dotted orbital tracks */}
        {RING_RADII.map((r) => (
          <div
            key={`track-${r}`}
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-1/2 rounded-full border border-dashed border-amber-200/[0.13]"
            style={{
              width: r * 2,
              height: r * 2,
              transform: 'translate3d(-50%, -50%, 0)',
            }}
          />
        ))}

        {/* 4 Concentric GPU-Rotated Rings holding all 100 interactive 3D glass capsules */}
        {capsulesByRing.map((ringCapsules, ringIdx) => (
          <div
            key={`ring-layer-${ringIdx}`}
            className={`pointer-events-none absolute left-1/2 top-1/2 h-[740px] w-[740px] ${
              RING_ANIM_CLASSES[ringIdx]
            } ${hoveredFeature ? 'orbit-paused' : ''}`}
          >
            {ringCapsules.map((cap) => {
              const feature = featureById.get(cap.featureId);
              if (!feature) return null;
              const isHovered = hoveredFeature?.id === feature.id;

              return (
                <button
                  key={cap.featureId}
                  type="button"
                  data-testid={`orbital-capsule-${cap.featureId}`}
                  aria-label={`${feature.badge} ${feature.title}`}
                  onMouseEnter={() => setHoveredFeature(feature)}
                  onMouseLeave={() => setHoveredFeature(null)}
                  onFocus={() => setHoveredFeature(feature)}
                  onBlur={() => setHoveredFeature(null)}
                  onClick={() => onSelectFeature(feature)}
                  className="pointer-events-auto absolute left-1/2 top-1/2 rounded-full transition-transform duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
                  style={{
                    width: `${cap.lengthPx}px`,
                    height: `${cap.thicknessPx}px`,
                    marginLeft: `${-cap.lengthPx / 2}px`,
                    marginTop: `${-cap.thicknessPx / 2}px`,
                    transform: `rotate(${cap.angleDeg}deg) translate3d(${cap.radiusPx}px, 0, 0) scale(${
                      isHovered ? 1.38 : 1
                    })`,
                    ...getCapsuleStyle(cap.tone),
                  }}
                />
              );
            })}
          </div>
        ))}
      </div>

      {/* CENTER HUD DIRECTLY BELOW MASCOT (Matches Video 00:06-00:13) */}
      <section
        className="relative z-30 mt-3 flex w-full max-w-[540px] flex-col items-center px-4 text-center"
        aria-label="Constellation des 100 Fonctionnalités Pro"
      >
        {/* Sleek Frosted-Glass Pill: Noor AI • 100 Fonctionnalités Pro */}
        <div
          className="rounded-2xl p-[1.2px] shadow-[0_20px_56px_rgba(0,0,0,0.58),0_0_32px_rgba(251,191,36,0.16)]"
          style={{
            background:
              'linear-gradient(120deg, rgba(254,243,199,0.52) 0%, rgba(255,255,255,0.18) 48%, rgba(45,212,191,0.48) 100%)',
          }}
        >
          <div className="rounded-[15px] bg-[rgba(12,24,26,0.74)] px-6 py-3.5 backdrop-blur-2xl sm:px-8">
            <h1 className="text-[19px] sm:text-[24px] font-medium tracking-[-0.01em] text-white whitespace-nowrap">
              Noor AI{' '}
              <span className="mx-1 text-amber-200/80" aria-hidden="true">
                •
              </span>{' '}
              100 Fonctionnalités{' '}
              <span className="text-amber-200">Pro</span>
            </h1>
          </div>
        </div>

        {/* Animated Live Counter: 1 -> 100 Outils Actifs */}
        <div
          data-testid="active-tools-counter"
          className="mt-4 flex items-center justify-center gap-2 text-[20px] sm:text-[26px] font-semibold tracking-[-0.01em] text-white drop-shadow-[0_4px_20px_rgba(0,0,0,0.65)] tabular-nums"
        >
          <span>1 → {activeCount}</span>
          <span className="font-medium text-white/92">Outils Actifs</span>
          <Sparkles className="h-5 w-5 text-amber-300" />
        </div>

        {/* Live Hovered Capsule Preview Line (reserved height so nothing shifts) */}
        <div className="mt-2 h-6 flex items-center justify-center">
          {hoveredFeature ? (
            <p className="text-xs font-medium text-amber-100/95 truncate max-w-[340px]">
              <span className="text-emerald-300 mr-1.5 tabular-nums">
                {hoveredFeature.badge}
              </span>
              {hoveredFeature.title}
            </p>
          ) : (
            <p className="text-xs text-white/62">
              Clique sur n&apos;importe quelle capsule lumineuse ou explore le
              catalogue
            </p>
          )}
        </div>

        {/* Interactive Actions Row (Pure Skip Chip during Auto Intro) */}
        {isAutoIntro ? (
          <div className="mt-4 flex items-center justify-center">
            <button
              type="button"
              onClick={onSkipIntro ?? onBackHome}
              data-testid="skip-intro-btn"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.14] bg-[#0B161A]/68 px-4 py-1.5 text-[12px] font-medium text-white/78 backdrop-blur-xl transition-colors hover:border-amber-200/40 hover:text-white whitespace-nowrap"
            >
              <span>Passer vers le chat</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
            <button
              type="button"
              onClick={onOpenExplorer}
              className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#10B981] via-[#14B8A6] to-[#2DD4BF] px-5 py-2.5 text-[13px] font-semibold text-white shadow-[0_0_26px_rgba(20,184,166,0.46),inset_0_1px_1px_rgba(255,255,255,0.4)] transition-transform duration-150 hover:scale-[1.03] active:scale-[0.98] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 whitespace-nowrap"
            >
              <Search className="h-3.5 w-3.5" />
              <span>Explorer les 100 outils</span>
            </button>

            <button
              type="button"
              onClick={onShowPillars}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.15] bg-[#0B161A]/75 px-4 py-2.5 text-[12.5px] font-medium text-white/88 backdrop-blur-xl transition-colors hover:border-amber-200/40 hover:text-white whitespace-nowrap"
            >
              <Layers className="h-3.5 w-3.5 text-amber-200" />
              <span>10 Piliers 3D</span>
            </button>

            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.14] bg-[#0B161A]/70 px-4 py-2.5 text-[12.5px] font-medium text-white/80 backdrop-blur-xl transition-colors hover:border-white/30 hover:text-white whitespace-nowrap"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Accueil</span>
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
