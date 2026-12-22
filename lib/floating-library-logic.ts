export const FLOATING_LIBRARY_BOOK_COUNT = 1000;

export type LibraryLayoutMode = 'monolith' | 'cylinder';

export interface BookSlotMetadata {
  /** Zero-based instance index matching THREE.InstancedMesh instanceId (0..999). */
  bookId: number;
  /** Human-readable slot code (#0001..#1000). */
  code: string;
  /** Default display title ready to be replaced by catalog/hadith volumes later. */
  title: string;
  /** Architectural collection wing / category. */
  category: string;
  /** Reserved for future 2D cover texture mapping onto this specific book slot. */
  coverTextureUrl: string | null;
  /** Logical 3D matrix coordinates (1-indexed for display). */
  level: number;
  row: number;
  col: number;
}

export interface BookSpatialSlot {
  x: number;
  y: number;
  z: number;
  rotY: number;
  normalX: number;
  normalZ: number;
  /** Architectural depth ambient-occlusion brightness multiplier in [0.42, 1.0]. */
  depthShade: number;
  floatAmp: number;
  floatSpeed: number;
  floatPhase: number;
  tiltPhase: number;
}

const ARCHIVE_WINGS = [
  'Recueils de Hadiths',
  'Exégèse & Tafsir',
  'Sciences du Coran',
  'Jurisprudence & Fiqh',
  'Sîra & Biographie',
  'Spiritualité & Adhkar',
  'Histoire Islamique',
  'Langue & Calligraphie',
  'Éthique & Adab',
  'Manuscrits Classiques',
] as const;

/**
 * Generates deterministic metadata for all 1,000 floating book slots.
 * Every slot preserves `coverTextureUrl: null` so 2D cover textures can be
 * mapped dynamically onto individual instances in a future iteration.
 */
export function generateBooksMetadata(
  count: number = FLOATING_LIBRARY_BOOK_COUNT
): BookSlotMetadata[] {
  const safeCount = Math.max(0, Math.floor(count));
  const books: BookSlotMetadata[] = new Array(safeCount);

  for (let i = 0; i < safeCount; i++) {
    const level = Math.floor(i / 100) + 1;
    const remainder = i % 100;
    const row = Math.floor(remainder / 10) + 1;
    const col = (remainder % 10) + 1;
    const padded = String(i + 1).padStart(4, '0');
    const category = ARCHIVE_WINGS[(level - 1) % ARCHIVE_WINGS.length];

    books[i] = {
      bookId: i,
      code: `#${padded}`,
      title: `Volume ${padded}`,
      category,
      coverTextureUrl: null,
      level,
      row,
      col,
    };
  }

  return books;
}

/**
 * Deterministic hash-like pseudo-random number in [0, 1) for organic motion
 * phase offsets without introducing non-deterministic SSR/test variance.
 */
function seededUnit(index: number, salt: number): number {
  const x = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Computes 3D floating architectural transforms for all 1,000 books with zero
 * shelves and guaranteed clearance between neighboring hardcover volumes.
 *
 * Book physical dimensions in world units:
 *  - Width (cover): 0.96
 *  - Height: 1.44
 *  - Thickness (spine): 0.28
 */
export function computeBookSpatialSlots(
  count: number = FLOATING_LIBRARY_BOOK_COUNT,
  mode: LibraryLayoutMode = 'monolith'
): BookSpatialSlot[] {
  const safeCount = Math.max(0, Math.floor(count));
  const slots: BookSpatialSlot[] = new Array(safeCount);

  if (mode === 'cylinder') {
    // 2 concentric floating rings: 600 outer (10 levels × 60) + 400 inner (10 levels × 40)
    const levels = 10;
    const outerPerLevel = 60;
    const innerPerLevel = 40;
    const outerTotal = levels * outerPerLevel;
    const stepY = 1.9;
    const halfHeight = ((levels - 1) * stepY) / 2;

    for (let i = 0; i < safeCount; i++) {
      // Place Index 0 (Le Saint Coran) directly facing front-center on upper tier (level 7, theta = 0)
      let mappedSlot: number;
      if (i === 0) {
        mappedSlot = 7 * outerPerLevel; // front-center upper outer ring
      } else {
        // Interleave categories cleanly around the outer ring so every view shows full variety
        const candidate = (i * 73) % safeCount;
        mappedSlot = candidate === 7 * outerPerLevel ? 0 : candidate;
      }

      const isOuter = mappedSlot < outerTotal;
      const localIndex = isOuter ? mappedSlot : mappedSlot - outerTotal;
      const perLevel = isOuter ? outerPerLevel : innerPerLevel;
      const levelIdx = Math.floor(localIndex / perLevel) % levels;
      const slotInRing = localIndex % perLevel;
      const radius = isOuter ? 14.6 : 9.8;
      const angleOffset = i === 0 ? 0 : (levelIdx % 2) * (Math.PI / perLevel);
      const theta = (slotInRing / perLevel) * Math.PI * 2 + angleOffset;

      const x = Math.sin(theta) * radius;
      const z = Math.cos(theta) * radius;
      const y = levelIdx * stepY - halfHeight;
      const normalX = Math.sin(theta);
      const normalZ = Math.cos(theta);

      slots[i] = {
        x,
        y,
        z,
        rotY: theta,
        normalX,
        normalZ,
        depthShade: isOuter ? 1.0 : 0.68,
        floatAmp: 0.052 + seededUnit(i, 1) * 0.03,
        floatSpeed: 0.55 + seededUnit(i, 2) * 0.42,
        floatPhase: seededUnit(i, 3) * Math.PI * 2,
        tiltPhase: seededUnit(i, 4) * Math.PI * 2,
      };
    }

    return slots;
  }

  // Default 'monolith' mode: 10 × 10 × 10 airy floating architectural cube/tower (1,000 books)
  const gridX = 10;
  const gridY = 10;
  const gridZ = 10;
  const stepX = 1.48;
  const stepY = 1.84;
  const stepZ = 1.48;

  const halfX = ((gridX - 1) * stepX) / 2;
  const halfY = ((gridY - 1) * stepY) / 2;
  const halfZ = ((gridZ - 1) * stepZ) / 2;

  // Bijective permutation placing Index 0 (unique Saint Coran) on the prominent
  // upper-front corner (x=5, y=9, z=9) and interleaving all 5 sectors cleanly
  // across the visible outer facades (matching the polychrome mosaic aesthetic).
  const QURAN_SLOT = 9 * 100 + 9 * 10 + 5; // level 9 (top), z=9 (front), x=5 (front-center)
  // 137 is coprime to 1000, guaranteeing a strict 1-to-1 bijection over 0..999
  const COPRIME_STRIDE = 137;

  for (let i = 0; i < safeCount; i++) {
    let cellIndex: number;
    if (i === 0) {
      cellIndex = QURAN_SLOT;
    } else {
      const permuted = (i * COPRIME_STRIDE) % safeCount;
      cellIndex = permuted === QURAN_SLOT ? 0 : permuted;
    }

    const levelIdx = Math.floor(cellIndex / (gridX * gridZ)) % gridY;
    const sliceIdx = cellIndex % (gridX * gridZ);
    const zIdx = Math.floor(sliceIdx / gridX);
    const xIdx = sliceIdx % gridX;

    const x = xIdx * stepX - halfX;
    const y = levelIdx * stepY - halfY;
    const z = zIdx * stepZ - halfZ;

    // Face books cleanly outward on the 4 architectural facades so front covers
    // and raised gold-banded spines catch studio lighting from every orbit angle.
    const absX = Math.abs(x);
    const absZ = Math.abs(z);
    let rotY = 0;
    let normalX = 0;
    let normalZ = 1;

    if (absX > absZ) {
      if (x >= 0) {
        rotY = Math.PI / 2;
        normalX = 1;
        normalZ = 0;
      } else {
        rotY = -Math.PI / 2;
        normalX = -1;
        normalZ = 0;
      }
    } else if (z < 0) {
      rotY = Math.PI;
      normalX = 0;
      normalZ = -1;
    }

    const edgeDistX = Math.min(xIdx, gridX - 1 - xIdx);
    const edgeDistZ = Math.min(zIdx, gridZ - 1 - zIdx);
    const shellDepth = Math.min(edgeDistX, edgeDistZ);
    const depthShade = Math.max(0.54, 1.0 - shellDepth * 0.11);

    slots[i] = {
      x,
      y,
      z,
      rotY,
      normalX,
      normalZ,
      depthShade,
      floatAmp: 0.048 + seededUnit(i, 1) * 0.028,
      floatSpeed: 0.52 + seededUnit(i, 2) * 0.4,
      floatPhase: seededUnit(i, 3) * Math.PI * 2,
      tiltPhase: seededUnit(i, 4) * Math.PI * 2,
    };
  }

  return slots;
}

const ALLOWED_EXTERNAL_GLB_HOST_SUFFIXES = [
  '.hitem3d.ai',
  'hitem3d.ai',
  '.hi3d.ai',
  'hi3d.ai',
  '.aliyuncs.com',
  '.amazonaws.com',
  '.cloudfront.net',
  '.r2.cloudflarestorage.com',
  '.storage.googleapis.com',
] as const;

const PRIVATE_OR_LOOPBACK_HOST_PATTERNS = [
  /^localhost$/i,
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^169\.254\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^0\./,
  /^\[?::1\]?$/,
  /^\[?fe80:/i,
  /^\[?fc00:/i,
  /^\[?fd/i,
];

/**
 * Validates that a remote model download URL returned by Hi3D is a safe HTTPS
 * asset URL and cannot be abused for SSRF against loopback, private RFC1918,
 * or cloud metadata endpoints.
 */
export function isSafeExternalGlbUrl(rawUrl: string): boolean {
  if (typeof rawUrl !== 'string') return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 2048) return false;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return false;
  }

  if (parsed.protocol !== 'https:') return false;
  if (parsed.username || parsed.password) return false;

  const host = parsed.hostname.toLowerCase();
  if (!host) return false;

  for (const pattern of PRIVATE_OR_LOOPBACK_HOST_PATTERNS) {
    if (pattern.test(host)) return false;
  }

  // Reject raw IPv4 / IPv6 literals
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host) || host.includes(':')) {
    return false;
  }

  const matchesAllowedHost = ALLOWED_EXTERNAL_GLB_HOST_SUFFIXES.some(
    (suffix) =>
      suffix.startsWith('.')
        ? host.endsWith(suffix)
        : host === suffix || host.endsWith(`.${suffix}`)
  );

  if (!matchesAllowedHost) return false;

  const pathLower = parsed.pathname.toLowerCase();
  return pathLower.endsWith('.glb') || pathLower.includes('.glb');
}
