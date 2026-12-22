'use client';

import { useEffect } from 'react';
import {
  AUTO_SCROLL_INTERVAL_MS,
  stepBookIndex,
} from '@/lib/library-navigation-logic';
import {
  ISLAMIC_BOOKS_CATALOG,
  TOTAL_ISLAMIC_BOOKS,
  type IslamicBookEntry,
} from '@/src/data/islamicBooksCatalog';
import {
  createSingleBookHdTexture,
  type SingleBookHdTextureBundle,
} from '@/src/utils/BookCoverTextureGenerator';

const MAX_HERO_HD_CACHE = 12;

/**
 * Bounded LRU GPU texture cache for the Hero Stage 1-by-1 showcase.
 * Keeps the active book `N`, outgoing book, and preloaded `N+1` / `N-1`
 * crisp 1024px (GPU) / 512px (Software WebGL) PBR cover textures warm in VRAM
 * (matte paper roughnessMap + metallic gold foil metalnessMap) while cleanly
 * disposing evicted textures for sustained 60 FPS performance.
 */
export class HeroBookTextureCache {
  private readonly isSoftwareGl: boolean;
  private readonly anisotropy: number;
  private readonly cache = new Map<number, SingleBookHdTextureBundle>();
  private preloadTimerId: number | null = null;
  private disposed = false;

  constructor(isSoftwareGl: boolean, anisotropy: number) {
    this.isSoftwareGl = isSoftwareGl;
    this.anisotropy = anisotropy;
  }

  getOrCreate(
    bookId: number,
    protectedIds: readonly number[] = []
  ): SingleBookHdTextureBundle | null {
    if (this.disposed) return null;
    const existing = this.cache.get(bookId);
    if (existing) {
      this.cache.delete(bookId);
      this.cache.set(bookId, existing);
      return existing;
    }

    const entry: IslamicBookEntry | undefined = ISLAMIC_BOOKS_CATALOG[bookId];
    if (!entry) return null;

    const hdResolution = this.isSoftwareGl ? 512 : 1024;
    const includeNormalMap = !this.isSoftwareGl;
    // Generate PBR maps (Albedo + Roughness/Metalness + Embossed Foil Normal Map on hardware GPU)
    const bundle = createSingleBookHdTexture(
      entry,
      hdResolution,
      this.anisotropy,
      true,
      includeNormalMap
    );
    this.cache.set(bookId, bundle);

    // Evict oldest textures not currently displayed on the Hero Stage
    const protectedSet = new Set<number>([bookId, ...protectedIds]);
    for (const [key, cachedBundle] of this.cache.entries()) {
      if (this.cache.size <= MAX_HERO_HD_CACHE) break;
      if (!protectedSet.has(key)) {
        this.cache.delete(key);
        cachedBundle.dispose();
      }
    }

    return bundle;
  }

  /**
   * Asynchronously preloads upcoming carousel neighbor books so sliding
   * transitions arrive razor-sharp on the very first frame with zero hitch.
   */
  schedulePreloadNeighbors(
    activeBookId: number,
    explicitNeighborIds?: readonly number[]
  ): void {
    if (this.disposed) return;
    const candidates =
      explicitNeighborIds && explicitNeighborIds.length > 0
        ? explicitNeighborIds
        : [
            stepBookIndex(activeBookId, 1, TOTAL_ISLAMIC_BOOKS),
            stepBookIndex(activeBookId, -1, TOTAL_ISLAMIC_BOOKS),
          ];
    const missing = candidates.filter((id) => !this.cache.has(id));
    if (missing.length === 0) return;

    if (this.preloadTimerId !== null) {
      window.clearTimeout(this.preloadTimerId);
    }
    const protectedIds = [activeBookId, ...candidates];
    this.preloadTimerId = window.setTimeout(() => {
      this.preloadTimerId = null;
      if (!this.disposed) {
        const nextToWarm = missing[0];
        if (typeof nextToWarm === 'number') {
          this.getOrCreate(nextToWarm, protectedIds);
        }
      }
    }, 90);
  }

  dispose(): void {
    this.disposed = true;
    if (this.preloadTimerId !== null) {
      window.clearTimeout(this.preloadTimerId);
      this.preloadTimerId = null;
    }
    for (const bundle of this.cache.values()) {
      bundle.dispose();
    }
    this.cache.clear();
  }
}

interface CameraFocusRigProps {
  activeIndex: number;
  isAutoScroll: boolean;
  isPausedByUi: boolean;
  onStepNextBook: () => void;
}

/**
 * Sequential 1-by-1 Auto-Scroll scheduler ticking every 3.5 seconds across
 * all 1,000 books (`001` -> `1000` -> `001`), automatically yielding whenever
 * the 16:9 Glassmorphism reader or search autocomplete is active.
 */
export default function CameraFocusRig({
  activeIndex,
  isAutoScroll,
  isPausedByUi,
  onStepNextBook,
}: CameraFocusRigProps) {
  useEffect(() => {
    if (!isAutoScroll || isPausedByUi) return;

    const timerId = window.setTimeout(() => {
      onStepNextBook();
    }, AUTO_SCROLL_INTERVAL_MS);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [activeIndex, isAutoScroll, isPausedByUi, onStepNextBook]);

  return null;
}
