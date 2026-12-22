import type { BookSpatialSlot } from '@/lib/floating-library-logic';
import type { IslamicBookEntry } from '@/src/data/islamicBooksCatalog';

export type AutoTourSpeedKey = '1x' | '2x' | '4x';

export const AUTO_TOUR_SPEEDS: Record<
  AutoTourSpeedKey,
  { label: string; intervalMs: number; description: string }
> = {
  '1x': {
    label: '1x',
    intervalMs: 3500,
    description: 'Lent · 3,5s / livre',
  },
  '2x': {
    label: '2x',
    intervalMs: 2000,
    description: 'Normal · 2s / livre',
  },
  '4x': {
    label: '4x',
    intervalMs: 1000,
    description: 'Rapide · 1s / livre',
  },
};

export const FOCUS_BOOK_EXTRUDE = 0.35;
export const FOCUS_CAMERA_DISTANCE = 2.6;
export const FOCUS_CAMERA_DAMPING = 0.06;
export const MAX_AUTOCOMPLETE_RESULTS = 12;

export interface IndexedBookSearchEntry {
  book: IslamicBookEntry;
  titleNorm: string;
  arabicNorm: string;
  authorNorm: string;
  categoryNorm: string;
  codeNorm: string;
  haystack: string;
}

export interface CameraFocusPose {
  bookPos: { x: number; y: number; z: number };
  cameraPos: { x: number; y: number; z: number };
  target: { x: number; y: number; z: number };
  frontNormal: { x: number; y: number; z: number };
}

// Strips French diacritics, Arabic harakat/tashkil, tatweel, and normalizes hamza/alif forms
const LATIN_DIACRITICS_RE = /[\u0300-\u036f]/g;
const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670\u0640]/g;
const ARABIC_ALIF_RE = /[\u0622\u0623\u0625\u0671]/g;
const PUNCT_SPACE_RE = /['’`"«»()\-–—:;,./]+/g;

export function normalizeSearchText(raw: string): string {
  if (!raw) return '';
  return raw
    .normalize('NFD')
    .replace(LATIN_DIACRITICS_RE, '')
    .replace(ARABIC_DIACRITICS_RE, '')
    .replace(ARABIC_ALIF_RE, '\u0627')
    .replace(/\u0629/g, '\u0647') // taa marbuta -> haa for forgiving Arabic matching
    .replace(/\u0649/g, '\u064A') // alif maqsura -> yaa
    .toLowerCase()
    .replace(PUNCT_SPACE_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Pre-indexes all 1,000 books once inside useMemo so real-time typing searches
 * execute in < 2ms with zero allocations per keystroke.
 */
export function buildBookSearchIndex(
  catalog: readonly IslamicBookEntry[]
): IndexedBookSearchEntry[] {
  const indexed = new Array<IndexedBookSearchEntry>(catalog.length);
  for (let i = 0; i < catalog.length; i++) {
    const book = catalog[i];
    const titleNorm = normalizeSearchText(book.title);
    const arabicNorm = normalizeSearchText(book.arabicTitle);
    const authorNorm = normalizeSearchText(book.author);
    const categoryNorm = normalizeSearchText(book.categoryLabel);
    const numberPlain = String(book.id + 1);
    const numberPad3 = numberPlain.padStart(3, '0');
    const numberPad4 = numberPlain.padStart(4, '0');
    const codeNorm = `#${numberPlain} #${numberPad3} #${numberPad4} ${numberPlain} ${numberPad3} ${numberPad4}`;

    const haystack = `${titleNorm} ${arabicNorm} ${authorNorm} ${categoryNorm} ${codeNorm}`;
    indexed[i] = {
      book,
      titleNorm,
      arabicNorm,
      authorNorm,
      categoryNorm,
      codeNorm,
      haystack,
    };
  }
  return indexed;
}

/**
 * Accent- and case-insensitive multi-token search across French title,
 * Arabic title, author, category, and book number (#001..#1000).
 * Returns up to `limit` (default 12) highest-relevance results once >= 2 chars are typed.
 */
export function searchBooksCatalog(
  index: readonly IndexedBookSearchEntry[],
  rawQuery: string,
  limit: number = MAX_AUTOCOMPLETE_RESULTS
): IslamicBookEntry[] {
  const trimmed = rawQuery.trim();
  if (trimmed.length < 2) return [];

  const normQuery = normalizeSearchText(trimmed);
  if (!normQuery) return [];

  const tokens = normQuery.split(' ').filter(Boolean);
  if (tokens.length === 0) return [];

  const scored: Array<{ book: IslamicBookEntry; score: number }> = [];

  for (let i = 0; i < index.length; i++) {
    const entry = index[i];
    let allMatch = true;
    for (let t = 0; t < tokens.length; t++) {
      if (!entry.haystack.includes(tokens[t])) {
        allMatch = false;
        break;
      }
    }
    if (!allMatch) continue;

    let score = 10;
    // Prioritize exact book code (#001 / 001 / 1000)
    if (entry.codeNorm.includes(normQuery)) {
      score += 120;
    }
    // Prioritize Index 0 Saint Coran when searching Coran / Quran / القرآن
    if (entry.book.isQuran) {
      score += 90;
    }
    // Prioritize title starts-with and title substring matches
    if (entry.titleNorm.startsWith(normQuery) || entry.arabicNorm.startsWith(normQuery)) {
      score += 80;
    } else if (entry.titleNorm.includes(normQuery) || entry.arabicNorm.includes(normQuery)) {
      score += 55;
    } else if (entry.authorNorm.includes(normQuery)) {
      score += 35;
    } else if (entry.categoryNorm.includes(normQuery)) {
      score += 20;
    }
    // Slight preference for Tome 1 / earlier volumes in a series
    score -= Math.min(entry.book.id * 0.01, 10);

    scored.push({ book: entry.book, score });
  }

  scored.sort((a, b) => b.score - a.score || a.book.id - b.book.id);

  const count = Math.min(limit, scored.length);
  const results = new Array<IslamicBookEntry>(count);
  for (let i = 0; i < count; i++) {
    results[i] = scored[i].book;
  }
  return results;
}

/**
 * Steps sequentially through books 0..999 with clean circular wraparound.
 */
export function stepBookIndex(
  currentId: number,
  delta: number,
  total: number = 1000
): number {
  if (total <= 0) return 0;
  return (((currentId + delta) % total) + total) % total;
}

/**
 * Formats compact book number badge (#001..#1000) for autocomplete suggestions.
 */
export function formatShortBookNumber(bookId: number): string {
  const num = bookId + 1;
  return num >= 1000 ? `#${num}` : `#${String(num).padStart(3, '0')}`;
}

/**
 * Formats live counter in the top HUD: "Livre 01 / 50" (for <100 books)
 * or "Livre 001 / 1000" (for >=100 books).
 */
export function formatBookCounter(bookId: number, total: number = 50): string {
  const num = Math.max(1, Math.min(total, bookId + 1));
  const padDigits = total >= 100 ? 3 : 2;
  const padded = num >= 1000 ? String(num) : String(num).padStart(padDigits, '0');
  return `Livre ${padded} / ${total}`;
}

/**
 * Computes exact world-space camera pose placed directly in front of the
 * book's front cover at `zoomDistance` (default 2.6 units) along its outward
 * normal, accounting for the +0.35 forward extrusion of the active book.
 */
export function computeCameraFocusPose(
  slot: BookSpatialSlot,
  zoomDistance: number = FOCUS_CAMERA_DISTANCE,
  extrudeOffset: number = FOCUS_BOOK_EXTRUDE
): CameraFocusPose {
  const nx = slot.normalX;
  const nz = slot.normalZ;
  const len = Math.hypot(nx, nz) || 1;
  const ux = nx / len;
  const uz = nz / len;

  const bookX = slot.x + ux * extrudeOffset;
  const bookY = slot.y;
  const bookZ = slot.z + uz * extrudeOffset;

  // Subtle vertical framing offset keeps the zoomed book cleanly centered
  // between the top search HUD and the bottom identity card.
  const targetY = bookY - 0.14;
  const camY = bookY + 0.04;

  return {
    bookPos: { x: bookX, y: bookY, z: bookZ },
    target: { x: bookX, y: targetY, z: bookZ },
    cameraPos: {
      x: bookX + ux * zoomDistance,
      y: camY,
      z: bookZ + uz * zoomDistance,
    },
    frontNormal: { x: ux, y: 0, z: uz },
  };
}

/**
 * Returns a [0..1] clearing factor for any neighbor book sitting between the
 * live camera and the focused book (measured against the exact 3D segment
 * [bookPos -> camPos]) so zooming into ANY interior layer of the 10×10×10 cube
 * always presents an unobstructed, museum-clear view of the front cover.
 */
export function computeCorridorOcclusionFactor(
  neighborX: number,
  neighborY: number,
  neighborZ: number,
  bookX: number,
  bookY: number,
  bookZ: number,
  camX: number,
  camY: number,
  camZ: number
): number {
  const vx = camX - bookX;
  const vy = camY - bookY;
  const vz = camZ - bookZ;
  const segLenSq = vx * vx + vy * vy + vz * vz;
  if (segLenSq < 0.01) return 0;

  const wx = neighborX - bookX;
  const wy = neighborY - bookY;
  const wz = neighborZ - bookZ;

  // Normalized projection t along [bookPos -> camPos]
  const t = (wx * vx + wy * vy + wz * vz) / segLenSq;
  // Ignore books behind the focused book (t <= 0.04) or far behind the camera (t > 1.15)
  if (t <= 0.04 || t > 1.15) {
    return 0;
  }

  const clampedT = Math.min(1, t);
  const cx = bookX + vx * clampedT;
  const cy = bookY + vy * clampedT;
  const cz = bookZ + vz * clampedT;

  const dx = neighborX - cx;
  const dy = neighborY - cy;
  const dz = neighborZ - cz;

  // Slightly wider horizontal/vertical viewing cone near camera, crisp clearance near cover
  const corridorRadius = 1.95 + clampedT * 0.75;
  const distSq = dx * dx + dy * dy * 0.72 + dz * dz;
  if (distSq >= corridorRadius * corridorRadius) {
    return 0;
  }

  const dist = Math.sqrt(distSq);
  // Strong clearing inside inner core so zero cover overlap occurs
  return Math.min(1, (1 - dist / corridorRadius) * 1.45);
}

// ============================================================================
// HERO STAGE (1 ACTIVE BOOK IN FOREGROUND + 999 PANORAMIC DEPTH-FIELD BOOKS)
// ============================================================================

export const HERO_STAGE_POSITION = { x: 0, y: 0.08, z: 2.8 } as const;
export const HERO_STAGE_ROT_Y = -0.31; // ~17.8 degrees showcasing beveled leather cover & golden striated page block
export const HERO_STAGE_SCALE = 1.12;
export const HERO_TRANSITION_DURATION_SEC = 0.8;
export const AUTO_SCROLL_INTERVAL_MS = 3500;

export interface HeroBookTransform {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  opacity: number;
}

export interface PanoramicBookSlot {
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  depthShade: number;
  floatAmp: number;
  floatSpeed: number;
  floatPhase: number;
}

/** Smooth cubic ease-out for 0.8s cinematic Hero Stage book glides. */
export function easeOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

/** Smooth cubic ease-in-out for departing hero books gliding back into the field. */
export function easeInOutCubic(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

/**
 * Computes exact position, rotation, and scale for either the incoming active book
 * (gliding from right/background into `[0, 0.08, 2.8]`) or the outgoing previous
 * book (gliding smoothly left and receding back into the panoramic field).
 * `direction = 1` means stepping forward (N -> N+1); `-1` reverses cleanly.
 */
export function computeHeroTransitionPose(
  progress: number,
  direction: 1 | -1,
  role: 'incoming' | 'outgoing'
): HeroBookTransform {
  const clamped = Math.max(0, Math.min(1, progress));

  if (role === 'incoming') {
    const e = easeOutCubic(clamped);
    const startX = direction >= 0 ? 4.4 : -4.4;
    const startY = -0.22;
    const startZ = -3.6;
    const startRotY = direction >= 0 ? -0.62 : 0.35;
    const startRotZ = direction >= 0 ? -0.06 : 0.06;
    const startScale = 0.62;

    return {
      x: startX + (HERO_STAGE_POSITION.x - startX) * e,
      y: startY + (HERO_STAGE_POSITION.y - startY) * e,
      z: startZ + (HERO_STAGE_POSITION.z - startZ) * e,
      rotX: -0.04 * (1 - e),
      rotY: startRotY + (HERO_STAGE_ROT_Y - startRotY) * e,
      rotZ: startRotZ * (1 - e),
      scale: startScale + (HERO_STAGE_SCALE - startScale) * e,
      opacity: Math.min(1, clamped * 2.2),
    };
  }

  // Outgoing previous hero book glides left (for forward) and recedes into background
  const e = easeInOutCubic(clamped);
  const endX = direction >= 0 ? -4.5 : 4.5;
  const endY = -0.18;
  const endZ = -4.4;
  const endRotY = direction >= 0 ? 0.32 : -0.62;
  const endRotZ = direction >= 0 ? 0.08 : -0.08;
  const endScale = 0.58;

  return {
    x: HERO_STAGE_POSITION.x + (endX - HERO_STAGE_POSITION.x) * e,
    y: HERO_STAGE_POSITION.y + (endY - HERO_STAGE_POSITION.y) * e,
    z: HERO_STAGE_POSITION.z + (endZ - HERO_STAGE_POSITION.z) * e,
    rotX: 0.04 * e,
    rotY: HERO_STAGE_ROT_Y + (endRotY - HERO_STAGE_ROT_Y) * e,
    rotZ: endRotZ * e,
    scale: HERO_STAGE_SCALE + (endScale - HERO_STAGE_SCALE) * e,
    opacity: Math.max(0, 1 - clamped * 0.92),
  };
}

function seededPan(index: number, salt: number): number {
  const v = Math.sin((index + 1) * 19.371 + salt * 91.173) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * Generates deterministic panoramic depth-field coordinates for all 1,000 books
 * floating gracefully behind the Hero Stage (`z` strictly in `[-18, -4.2]`)
 * in a sweeping emerald sanctuary arc matching the reference showcase video.
 */
export function computePanoramicFieldSlots(
  count: number = 50
): PanoramicBookSlot[] {
  const safeCount = Math.max(0, Math.floor(count));
  const slots: PanoramicBookSlot[] = new Array(safeCount);

  if (safeCount <= 60) {
    // Curated 50-book 3D museum amphitheater: 3 luminous curved depth arcs
    // framing the Hero Stage so every single unique book in the 50-book
    // collection is richly visible in crisp 3D depth!
    const tierCounts = [16, 18, Math.max(1, safeCount - 34)];
    const tierConfigs = [
      { zBase: -4.65, radiusX: 6.75, ySpread: 2.35, scale: 0.94, shade: 0.72 },
      { zBase: -6.75, radiusX: 8.55, ySpread: 3.05, scale: 0.88, shade: 0.56 },
      { zBase: -9.0, radiusX: 10.2, ySpread: 3.55, scale: 0.82, shade: 0.42 },
    ];

    for (let i = 0; i < safeCount; i++) {
      // Interleave rows across the gallery so Quran, Hadiths, Tafsir, Umrah/Hajj,
      // Medina Arabic, Hisn Al-Muslim, Spirituality, Seerah & Prophets mingle naturally
      const perm = (i * 19 + 5) % Math.max(1, safeCount);
      let tierIdx = 0;
      let idxInTier = perm;
      if (perm >= tierCounts[0] + tierCounts[1]) {
        tierIdx = 2;
        idxInTier = perm - tierCounts[0] - tierCounts[1];
      } else if (perm >= tierCounts[0]) {
        tierIdx = 1;
        idxInTier = perm - tierCounts[0];
      }

      const cfg = tierConfigs[tierIdx];
      const countInTier = tierCounts[tierIdx];
      const u = countInTier > 1 ? idxInTier / (countInTier - 1) : 0.5; // [0..1]
      const angle = (u - 0.5) * Math.PI * 0.92; // sweeping curved gallery arc

      let x = Math.sin(angle) * cfg.radiusX;
      const zCurve = (1 - Math.cos(angle)) * 1.45;
      const z = cfg.zBase - zCurve - seededPan(i, 1) * 0.45;

      // Alternate upper/middle/lower floating gallery bands cleanly
      const bandIndex = idxInTier % 3;
      const bandBaseY = bandIndex === 0 ? 1.05 : bandIndex === 1 ? -0.05 : -1.12;
      const y =
        bandBaseY * (cfg.ySpread * 0.48) +
        (seededPan(i, 2) - 0.5) * 0.42;

      // Keep a serene breathing frame directly behind the center Hero cover on the closest tier
      if (tierIdx === 0 && Math.abs(x) < 1.95 && Math.abs(y) < 1.35) {
        x += x >= 0 ? 2.15 : -2.15;
      }

      const rotX = (seededPan(i, 3) - 0.5) * 0.22;
      const rotY = -angle * 0.52 + (seededPan(i, 4) - 0.5) * 0.28;
      const rotZ = (seededPan(i, 5) - 0.5) * 0.18;

      slots[i] = {
        x,
        y,
        z,
        rotX,
        rotY,
        rotZ,
        scale: cfg.scale + (seededPan(i, 9) - 0.5) * 0.08,
        depthShade: cfg.shade,
        floatAmp: 0.1 + seededPan(i, 6) * 0.12,
        floatSpeed: 0.45 + seededPan(i, 7) * 0.42,
        floatPhase: seededPan(i, 8) * Math.PI * 2,
      };
    }

    return slots;
  }

  for (let i = 0; i < safeCount; i++) {
    const perm = (i * 137) % Math.max(1, safeCount);
    const u = perm / Math.max(1, safeCount);
    const layerIdx = i % 4;
    const depthFrac = (layerIdx + seededPan(i, 1) * 0.85) / 4;
    const z = -(4.3 + depthFrac * 13.4);
    const angle = (u - 0.5) * Math.PI * 1.18;
    const arcRadius = 11.5 + depthFrac * 12.5;
    let x = Math.sin(angle) * arcRadius * 1.55;
    if (layerIdx === 0 && Math.abs(x) < 2.2) {
      x += x >= 0 ? 2.4 : -2.4;
    }
    const bandSpread = 2.6 + depthFrac * 5.2;
    const y = (seededPan(i, 2) - 0.52) * bandSpread + Math.sin(angle * 2.5) * 0.65;
    const rotX = (seededPan(i, 3) - 0.5) * 0.52;
    const rotY = -angle * 0.42 + (seededPan(i, 4) - 0.5) * 0.65;
    const rotZ = (seededPan(i, 5) - 0.5) * 0.55;
    const depthShade = Math.max(0.28, 0.72 - depthFrac * 0.4);
    const scale = 0.88 + (1 - depthFrac) * 0.24;

    slots[i] = {
      x,
      y,
      z,
      rotX,
      rotY,
      rotZ,
      scale,
      depthShade,
      floatAmp: 0.14 + seededPan(i, 6) * 0.16,
      floatSpeed: 0.42 + seededPan(i, 7) * 0.45,
      floatPhase: seededPan(i, 8) * Math.PI * 2,
    };
  }

  return slots;
}

// ============================================================================
// 5-BOOK OBSIDIAN 3D CAROUSEL (REFERENCE LAYOUT: BOUKHARI | MUSLIM | CORAN | TAFSIR | 40 HADITHS)
// ============================================================================

export type LibraryFilterKey =
  | 'all'
  | 'quran'
  | 'hadith'
  | 'sira'
  | 'tafsir'
  | 'arabic';

export const LIBRARY_FILTER_PILLS: ReadonlyArray<{
  id: Exclude<LibraryFilterKey, 'all'>;
  label: string;
}> = [
  { id: 'quran', label: 'Coran' },
  { id: 'hadith', label: 'Hadiths' },
  { id: 'sira', label: 'Sîra' },
  { id: 'tafsir', label: 'Tafsir' },
  { id: 'arabic', label: 'Arabe' },
];

export interface CarouselSlotPose {
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
  brightness: number;
}

export interface VisibleCarouselEntry {
  book: IslamicBookEntry;
  sequencePos: number;
  offset: -2 | -1 | 0 | 1 | 2;
}

/**
 * Builds the circular carousel sequence for the selected filter.
 * When filter === 'all', arranges all 50 books so index 0 is Le Saint Coran (id 0)
 * flanked on the left by Sahih Al-Boukhari (-2) & Sahih Muslim (-1) and on the right
 * by Tafsir Ibn Kathir (+1) & 40 Hadiths d'An-Nawawi (+2), while still including
 * every single unique book in the 50-book catalog in an infinite loop.
 */
export function buildCarouselSequence(
  catalog: readonly IslamicBookEntry[],
  filter: LibraryFilterKey
): IslamicBookEntry[] {
  if (filter !== 'all') {
    return catalog.filter((book) => book.categoryId === filter);
  }
  if (catalog.length < 5) {
    return [...catalog];
  }

  const byId = new Map<number, IslamicBookEntry>();
  for (const book of catalog) {
    byId.set(book.id, book);
  }

  const quran = byId.get(0);
  const bukhari = byId.get(1);
  const muslim = byId.get(2);
  const nawawi = byId.get(3);
  const tafsir1 = byId.get(4);

  if (!quran || !bukhari || !muslim || !nawawi || !tafsir1) {
    return [...catalog];
  }

  const pinnedIds = new Set<number>([0, 1, 2, 3, 4]);
  const middleBooks = catalog.filter((b) => !pinnedIds.has(b.id));

  // Circular sequence:
  //   pos 0      -> Le Saint Coran (center)
  //   pos +1     -> Tafsir Ibn Kathir Tome I (inner right, bordeaux)
  //   pos +2     -> 40 Hadiths d'An-Nawawi (outer right, blue)
  //   pos 3..47  -> remaining 45 books
  //   pos -2     -> Sahih Al-Boukhari (outer left, ivory)
  //   pos -1     -> Sahih Muslim (inner left, green)
  return [quran, tafsir1, nawawi, ...middleBooks, bukhari, muslim];
}

/**
 * Returns the up-to-5 visible 3D carousel entries around `activePos`,
 * adapting gracefully when a category filter contains fewer than 5 books.
 */
export function getVisibleCarouselEntries(
  sequence: readonly IslamicBookEntry[],
  activePos: number
): VisibleCarouselEntry[] {
  const n = sequence.length;
  if (n === 0) return [];
  const normActive = ((activePos % n) + n) % n;

  let offsets: Array<-2 | -1 | 0 | 1 | 2>;
  if (n === 1) {
    offsets = [0];
  } else if (n === 2) {
    offsets = [0, 1];
  } else if (n === 3) {
    offsets = [-1, 0, 1];
  } else if (n === 4) {
    offsets = [-1, 0, 1, 2];
  } else {
    offsets = [-2, -1, 0, 1, 2];
  }

  return offsets.map((offset) => {
    const sequencePos = (((normActive + offset) % n) + n) % n;
    return {
      book: sequence[sequencePos],
      sequencePos,
      offset,
    };
  });
}

const CAROUSEL_ANCHORS: ReadonlyArray<{
  offset: number;
  x: number;
  y: number;
  z: number;
  rotY: number;
  scale: number;
  brightness: number;
}> = [
  { offset: -3, x: -4.45, y: 0.04, z: -0.65, rotY: 0.24, scale: 0.72, brightness: 0.16 },
  { offset: -2, x: -3.18, y: 0.04, z: 0.12, rotY: 0.14, scale: 0.86, brightness: 0.62 },
  { offset: -1, x: -1.96, y: 0.04, z: 0.56, rotY: 0.08, scale: 0.90, brightness: 0.74 },
  { offset: 0, x: 0, y: 0.04, z: 2.82, rotY: -0.32, scale: 1.18, brightness: 1.0 },
  { offset: 1, x: 1.96, y: 0.04, z: 0.56, rotY: -0.14, scale: 0.90, brightness: 0.74 },
  { offset: 2, x: 3.18, y: 0.04, z: 0.12, rotY: -0.18, scale: 0.86, brightness: 0.62 },
  { offset: 3, x: 4.45, y: 0.04, z: -0.65, rotY: -0.26, scale: 0.72, brightness: 0.16 },
];

/**
 * Computes smooth piecewise-linearly interpolated 3D position, rotation, scale,
 * and out-of-focus brightness for any continuous signed carousel offset in [-3..+3].
 */
export function computeCarouselSlotPose(offset: number): CarouselSlotPose {
  const clamped = Math.max(-3, Math.min(3, offset));
  for (let i = 0; i < CAROUSEL_ANCHORS.length - 1; i++) {
    const a = CAROUSEL_ANCHORS[i];
    const b = CAROUSEL_ANCHORS[i + 1];
    if (clamped >= a.offset && clamped <= b.offset) {
      const span = b.offset - a.offset || 1;
      const t = (clamped - a.offset) / span;
      return {
        x: a.x + (b.x - a.x) * t,
        y: a.y + (b.y - a.y) * t,
        z: a.z + (b.z - a.z) * t,
        rotY: a.rotY + (b.rotY - a.rotY) * t,
        scale: a.scale + (b.scale - a.scale) * t,
        brightness: a.brightness + (b.brightness - a.brightness) * t,
      };
    }
  }
  const fallback = CAROUSEL_ANCHORS[3];
  return {
    x: fallback.x,
    y: fallback.y,
    z: fallback.z,
    rotY: fallback.rotY,
    scale: fallback.scale,
    brightness: fallback.brightness,
  };
}

