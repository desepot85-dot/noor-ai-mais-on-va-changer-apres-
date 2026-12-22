import {
  SCHOLARLY_LIBRARY,
  type ScholarlyResponse,
  type SearchCategory,
} from './noor-data';
import type {
  FeatureCatalogItem,
  PillarId,
} from '@/src/data/featuresCatalog';

const CATEGORIES: SearchCategory[] = ['Coran', 'Hadiths', 'Sîra'];

export type AutoIntroStage = 'boot' | 'pillars' | 'constellation' | 'home';

export const INTRO_CHOREOGRAPHY_MS = {
  bootToPillars: 550,
  pillarGlideStep: 720,
  pillarsDuration: 4700,
  constellationDuration: 3400,
} as const;

export function getNextIntroStage(current: AutoIntroStage): AutoIntroStage {
  switch (current) {
    case 'boot':
      return 'pillars';
    case 'pillars':
      return 'constellation';
    case 'constellation':
      return 'home';
    case 'home':
      return 'home';
  }
}

export function cycleCategory(current: SearchCategory): SearchCategory {
  const idx = CATEGORIES.indexOf(current);
  return CATEGORIES[(idx + 1) % CATEGORIES.length];
}

export function getCircularOffset(
  index: number,
  activeIndex: number,
  total: number
): number {
  if (total <= 0) return 0;
  const raw = ((index - activeIndex) % total + total) % total;
  return raw > total / 2 ? raw - total : raw;
}

export interface CardSlotTransform {
  visible: boolean;
  xOffsetPx: number;
  yOffsetPx: number;
  scale: number;
  opacity: number;
  blurPx: number;
  zIndex: number;
  rotateYDeg: number;
}

export function getCardSlotTransform(
  offset: number,
  isCompactViewport = false
): CardSlotTransform {
  const step1 = isCompactViewport ? 215 : 272;
  const step2 = isCompactViewport ? 390 : 510;

  if (offset === 0) {
    return {
      visible: true,
      xOffsetPx: 0,
      yOffsetPx: 0,
      scale: 1,
      opacity: 1,
      blurPx: 0,
      zIndex: 40,
      rotateYDeg: 0,
    };
  }

  if (offset === -1) {
    return {
      visible: true,
      xOffsetPx: -step1,
      yOffsetPx: 14,
      scale: isCompactViewport ? 0.78 : 0.84,
      opacity: isCompactViewport ? 0.42 : 0.76,
      blurPx: 0.6,
      zIndex: 25,
      rotateYDeg: 18,
    };
  }

  if (offset === 1) {
    return {
      visible: true,
      xOffsetPx: step1,
      yOffsetPx: 14,
      scale: isCompactViewport ? 0.78 : 0.84,
      opacity: isCompactViewport ? 0.42 : 0.76,
      blurPx: 0.6,
      zIndex: 25,
      rotateYDeg: -18,
    };
  }

  if (!isCompactViewport && offset === -2) {
    return {
      visible: true,
      xOffsetPx: -step2,
      yOffsetPx: 30,
      scale: 0.68,
      opacity: 0.36,
      blurPx: 1.8,
      zIndex: 12,
      rotateYDeg: 28,
    };
  }

  if (!isCompactViewport && offset === 2) {
    return {
      visible: true,
      xOffsetPx: step2,
      yOffsetPx: 30,
      scale: 0.68,
      opacity: 0.36,
      blurPx: 1.8,
      zIndex: 12,
      rotateYDeg: -28,
    };
  }

  return {
    visible: false,
    xOffsetPx: offset < 0 ? -step2 * 1.45 : step2 * 1.45,
    yOffsetPx: 46,
    scale: 0.56,
    opacity: 0,
    blurPx: 4,
    zIndex: 4,
    rotateYDeg: offset < 0 ? 34 : -34,
  };
}

export interface OrbitalCapsuleSpec {
  featureId: number;
  ringIndex: number;
  angleDeg: number;
  radiusPx: number;
  lengthPx: number;
  thicknessPx: number;
  tone: 'emerald' | 'gold' | 'pearl';
  delayMs: number;
}

const RING_DISTRIBUTION = [
  { count: 16, radiusPx: 132, lengthPx: 26, thicknessPx: 9 },
  { count: 24, radiusPx: 194, lengthPx: 30, thicknessPx: 10 },
  { count: 28, radiusPx: 262, lengthPx: 34, thicknessPx: 11 },
  { count: 32, radiusPx: 334, lengthPx: 38, thicknessPx: 12 },
] as const;

export function generateOrbitalCapsules(totalCount = 100): OrbitalCapsuleSpec[] {
  const capsules: OrbitalCapsuleSpec[] = [];
  let currentId = 1;

  RING_DISTRIBUTION.forEach((ring, ringIndex) => {
    const phaseOffset = ringIndex * 7.5;
    for (let slot = 0; slot < ring.count && currentId <= totalCount; slot++) {
      const angleDeg = (slot * 360) / ring.count + phaseOffset;
      const toneMod = (slot + ringIndex) % 5;
      const tone: OrbitalCapsuleSpec['tone'] =
        toneMod === 0 || toneMod === 2
          ? 'emerald'
          : toneMod === 1 || toneMod === 3
          ? 'gold'
          : 'pearl';

      capsules.push({
        featureId: currentId,
        ringIndex,
        angleDeg,
        radiusPx: ring.radiusPx,
        lengthPx: ring.lengthPx,
        thicknessPx: ring.thicknessPx,
        tone,
        delayMs: ringIndex * 110 + slot * 9,
      });
      currentId += 1;
    }
  });

  return capsules;
}

export function filterFeaturesCatalog(
  features: FeatureCatalogItem[],
  query: string,
  pillarFilter: PillarId | 'all' = 'all'
): FeatureCatalogItem[] {
  const normalizedQuery = query
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  return features.filter((item) => {
    if (pillarFilter !== 'all' && item.pillarId !== pillarFilter) {
      return false;
    }
    if (!normalizedQuery) return true;

    const haystack = `${item.badge} ${item.title} ${item.description}`
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    return haystack.includes(normalizedQuery);
  });
}

export function formatPrayerCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  return `${String(hours).padStart(2, '0')}h ${String(minutes).padStart(2, '0')}m`;
}

export function matchScholarlyFallback(
  query: string,
  category: SearchCategory
): ScholarlyResponse {
  const normalized = query
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (
    normalized.includes('niche') ||
    normalized.includes('lampe') ||
    normalized.includes('symbolique')
  ) {
    return SCHOLARLY_LIBRARY['symbolique'];
  }
  if (
    normalized.includes('invocation') ||
    normalized.includes('doua') ||
    normalized.includes('qalbi')
  ) {
    return SCHOLARLY_LIBRARY['invocation'];
  }
  if (
    normalized.includes('lumiere') ||
    normalized.includes('nur') ||
    normalized.includes('nour')
  ) {
    return SCHOLARLY_LIBRARY['an-nur'];
  }
  if (
    normalized.includes('patience') ||
    normalized.includes('sabr') ||
    normalized.includes('epreuve') ||
    normalized.includes('serenite') ||
    normalized.includes('sharh')
  ) {
    return SCHOLARLY_LIBRARY['patience'];
  }
  if (
    normalized.includes('hegire') ||
    normalized.includes('medine') ||
    normalized.includes('sira') ||
    normalized.includes('fraternisation') ||
    normalized.includes('mosquee')
  ) {
    return SCHOLARLY_LIBRARY['hegire'];
  }
  if (
    normalized.includes('ramadan') ||
    normalized.includes('jeune') ||
    normalized.includes('qadr') ||
    normalized.includes('planning')
  ) {
    return SCHOLARLY_LIBRARY['ramadan'];
  }

  if (category === 'Hadiths') return SCHOLARLY_LIBRARY['patience'];
  if (category === 'Sîra') return SCHOLARLY_LIBRARY['hegire'];
  return SCHOLARLY_LIBRARY['an-nur'];
}

export interface TasbihResult {
  count: number;
  completedCycle: boolean;
  xpEarned: number;
}

export function advanceTasbih(currentCount: number, target = 33): TasbihResult {
  const next = currentCount + 1;
  if (next >= target) {
    return {
      count: 0,
      completedCycle: true,
      xpEarned: 15,
    };
  }
  return {
    count: next,
    completedCycle: false,
    xpEarned: 0,
  };
}

export interface QuizAnswerResult {
  isCorrect: boolean;
  newScore: number;
  xpDelta: number;
  newXp: number;
}

export function scoreQuizAnswer(
  selectedIndex: number,
  correctIndex: number,
  currentScore: number,
  currentXp: number
): QuizAnswerResult {
  const isCorrect = selectedIndex === correctIndex;
  const xpDelta = isCorrect ? 50 : 0;
  return {
    isCorrect,
    newScore: isCorrect ? currentScore + 1 : currentScore,
    xpDelta,
    newXp: currentXp + xpDelta,
  };
}
