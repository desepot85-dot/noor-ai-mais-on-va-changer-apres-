'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence } from 'motion/react';
import AuroraCanvas from '@/components/AuroraCanvas';
import MascotOrbital from '@/components/MascotOrbital';
import PerimeterChrome, { type StagePhase } from '@/components/PerimeterChrome';
import PhaseOneHero from '@/components/PhaseOneHero';
import PhaseTwoResponse from '@/components/PhaseTwoResponse';
import PhaseThreeShowcase from '@/components/PhaseThreeShowcase';
import OrbitalConstellation from '@/components/OrbitalConstellation';
import CatalogAndWorkspaceOverlay, {
  type OverlayState,
} from '@/components/CatalogAndWorkspaceOverlay';
import FloatingLibrary3D from '@/components/FloatingLibrary3D';
import QuranSpatialReader from '@/components/QuranSpatialReader';
import type { ScholarlyResponse, SearchCategory } from '@/lib/noor-data';
import { PILLARS, type PillarId } from '@/src/data/featuresCatalog';
import {
  INTRO_CHOREOGRAPHY_MS,
  cycleCategory,
  formatPrayerCountdown,
  getNextIntroStage,
  matchScholarlyFallback,
  type AutoIntroStage,
} from '@/lib/noor-logic';

interface NoorStageProps {
  initialInstant?: boolean;
}

export default function NoorStage({ initialInstant = false }: NoorStageProps) {
  const [mascotVisible, setMascotVisible] = useState(true);
  const [introStage, setIntroStage] = useState<AutoIntroStage>(
    initialInstant ? 'home' : 'pillars'
  );
  const [isIntroPlaying, setIsIntroPlaying] = useState(!initialInstant);
  const [phase, setPhase] = useState<StagePhase>(
    initialInstant ? 'home' : 'showcase'
  );
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SearchCategory>('Coran');

  // Phase 2 AI Response state
  const [isThinking, setIsThinking] = useState(false);
  const [activeResponse, setActiveResponse] =
    useState<ScholarlyResponse | null>(null);
  const [bookmarks, setBookmarks] = useState<ScholarlyResponse[]>([]);

  // Phase 3 (10 Pillars) + Phase 4 (100-Capsule Constellation) + Overlay state
  const [showcaseIndex, setShowcaseIndex] = useState(0);
  const [overlay, setOverlay] = useState<OverlayState | null>(null);
  const [library3DOpen, setLibrary3DOpen] = useState(false);

  // Spiritual progress telemetry (matches video values: 7 streak, 850 XP, Maghrib 01h 42m)
  const [xp] = useState(850);
  const [streak] = useState(7);
  const [prayerSeconds, setPrayerSeconds] = useState(1 * 3600 + 42 * 60);

  const inputRef = useRef<HTMLInputElement | null>(null);

  // Automatic opening choreography on load (0 clicks required):
  // 0.0s auto-gliding 10 Pillars -> 4.7s 100-capsule constellation -> 8.1s Home Chat Bar + FloatingPillarRibbon
  useEffect(() => {
    if (!isIntroPlaying || introStage === 'home' || overlay !== null || library3DOpen) return;

    const delayMs =
      introStage === 'boot'
        ? INTRO_CHOREOGRAPHY_MS.bootToPillars
        : introStage === 'pillars'
        ? INTRO_CHOREOGRAPHY_MS.pillarsDuration
        : INTRO_CHOREOGRAPHY_MS.constellationDuration;

    const timer = window.setTimeout(() => {
      const next = getNextIntroStage(introStage);
      setIntroStage(next);
      if (next === 'pillars') {
        setMascotVisible(true);
        setShowcaseIndex(0);
        setPhase('showcase');
      } else if (next === 'constellation') {
        setPhase('constellation');
      } else {
        setPhase('home');
        setIsIntroPlaying(false);
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [isIntroPlaying, introStage, overlay, library3DOpen]);

  // Live Maghrib countdown ticking softly every minute
  useEffect(() => {
    const timer = window.setInterval(() => {
      setPrayerSeconds((prev) => (prev > 60 ? prev - 60 : 1 * 3600 + 42 * 60));
    }, 60000);
    return () => window.clearInterval(timer);
  }, []);

  const prayerCountdown = useMemo(
    () => formatPrayerCountdown(prayerSeconds),
    [prayerSeconds]
  );

  const activePillarId = PILLARS[showcaseIndex]?.id ?? 'coran';

  const stopIntro = useCallback(() => {
    setIsIntroPlaying(false);
    setIntroStage('home');
  }, []);

  const handleSubmitQuery = useCallback(
    async (text: string, overrideCategory?: SearchCategory) => {
      const cleaned = text.trim();
      if (!cleaned) return;
      const activeCat = overrideCategory ?? category;

      stopIntro();
      setCategory(activeCat);
      setQuery(cleaned);
      setOverlay(null);
      setLibrary3DOpen(false);
      setPhase('response');
      setIsThinking(true);
      setActiveResponse(null);

      const fallback = matchScholarlyFallback(cleaned, activeCat);
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 3000);

      try {
        const res = await fetch('/api/noor/ask', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ query: cleaned, category: activeCat }),
          signal: controller.signal,
        });

        window.clearTimeout(timeoutId);

        if (!res.ok) {
          setActiveResponse(fallback);
        } else {
          const data = (await res.json()) as ScholarlyResponse;
          if (data && data.title && data.arabic && data.explanation) {
            setActiveResponse(data);
          } else {
            setActiveResponse(fallback);
          }
        }
      } catch {
        window.clearTimeout(timeoutId);
        setActiveResponse(fallback);
      } finally {
        setIsThinking(false);
      }
    },
    [category, stopIntro]
  );

  const handleGoHome = useCallback(() => {
    stopIntro();
    setOverlay(null);
    setLibrary3DOpen(false);
    setPhase('home');
    setIsThinking(false);
  }, [stopIntro]);

  const handleSelectRailPillar = useCallback(
    (id: PillarId) => {
      stopIntro();
      const idx = PILLARS.findIndex((p) => p.id === id);
      if (idx >= 0) setShowcaseIndex(idx);
      setIsThinking(false);
      if (id === 'hadiths') {
        setOverlay(null);
        setLibrary3DOpen(true);
        return;
      }
      if (id === 'coran') {
        setLibrary3DOpen(false);
        setOverlay(null);
        setPhase('quran');
        return;
      }
      setLibrary3DOpen(false);
      setOverlay(null);
      setPhase('showcase');
    },
    [stopIntro]
  );

  const handleOpenPillarFeatures = useCallback(
    (pillarId: PillarId) => {
      stopIntro();
      const idx = PILLARS.findIndex((p) => p.id === pillarId);
      if (idx >= 0) setShowcaseIndex(idx);
      if (pillarId === 'hadiths') {
        setOverlay(null);
        setLibrary3DOpen(true);
        return;
      }
      if (pillarId === 'coran') {
        setLibrary3DOpen(false);
        setOverlay(null);
        setPhase('quran');
        return;
      }
      setOverlay({ kind: 'pillar', pillarId });
    },
    [stopIntro]
  );

  // Replays the full automatic showcase sequence: 10-Pillar Auto-Glide -> 100-Capsule Constellation -> Home Chat Bar
  const handleTriggerDemo = useCallback(() => {
    setOverlay(null);
    setIsThinking(false);
    setMascotVisible(true);
    setShowcaseIndex(0);
    setPhase('showcase');
    setIntroStage('pillars');
    setIsIntroPlaying(true);
  }, []);

  const handleOpenConstellation = useCallback(() => {
    stopIntro();
    setOverlay(null);
    setIsThinking(false);
    setPhase('constellation');
  }, [stopIntro]);

  const handleQuickChat = useCallback(() => {
    stopIntro();
    setOverlay(null);
    setPhase('home');
    setIsThinking(false);
    window.setTimeout(() => {
      inputRef.current?.focus();
    }, 120);
  }, [stopIntro]);

  const handleToggleBookmark = useCallback((item: ScholarlyResponse) => {
    setBookmarks((prev) => {
      const exists = prev.some((b) => b.id === item.id);
      if (exists) return prev.filter((b) => b.id !== item.id);
      return [item, ...prev];
    });
  }, []);

  const isCurrentBookmarked = useMemo(() => {
    if (!activeResponse) return false;
    return bookmarks.some((b) => b.id === activeResponse.id);
  }, [activeResponse, bookmarks]);

  const auroraIntensity =
    isThinking || phase === 'constellation'
      ? 'thinking'
      : phase === 'showcase'
      ? 'showcase'
      : 'idle';

  const isHomeReady = phase === 'home' && introStage === 'home';

  return (
    <div
      data-phase={phase}
      data-intro-stage={introStage}
      data-intro-playing={isIntroPlaying ? 'true' : 'false'}
      className="relative h-[100dvh] w-screen overflow-hidden bg-[#050A10] text-white"
    >
      {/* Full-Screen Obsidian-Aurora Atmosphere + 60 FPS Stardust & Horizon Arc */}
      <AuroraCanvas intensity={auroraIntensity} />

      {/* Whisper-Quiet Perimeter Chrome (Top-Left Logo, 10-Pillar Left Rail, Top-Right 100 Outils + Démo + Pills, Bottom-Right Chat) */}
      <PerimeterChrome
        phase={phase}
        activePillarId={activePillarId}
        prayerCountdown={prayerCountdown}
        streak={streak}
        xp={xp}
        onGoHome={handleGoHome}
        onSelectPillar={handleSelectRailPillar}
        onOpenConstellation={handleOpenConstellation}
        onTriggerDemo={handleTriggerDemo}
        onQuickChat={handleQuickChat}
        onOpenUtility={(panel) => {
          stopIntro();
          setOverlay({ kind: panel });
        }}
      />

      {/* SINGLE SPATIAL CENTER STAGE (100dvh, Zero Vertical Page Scroll) */}
      <main className="relative z-20 flex h-full w-full flex-col items-center justify-center px-2 pb-14 pt-12 sm:pl-[52px] sm:pb-5 sm:pt-12">
        {/* Center Floating 3D Mascot & Dual Orbital Rings */}
        <div className="relative z-30 mb-1 flex shrink-0 items-center justify-center sm:mb-1.5">
          <MascotOrbital
            visible={mascotVisible}
            isThinking={isThinking || phase === 'constellation'}
            isCompact={
              phase === 'response' ||
              phase === 'showcase' ||
              phase === 'quran' ||
              isHomeReady
            }
            instant={initialInstant}
            onMascotClick={handleGoHome}
          />
        </div>

        {/* Dynamic Center Choreography Directly Below the Mascot */}
        <div className="flex w-full flex-col items-center justify-start">
          {isHomeReady && (
            <PhaseOneHero
              key="home"
              query={query}
              category={category}
              instant={initialInstant}
              inputRef={inputRef}
              onQueryChange={setQuery}
              onCycleCategory={() => setCategory((c) => cycleCategory(c))}
              onSubmitQuery={handleSubmitQuery}
              onSelectPillar={handleOpenPillarFeatures}
            />
          )}

          {phase === 'response' && (
            <PhaseTwoResponse
              key="response"
              response={activeResponse}
              isLoading={isThinking}
              isBookmarked={isCurrentBookmarked}
              onToggleBookmark={handleToggleBookmark}
              onSelectFollowUp={(nextQ) => handleSubmitQuery(nextQ, category)}
              onBackHome={handleGoHome}
            />
          )}

          {phase === 'showcase' && (
            <PhaseThreeShowcase
              key="showcase"
              activeIndex={showcaseIndex}
              isOverlayOpen={overlay !== null || library3DOpen}
              glideIntervalMs={
                isIntroPlaying && introStage === 'pillars'
                  ? INTRO_CHOREOGRAPHY_MS.pillarGlideStep
                  : 2200
              }
              isAutoIntro={isIntroPlaying && introStage === 'pillars'}
              onChangeIndex={setShowcaseIndex}
              onSelectPillar={handleOpenPillarFeatures}
              onOpenConstellation={handleOpenConstellation}
              onBackHome={handleGoHome}
              onSkipIntro={handleGoHome}
            />
          )}

          {phase === 'constellation' && (
            <OrbitalConstellation
              key="constellation"
              isAutoIntro={isIntroPlaying && introStage === 'constellation'}
              onSelectFeature={(feature) => {
                stopIntro();
                if (feature.pillarId === 'coran') {
                  setLibrary3DOpen(false);
                  setOverlay(null);
                  setPhase('quran');
                  return;
                }
                setOverlay({ kind: 'feature', feature, returnTo: null });
              }}
              onOpenExplorer={() => {
                stopIntro();
                setOverlay({ kind: 'explorer', initialPillar: 'all' });
              }}
              onShowPillars={() => {
                stopIntro();
                setPhase('showcase');
              }}
              onBackHome={handleGoHome}
              onSkipIntro={handleGoHome}
            />
          )}

          {phase === 'quran' && (
            <QuranSpatialReader key="quran" onBackHome={handleGoHome} />
          )}
        </div>
      </main>

      {/* Pillar List / 100-Tools Search Explorer / STRICT EMPTY INTERIOR Workspace / Profile & Settings */}
      <AnimatePresence>
        {overlay && (
          <CatalogAndWorkspaceOverlay
            overlay={overlay}
            xp={xp}
            streak={streak}
            bookmarks={bookmarks}
            onNavigateOverlay={setOverlay}
            onOpenBookmark={(bm) => {
              setOverlay(null);
              setActiveResponse(bm);
              setPhase('response');
            }}
            onOpenFloatingLibrary={() => {
              setOverlay(null);
              setLibrary3DOpen(true);
            }}
          />
        )}
      </AnimatePresence>

      {/* Full-Screen Immersive 3D Floating Library (1,000 Blank Matte-White Books via InstancedMesh) */}
      {library3DOpen && (
        <FloatingLibrary3D onClose={() => setLibrary3DOpen(false)} />
      )}
    </div>
  );
}
