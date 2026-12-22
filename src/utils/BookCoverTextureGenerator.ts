import * as THREE from 'three';
import type {
  IslamicBookEntry,
  ProphetsSceneVariant,
} from '@/src/data/islamicBooksCatalog';
import {
  synthesizeTangentSpaceNormalMap,
  type BookMicroSurfaceKind,
} from '@/lib/pbr-normal-synthesis';
import {
  getLoadedUe5BookPlates,
  getRecoloredStudioPlate,
  type Ue5BookPlates,
} from '@/lib/ue5-book-plates';

export interface BookAtlasUvRect {
  uOffset: number;
  vOffset: number;
  uScale: number;
  vScale: number;
}

export interface MasterBookAtlas {
  albedoTexture: THREE.CanvasTexture;
  rmTexture: THREE.CanvasTexture | null;
  perBookUvRects: BookAtlasUvRect[];
  dispose: () => void;
}

export interface SingleBookHdTextureBundle {
  albedoTexture: THREE.CanvasTexture;
  rmTexture: THREE.CanvasTexture | null;
  normalTexture: THREE.DataTexture | null;
  bumpTexture: THREE.CanvasTexture | null;
  isLeather: boolean;
  dispose: () => void;
}

// 8 columns × 7 rows = 56 dedicated atlas cells -> every single one of our 50 books
// gets its own unique, non-shared 1-to-1 cover texture inside the master atlas!
const ATLAS_COLS = 8;
const ATLAS_ROWS = 7;

// Three.js MeshPhysicalMaterial reads Roughness from Green (G) and Metalness from Blue (B):
// - Museum matte cotton paper:   roughness 0.80 (G=204), metalness 0.00 (B=0)
// - Woven bookcloth linen:       roughness 0.72 (G=184), metalness 0.02 (B=5)
// - Fine Moroccan leather:       roughness 0.58 (G=148), metalness 0.04 (B=10)
// - Satin-burnished 24K gold:    roughness 0.28 (G=72),  metalness 0.78 (B=199)
// - Satin platinum-silver foil:  roughness 0.30 (G=76),  metalness 0.76 (B=194)
// - Striated ivory/gilded pages: roughness 0.74 (G=189), metalness 0.14 (B=36)
const RM_MATTE_PAPER = 'rgb(200, 208, 0)';
const RM_LINEN = 'rgb(200, 186, 5)';
const RM_LEATHER = 'rgb(200, 146, 12)';
const RM_GOLD_FOIL = 'rgb(255, 52, 224)';
const RM_SILVER_FOIL = 'rgb(255, 58, 218)';
const RM_PAGES_GILDED = 'rgb(220, 172, 54)';
const RM_PAGES_IVORY = 'rgb(210, 214, 0)';

// Heightfield values fed into 3x3 Sobel Tangent-Space Normal Map synthesizer:
// 128 = neutral flat, >128 = raised 3D embossing, <128 = recessed blind-tooling groove
const HEIGHT_BASE = 'rgb(126, 126, 126)';
const HEIGHT_RAISED_FOIL = 'rgb(242, 242, 242)';
const HEIGHT_MED_EMBOSS = 'rgb(192, 192, 192)';
const HEIGHT_DEBOSS_DEEP = 'rgb(52, 52, 52)';
const HEIGHT_DEBOSS_SOFT = 'rgb(88, 88, 88)';

/**
 * Deterministic 1-to-1 atlas tile index for our 50-book catalog (0..49).
 */
export function getMasterAtlasTileIndex(book: IslamicBookEntry): number {
  const maxTiles = ATLAS_COLS * ATLAS_ROWS;
  return ((book.id % maxTiles) + maxTiles) % maxTiles;
}

function classifyBookSurface(book: IslamicBookEntry): {
  isLeather: boolean;
  hasGildedPages: boolean;
  microSurface: BookMicroSurfaceKind;
} {
  const isLeather =
    book.coverStyle === 'quran_mushaf' ||
    book.coverStyle === 'tafsir_burgundy' ||
    book.coverStyle === 'tafsir_emerald' ||
    book.coverStyle === 'seerah_emerald' ||
    book.coverStyle === 'editorial_muslim' ||
    book.coverStyle === 'editorial_nawawi' ||
    book.coverStyle === 'hisn_filigree';

  const hasGildedPages =
    book.coverStyle === 'quran_mushaf' ||
    book.coverStyle === 'tafsir_burgundy' ||
    book.coverStyle === 'tafsir_emerald' ||
    book.coverStyle === 'seerah_emerald';

  const microSurface: BookMicroSurfaceKind = isLeather
    ? 'leather'
    : book.coverStyle === 'medina_blue' ||
      book.coverStyle === 'medina_blue_gold' ||
      book.coverStyle === 'spirituality_editorial'
    ? 'linen'
    : 'matte_paper';

  return { isLeather, hasGildedPages, microSurface };
}

// =============================================================================
// METALLIC 24K GOLD LEAF & PHOTOREALISTIC SURFACE HELPERS
// =============================================================================

function makeGoldLeafGradient(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): CanvasGradient {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0.0, '#A8791E');
  g.addColorStop(0.22, '#E9C462');
  g.addColorStop(0.46, '#FFF3B8');
  g.addColorStop(0.7, '#C99832');
  g.addColorStop(0.88, '#F2D378');
  g.addColorStop(1.0, '#8E6215');
  return g;
}

function makeSilverLeafGradient(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number
): CanvasGradient {
  const g = ctx.createLinearGradient(x, y, x + w, y + h);
  g.addColorStop(0.0, '#AEBDD4');
  g.addColorStop(0.3, '#EDF3FC');
  g.addColorStop(0.55, '#FFFFFF');
  g.addColorStop(0.8, '#C8D6EA');
  g.addColorStop(1.0, '#96A8C4');
  return g;
}

function drawStarPolygon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  points: number,
  outerR: number,
  innerR: number,
  rotation: number = -Math.PI / 2
): void {
  ctx.beginPath();
  const total = points * 2;
  for (let i = 0; i < total; i++) {
    const angle = (i * Math.PI) / points + rotation;
    const r = i % 2 === 0 ? outerR : innerR;
    const px = cx + Math.cos(angle) * r;
    const py = cy + Math.sin(angle) * r;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function drawScallopedMedallion(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number
): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - ry);
  ctx.bezierCurveTo(
    cx + rx * 0.42,
    cy - ry * 0.85,
    cx + rx * 0.96,
    cy - ry * 0.48,
    cx + rx,
    cy
  );
  ctx.bezierCurveTo(
    cx + rx * 0.96,
    cy + ry * 0.48,
    cx + rx * 0.42,
    cy + ry * 0.85,
    cx,
    cy + ry
  );
  ctx.bezierCurveTo(
    cx - rx * 0.42,
    cy + ry * 0.85,
    cx - rx * 0.96,
    cy + ry * 0.48,
    cx - rx,
    cy
  );
  ctx.bezierCurveTo(
    cx - rx * 0.96,
    cy - ry * 0.48,
    cx - rx * 0.42,
    cy - ry * 0.85,
    cx,
    cy - ry
  );
  ctx.closePath();
}

const cachedMicroPatternCanvases: Partial<Record<BookMicroSurfaceKind, HTMLCanvasElement>> = {};

function getMicroAlbedoTileCanvas(kind: BookMicroSurfaceKind): HTMLCanvasElement | null {
  if (typeof document === 'undefined') return null;
  const existing = cachedMicroPatternCanvases[kind];
  if (existing) return existing;

  const size = 128;
  const tile = document.createElement('canvas');
  tile.width = size;
  tile.height = size;
  const tctx = tile.getContext('2d');
  if (!tctx) return null;

  const img = tctx.createImageData(size, size);
  const data = img.data;
  const cells = 22;
  const cellPx = size / cells;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      if (kind === 'leather') {
        // Periodic Voronoi Moroccan goat-skin pebble pore shading
        const gx = x / cellPx;
        const gy = y / cellPx;
        const ix = Math.floor(gx);
        const iy = Math.floor(gy);
        let d1 = 9;
        let d2 = 9;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const cx = ix + ox;
            const cy = iy + oy;
            const wx = ((cx % cells) + cells) % cells;
            const wy = ((cy % cells) + cells) % cells;
            const h1 = Math.sin(wx * 127.1 + wy * 311.7) * 43758.5453;
            const h2 = Math.sin((wx + 37) * 127.1 + (wy + 91) * 311.7) * 43758.5453;
            const px = cx + 0.18 + (h1 - Math.floor(h1)) * 0.64;
            const py = cy + 0.18 + (h2 - Math.floor(h2)) * 0.64;
            const d = (px - gx) * (px - gx) + (py - gy) * (py - gy);
            if (d < d1) {
              d2 = d1;
              d1 = d;
            } else if (d < d2) {
              d2 = d;
            }
          }
        }
        const edge = Math.sqrt(d2) - Math.sqrt(d1);
        if (edge < 0.17) {
          // Fine supple Moroccan goatskin pore crevice
          data[idx] = 6;
          data[idx + 1] = 4;
          data[idx + 2] = 2;
          data[idx + 3] = Math.round((1 - edge / 0.17) * 32);
        } else if (edge > 0.36) {
          // Subtle satin goatskin dome sheen
          data[idx] = 255;
          data[idx + 1] = 246;
          data[idx + 2] = 224;
          data[idx + 3] = Math.min(16, Math.round((edge - 0.36) * 32));
        }
      } else if (kind === 'linen') {
        const warp = Math.sin(x * 1.55);
        const weft = Math.sin(y * 1.55);
        const v = warp * 0.5 + weft * 0.5;
        if (v > 0.28) {
          data[idx] = 255;
          data[idx + 1] = 253;
          data[idx + 2] = 246;
          data[idx + 3] = 9;
        } else if (v < -0.28) {
          data[idx] = 8;
          data[idx + 1] = 8;
          data[idx + 2] = 10;
          data[idx + 3] = 12;
        }
      } else {
        // Isotropic subtle cotton paper fleck (zero directional lines)
        const h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
        const f = h - Math.floor(h);
        if (f > 0.86) {
          data[idx] = 255;
          data[idx + 1] = 252;
          data[idx + 2] = 244;
          data[idx + 3] = 8;
        } else if (f < 0.12) {
          data[idx] = 62;
          data[idx + 1] = 54;
          data[idx + 2] = 40;
          data[idx + 3] = 7;
        }
      }
    }
  }
  tctx.putImageData(img, 0, 0);
  cachedMicroPatternCanvases[kind] = tile;
  return tile;
}

/**
 * Paints photorealistic Voronoi Moroccan goat-skin leather pores or fine woven
 * bookcloth micro-variation in ONE fast tiled pattern draw call + studio edge vignette.
 */
function paintTactileSurfaceAlbedo(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  kind: BookMicroSurfaceKind
): void {
  ctx.save();
  const tile = getMicroAlbedoTileCanvas(kind);
  if (tile) {
    const pattern = ctx.createPattern(tile, 'repeat');
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(x, y, w, h);
    }
  }

  // Physical studio vignette + leather edge darkening around board perimeter
  const vig = ctx.createRadialGradient(
    x + w * 0.54,
    y + h * 0.44,
    w * 0.22,
    x + w * 0.5,
    y + h * 0.5,
    Math.hypot(w, h) * 0.62
  );
  vig.addColorStop(0, 'rgba(255, 248, 232, 0.05)');
  vig.addColorStop(0.68, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, kind === 'leather' ? 'rgba(0, 0, 0, 0.36)' : 'rgba(0, 0, 0, 0.14)');
  ctx.fillStyle = vig;
  ctx.fillRect(x, y, w, h);

  ctx.restore();
}

/**
 * Draws luxury museum-grade Ottoman / Mamluk braided arabesque borders,
 * scalloped filigree spandrel corners, and recessed blind-tooling shadows
 * simultaneously across Albedo (with 24K gold leaf gradient + physical drop shadow),
 * RM Foil map, and Sobel Heightfield!
 */
function drawOrnateArabesqueBorder(
  ctx: CanvasRenderingContext2D,
  rmCtx: CanvasRenderingContext2D | null,
  heightCtx: CanvasRenderingContext2D | null,
  coverX: number,
  y0: number,
  coverW: number,
  tileH: number,
  metallicMode: 'gold' | 'silver' | 'custom',
  customColor: string,
  fillSpandrelAlpha: number = 0.28,
  metallicFoil: boolean = true
): void {
  const m1 = coverW * 0.056;
  const m2 = coverW * 0.112;
  const m3 = coverW * 0.132;
  const spandrel = coverW * 0.21;

  const goldGrad = makeGoldLeafGradient(ctx, coverX, y0, coverW, tileH);
  const silverGrad = makeSilverLeafGradient(ctx, coverX, y0, coverW, tileH);
  const strokePaint: string | CanvasGradient =
    metallicMode === 'gold'
      ? goldGrad
      : metallicMode === 'silver'
      ? silverGrad
      : customColor;

  const paintOn = (
    c: CanvasRenderingContext2D,
    strokeStyle: string | CanvasGradient,
    fillStyle: string | CanvasGradient,
    lwScale: number,
    withDropShadow: boolean
  ) => {
    c.save();
    if (withDropShadow) {
      c.shadowColor = 'rgba(0, 0, 0, 0.56)';
      c.shadowBlur = Math.max(2, coverW * 0.008);
      c.shadowOffsetX = Math.max(0.8, coverW * 0.0025);
      c.shadowOffsetY = Math.max(1.2, coverW * 0.004);
    }
    c.strokeStyle = strokeStyle;
    c.fillStyle = fillStyle;

    // Triple nested Ottoman fillet frames (outer thick, middle braided rail, inner hairline)
    c.lineWidth = Math.max(1.8, coverW * 0.011 * lwScale);
    c.strokeRect(coverX + m1, y0 + m1, coverW - m1 * 2, tileH - m1 * 2);

    c.lineWidth = Math.max(1.3, coverW * 0.007 * lwScale);
    c.strokeRect(coverX + m2, y0 + m2, coverW - m2 * 2, tileH - m2 * 2);

    c.lineWidth = Math.max(0.8, coverW * 0.0036 * lwScale);
    c.strokeRect(coverX + m3, y0 + m3, coverW - m3 * 2, tileH - m3 * 2);

    // Dense interlocking Mamluk braided guilloché chain between outer & middle rails
    const railMidXLeft = coverX + (m1 + m2) * 0.5;
    const railMidXRight = coverX + coverW - (m1 + m2) * 0.5;
    const railMidYTop = y0 + (m1 + m2) * 0.5;
    const railMidYBot = y0 + tileH - (m1 + m2) * 0.5;
    const beadR = (m2 - m1) * 0.34;

    c.lineWidth = Math.max(1.0, coverW * 0.005 * lwScale);
    const vCount = 20;
    for (let i = 1; i < vCount; i++) {
      const by = y0 + m2 + ((tileH - m2 * 2) * i) / vCount;
      for (const bx of [railMidXLeft, railMidXRight]) {
        c.beginPath();
        c.moveTo(bx, by - beadR);
        c.lineTo(bx + beadR * 0.85, by);
        c.lineTo(bx, by + beadR);
        c.lineTo(bx - beadR * 0.85, by);
        c.closePath();
        c.stroke();

        // Center gold rivet dot inside each diamond
        c.beginPath();
        c.arc(bx, by, beadR * 0.22, 0, Math.PI * 2);
        c.fill();
      }
    }
    const hCount = 12;
    for (let i = 1; i < hCount; i++) {
      const bx = coverX + m2 + ((coverW - m2 * 2) * i) / hCount;
      for (const by of [railMidYTop, railMidYBot]) {
        c.beginPath();
        c.moveTo(bx, by - beadR * 0.85);
        c.lineTo(bx + beadR, by);
        c.lineTo(bx, by + beadR * 0.85);
        c.lineTo(bx - beadR, by);
        c.closePath();
        c.stroke();

        c.beginPath();
        c.arc(bx, by, beadR * 0.22, 0, Math.PI * 2);
        c.fill();
      }
    }

    // Intricate curved Islamic spandrel corners with radial filigree petals (4 corners)
    const corners: Array<[number, number, number, number]> = [
      [coverX + m2, y0 + m2, 1, 1],
      [coverX + coverW - m2, y0 + m2, -1, 1],
      [coverX + m2, y0 + tileH - m2, 1, -1],
      [coverX + coverW - m2, y0 + tileH - m2, -1, -1],
    ];
    for (const [kx, ky, sx, sy] of corners) {
      // Main ogee corner spandrel
      c.beginPath();
      c.moveTo(kx, ky);
      c.lineTo(kx + sx * spandrel, ky);
      c.bezierCurveTo(
        kx + sx * spandrel * 0.72,
        ky + sy * spandrel * 0.24,
        kx + sx * spandrel * 0.24,
        ky + sy * spandrel * 0.72,
        kx,
        ky + sy * spandrel
      );
      c.closePath();
      c.fill();
      c.lineWidth = Math.max(1.2, coverW * 0.0065 * lwScale);
      c.stroke();

      // Nested inner arabesque scroll arch
      c.beginPath();
      c.moveTo(kx + sx * spandrel * 0.68, ky + sy * spandrel * 0.08);
      c.quadraticCurveTo(
        kx + sx * spandrel * 0.28,
        ky + sy * spandrel * 0.28,
        kx + sx * spandrel * 0.08,
        ky + sy * spandrel * 0.68
      );
      c.lineWidth = Math.max(0.9, coverW * 0.004 * lwScale);
      c.stroke();

      // 8-petal floral rosette jewel inside each corner spandrel
      const rx = kx + sx * spandrel * 0.26;
      const ry = ky + sy * spandrel * 0.26;
      drawStarPolygon(c, rx, ry, 8, spandrel * 0.16, spandrel * 0.08);
      c.stroke();
    }

    c.restore();
  };

  // First paint recessed blind-deboss groove into heightfield so gold foil sits proud inside leather!
  if (heightCtx) {
    paintOn(heightCtx, HEIGHT_DEBOSS_DEEP, HEIGHT_DEBOSS_SOFT, 1.75, false);
  }

  const spandrelHexAlpha = Math.round(fillSpandrelAlpha * 255)
    .toString(16)
    .padStart(2, '0');
  const spandrelFill =
    metallicMode === 'gold'
      ? `#D4A942${spandrelHexAlpha}`
      : metallicMode === 'silver'
      ? `#DCE6F6${spandrelHexAlpha}`
      : `${customColor}${spandrelHexAlpha}`;

  paintOn(ctx, strokePaint, spandrelFill, 1.0, true);

  if (rmCtx && metallicFoil) {
    const foilRm = metallicMode === 'silver' ? RM_SILVER_FOIL : RM_GOLD_FOIL;
    paintOn(rmCtx, foilRm, foilRm, 1.25, false);
  }
  if (heightCtx) {
    paintOn(heightCtx, HEIGHT_RAISED_FOIL, HEIGHT_MED_EMBOSS, 1.05, false);
  }
}

/**
 * Draws a hyper-detailed 16-fold Ottoman Shamsa central rosette with concentric
 * chased filigree rings, braided lace petals, and top/bottom Salsal pendants.
 */
function drawOttomanShamsaRosette(
  ctx: CanvasRenderingContext2D,
  rmCtx: CanvasRenderingContext2D | null,
  heightCtx: CanvasRenderingContext2D | null,
  cx: number,
  cy: number,
  coverW: number,
  tileH: number
): void {
  const goldGrad = makeGoldLeafGradient(
    ctx,
    cx - coverW * 0.36,
    cy - tileH * 0.36,
    coverW * 0.72,
    tileH * 0.72
  );

  const paintShamsa = (
    c: CanvasRenderingContext2D,
    stroke: string | CanvasGradient,
    fill: string | CanvasGradient,
    lwScale: number,
    withShadow: boolean
  ) => {
    c.save();
    if (withShadow) {
      c.shadowColor = 'rgba(0, 0, 0, 0.62)';
      c.shadowBlur = Math.max(3, coverW * 0.014);
      c.shadowOffsetY = Math.max(1.8, coverW * 0.005);
    }
    c.strokeStyle = stroke;
    c.fillStyle = fill;

    // Outer 16-pointed radiant golden sunburst star
    drawStarPolygon(c, cx, cy, 16, coverW * 0.34, coverW * 0.255);
    c.fill();
    c.lineWidth = Math.max(1.5, coverW * 0.0085 * lwScale);
    c.stroke();

    // Secondary rotated 8-pointed Rub el Hizb star
    drawStarPolygon(c, cx, cy, 8, coverW * 0.31, coverW * 0.215, Math.PI / 8);
    c.lineWidth = Math.max(1.8, coverW * 0.0105 * lwScale);
    c.stroke();

    // Elongated Ottoman scalloped medallion body
    drawScallopedMedallion(c, cx, cy, coverW * 0.265, tileH * 0.255);
    c.fill();
    c.lineWidth = Math.max(2.0, coverW * 0.0115 * lwScale);
    c.stroke();

    // Radial micro-lace filigree spokes between outer star and inner plaque
    c.lineWidth = Math.max(0.85, coverW * 0.004 * lwScale);
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI * 2) / 24;
      c.beginPath();
      c.moveTo(cx + Math.cos(a) * coverW * 0.195, cy + Math.sin(a) * tileH * 0.175);
      c.lineTo(cx + Math.cos(a) * coverW * 0.265, cy + Math.sin(a) * tileH * 0.23);
      c.stroke();
    }

    // Top & bottom ornate Salsal teardrop finials with lotus crown
    for (const sign of [-1, 1]) {
      const py = cy + sign * tileH * 0.295;
      drawScallopedMedallion(c, cx, py, coverW * 0.088, tileH * 0.062);
      c.fill();
      c.lineWidth = Math.max(1.5, coverW * 0.0085 * lwScale);
      c.stroke();

      // Tiny finial bud at tip
      c.beginPath();
      c.arc(cx, py + sign * tileH * 0.072, coverW * 0.018, 0, Math.PI * 2);
      c.fill();
      c.stroke();
    }

    c.restore();
  };

  if (heightCtx) {
    paintShamsa(heightCtx, HEIGHT_DEBOSS_DEEP, HEIGHT_DEBOSS_SOFT, 1.55, false);
  }
  paintShamsa(ctx, goldGrad, 'rgba(218, 175, 68, 0.24)', 1.0, true);
  if (rmCtx) {
    paintShamsa(rmCtx, RM_GOLD_FOIL, RM_GOLD_FOIL, 1.2, false);
  }
  if (heightCtx) {
    paintShamsa(heightCtx, HEIGHT_RAISED_FOIL, HEIGHT_MED_EMBOSS, 1.05, false);
  }
}

/**
 * Draws a studio-lit, photorealistic 3D illustrated Kaaba for Umrah & Hajj covers:
 *  - Woven black-silk Kiswah drapery folds with anisotropic sheen
 *  - Multi-band 24K golden calligraphic Hizam belt with ornate Kufic cartouches
 *  - Sculpted arched Bab al-Kaaba golden double doors
 *  - Silver-bezeled Hajar al-Aswad (Black Stone) corner + Golden Mizab waterspout
 *  - Warm ivory-marble Shadherwan plinth & physically soft ambient occlusion shadow
 */
function drawPhotorealisticKaaba(
  ctx: CanvasRenderingContext2D,
  rmCtx: CanvasRenderingContext2D | null,
  heightCtx: CanvasRenderingContext2D | null,
  cx: number,
  cy: number,
  size: number
): void {
  const halfW = size * 0.56;
  const topRise = size * 0.22;
  const wallH = size * 0.78;
  const totalH = topRise * 2 + wallH;
  const topY = cy - totalH * 0.5;
  const baseY = topY + totalH;

  ctx.save();

  // 1. Multi-layered soft studio ambient occlusion contact shadow on marble ground
  const wideShadow = ctx.createRadialGradient(
    cx,
    baseY - size * 0.04,
    size * 0.08,
    cx,
    baseY - size * 0.04,
    size * 0.76
  );
  wideShadow.addColorStop(0, 'rgba(18, 16, 12, 0.34)');
  wideShadow.addColorStop(0.55, 'rgba(18, 16, 12, 0.14)');
  wideShadow.addColorStop(1, 'rgba(18, 16, 12, 0)');
  ctx.fillStyle = wideShadow;
  ctx.beginPath();
  ctx.ellipse(cx, baseY - size * 0.03, size * 0.76, size * 0.16, 0, 0, Math.PI * 2);
  ctx.fill();

  // 2. Warm ivory marble Shadherwan (stepped stone plinth around Kaaba base)
  const plinthH = size * 0.055;
  const plinthExpand = size * 0.04;
  ctx.beginPath();
  ctx.moveTo(cx - halfW - plinthExpand, topY + topRise + wallH);
  ctx.lineTo(cx, baseY + plinthExpand * 0.45);
  ctx.lineTo(cx + halfW + plinthExpand, topY + topRise + wallH);
  ctx.lineTo(cx + halfW + plinthExpand, topY + topRise + wallH + plinthH);
  ctx.lineTo(cx, baseY + plinthH + plinthExpand * 0.45);
  ctx.lineTo(cx - halfW - plinthExpand, topY + topRise + wallH + plinthH);
  ctx.closePath();
  const marbleGrad = ctx.createLinearGradient(cx - halfW, baseY, cx + halfW, baseY);
  marbleGrad.addColorStop(0, '#C8C1B2');
  marbleGrad.addColorStop(0.48, '#ECE6D8');
  marbleGrad.addColorStop(0.52, '#FAF6EC');
  marbleGrad.addColorStop(1, '#D8D1C2');
  ctx.fillStyle = marbleGrad;
  ctx.fill();

  // 3. Left Kiswah Wall (deep matte obsidian silk with subtle woven sheen)
  const leftGrad = ctx.createLinearGradient(cx - halfW, topY + topRise, cx, baseY);
  leftGrad.addColorStop(0, '#1C1B19');
  leftGrad.addColorStop(0.5, '#11100E');
  leftGrad.addColorStop(1, '#090908');
  ctx.beginPath();
  ctx.moveTo(cx - halfW, topY + topRise);
  ctx.lineTo(cx, topY + topRise * 2);
  ctx.lineTo(cx, baseY);
  ctx.lineTo(cx - halfW, topY + topRise + wallH);
  ctx.closePath();
  ctx.fillStyle = leftGrad;
  ctx.fill();

  // 4. Right Kiswah Wall (warm studio-lit charcoal silk with grazing highlight)
  const rightGrad = ctx.createLinearGradient(cx, topY + topRise * 2, cx + halfW, baseY);
  rightGrad.addColorStop(0, '#322E29');
  rightGrad.addColorStop(0.45, '#211F1C');
  rightGrad.addColorStop(1, '#141311');
  ctx.beginPath();
  ctx.moveTo(cx, topY + topRise * 2);
  ctx.lineTo(cx + halfW, topY + topRise);
  ctx.lineTo(cx + halfW, topY + topRise + wallH);
  ctx.lineTo(cx, baseY);
  ctx.closePath();
  ctx.fillStyle = rightGrad;
  ctx.fill();

  // Subtle vertical Kiswah silk drapery pleats on both walls
  ctx.strokeStyle = 'rgba(255, 250, 235, 0.05)';
  ctx.lineWidth = Math.max(0.8, size * 0.008);
  for (let i = 1; i <= 5; i++) {
    const t = i / 6;
    const lx = cx - halfW * (1 - t);
    const lyTop = topY + topRise + topRise * t;
    ctx.beginPath();
    ctx.moveTo(lx, lyTop);
    ctx.lineTo(lx, lyTop + wallH);
    ctx.stroke();

    const rx = cx + halfW * t;
    const ryTop = topY + topRise * 2 - topRise * t;
    ctx.beginPath();
    ctx.moveTo(rx, ryTop);
    ctx.lineTo(rx, ryTop + wallH);
    ctx.stroke();
  }

  // 5. Roof Terrace (grey-stone & dark marble parapet)
  const roofGrad = ctx.createLinearGradient(cx - halfW, topY, cx + halfW, topY + topRise * 2);
  roofGrad.addColorStop(0, '#3A3630');
  roofGrad.addColorStop(0.5, '#26231F');
  roofGrad.addColorStop(1, '#1B1916');
  ctx.beginPath();
  ctx.moveTo(cx, topY);
  ctx.lineTo(cx + halfW, topY + topRise);
  ctx.lineTo(cx, topY + topRise * 2);
  ctx.lineTo(cx - halfW, topY + topRise);
  ctx.closePath();
  ctx.fillStyle = roofGrad;
  ctx.fill();

  // Crisp subtle edge highlight along the front vertical corner of the Kaaba
  ctx.strokeStyle = 'rgba(255, 240, 200, 0.22)';
  ctx.lineWidth = Math.max(0.9, size * 0.009);
  ctx.beginPath();
  ctx.moveTo(cx, topY + topRise * 2);
  ctx.lineTo(cx, baseY);
  ctx.stroke();

  // 6. 24K Metallic Gold Kiswah Hizam Belt, Calligraphic Medallions, Bab al-Kaaba Door & Mizab
  const goldPaint = makeGoldLeafGradient(ctx, cx - halfW, topY, halfW * 2, totalH);
  const paintGoldElements = (
    c: CanvasRenderingContext2D,
    fill: string | CanvasGradient,
    stroke: string | CanvasGradient
  ) => {
    const beltY = wallH * 0.22;
    const beltH = wallH * 0.145;
    c.fillStyle = fill;
    c.strokeStyle = stroke;

    // Left Hizam Belt
    c.beginPath();
    c.moveTo(cx - halfW, topY + topRise + beltY);
    c.lineTo(cx, topY + topRise * 2 + beltY);
    c.lineTo(cx, topY + topRise * 2 + beltY + beltH);
    c.lineTo(cx - halfW, topY + topRise + beltY + beltH);
    c.closePath();
    c.fill();

    // Right Hizam Belt
    c.beginPath();
    c.moveTo(cx, topY + topRise * 2 + beltY);
    c.lineTo(cx + halfW, topY + topRise + beltY);
    c.lineTo(cx + halfW, topY + topRise + beltY + beltH);
    c.lineTo(cx, topY + topRise * 2 + beltY + beltH);
    c.closePath();
    c.fill();

    // Smaller decorative gold calligraphy cartouches beneath the Hizam belt
    for (const side of [-1, 1]) {
      for (const frac of [0.3, 0.72]) {
        const px = cx + side * halfW * frac;
        const py = topY + topRise * (2 - frac) + wallH * 0.45;
        c.beginPath();
        c.ellipse(px, py, size * 0.055, size * 0.028, side * -0.35, 0, Math.PI * 2);
        c.fill();
      }
    }

    // Ornate Sculpted Bab al-Kaaba (Golden Doors on Right Facade)
    const dX1 = cx + halfW * 0.24;
    const dX2 = cx + halfW * 0.56;
    const dSlope1 = topRise * 0.24;
    const dSlope2 = topRise * 0.56;
    const dTop1 = topY + topRise * 2 - dSlope1 + wallH * 0.43;
    const dTop2 = topY + topRise * 2 - dSlope2 + wallH * 0.43;
    const dBot1 = topY + topRise * 2 - dSlope1 + wallH * 0.88;
    const dBot2 = topY + topRise * 2 - dSlope2 + wallH * 0.88;
    c.beginPath();
    c.moveTo(dX1, dTop1);
    c.lineTo(dX2, dTop2);
    c.lineTo(dX2, dBot2);
    c.lineTo(dX1, dBot1);
    c.closePath();
    c.fill();

    // Golden Mizab al-Rahmah (Roof Waterspout jutting over left-upper parapet)
    c.beginPath();
    c.moveTo(cx - halfW * 0.44, topY + topRise * 1.44);
    c.lineTo(cx - halfW * 0.58, topY + topRise * 1.56);
    c.lineTo(cx - halfW * 0.52, topY + topRise * 1.65);
    c.lineTo(cx - halfW * 0.38, topY + topRise * 1.52);
    c.closePath();
    c.fill();
  };

  paintGoldElements(ctx, goldPaint, '#FFEAA3');
  if (rmCtx) paintGoldElements(rmCtx, RM_GOLD_FOIL, RM_GOLD_FOIL);
  if (heightCtx) paintGoldElements(heightCtx, HEIGHT_RAISED_FOIL, HEIGHT_RAISED_FOIL);

  // Fine dark calligraphic embroidery strokes etched inside the gold Hizam belt
  ctx.strokeStyle = 'rgba(54, 34, 6, 0.72)';
  ctx.lineWidth = Math.max(0.85, size * 0.011);
  for (const offset of [0.255, 0.295, 0.335]) {
    ctx.beginPath();
    ctx.moveTo(cx - halfW * 0.94, topY + topRise + wallH * offset);
    ctx.lineTo(cx - halfW * 0.04, topY + topRise * 1.96 + wallH * offset);
    ctx.moveTo(cx + halfW * 0.04, topY + topRise * 1.96 + wallH * offset);
    ctx.lineTo(cx + halfW * 0.94, topY + topRise + wallH * offset);
    ctx.stroke();
  }

  // Silver-bezeled Hajar al-Aswad (Black Stone) gleaming on the front-right corner
  const stoneX = cx + halfW * 0.045;
  const stoneY = topY + topRise * 1.96 + wallH * 0.74;
  ctx.fillStyle = '#E8EEF6';
  ctx.beginPath();
  ctx.ellipse(stoneX, stoneY, size * 0.032, size * 0.052, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#181412';
  ctx.beginPath();
  ctx.ellipse(stoneX, stoneY, size * 0.016, size * 0.028, 0.08, 0, Math.PI * 2);
  ctx.fill();
  if (rmCtx) {
    rmCtx.fillStyle = RM_SILVER_FOIL;
    rmCtx.beginPath();
    rmCtx.ellipse(stoneX, stoneY, size * 0.035, size * 0.055, 0.08, 0, Math.PI * 2);
    rmCtx.fill();
  }

  ctx.restore();
}

// =============================================================================
// PAINTERLY VOLUMETRIC DESERT LANDSCAPE & RIM-LIT SILHOUETTE HELPERS
// =============================================================================

function drawCamelSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  facingRight: boolean = true,
  rimColor?: string
): void {
  ctx.save();
  ctx.translate(x, y);
  if (!facingRight) ctx.scale(-1, 1);
  ctx.scale(scale, scale);

  // Soft elongated ground cast shadow
  ctx.save();
  ctx.fillStyle = 'rgba(10, 6, 3, 0.28)';
  ctx.beginPath();
  ctx.ellipse(4, 1.5, 28, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.moveTo(-21, 0);
  ctx.lineTo(-18.5, 0);
  ctx.quadraticCurveTo(-17.5, -11, -15, -19);
  ctx.lineTo(-13.5, 0);
  ctx.lineTo(-11, 0);
  ctx.quadraticCurveTo(-10.5, -10, -9.5, -18.5);
  ctx.bezierCurveTo(-3, -17.5, 4, -18.5, 9.5, -18);
  ctx.quadraticCurveTo(10.5, -9, 10, 0);
  ctx.lineTo(12.5, 0);
  ctx.quadraticCurveTo(13.8, -9, 14.5, -18.5);
  ctx.quadraticCurveTo(17, -10, 19.5, 0);
  ctx.lineTo(22, 0);
  ctx.quadraticCurveTo(20.5, -11, 18.8, -21);
  ctx.bezierCurveTo(23.5, -20.5, 27.5, -24.5, 29.2, -33.5);
  ctx.quadraticCurveTo(32, -33.2, 35.8, -34.2);
  ctx.quadraticCurveTo(37.4, -35.8, 35.8, -37.6);
  ctx.quadraticCurveTo(32.5, -39, 29.8, -38.8);
  ctx.quadraticCurveTo(28.5, -40.5, 27.2, -38.4);
  ctx.bezierCurveTo(25.2, -31.5, 22, -26, 16.5, -27.2);
  ctx.bezierCurveTo(11, -33, 6.5, -42.5, -0.5, -42);
  ctx.bezierCurveTo(-7.5, -41.5, -10.5, -32.5, -16, -28.5);
  ctx.quadraticCurveTo(-22.5, -26.5, -23.5, -19.5);
  ctx.quadraticCurveTo(-24.8, -14.5, -23.2, -10.5);
  ctx.quadraticCurveTo(-21.6, -14.2, -21.2, -19);
  ctx.quadraticCurveTo(-20.2, -10, -21, 0);
  ctx.closePath();
  ctx.fill();

  if (rimColor) {
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  ctx.restore();
}

function drawCloakedTravelerSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  rimColor?: string
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  // Soft cast ground shadow
  ctx.save();
  ctx.fillStyle = 'rgba(10, 6, 3, 0.28)';
  ctx.beginPath();
  ctx.ellipse(2, 1.5, 16, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.ellipse(0, -39.5, 5.6, 5.2, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(-0.6, -42.2, 6.2, 3.4, -0.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(-4.2, -34.5);
  ctx.quadraticCurveTo(0, -35.5, 4.5, -34.2);
  ctx.bezierCurveTo(9.2, -32.2, 10.5, -24, 11.2, -14);
  ctx.quadraticCurveTo(11.8, -6, 13.8, 0);
  ctx.quadraticCurveTo(0, 1.4, -12.8, 0);
  ctx.quadraticCurveTo(-10.8, -9, -10, -18.5);
  ctx.bezierCurveTo(-9.4, -26.5, -8.4, -32.2, -4.2, -34.5);
  ctx.closePath();
  ctx.fill();

  if (rimColor) {
    ctx.strokeStyle = rimColor;
    ctx.lineWidth = 0.9;
    ctx.stroke();
  }

  ctx.beginPath();
  ctx.moveTo(9.8, -42.5);
  ctx.lineTo(11.7, -42.5);
  ctx.lineTo(14.2, 0);
  ctx.lineTo(12.2, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPalmSilhouette(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(-3, 0);
  ctx.quadraticCurveTo(4, -26, 1, -54);
  ctx.lineTo(6, -54);
  ctx.quadraticCurveTo(10, -26, 4, 0);
  ctx.closePath();
  ctx.fill();

  const frondAngles = [-2.6, -2.05, -1.45, -0.85, -0.2, 0.45, 0.95];
  for (const ang of frondAngles) {
    ctx.save();
    ctx.translate(3, -54);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(14, -7.5, 27, 4.5);
    ctx.quadraticCurveTo(12, -1.2, 0, 2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Renders painterly UE5-style backlit atmospheric scenes for Row 5 (Stories of the Prophets):
 * volumetric clouds, diagonal sunbeams, sunlit dune crests, aerial haze, and rim-lit silhouettes.
 */
function drawProphetsScene(
  ctx: CanvasRenderingContext2D,
  variant: ProphetsSceneVariant,
  coverX: number,
  y0: number,
  coverW: number,
  tileH: number
): void {
  const cx = coverX + coverW * 0.5;
  const horizonY = y0 + tileH * 0.61;

  const palettes: Record<
    ProphetsSceneVariant,
    {
      skyTop: string;
      skyMid: string;
      skyBot: string;
      cloud: string;
      duneFar: string;
      duneMid: string;
      duneNear: string;
      crestRim: string;
      sil: string;
      glow: string;
    }
  > = {
    twilight_caravan: {
      skyTop: '#7DB6D6',
      skyMid: '#BCDDF0',
      skyBot: '#EEF6FA',
      cloud: 'rgba(255, 252, 245, 0.48)',
      duneFar: '#5D8AA8',
      duneMid: '#2D597D',
      duneNear: '#102C46',
      crestRim: 'rgba(220, 242, 255, 0.42)',
      sil: '#081828',
      glow: 'rgba(255, 248, 220, 0.85)',
    },
    golden_dawn: {
      skyTop: '#EAD090',
      skyMid: '#E3B05C',
      skyBot: '#F8DF9C',
      cloud: 'rgba(255, 248, 224, 0.52)',
      duneFar: '#A86C2A',
      duneMid: '#6E4014',
      duneNear: '#3A1F08',
      crestRim: 'rgba(255, 232, 165, 0.55)',
      sil: '#201004',
      glow: 'rgba(255, 250, 212, 0.92)',
    },
    violet_dusk: {
      skyTop: '#B5A1D4',
      skyMid: '#D9CBEF',
      skyBot: '#F7EBF8',
      cloud: 'rgba(255, 245, 255, 0.45)',
      duneFar: '#7E6BA0',
      duneMid: '#523E78',
      duneNear: '#2D1F4B',
      crestRim: 'rgba(248, 226, 255, 0.4)',
      sil: '#1B1130',
      glow: 'rgba(255, 238, 220, 0.82)',
    },
    amber_dunes: {
      skyTop: '#EEDAB0',
      skyMid: '#E2B875',
      skyBot: '#F6DFB0',
      cloud: 'rgba(255, 249, 230, 0.46)',
      duneFar: '#B47D3B',
      duneMid: '#865320',
      duneNear: '#53300E',
      crestRim: 'rgba(255, 234, 178, 0.55)',
      sil: '#281606',
      glow: 'rgba(255, 248, 214, 0.88)',
    },
    emerald_oasis: {
      skyTop: '#B8DCB9',
      skyMid: '#DCEFD9',
      skyBot: '#EFF8EA',
      cloud: 'rgba(255, 255, 246, 0.48)',
      duneFar: '#5D8E64',
      duneMid: '#366840',
      duneNear: '#1C4126',
      crestRim: 'rgba(225, 252, 220, 0.45)',
      sil: '#0E2414',
      glow: 'rgba(255, 252, 222, 0.82)',
    },
    copper_sunset: {
      skyTop: '#E6BA89',
      skyMid: '#D98F54',
      skyBot: '#F3C58A',
      cloud: 'rgba(255, 234, 198, 0.46)',
      duneFar: '#8D4420',
      duneMid: '#5E2811',
      duneNear: '#331307',
      crestRim: 'rgba(255, 212, 152, 0.52)',
      sil: '#1A0803',
      glow: 'rgba(255, 235, 185, 0.9)',
    },
    olive_horizon: {
      skyTop: '#EDE0B4',
      skyMid: '#D8C287',
      skyBot: '#F4EAC5',
      cloud: 'rgba(255, 252, 236, 0.48)',
      duneFar: '#877542',
      duneMid: '#5E4F26',
      duneNear: '#342B12',
      crestRim: 'rgba(255, 245, 198, 0.48)',
      sil: '#1B1608',
      glow: 'rgba(255, 250, 214, 0.88)',
    },
  };

  const p = palettes[variant];

  ctx.save();
  ctx.beginPath();
  ctx.rect(coverX, y0, coverW, tileH);
  ctx.clip();

  // 1. Atmospheric multi-stop twilight/dawn sky gradient
  const skyGrad = ctx.createLinearGradient(coverX, y0, coverX, y0 + tileH);
  skyGrad.addColorStop(0, p.skyTop);
  skyGrad.addColorStop(0.42, p.skyMid);
  skyGrad.addColorStop(0.64, p.skyBot);
  skyGrad.addColorStop(1, p.duneNear);
  ctx.fillStyle = skyGrad;
  ctx.fillRect(coverX, y0, coverW, tileH);

  // 2. Painterly backlit cloud strata
  ctx.fillStyle = p.cloud;
  for (let i = 0; i < 4; i++) {
    const cyCloud = y0 + tileH * (0.44 + i * 0.042);
    const cxCloud = coverX + coverW * (0.22 + ((i * 0.27) % 0.68));
    ctx.beginPath();
    ctx.ellipse(cxCloud, cyCloud, coverW * (0.28 + (i % 2) * 0.14), tileH * 0.018, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Radiant volumetric celestial halo + diagonal sunlit shafts behind dunes
  const glowR = coverW * 0.52;
  const sunGrad = ctx.createRadialGradient(
    cx,
    horizonY - tileH * 0.03,
    2,
    cx,
    horizonY - tileH * 0.03,
    glowR
  );
  sunGrad.addColorStop(0, p.glow);
  sunGrad.addColorStop(0.42, 'rgba(255, 245, 212, 0.25)');
  sunGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(coverX, y0 + tileH * 0.25, coverW, tileH * 0.6);

  // Soft diagonal god-rays fanning upward from horizon sun
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let r = -2; r <= 2; r++) {
    const rayGrad = ctx.createLinearGradient(
      cx,
      horizonY,
      cx + r * coverW * 0.26,
      y0 + tileH * 0.24
    );
    rayGrad.addColorStop(0, 'rgba(255, 246, 215, 0.16)');
    rayGrad.addColorStop(1, 'rgba(255, 246, 215, 0)');
    ctx.fillStyle = rayGrad;
    ctx.beginPath();
    ctx.moveTo(cx - coverW * 0.04, horizonY);
    ctx.lineTo(cx + coverW * 0.04, horizonY);
    ctx.lineTo(cx + r * coverW * 0.28 + coverW * 0.09, y0 + tileH * 0.22);
    ctx.lineTo(cx + r * coverW * 0.28 - coverW * 0.09, y0 + tileH * 0.22);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 4. Three layered sculpted mountain/dune ridges with golden rim crests & valley mist
  const drawDuneLayer = (
    yBase: number,
    c1x: number,
    c1y: number,
    c2x: number,
    c2y: number,
    fillTop: string,
    fillBot: string,
    drawRim: boolean
  ) => {
    const grad = ctx.createLinearGradient(coverX, yBase - tileH * 0.05, coverX, y0 + tileH);
    grad.addColorStop(0, fillTop);
    grad.addColorStop(1, fillBot);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(coverX, y0 + tileH);
    ctx.lineTo(coverX, yBase);
    ctx.quadraticCurveTo(coverX + coverW * c1x, c1y, coverX + coverW * 0.56, yBase + tileH * 0.025);
    ctx.quadraticCurveTo(coverX + coverW * c2x, c2y, coverX + coverW, yBase + tileH * 0.015);
    ctx.lineTo(coverX + coverW, y0 + tileH);
    ctx.closePath();
    ctx.fill();

    if (drawRim) {
      ctx.strokeStyle = p.crestRim;
      ctx.lineWidth = Math.max(1.2, coverW * 0.0055);
      ctx.beginPath();
      ctx.moveTo(coverX, yBase);
      ctx.quadraticCurveTo(coverX + coverW * c1x, c1y, coverX + coverW * 0.56, yBase + tileH * 0.025);
      ctx.quadraticCurveTo(coverX + coverW * c2x, c2y, coverX + coverW, yBase + tileH * 0.015);
      ctx.stroke();
    }
  };

  drawDuneLayer(
    horizonY + tileH * 0.03,
    0.26,
    horizonY - tileH * 0.045,
    0.8,
    horizonY - tileH * 0.03,
    p.duneFar,
    p.duneMid,
    true
  );

  // Aerial perspective mist band between far and mid dunes
  const mistGrad = ctx.createLinearGradient(coverX, horizonY + tileH * 0.02, coverX, horizonY + tileH * 0.14);
  mistGrad.addColorStop(0, 'rgba(255, 250, 235, 0.24)');
  mistGrad.addColorStop(1, 'rgba(255, 250, 235, 0)');
  ctx.fillStyle = mistGrad;
  ctx.fillRect(coverX, horizonY + tileH * 0.02, coverW, tileH * 0.12);

  drawDuneLayer(
    horizonY + tileH * 0.11,
    0.34,
    horizonY + tileH * 0.04,
    0.84,
    horizonY + tileH * 0.12,
    p.duneMid,
    p.duneNear,
    true
  );

  drawDuneLayer(
    horizonY + tileH * 0.2,
    0.38,
    horizonY + tileH * 0.15,
    0.88,
    horizonY + tileH * 0.22,
    p.duneNear,
    p.sil,
    false
  );

  // 5. Scene-specific iconic rim-lit silhouettes matching Row 5 of the reference
  const unit = coverW / 240;
  ctx.fillStyle = p.sil;
  const groundY = horizonY + tileH * 0.175;
  const rim = p.crestRim;

  if (variant === 'twilight_caravan') {
    drawCamelSilhouette(ctx, coverX + coverW * 0.34, groundY + 12 * unit, 2.35 * unit, true, rim);
    drawCloakedTravelerSilhouette(ctx, coverX + coverW * 0.68, groundY + 15 * unit, 1.55 * unit, rim);
  } else if (variant === 'golden_dawn') {
    drawCloakedTravelerSilhouette(ctx, coverX + coverW * 0.28, groundY + 22 * unit, 2.1 * unit, rim);
    drawCloakedTravelerSilhouette(ctx, coverX + coverW * 0.72, groundY + 22 * unit, 2.2 * unit, rim);
    const orbGrad = ctx.createRadialGradient(
      cx,
      groundY - 22 * unit,
      2,
      cx,
      groundY - 22 * unit,
      26 * unit
    );
    orbGrad.addColorStop(0, '#FFFDF0');
    orbGrad.addColorStop(0.35, 'rgba(255, 235, 160, 0.85)');
    orbGrad.addColorStop(1, 'rgba(255, 210, 120, 0)');
    ctx.fillStyle = orbGrad;
    ctx.beginPath();
    ctx.arc(cx, groundY - 22 * unit, 26 * unit, 0, Math.PI * 2);
    ctx.fill();
  } else if (variant === 'violet_dusk') {
    ctx.fillStyle = '#4B3466';
    drawCloakedTravelerSilhouette(ctx, coverX + coverW * 0.26, groundY + 22 * unit, 1.9 * unit, rim);
    ctx.fillStyle = '#854231';
    drawCloakedTravelerSilhouette(ctx, cx, groundY + 22 * unit, 2.25 * unit, rim);
    ctx.fillStyle = '#32436B';
    drawCloakedTravelerSilhouette(ctx, coverX + coverW * 0.74, groundY + 22 * unit, 1.9 * unit, rim);
  } else if (variant === 'amber_dunes') {
    drawCamelSilhouette(ctx, coverX + coverW * 0.3, groundY + 14 * unit, 1.85 * unit, true, rim);
    drawCamelSilhouette(ctx, coverX + coverW * 0.72, groundY + 10 * unit, 2.1 * unit, false, rim);
  } else if (variant === 'emerald_oasis') {
    drawCamelSilhouette(ctx, coverX + coverW * 0.34, groundY + 16 * unit, 1.9 * unit, true, rim);
    drawCloakedTravelerSilhouette(ctx, coverX + coverW * 0.62, groundY + 16 * unit, 1.65 * unit, rim);
    drawPalmSilhouette(ctx, coverX + coverW * 0.84, groundY + 18 * unit, 1.75 * unit);
  } else if (variant === 'copper_sunset') {
    drawCamelSilhouette(ctx, coverX + coverW * 0.38, groundY + 16 * unit, 2.25 * unit, true, rim);
    drawCloakedTravelerSilhouette(ctx, coverX + coverW * 0.74, groundY + 18 * unit, 1.7 * unit, rim);
  } else {
    drawPalmSilhouette(ctx, coverX + coverW * 0.82, groundY + 16 * unit, 1.75 * unit);
    ctx.fillStyle = '#342210';
    drawCloakedTravelerSilhouette(ctx, coverX + coverW * 0.36, groundY + 24 * unit, 2.4 * unit, rim);
    ctx.fillStyle = '#FAF2DC';
    ctx.beginPath();
    ctx.arc(coverX + coverW * 0.36, groundY - 72 * unit, 13.5 * unit, Math.PI, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

// =============================================================================
// UE5 STUDIO PHOTOGRAPHIC PLATE COMPOSITING HELPERS
// =============================================================================

let cachedFoilTintCanvas: HTMLCanvasElement | null = null;

function stampFoilMaskOntoRm(
  rmCtx: CanvasRenderingContext2D | null,
  maskCanvas: HTMLCanvasElement,
  foilFillStyle: string,
  dx: number,
  dy: number,
  dw: number,
  dh: number
): void {
  if (!rmCtx || typeof document === 'undefined') return;
  const w = maskCanvas.width;
  const h = maskCanvas.height;
  if (!cachedFoilTintCanvas) {
    cachedFoilTintCanvas = document.createElement('canvas');
  }
  if (cachedFoilTintCanvas.width !== w || cachedFoilTintCanvas.height !== h) {
    cachedFoilTintCanvas.width = w;
    cachedFoilTintCanvas.height = h;
  }
  const tctx = cachedFoilTintCanvas.getContext('2d');
  if (!tctx) return;

  tctx.globalCompositeOperation = 'source-over';
  tctx.clearRect(0, 0, w, h);
  tctx.drawImage(maskCanvas, 0, 0);
  tctx.globalCompositeOperation = 'source-in';
  tctx.fillStyle = foilFillStyle;
  tctx.fillRect(0, 0, w, h);
  tctx.globalCompositeOperation = 'source-over';

  rmCtx.drawImage(cachedFoilTintCanvas, dx, dy, dw, dh);
}

function overlayPhotographicLeatherMicro(
  ctx: CanvasRenderingContext2D,
  plates: Ue5BookPlates,
  x: number,
  y: number,
  w: number,
  h: number,
  alpha: number
): void {
  ctx.save();
  ctx.globalCompositeOperation = 'soft-light';
  ctx.globalAlpha = alpha;
  const pat = ctx.createPattern(plates.leatherMicroPatternCanvas, 'repeat');
  if (pat) {
    ctx.translate(x, y);
    ctx.fillStyle = pat;
    ctx.fillRect(0, 0, w, h);
  }
  ctx.restore();
}

function drawGradedUe5DesertPlate(
  ctx: CanvasRenderingContext2D,
  plates: Ue5BookPlates,
  variant: ProphetsSceneVariant | 'seerah_desert',
  x: number,
  y: number,
  w: number,
  h: number
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Draw the full-bleed cinematic UE5 Lumen desert caravan plate
  ctx.drawImage(plates.prophetsDesert, x, y, w, h);

  // Per-volume cinema LUT color grading matching all 7 distinct moods of Row 5 + Seerah Desert
  const gradeMap: Record<
    ProphetsSceneVariant | 'seerah_desert',
    {
      washTop: string;
      washBot: string;
      tintMode: GlobalCompositeOperation;
      tintColor: string;
      tintAlpha: number;
      skyReadability: string;
    }
  > = {
    twilight_caravan: {
      washTop: 'rgba(13, 44, 72, 0.54)',
      washBot: 'rgba(8, 22, 38, 0.36)',
      tintMode: 'color',
      tintColor: '#2B688E',
      tintAlpha: 0.56,
      skyReadability: 'rgba(176, 214, 232, 0.34)',
    },
    golden_dawn: {
      washTop: 'rgba(248, 218, 148, 0.24)',
      washBot: 'rgba(88, 42, 10, 0.22)',
      tintMode: 'soft-light',
      tintColor: '#F7C96B',
      tintAlpha: 0.35,
      skyReadability: 'rgba(255, 240, 200, 0.28)',
    },
    violet_dusk: {
      washTop: 'rgba(84, 52, 118, 0.52)',
      washBot: 'rgba(34, 18, 56, 0.42)',
      tintMode: 'color',
      tintColor: '#7A54A8',
      tintAlpha: 0.54,
      skyReadability: 'rgba(220, 204, 242, 0.32)',
    },
    amber_dunes: {
      washTop: 'rgba(245, 206, 134, 0.20)',
      washBot: 'rgba(104, 54, 14, 0.20)',
      tintMode: 'soft-light',
      tintColor: '#E8A84C',
      tintAlpha: 0.30,
      skyReadability: 'rgba(255, 242, 214, 0.30)',
    },
    emerald_oasis: {
      washTop: 'rgba(28, 92, 66, 0.50)',
      washBot: 'rgba(10, 44, 30, 0.40)',
      tintMode: 'color',
      tintColor: '#2D805B',
      tintAlpha: 0.54,
      skyReadability: 'rgba(196, 234, 212, 0.30)',
    },
    copper_sunset: {
      washTop: 'rgba(148, 54, 28, 0.44)',
      washBot: 'rgba(54, 18, 10, 0.36)',
      tintMode: 'color',
      tintColor: '#BA5630',
      tintAlpha: 0.48,
      skyReadability: 'rgba(245, 212, 188, 0.28)',
    },
    olive_horizon: {
      washTop: 'rgba(92, 104, 58, 0.42)',
      washBot: 'rgba(38, 44, 20, 0.34)',
      tintMode: 'color',
      tintColor: '#7C8C52',
      tintAlpha: 0.48,
      skyReadability: 'rgba(234, 232, 206, 0.32)',
    },
    seerah_desert: {
      washTop: 'rgba(244, 224, 178, 0.34)',
      washBot: 'rgba(96, 54, 18, 0.24)',
      tintMode: 'soft-light',
      tintColor: '#E5B968',
      tintAlpha: 0.28,
      skyReadability: 'rgba(252, 240, 212, 0.38)',
    },
  };

  const g = gradeMap[variant];
  ctx.globalCompositeOperation = g.tintMode;
  ctx.globalAlpha = g.tintAlpha;
  ctx.fillStyle = g.tintColor;
  ctx.fillRect(x, y, w, h);

  ctx.globalCompositeOperation = 'source-over';
  ctx.globalAlpha = 1;
  const washGrad = ctx.createLinearGradient(x, y, x, y + h);
  washGrad.addColorStop(0, g.washTop);
  washGrad.addColorStop(0.55, 'rgba(0, 0, 0, 0)');
  washGrad.addColorStop(1, g.washBot);
  ctx.fillStyle = washGrad;
  ctx.fillRect(x, y, w, h);

  // Soft luminous upper-sky veil so embossed serif book titles are effortlessly legible
  const skyVeil = ctx.createLinearGradient(x, y, x, y + h * 0.52);
  skyVeil.addColorStop(0, g.skyReadability);
  skyVeil.addColorStop(0.68, g.skyReadability);
  skyVeil.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = skyVeil;
  ctx.fillRect(x, y, w, h * 0.52);

  ctx.restore();
}

// =============================================================================
// CORE UE5 BOOK TILE RENDERER (SPINE + COVER + STRIATED PAGES + RM + HEIGHT)
// =============================================================================

function drawBookTile(
  ctx: CanvasRenderingContext2D,
  rmCtx: CanvasRenderingContext2D | null,
  heightCtx: CanvasRenderingContext2D | null,
  book: IslamicBookEntry,
  x0: number,
  y0: number,
  tileW: number,
  tileH: number
): boolean {
  const plates = getLoadedUe5BookPlates();
  let usedPhotoHeightPlate = false;
  const spineW = tileW * 0.224;
  const coverX = x0 + tileW * 0.236;
  const coverW = tileW * 0.708;
  const pagesX = x0 + tileW * 0.946;
  const pagesW = tileW * 0.054;

  const { isLeather, hasGildedPages, microSurface } = classifyBookSurface(book);

  // ---------------------------------------------------------------------------
  // 1. BASE FILLS (Spine + Cover + High-Definition Multi-Signature Page Block)
  // ---------------------------------------------------------------------------
  const bgGrad = ctx.createLinearGradient(coverX, y0, coverX + coverW, y0 + tileH);
  bgGrad.addColorStop(0, book.primaryColor);
  bgGrad.addColorStop(1, book.secondaryColor);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(x0, y0, tileW * 0.946, tileH);

  // Curved cylindrical spine studio shading + genuine photographic leather pores
  const spineGrad = ctx.createLinearGradient(x0, y0, x0 + spineW, y0);
  spineGrad.addColorStop(0, book.secondaryColor);
  spineGrad.addColorStop(0.35, book.primaryColor);
  spineGrad.addColorStop(0.65, book.primaryColor);
  spineGrad.addColorStop(1, book.secondaryColor);
  ctx.fillStyle = spineGrad;
  ctx.fillRect(x0, y0, spineW, tileH);
  if (plates && isLeather) {
    overlayPhotographicLeatherMicro(ctx, plates, x0, y0, spineW, tileH, 0.42);
  }

  // High-definition striated paper leaf block (crisp pearl-ivory bulk pages on the Mushaf & editorial editions, champagne-gilded on classic Tafsirs)
  const pageGrad = ctx.createLinearGradient(pagesX, y0, pagesX + pagesW, y0);
  if (book.coverStyle === 'quran_mushaf') {
    pageGrad.addColorStop(0, '#DCD8CE');
    pageGrad.addColorStop(0.14, '#FFFFFF');
    pageGrad.addColorStop(0.5, '#F5F3EC');
    pageGrad.addColorStop(0.86, '#FFFFFF');
    pageGrad.addColorStop(1, '#D6D1C6');
  } else if (hasGildedPages) {
    pageGrad.addColorStop(0, '#B59B64');
    pageGrad.addColorStop(0.14, '#EFE2BA');
    pageGrad.addColorStop(0.5, '#E4D098');
    pageGrad.addColorStop(0.86, '#F2E5C0');
    pageGrad.addColorStop(1, '#AE925A');
  } else {
    pageGrad.addColorStop(0, '#CFC6B4');
    pageGrad.addColorStop(0.14, '#FAF7F0');
    pageGrad.addColorStop(0.5, '#F2EDE2');
    pageGrad.addColorStop(0.86, '#FAF7F0');
    pageGrad.addColorStop(1, '#C7BDA9');
  }
  ctx.fillStyle = pageGrad;
  ctx.fillRect(pagesX, y0, pagesW, tileH);

  if (rmCtx) {
    rmCtx.fillStyle =
      microSurface === 'leather'
        ? RM_LEATHER
        : microSurface === 'linen'
        ? RM_LINEN
        : RM_MATTE_PAPER;
    rmCtx.fillRect(x0, y0, tileW * 0.946, tileH);
    rmCtx.fillStyle = hasGildedPages ? RM_PAGES_GILDED : RM_PAGES_IVORY;
    rmCtx.fillRect(pagesX, y0, pagesW, tileH);
  }
  if (heightCtx) {
    heightCtx.fillStyle = HEIGHT_BASE;
    heightCtx.fillRect(x0, y0, tileW, tileH);
  }

  // Crisp stacked paper-signature striations painted into BOTH Albedo & Sobel Heightfield!
  const sheetCount = Math.max(22, Math.min(48, Math.round(pagesW * 0.92)));
  const sheetStep = pagesW / sheetCount;
  for (let s = 1; s < sheetCount; s++) {
    const sx = pagesX + s * sheetStep;
    const isSignature = s % 5 === 0;
    ctx.fillStyle = isSignature ? 'rgba(54, 44, 30, 0.54)' : 'rgba(92, 80, 62, 0.28)';
    ctx.fillRect(sx, y0, Math.max(0.85, sheetStep * 0.42), tileH);
    if (heightCtx) {
      heightCtx.fillStyle = isSignature ? HEIGHT_DEBOSS_DEEP : HEIGHT_DEBOSS_SOFT;
      heightCtx.fillRect(sx, y0, Math.max(0.85, sheetStep * 0.38), tileH);
    }
  }

  // ---------------------------------------------------------------------------
  // 2. SPINE DECORATION (5 Sculpted Raised Gold-Tooled Hubs + Editorial Spines)
  // ---------------------------------------------------------------------------
  const spineCx = x0 + spineW * 0.5;
  const spineGold = makeGoldLeafGradient(ctx, x0, y0, spineW, tileH);
  if (book.coverStyle === 'medina_blue_gold') {
    ctx.fillStyle = '#1B57A0';
    ctx.fillRect(x0, y0, spineW, tileH * 0.6);
    ctx.fillStyle = '#ECC234';
    ctx.fillRect(x0, y0 + tileH * 0.6, spineW, tileH * 0.4);
  } else if (book.coverStyle === 'editorial_umrah' || book.coverStyle === 'editorial_hajj') {
    ctx.fillStyle = '#F5F6F8';
    ctx.fillRect(x0, y0, spineW, tileH);
    ctx.fillStyle = spineGold;
    ctx.fillRect(x0 + spineW * 0.12, y0 + tileH * 0.12, spineW * 0.76, Math.max(2.2, tileH * 0.008));
    ctx.fillRect(x0 + spineW * 0.12, y0 + tileH * 0.87, spineW * 0.76, Math.max(2.2, tileH * 0.008));
    if (rmCtx) {
      rmCtx.fillStyle = RM_GOLD_FOIL;
      rmCtx.fillRect(x0 + spineW * 0.12, y0 + tileH * 0.12, spineW * 0.76, Math.max(2.5, tileH * 0.009));
      rmCtx.fillRect(x0 + spineW * 0.12, y0 + tileH * 0.87, spineW * 0.76, Math.max(2.5, tileH * 0.009));
    }
  } else {
    const bandYs = [0.13, 0.31, 0.5, 0.69, 0.87];
    for (const frac of bandYs) {
      const by = y0 + tileH * frac;
      const bh = Math.max(2.6, tileH * 0.015);
      // Dark blind-tooling crease above & below each raised hub
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      ctx.fillRect(x0 + spineW * 0.06, by - bh * 0.9, spineW * 0.88, bh * 1.8);
      ctx.fillStyle = isLeather ? spineGold : book.accentColor;
      ctx.fillRect(x0 + spineW * 0.08, by - bh * 0.48, spineW * 0.84, bh * 0.96);
      if (rmCtx && isLeather) {
        rmCtx.fillStyle = RM_GOLD_FOIL;
        rmCtx.fillRect(x0 + spineW * 0.08, by - bh * 0.48, spineW * 0.84, bh * 0.96);
      }
      if (heightCtx) {
        heightCtx.fillStyle = HEIGHT_DEBOSS_DEEP;
        heightCtx.fillRect(x0 + spineW * 0.06, by - bh * 0.9, spineW * 0.88, bh * 1.8);
        heightCtx.fillStyle = HEIGHT_RAISED_FOIL;
        heightCtx.fillRect(x0 + spineW * 0.08, by - bh * 0.48, spineW * 0.84, bh * 0.96);
      }
    }
  }

  // Spine vertical title
  ctx.save();
  ctx.translate(spineCx, y0 + tileH * 0.5);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle =
    book.coverStyle === 'editorial_umrah' || book.coverStyle === 'editorial_hajj'
      ? '#9A782C'
      : book.textColor;
  ctx.font = `700 ${Math.max(8, Math.round(tileW * 0.044))}px Georgia, serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(book.shortTitle, 0, 0, tileH * 0.42);
  ctx.restore();

  // ---------------------------------------------------------------------------
  // 3. FRONT / BACK COVER ARTWORK FOR EACH OF THE 15 EXACT REFERENCE STYLES
  // ---------------------------------------------------------------------------
  const cx = coverX + coverW * 0.5;
  const cy = y0 + tileH * 0.5;
  const coverGold = makeGoldLeafGradient(ctx, coverX, y0, coverW, tileH);

  if (book.coverStyle === 'quran_mushaf') {
    // ROW 1 COL 1 — LE SAINT CORAN (Authentic Studio-Scanned Emerald Moroccan Leather & 24K Ottoman Shamsa)
    if (plates) {
      const img = plates.quranBinding;
      const sx = Math.round(img.naturalWidth * 0.044);
      const sy = Math.round(img.naturalHeight * 0.032);
      const sw = Math.max(1, img.naturalWidth - sx * 2);
      const sh = Math.max(1, img.naturalHeight - sy * 2);
      ctx.drawImage(img, sx, sy, sw, sh, coverX, y0, coverW, tileH);

      stampFoilMaskOntoRm(
        rmCtx,
        plates.quranGoldAndHeight.goldMaskCanvas,
        RM_GOLD_FOIL,
        coverX,
        y0,
        coverW,
        tileH
      );
      if (heightCtx) {
        heightCtx.drawImage(
          plates.quranGoldAndHeight.heightCanvas,
          coverX,
          y0,
          coverW,
          tileH
        );
        usedPhotoHeightPlate = true;
      }
    } else {
      const mushafGrad = ctx.createLinearGradient(coverX, y0, coverX + coverW, y0 + tileH);
      mushafGrad.addColorStop(0, '#0C3E25');
      mushafGrad.addColorStop(0.5, '#072A18');
      mushafGrad.addColorStop(1, '#03170D');
      ctx.fillStyle = mushafGrad;
      ctx.fillRect(coverX, y0, coverW, tileH);
      paintTactileSurfaceAlbedo(ctx, coverX, y0, coverW, tileH, 'leather');
      drawOrnateArabesqueBorder(ctx, rmCtx, heightCtx, coverX, y0, coverW, tileH, 'gold', '#E2BD57', 0.34, true);
      drawOttomanShamsaRosette(ctx, rmCtx, heightCtx, cx, cy, coverW, tileH);
    }
  } else if (book.coverStyle === 'editorial_bukhari') {
    // ROW 1 COL 2 — SAHIH AL-BOUKHARI (Museum Ivory Cotton-Linen + Photographic 24K Mihrab Arch & Filigree)
    if (plates) {
      const recolored = getRecoloredStudioPlate(
        plates,
        'arabesque_ivory',
        '#F7F2E6',
        '#EBE2CD',
        '#CE9F3D'
      );
      ctx.drawImage(recolored.albedoCanvas, coverX, y0, coverW, tileH);
      stampFoilMaskOntoRm(rmCtx, recolored.goldMaskCanvas, RM_GOLD_FOIL, coverX, y0, coverW, tileH);
      if (heightCtx) {
        heightCtx.drawImage(recolored.heightCanvas, coverX, y0, coverW, tileH);
        usedPhotoHeightPlate = true;
      }
    } else {
      const creamGrad = ctx.createLinearGradient(coverX, y0, coverX + coverW, y0 + tileH);
      creamGrad.addColorStop(0, '#FBF7EE');
      creamGrad.addColorStop(1, '#E5DAC2');
      ctx.fillStyle = creamGrad;
      ctx.fillRect(coverX, y0, coverW, tileH);
      drawOrnateArabesqueBorder(ctx, rmCtx, heightCtx, coverX, y0, coverW, tileH, 'gold', '#C8A24A', 0.28, true);
    }

    const paintBukhariTitle = (c: CanvasRenderingContext2D, fill: string | CanvasGradient, withShadow: boolean) => {
      c.save();
      if (withShadow) {
        c.shadowColor = 'rgba(72, 48, 12, 0.22)';
        c.shadowBlur = Math.max(1.5, coverW * 0.005);
        c.shadowOffsetY = Math.max(1, coverW * 0.003);
      }
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillStyle = fill;
      c.font = `700 ${Math.max(13, Math.round(coverW * 0.115))}px Georgia, "Times New Roman", serif`;
      c.fillText('SAHIH', cx, y0 + tileH * 0.515, coverW * 0.44);
      c.font = `700 ${Math.max(10, Math.round(coverW * 0.082))}px Georgia, "Times New Roman", serif`;
      c.fillText('AL-BOUKHARI', cx, y0 + tileH * 0.59, coverW * 0.46);
      c.restore();
    };
    paintBukhariTitle(ctx, '#6E4C14', true);
    if (rmCtx) paintBukhariTitle(rmCtx, RM_GOLD_FOIL, false);
    if (heightCtx) paintBukhariTitle(heightCtx, HEIGHT_RAISED_FOIL, false);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#4B3716';
    ctx.font = `500 ${Math.max(6.5, Math.round(coverW * 0.036))}px Georgia, serif`;
    ctx.fillText('Texte Français - Arabe', cx, y0 + tileH * 0.655, coverW * 0.44);
    ctx.fillStyle = '#8F6A23';
    ctx.font = `700 ${Math.max(8, Math.round(coverW * 0.052))}px serif`;
    ctx.fillText('صحيح البخاري', cx, y0 + tileH * 0.715, coverW * 0.42);
    ctx.fillStyle = '#75561E';
    ctx.font = `600 ${Math.max(6.5, Math.round(coverW * 0.034))}px Georgia, serif`;
    ctx.fillText('Volume I', cx, y0 + tileH * 0.775, coverW * 0.34);
  } else if (book.coverStyle === 'editorial_muslim') {
    // ROW 1 COL 3 — SAHIH MUSLIM (Deep Royal Emerald Binding + Delicate Champagne-Silver Mihrab Arch)
    const emGrad = ctx.createLinearGradient(coverX, y0, coverX + coverW, y0 + tileH);
    emGrad.addColorStop(0, '#145834');
    emGrad.addColorStop(0.5, '#0D4326');
    emGrad.addColorStop(1, '#072917');
    ctx.fillStyle = emGrad;
    ctx.fillRect(coverX, y0, coverW, tileH);
    paintTactileSurfaceAlbedo(ctx, coverX, y0, coverW, tileH, 'leather');
    if (plates) {
      overlayPhotographicLeatherMicro(ctx, plates, coverX, y0, coverW, tileH, 0.28);
    }
    drawOrnateArabesqueBorder(ctx, rmCtx, heightCtx, coverX, y0, coverW, tileH, 'silver', '#DCE8DC', 0.24, true);

    // Refined Islamic Mihrab pointed arch frame matching reference Sahih Muslim
    ctx.save();
    const archW = coverW * 0.62;
    const archX = cx - archW / 2;
    const archTop = y0 + tileH * 0.17;
    const archSpringY = y0 + tileH * 0.36;
    const archBot = y0 + tileH * 0.84;
    ctx.beginPath();
    ctx.moveTo(archX, archBot);
    ctx.lineTo(archX, archSpringY);
    ctx.quadraticCurveTo(archX, archTop + tileH * 0.04, cx, archTop);
    ctx.quadraticCurveTo(archX + archW, archTop + tileH * 0.04, archX + archW, archSpringY);
    ctx.lineTo(archX + archW, archBot);
    ctx.closePath();
    ctx.fillStyle = 'rgba(6, 36, 20, 0.56)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(226, 238, 224, 0.84)';
    ctx.lineWidth = Math.max(1.4, coverW * 0.006);
    ctx.stroke();

    // Inner double-line arch fillet
    ctx.beginPath();
    ctx.moveTo(archX + coverW * 0.025, archBot - tileH * 0.02);
    ctx.lineTo(archX + coverW * 0.025, archSpringY + tileH * 0.01);
    ctx.quadraticCurveTo(archX + coverW * 0.025, archTop + tileH * 0.06, cx, archTop + tileH * 0.024);
    ctx.quadraticCurveTo(archX + archW - coverW * 0.025, archTop + tileH * 0.06, archX + archW - coverW * 0.025, archSpringY + tileH * 0.01);
    ctx.lineTo(archX + archW - coverW * 0.025, archBot - tileH * 0.02);
    ctx.closePath();
    ctx.strokeStyle = 'rgba(226, 238, 224, 0.45)';
    ctx.lineWidth = Math.max(0.9, coverW * 0.003);
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.68)';
    ctx.shadowBlur = Math.max(2, coverW * 0.009);
    ctx.shadowOffsetY = Math.max(1.3, coverW * 0.004);
    ctx.fillStyle = '#F7FBF7';
    ctx.font = `700 ${Math.max(13, Math.round(coverW * 0.112))}px Georgia, serif`;
    ctx.fillText('SAHIH', cx, y0 + tileH * 0.495, coverW * 0.48);
    ctx.fillText('MUSLIM', cx, y0 + tileH * 0.58, coverW * 0.5);
    ctx.fillStyle = '#E8D59B';
    ctx.font = `700 ${Math.max(10, Math.round(coverW * 0.078))}px serif`;
    ctx.fillText('صحيح مُسلم', cx, y0 + tileH * 0.675, coverW * 0.46);
    ctx.fillStyle = '#CFE3D4';
    ctx.font = `500 ${Math.max(6.5, Math.round(coverW * 0.034))}px Georgia, serif`;
    ctx.fillText('Texte Français - Arabe', cx, y0 + tileH * 0.755, coverW * 0.46);
    ctx.restore();
    if (rmCtx) {
      rmCtx.textAlign = 'center';
      rmCtx.textBaseline = 'middle';
      rmCtx.fillStyle = RM_GOLD_FOIL;
      rmCtx.font = `700 ${Math.max(10, Math.round(coverW * 0.078))}px serif`;
      rmCtx.fillText('صحيح مُسلم', cx, y0 + tileH * 0.675, coverW * 0.46);
    }
    if (heightCtx) {
      heightCtx.textAlign = 'center';
      heightCtx.textBaseline = 'middle';
      heightCtx.fillStyle = HEIGHT_RAISED_FOIL;
      heightCtx.font = `700 ${Math.max(13, Math.round(coverW * 0.112))}px Georgia, serif`;
      heightCtx.fillText('SAHIH', cx, y0 + tileH * 0.495, coverW * 0.48);
      heightCtx.fillText('MUSLIM', cx, y0 + tileH * 0.58, coverW * 0.5);
    }
  } else if (book.coverStyle === 'editorial_nawawi') {
    // ROW 1 COL 4 — 40 HADITHS IMAM AL-NAWAWI (Deep Royal Sapphire Blue + Refined Silver-Platinum Filigree)
    const blueGrad = ctx.createLinearGradient(coverX, y0, coverX + coverW, y0 + tileH);
    blueGrad.addColorStop(0, '#204173');
    blueGrad.addColorStop(0.5, '#162F57');
    blueGrad.addColorStop(1, '#0C1D3A');
    ctx.fillStyle = blueGrad;
    ctx.fillRect(coverX, y0, coverW, tileH);
    paintTactileSurfaceAlbedo(ctx, coverX, y0, coverW, tileH, 'leather');
    if (plates) {
      overlayPhotographicLeatherMicro(ctx, plates, coverX, y0, coverW, tileH, 0.28);
    }
    drawOrnateArabesqueBorder(ctx, rmCtx, heightCtx, coverX, y0, coverW, tileH, 'silver', '#CBD8EC', 0.24, true);

    // Elegant royal sapphire scalloped central frame
    ctx.save();
    const nW = coverW * 0.62;
    const nX = cx - nW / 2;
    const nTop = y0 + tileH * 0.18;
    const nSpringY = y0 + tileH * 0.35;
    const nBot = y0 + tileH * 0.84;
    ctx.beginPath();
    ctx.moveTo(nX, nBot);
    ctx.lineTo(nX, nSpringY);
    ctx.quadraticCurveTo(nX, nTop + tileH * 0.04, cx, nTop);
    ctx.quadraticCurveTo(nX + nW, nTop + tileH * 0.04, nX + nW, nSpringY);
    ctx.lineTo(nX + nW, nBot);
    ctx.closePath();
    ctx.fillStyle = 'rgba(11, 26, 54, 0.58)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(206, 222, 245, 0.82)';
    ctx.lineWidth = Math.max(1.4, coverW * 0.006);
    ctx.stroke();
    ctx.restore();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.68)';
    ctx.shadowBlur = Math.max(2, coverW * 0.01);
    ctx.shadowOffsetY = Math.max(1.4, coverW * 0.0045);
    ctx.fillStyle = '#F7FAFF';
    ctx.font = `700 ${Math.max(20, Math.round(coverW * 0.22))}px Georgia, serif`;
    ctx.fillText('40', cx, y0 + tileH * 0.455, coverW * 0.44);
    ctx.font = `700 ${Math.max(9.5, Math.round(coverW * 0.088))}px Georgia, serif`;
    ctx.fillText('HADITHS', cx, y0 + tileH * 0.575, coverW * 0.48);
    ctx.fillStyle = '#D5E2F7';
    ctx.font = `600 ${Math.max(6.5, Math.round(coverW * 0.042))}px Georgia, serif`;
    ctx.fillText("D'AN-NAWAWI", cx, y0 + tileH * 0.655, coverW * 0.48);
    ctx.fillStyle = '#E5D19B';
    ctx.font = `700 ${Math.max(8, Math.round(coverW * 0.054))}px serif`;
    ctx.fillText('الأربعون النووية', cx, y0 + tileH * 0.74, coverW * 0.46);
    ctx.restore();
    if (heightCtx) {
      heightCtx.textAlign = 'center';
      heightCtx.textBaseline = 'middle';
      heightCtx.fillStyle = HEIGHT_RAISED_FOIL;
      heightCtx.font = `700 ${Math.max(20, Math.round(coverW * 0.22))}px Georgia, serif`;
      heightCtx.fillText('40', cx, y0 + tileH * 0.455, coverW * 0.44);
      heightCtx.font = `700 ${Math.max(9.5, Math.round(coverW * 0.088))}px Georgia, serif`;
      heightCtx.fillText('HADITHS', cx, y0 + tileH * 0.575, coverW * 0.48);
    }
  } else if (book.coverStyle === 'tafsir_burgundy' || book.coverStyle === 'tafsir_emerald') {
    // ROW 1 COLS 5-10 & ROW 2 COLS 1-4 — DEEP VELVETY MOROCCAN LEATHER TAFSIR + REFINED 24K GOLD FILIGREE
    const isEm = book.coverStyle === 'tafsir_emerald';
    const leatherGrad = ctx.createLinearGradient(coverX, y0, coverX + coverW, y0 + tileH);
    leatherGrad.addColorStop(0, isEm ? '#1A452C' : '#68191E');
    leatherGrad.addColorStop(0.5, isEm ? '#11301E' : '#4E1014');
    leatherGrad.addColorStop(1, isEm ? '#081B10' : '#31080B');
    ctx.fillStyle = leatherGrad;
    ctx.fillRect(coverX, y0, coverW, tileH);
    paintTactileSurfaceAlbedo(ctx, coverX, y0, coverW, tileH, 'leather');
    if (plates) {
      overlayPhotographicLeatherMicro(ctx, plates, coverX, y0, coverW, tileH, 0.34);
    }
    drawOrnateArabesqueBorder(ctx, rmCtx, heightCtx, coverX, y0, coverW, tileH, 'gold', '#D8B154', 0.3, true);

    // Refined inner rectangular gold filigree framing
    ctx.save();
    const innerPadX = coverW * 0.145;
    const innerPadY = tileH * 0.135;
    ctx.strokeStyle = 'rgba(220, 180, 88, 0.72)';
    ctx.lineWidth = Math.max(1.2, coverW * 0.005);
    ctx.strokeRect(coverX + innerPadX, y0 + innerPadY, coverW - innerPadX * 2, tileH - innerPadY * 2);
    ctx.restore();

    // Subtle recessed leather inner medallion plaque so gold typography pops cleanly over the Ottoman Shamsa
    const plaqueRx = coverW * 0.205;
    const plaqueRy = tileH * 0.132;
    const plaqueCy = cy + tileH * 0.015;
    ctx.save();
    const plaqueGrad = ctx.createRadialGradient(
      cx,
      plaqueCy - plaqueRy * 0.25,
      plaqueRx * 0.1,
      cx,
      plaqueCy,
      plaqueRy
    );
    plaqueGrad.addColorStop(0, book.coverStyle === 'tafsir_emerald' ? '#173C26' : book.primaryColor);
    plaqueGrad.addColorStop(1, book.coverStyle === 'tafsir_emerald' ? '#091E12' : book.secondaryColor);
    ctx.beginPath();
    ctx.ellipse(cx, plaqueCy, plaqueRx, plaqueRy, 0, 0, Math.PI * 2);
    ctx.fillStyle = plaqueGrad;
    ctx.fill();
    ctx.strokeStyle = coverGold;
    ctx.lineWidth = Math.max(1.5, coverW * 0.006);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, plaqueCy, plaqueRx * 0.91, plaqueRy * 0.91, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(246, 214, 128, 0.52)';
    ctx.lineWidth = Math.max(0.8, coverW * 0.0028);
    ctx.stroke();
    ctx.restore();
    if (rmCtx) {
      rmCtx.save();
      rmCtx.beginPath();
      rmCtx.ellipse(cx, plaqueCy, plaqueRx, plaqueRy, 0, 0, Math.PI * 2);
      rmCtx.fillStyle = RM_LEATHER;
      rmCtx.fill();
      rmCtx.strokeStyle = RM_GOLD_FOIL;
      rmCtx.lineWidth = Math.max(1.8, coverW * 0.007);
      rmCtx.stroke();
      rmCtx.restore();
    }
    if (heightCtx) {
      heightCtx.save();
      heightCtx.beginPath();
      heightCtx.ellipse(cx, plaqueCy, plaqueRx, plaqueRy, 0, 0, Math.PI * 2);
      heightCtx.fillStyle = HEIGHT_BASE;
      heightCtx.fill();
      heightCtx.strokeStyle = HEIGHT_RAISED_FOIL;
      heightCtx.lineWidth = Math.max(1.8, coverW * 0.007);
      heightCtx.stroke();
      heightCtx.restore();
    }

    const paintTafsirTitle = (
      c: CanvasRenderingContext2D,
      fill: string | CanvasGradient,
      withShadow: boolean
    ) => {
      c.save();
      if (withShadow) {
        c.shadowColor = 'rgba(0, 0, 0, 0.78)';
        c.shadowBlur = Math.max(2.2, coverW * 0.01);
        c.shadowOffsetY = Math.max(1.4, coverW * 0.0045);
      }
      c.fillStyle = fill;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `700 ${Math.max(11.5, Math.round(coverW * 0.104))}px Georgia, serif`;
      c.fillText('TAFSIR', cx, plaqueCy - plaqueRy * 0.34, plaqueRx * 1.66);
      c.restore();
    };
    paintTafsirTitle(ctx, coverGold, true);
    if (rmCtx) paintTafsirTitle(rmCtx, RM_GOLD_FOIL, false);
    if (heightCtx) paintTafsirTitle(heightCtx, HEIGHT_RAISED_FOIL, false);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#F7DC8E';
    ctx.font = `700 ${Math.max(7.2, Math.round(coverW * 0.044))}px serif`;
    ctx.fillText(book.arabicTitle, cx, plaqueCy + plaqueRy * 0.12, plaqueRx * 1.62);
    ctx.fillStyle = '#E6C674';
    ctx.font = `600 ${Math.max(6.2, Math.round(coverW * 0.036))}px Georgia, serif`;
    ctx.fillText(book.volumeLabel, cx, plaqueCy + plaqueRy * 0.54, plaqueRx * 1.45);
  } else if (book.coverStyle === 'editorial_umrah' || book.coverStyle === 'editorial_hajj') {
    // ROW 2 COLS 5-10 — MUSEUM COTTON WHITE UMRAH & HAJJ GUIDES + 24K FOIL + UE5 PHOTOREALISTIC KAABA
    const whiteGrad = ctx.createLinearGradient(coverX, y0, coverX + coverW, y0 + tileH);
    whiteGrad.addColorStop(0, '#F8F6F0');
    whiteGrad.addColorStop(0.55, '#F6F4EC');
    whiteGrad.addColorStop(1, '#EFECE1');
    ctx.fillStyle = whiteGrad;
    ctx.fillRect(coverX, y0, coverW, tileH);

    if (plates) {
      overlayPhotographicLeatherMicro(ctx, plates, coverX, y0, coverW, tileH, 0.12);
    } else {
      paintTactileSurfaceAlbedo(ctx, coverX, y0, coverW, tileH, 'matte_paper');
    }

    // Refined double blind-debossed 24K gold hairline perimeter frame
    const m = coverW * 0.056;
    ctx.strokeStyle = 'rgba(197, 159, 71, 0.48)';
    ctx.lineWidth = Math.max(1.2, coverW * 0.0048);
    ctx.strokeRect(coverX + m, y0 + m, coverW - m * 2, tileH - m * 2);
    const m2 = coverW * 0.072;
    ctx.strokeStyle = 'rgba(197, 159, 71, 0.24)';
    ctx.lineWidth = Math.max(0.8, coverW * 0.0028);
    ctx.strokeRect(coverX + m2, y0 + m2, coverW - m2 * 2, tileH - m2 * 2);
    if (heightCtx) {
      heightCtx.strokeStyle = HEIGHT_DEBOSS_SOFT;
      heightCtx.lineWidth = Math.max(1.8, coverW * 0.0065);
      heightCtx.strokeRect(coverX + m, y0 + m, coverW - m * 2, tileH - m * 2);
    }

    const headline = book.coverStyle === 'editorial_umrah' ? 'UMRAH' : 'HAJJ';

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#7A6E59';
    ctx.font = `600 ${Math.max(6.5, Math.round(coverW * 0.036))}px sans-serif`;
    ctx.fillText('GUIDE DU PÈLERIN', cx, y0 + tileH * 0.145, coverW * 0.64);

    const paintHeadline = (
      c: CanvasRenderingContext2D,
      fill: string | CanvasGradient,
      withShadow: boolean
    ) => {
      c.save();
      if (withShadow) {
        c.shadowColor = 'rgba(92, 62, 12, 0.26)';
        c.shadowBlur = Math.max(1.5, coverW * 0.006);
        c.shadowOffsetY = Math.max(1.2, coverW * 0.0035);
      }
      c.fillStyle = fill;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `700 ${Math.max(16, Math.round(coverW * 0.175))}px Georgia, "Times New Roman", serif`;
      c.fillText(headline, cx, y0 + tileH * 0.248, coverW * 0.74);
      c.restore();
    };
    paintHeadline(ctx, coverGold, true);
    if (rmCtx) paintHeadline(rmCtx, RM_GOLD_FOIL, false);
    if (heightCtx) paintHeadline(heightCtx, HEIGHT_RAISED_FOIL, false);

    ctx.fillStyle = coverGold;
    ctx.fillRect(cx - coverW * 0.16, y0 + tileH * 0.315, coverW * 0.32, Math.max(1.4, tileH * 0.0035));

    // HYPER-REALISTIC UE5 ARCHITECTURAL STUDIO KAABA PHOTOGRAPH (blended seamlessly with feathered edges!)
    if (plates) {
      const kSize = coverW * 0.68;
      const kx = cx - kSize * 0.5;
      const ky = y0 + tileH * 0.545 - kSize * 0.5;
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.drawImage(plates.kaabaStudio, kx, ky, kSize, kSize);
      ctx.restore();

      // Soft radial ivory feathering erases any faint rectangular studio backdrop edge
      ctx.save();
      const feather = ctx.createRadialGradient(
        cx,
        ky + kSize * 0.5,
        kSize * 0.34,
        cx,
        ky + kSize * 0.5,
        kSize * 0.54
      );
      feather.addColorStop(0, 'rgba(246, 244, 236, 0)');
      feather.addColorStop(0.72, 'rgba(246, 244, 236, 0)');
      feather.addColorStop(1, 'rgba(246, 244, 236, 0.96)');
      ctx.fillStyle = feather;
      ctx.fillRect(kx - 2, ky - 2, kSize + 4, kSize + 4);
      ctx.restore();
    } else {
      drawPhotorealisticKaaba(ctx, rmCtx, heightCtx, cx, y0 + tileH * 0.558, coverW * 0.36);
    }

    ctx.fillStyle = '#241F18';
    ctx.font = `700 ${Math.max(8, Math.round(coverW * 0.056))}px serif`;
    ctx.fillText(book.arabicTitle, cx, y0 + tileH * 0.838, coverW * 0.72);
    ctx.fillStyle = '#8F753D';
    ctx.font = `600 ${Math.max(6.5, Math.round(coverW * 0.042))}px Georgia, serif`;
    ctx.fillText(book.volumeLabel, cx, y0 + tileH * 0.896, coverW * 0.6);
  } else if (book.coverStyle === 'medina_blue' || book.coverStyle === 'medina_blue_gold') {
    // ROW 3 COLS 1-10 — MEDINA ARABIC (Photographic Tactile Woven Cloth + Debossed Islamic Arch Watermark)
    const isSplit = book.coverStyle === 'medina_blue_gold';
    const splitY = y0 + tileH * 0.6;

    const blueGrad = ctx.createLinearGradient(coverX, y0, coverX + coverW, y0 + tileH);
    blueGrad.addColorStop(0, '#2063B2');
    blueGrad.addColorStop(0.55, '#164B8E');
    blueGrad.addColorStop(1, '#0C2F61');
    ctx.fillStyle = blueGrad;
    ctx.fillRect(coverX, y0, coverW, isSplit ? splitY - y0 : tileH);

    if (isSplit) {
      const goldGrad = ctx.createLinearGradient(coverX, splitY, coverX, y0 + tileH);
      goldGrad.addColorStop(0, '#F1CA3D');
      goldGrad.addColorStop(1, '#D3A31C');
      ctx.fillStyle = goldGrad;
      ctx.fillRect(coverX, splitY, coverW, y0 + tileH - splitY);
    }

    if (plates) {
      overlayPhotographicLeatherMicro(ctx, plates, coverX, y0, coverW, tileH, 0.36);
      // Subtle architectural Islamic Mihrab lace watermark in the royal blue field
      ctx.save();
      ctx.beginPath();
      ctx.rect(coverX, y0, coverW, isSplit ? splitY - y0 : tileH);
      ctx.clip();
      ctx.globalCompositeOperation = 'screen';
      ctx.globalAlpha = 0.14;
      ctx.drawImage(plates.arabesqueIvory, coverX, y0, coverW, tileH);
      ctx.restore();
    } else {
      paintTactileSurfaceAlbedo(ctx, coverX, y0, coverW, tileH, 'linen');
    }

    const m = coverW * 0.056;
    ctx.strokeStyle = isSplit ? 'rgba(255, 255, 255, 0.34)' : 'rgba(232, 197, 71, 0.44)';
    ctx.lineWidth = Math.max(1.4, coverW * 0.0058);
    ctx.strokeRect(coverX + m, y0 + m, coverW - m * 2, tileH - m * 2);
    if (heightCtx) {
      heightCtx.strokeStyle = HEIGHT_DEBOSS_DEEP;
      heightCtx.lineWidth = Math.max(2.2, coverW * 0.0085);
      heightCtx.strokeRect(coverX + m, y0 + m, coverW - m * 2, tileH - m * 2);
    }

    const badgeW = coverW * 0.145;
    const badgeH = tileH * 0.1;
    const bx = coverX + coverW - m - badgeW - coverW * 0.025;
    const by = y0 + m + tileH * 0.018;
    ctx.fillStyle = coverGold;
    ctx.fillRect(bx, by, badgeW, badgeH);
    if (rmCtx) {
      rmCtx.fillStyle = RM_GOLD_FOIL;
      rmCtx.fillRect(bx, by, badgeW, badgeH);
    }
    ctx.fillStyle = '#143866';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.max(6, Math.round(coverW * 0.042))}px serif`;
    ctx.fillText('المدينة', bx + badgeW * 0.5, by + badgeH * 0.52, badgeW * 0.9);

    ctx.save();
    ctx.shadowColor = 'rgba(0, 12, 32, 0.52)';
    ctx.shadowBlur = Math.max(2.2, coverW * 0.009);
    ctx.shadowOffsetY = Math.max(1.4, coverW * 0.0045);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.max(15, Math.round(coverW * 0.165))}px Georgia, serif`;
    ctx.fillText('Medina', cx, y0 + tileH * 0.32, coverW * 0.74);
    ctx.font = `600 ${Math.max(14, Math.round(coverW * 0.155))}px Georgia, serif`;
    ctx.fillText('Arabic', cx, y0 + tileH * 0.44, coverW * 0.74);
    ctx.restore();
    if (heightCtx) {
      heightCtx.textAlign = 'center';
      heightCtx.textBaseline = 'middle';
      heightCtx.fillStyle = HEIGHT_RAISED_FOIL;
      heightCtx.font = `700 ${Math.max(15, Math.round(coverW * 0.165))}px Georgia, serif`;
      heightCtx.fillText('Medina', cx, y0 + tileH * 0.32, coverW * 0.74);
      heightCtx.font = `600 ${Math.max(14, Math.round(coverW * 0.155))}px Georgia, serif`;
      heightCtx.fillText('Arabic', cx, y0 + tileH * 0.44, coverW * 0.74);
    }

    const emblemY = isSplit ? splitY : y0 + tileH * 0.62;
    ctx.beginPath();
    ctx.arc(cx, emblemY, coverW * 0.078, 0, Math.PI * 2);
    ctx.fillStyle = isSplit ? '#174B8C' : '#ECC336';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.5, coverW * 0.0068);
    ctx.stroke();

    const tomeNum = book.volumeLabel.replace(/\D+/g, '') || '1';
    ctx.fillStyle = isSplit ? '#FFFFFF' : '#123B6E';
    ctx.font = `700 ${Math.max(9, Math.round(coverW * 0.068))}px sans-serif`;
    ctx.fillText(tomeNum, cx, emblemY + 1);

    ctx.fillStyle = isSplit ? '#133158' : '#E7EEF8';
    ctx.font = `700 ${Math.max(8, Math.round(coverW * 0.056))}px sans-serif`;
    ctx.fillText('Apprentissage Arabe', cx, y0 + tileH * 0.74, coverW * 0.72);
    ctx.fillStyle = isSplit ? '#25436B' : '#BBD2F0';
    ctx.font = `600 ${Math.max(7.5, Math.round(coverW * 0.052))}px serif`;
    ctx.fillText(book.arabicTitle, cx, y0 + tileH * 0.835, coverW * 0.72);
  } else if (book.coverStyle === 'hisn_filigree') {
    // ROW 4 COLS 1-6 — HISN AL-MUSLIM (6 Authentic Re-Dyed Photographic Leather & Ottoman Filigree Bindings)
    const isLightStock =
      book.primaryColor === '#97CDBB' ||
      book.primaryColor === '#DFCEAE' ||
      book.primaryColor === '#F3ECD8';
    if (plates) {
      const plateSource = isLightStock ? 'arabesque_ivory' : 'tafsir_leather';
      const recolored = getRecoloredStudioPlate(
        plates,
        plateSource,
        book.primaryColor,
        book.secondaryColor,
        book.accentColor
      );
      ctx.drawImage(recolored.albedoCanvas, coverX, y0, coverW, tileH);
      if (!isLightStock) {
        stampFoilMaskOntoRm(rmCtx, recolored.goldMaskCanvas, RM_GOLD_FOIL, coverX, y0, coverW, tileH);
      }
      if (heightCtx) {
        heightCtx.drawImage(recolored.heightCanvas, coverX, y0, coverW, tileH);
        usedPhotoHeightPlate = true;
      }
    } else {
      paintTactileSurfaceAlbedo(ctx, coverX, y0, coverW, tileH, 'leather');
      drawOrnateArabesqueBorder(ctx, rmCtx, heightCtx, coverX, y0, coverW, tileH, isLightStock ? 'custom' : 'gold', book.accentColor, 0.24, !isLightStock);
    }

    const ty = isLightStock ? y0 + tileH * 0.56 : cy;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.save();
    if (!isLightStock) {
      ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
      ctx.shadowBlur = Math.max(2, coverW * 0.009);
      ctx.shadowOffsetY = Math.max(1.3, coverW * 0.004);
    }
    ctx.fillStyle = book.textColor;
    ctx.font = `700 ${Math.max(12, Math.round(coverW * 0.118))}px Georgia, "Times New Roman", serif`;
    ctx.fillText('HISN', cx, ty - tileH * 0.068, coverW * 0.38);
    ctx.font = `700 ${Math.max(9.5, Math.round(coverW * 0.082))}px Georgia, "Times New Roman", serif`;
    ctx.fillText('AL-MUSLIM', cx, ty + tileH * 0.004, coverW * 0.42);
    ctx.restore();

    if (heightCtx) {
      heightCtx.textAlign = 'center';
      heightCtx.textBaseline = 'middle';
      heightCtx.fillStyle = HEIGHT_RAISED_FOIL;
      heightCtx.font = `700 ${Math.max(12, Math.round(coverW * 0.118))}px Georgia, "Times New Roman", serif`;
      heightCtx.fillText('HISN', cx, ty - tileH * 0.068, coverW * 0.38);
      heightCtx.font = `700 ${Math.max(9.5, Math.round(coverW * 0.082))}px Georgia, "Times New Roman", serif`;
      heightCtx.fillText('AL-MUSLIM', cx, ty + tileH * 0.004, coverW * 0.42);
    }

    ctx.fillStyle = book.textColor;
    ctx.globalAlpha = 0.92;
    ctx.font = `700 ${Math.max(7.5, Math.round(coverW * 0.048))}px serif`;
    ctx.fillText('حصن المسلم', cx, ty + tileH * 0.072, coverW * 0.38);
    ctx.font = `500 ${Math.max(6, Math.round(coverW * 0.036))}px Georgia, serif`;
    ctx.fillText(book.volumeLabel, cx, ty + tileH * 0.125, coverW * 0.4);
    ctx.globalAlpha = 1;
  } else if (book.coverStyle === 'spirituality_editorial') {
    // ROW 4 COLS 7-10 — ISLAMIC SPIRITUALITY (Photographic Grain Leather & Ornate Gilded Luxury Bindings)
    const isOrnate = book.id === 38 || book.id === 39;
    if (plates && isOrnate) {
      const recolored = getRecoloredStudioPlate(
        plates,
        'tafsir_leather',
        book.primaryColor,
        book.secondaryColor,
        book.accentColor
      );
      ctx.drawImage(recolored.albedoCanvas, coverX, y0, coverW, tileH);
      stampFoilMaskOntoRm(rmCtx, recolored.goldMaskCanvas, RM_GOLD_FOIL, coverX, y0, coverW, tileH);
      if (heightCtx) {
        heightCtx.drawImage(recolored.heightCanvas, coverX, y0, coverW, tileH);
        usedPhotoHeightPlate = true;
      }
    } else {
      if (plates) {
        overlayPhotographicLeatherMicro(ctx, plates, coverX, y0, coverW, tileH, 0.58);
      } else {
        paintTactileSurfaceAlbedo(ctx, coverX, y0, coverW, tileH, 'linen');
      }
      const m = coverW * 0.068;
      ctx.strokeStyle = `${book.accentColor}99`;
      ctx.lineWidth = Math.max(1.5, coverW * 0.0068);
      ctx.strokeRect(coverX + m, y0 + m, coverW - m * 2, tileH - m * 2);
      const m2 = coverW * 0.092;
      ctx.strokeStyle = `${book.accentColor}44`;
      ctx.lineWidth = Math.max(0.9, coverW * 0.0032);
      ctx.strokeRect(coverX + m2, y0 + m2, coverW - m2 * 2, tileH - m2 * 2);
      if (heightCtx) {
        heightCtx.strokeStyle = HEIGHT_DEBOSS_DEEP;
        heightCtx.lineWidth = Math.max(2.6, coverW * 0.011);
        heightCtx.strokeRect(coverX + m, y0 + m, coverW - m * 2, tileH - m * 2);
      }
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = Math.max(2, coverW * 0.008);
    ctx.shadowOffsetY = Math.max(1.3, coverW * 0.004);
    ctx.fillStyle = book.textColor;
    const titleScale = isOrnate ? 0.095 : 0.114;
    ctx.font = `700 ${Math.max(11, Math.round(coverW * titleScale))}px Georgia, serif`;
    ctx.fillText('ISLAMIC', cx, cy - tileH * 0.055, isOrnate ? coverW * 0.36 : coverW * 0.68);
    ctx.font = `600 ${Math.max(9, Math.round(coverW * (titleScale * 0.78)))}px Georgia, serif`;
    ctx.fillText('SPIRITUALITY', cx, cy + tileH * 0.012, isOrnate ? coverW * 0.38 : coverW * 0.72);
    ctx.restore();
    if (heightCtx) {
      heightCtx.textAlign = 'center';
      heightCtx.textBaseline = 'middle';
      heightCtx.fillStyle = HEIGHT_RAISED_FOIL;
      heightCtx.font = `700 ${Math.max(11, Math.round(coverW * titleScale))}px Georgia, serif`;
      heightCtx.fillText('ISLAMIC', cx, cy - tileH * 0.055, isOrnate ? coverW * 0.36 : coverW * 0.68);
      heightCtx.font = `600 ${Math.max(9, Math.round(coverW * (titleScale * 0.78)))}px Georgia, serif`;
      heightCtx.fillText('SPIRITUALITY', cx, cy + tileH * 0.012, isOrnate ? coverW * 0.38 : coverW * 0.72);
    }

    ctx.fillStyle = book.textColor;
    ctx.globalAlpha = 0.88;
    ctx.font = `500 ${Math.max(6.5, Math.round(coverW * 0.038))}px Georgia, serif`;
    ctx.fillText(book.volumeLabel, cx, cy + tileH * 0.082, isOrnate ? coverW * 0.36 : coverW * 0.64);
    ctx.font = `600 ${Math.max(7, Math.round(coverW * 0.044))}px serif`;
    ctx.fillText(book.arabicTitle, cx, cy + tileH * 0.138, isOrnate ? coverW * 0.36 : coverW * 0.64);
    ctx.globalAlpha = 1;
  } else if (book.coverStyle === 'seerah_emerald') {
    // ROW 5 COLS 1 & 3 — SEERAH AR-RAHEEQ AL-MAKHTUM (Photographic Royal Emerald Morocco Leather + 24K Ottoman Filigree)
    if (plates) {
      const recolored = getRecoloredStudioPlate(
        plates,
        'tafsir_leather',
        '#0E4427',
        '#061F11',
        '#ECCB6A'
      );
      ctx.drawImage(recolored.albedoCanvas, coverX, y0, coverW, tileH);
      stampFoilMaskOntoRm(rmCtx, recolored.goldMaskCanvas, RM_GOLD_FOIL, coverX, y0, coverW, tileH);
      if (heightCtx) {
        heightCtx.drawImage(recolored.heightCanvas, coverX, y0, coverW, tileH);
        usedPhotoHeightPlate = true;
      }
    } else {
      ctx.fillStyle = '#09301B';
      ctx.fillRect(coverX, y0, coverW, tileH);
      drawOrnateArabesqueBorder(ctx, rmCtx, heightCtx, coverX, y0, coverW, tileH, 'gold', '#DDB857', 0.32, true);
    }

    const paintSeerahGold = (
      c: CanvasRenderingContext2D,
      fill: string | CanvasGradient,
      withShadow: boolean
    ) => {
      c.save();
      if (withShadow) {
        c.shadowColor = 'rgba(0, 0, 0, 0.75)';
        c.shadowBlur = Math.max(2.2, coverW * 0.01);
        c.shadowOffsetY = Math.max(1.4, coverW * 0.0045);
      }
      c.fillStyle = fill;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.font = `700 ${Math.max(11.5, Math.round(coverW * 0.105))}px Georgia, serif`;
      c.fillText('SEERAH', cx, cy - tileH * 0.056, coverW * 0.36);
      c.font = `600 ${Math.max(7.5, Math.round(coverW * 0.054))}px Georgia, serif`;
      c.fillText('AR-RAHEEQ', cx, cy + tileH * 0.005, coverW * 0.36);
      c.fillText('AL-MAKHTUM', cx, cy + tileH * 0.052, coverW * 0.36);
      c.restore();
    };
    paintSeerahGold(ctx, coverGold, true);
    if (rmCtx) paintSeerahGold(rmCtx, RM_GOLD_FOIL, false);
    if (heightCtx) paintSeerahGold(heightCtx, HEIGHT_RAISED_FOIL, false);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FCE8A6';
    ctx.font = `700 ${Math.max(7.5, Math.round(coverW * 0.052))}px serif`;
    ctx.fillText('الرحيق المختوم', cx, cy + tileH * 0.112, coverW * 0.34);
  } else if (book.coverStyle === 'seerah_desert') {
    // ROW 5 COL 2 — SEERAH AR-RAHEEQ AL-MAKHTUM (Cinematic UE5 Photorealistic Arabian Desert Caravan)
    if (plates) {
      drawGradedUe5DesertPlate(ctx, plates, 'seerah_desert', coverX, y0, coverW, tileH);
    } else {
      ctx.fillStyle = '#F2DFB4';
      ctx.fillRect(coverX, y0, coverW, tileH);
    }

    const m = coverW * 0.056;
    ctx.strokeStyle = coverGold;
    ctx.lineWidth = Math.max(1.4, coverW * 0.0058);
    ctx.strokeRect(coverX + m, y0 + m, coverW - m * 2, tileH - m * 2);

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.save();
    ctx.shadowColor = 'rgba(255, 248, 224, 0.55)';
    ctx.shadowBlur = Math.max(2, coverW * 0.008);
    ctx.fillStyle = '#4A280A';
    ctx.font = `700 ${Math.max(14, Math.round(coverW * 0.145))}px Georgia, serif`;
    ctx.fillText('SEERAH', cx, y0 + tileH * 0.21, coverW * 0.72);
    ctx.font = `700 ${Math.max(9.5, Math.round(coverW * 0.072))}px Georgia, serif`;
    ctx.fillText('AR-RAHEEQ', cx, y0 + tileH * 0.30, coverW * 0.72);
    ctx.fillText('AL-MAKHTUM', cx, y0 + tileH * 0.365, coverW * 0.72);
    ctx.fillStyle = '#754916';
    ctx.font = `700 ${Math.max(8, Math.round(coverW * 0.056))}px serif`;
    ctx.fillText('الرحيق المختوم', cx, y0 + tileH * 0.44, coverW * 0.62);
    ctx.restore();
    if (heightCtx) {
      heightCtx.textAlign = 'center';
      heightCtx.textBaseline = 'middle';
      heightCtx.fillStyle = HEIGHT_RAISED_FOIL;
      heightCtx.font = `700 ${Math.max(14, Math.round(coverW * 0.145))}px Georgia, serif`;
      heightCtx.fillText('SEERAH', cx, y0 + tileH * 0.21, coverW * 0.72);
    }
  } else {
    // ROW 5 COLS 4-10 — STORIES OF THE PROPHETS (7 Cinema-Graded Unreal Engine 5 Photorealistic Desert Plates!)
    const variant: ProphetsSceneVariant = book.sceneVariant ?? 'twilight_caravan';
    if (plates) {
      drawGradedUe5DesertPlate(ctx, plates, variant, coverX, y0, coverW, tileH);
    } else {
      drawProphetsScene(ctx, variant, coverX, y0, coverW, tileH);
    }

    const m = coverW * 0.052;
    ctx.strokeStyle = 'rgba(255, 240, 196, 0.42)';
    ctx.lineWidth = Math.max(1.2, coverW * 0.0048);
    ctx.strokeRect(coverX + m, y0 + m, coverW - m * 2, tileH - m * 2);

    const isDarkSky =
      variant === 'twilight_caravan' ||
      variant === 'violet_dusk' ||
      variant === 'emerald_oasis' ||
      variant === 'copper_sunset';
    const headlineColor = isDarkSky ? '#FFF8E8' : '#2C1B09';
    const shadowCol = isDarkSky ? 'rgba(0, 0, 0, 0.62)' : 'rgba(255, 248, 224, 0.55)';

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.save();
    ctx.shadowColor = shadowCol;
    ctx.shadowBlur = Math.max(2.4, coverW * 0.012);
    ctx.shadowOffsetY = Math.max(1.2, coverW * 0.004);
    ctx.fillStyle = headlineColor;
    ctx.font = `700 ${Math.max(13, Math.round(coverW * 0.132))}px Georgia, "Times New Roman", serif`;
    ctx.fillText('STORIES', cx, y0 + tileH * 0.195, coverW * 0.74);

    ctx.font = `italic 600 ${Math.max(8, Math.round(coverW * 0.058))}px Georgia, serif`;
    ctx.fillText('OF THE', cx, y0 + tileH * 0.265, coverW * 0.56);

    ctx.font = `700 ${Math.max(12, Math.round(coverW * 0.118))}px Georgia, "Times New Roman", serif`;
    ctx.fillText('PROPHETS', cx, y0 + tileH * 0.34, coverW * 0.76);

    ctx.globalAlpha = 0.9;
    ctx.font = `600 ${Math.max(7.5, Math.round(coverW * 0.046))}px Georgia, serif`;
    ctx.fillText(book.volumeLabel, cx, y0 + tileH * 0.415, coverW * 0.58);
    ctx.restore();

    if (rmCtx && isDarkSky) {
      rmCtx.textAlign = 'center';
      rmCtx.textBaseline = 'middle';
      rmCtx.fillStyle = RM_GOLD_FOIL;
      rmCtx.font = `700 ${Math.max(13, Math.round(coverW * 0.132))}px Georgia, "Times New Roman", serif`;
      rmCtx.fillText('STORIES', cx, y0 + tileH * 0.195, coverW * 0.74);
      rmCtx.font = `700 ${Math.max(12, Math.round(coverW * 0.118))}px Georgia, "Times New Roman", serif`;
      rmCtx.fillText('PROPHETS', cx, y0 + tileH * 0.34, coverW * 0.76);
    }
    if (heightCtx) {
      heightCtx.textAlign = 'center';
      heightCtx.textBaseline = 'middle';
      heightCtx.fillStyle = HEIGHT_RAISED_FOIL;
      heightCtx.font = `700 ${Math.max(13, Math.round(coverW * 0.132))}px Georgia, "Times New Roman", serif`;
      heightCtx.fillText('STORIES', cx, y0 + tileH * 0.195, coverW * 0.74);
      heightCtx.font = `700 ${Math.max(12, Math.round(coverW * 0.118))}px Georgia, "Times New Roman", serif`;
      heightCtx.fillText('PROPHETS', cx, y0 + tileH * 0.34, coverW * 0.76);
    }
  }

  // ---------------------------------------------------------------------------
  // 4. PHYSICAL FRENCH-JOINT HINGE GROOVE & BEVELED BOARD PERIMETER SHADING
  // ---------------------------------------------------------------------------
  const creaseW = coverW * 0.052;
  const creaseGrad = ctx.createLinearGradient(coverX, y0, coverX + creaseW, y0);
  creaseGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0.44)');
  creaseGrad.addColorStop(0.32, 'rgba(0, 0, 0, 0.22)');
  creaseGrad.addColorStop(0.56, 'rgba(255, 248, 224, 0.08)');
  creaseGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = creaseGrad;
  ctx.fillRect(coverX, y0, creaseW, tileH);

  if (heightCtx) {
    // Deep recessed hinge crease groove in Sobel heightfield
    heightCtx.fillStyle = HEIGHT_DEBOSS_DEEP;
    heightCtx.fillRect(coverX + coverW * 0.012, y0, Math.max(2, coverW * 0.014), tileH);
  }

  // Subtle top & right bevel catchlight sheen on the cover edge
  const topHighlight = ctx.createLinearGradient(coverX, y0, coverX, y0 + tileH * 0.025);
  topHighlight.addColorStop(0, 'rgba(255, 250, 232, 0.20)');
  topHighlight.addColorStop(1, 'rgba(255, 250, 232, 0)');
  ctx.fillStyle = topHighlight;
  ctx.fillRect(coverX, y0, coverW, tileH * 0.025);

  return usedPhotoHeightPlate;
}

// =============================================================================
// PUBLIC API: MASTER 50-BOOK ATLAS + UE5 HD HERO PBR QUADRUPLET
// =============================================================================

export function buildMasterBookAtlas(
  catalog: readonly IslamicBookEntry[],
  atlasSize: number = 2048,
  anisotropy: number = 4,
  includeRmMap: boolean = true
): MasterBookAtlas {
  const width = atlasSize;
  const height = Math.round((atlasSize * ATLAS_ROWS) / ATLAS_COLS);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = width;
  albedoCanvas.height = height;
  const ctx = albedoCanvas.getContext('2d');

  let rmCanvas: HTMLCanvasElement | null = null;
  let rmCtx: CanvasRenderingContext2D | null = null;
  if (includeRmMap) {
    rmCanvas = document.createElement('canvas');
    rmCanvas.width = width;
    rmCanvas.height = height;
    rmCtx = rmCanvas.getContext('2d');
  }

  const tileW = width / ATLAS_COLS;
  const tileH = height / ATLAS_ROWS;

  if (ctx) {
    ctx.fillStyle = '#06140E';
    ctx.fillRect(0, 0, width, height);
    if (rmCtx) {
      rmCtx.fillStyle = RM_MATTE_PAPER;
      rmCtx.fillRect(0, 0, width, height);
    }

    for (let i = 0; i < catalog.length; i++) {
      const book = catalog[i];
      const tileIdx = getMasterAtlasTileIndex(book);
      const col = tileIdx % ATLAS_COLS;
      const row = Math.floor(tileIdx / ATLAS_COLS);
      drawBookTile(
        ctx,
        rmCtx,
        null,
        book,
        col * tileW,
        row * tileH,
        tileW,
        tileH
      );
    }
  }

  const albedoTexture = new THREE.CanvasTexture(albedoCanvas);
  albedoTexture.colorSpace = THREE.SRGBColorSpace;
  albedoTexture.anisotropy = anisotropy;
  albedoTexture.generateMipmaps = true;
  albedoTexture.minFilter = THREE.LinearMipmapLinearFilter;
  albedoTexture.magFilter = THREE.LinearFilter;
  albedoTexture.needsUpdate = true;

  let rmTexture: THREE.CanvasTexture | null = null;
  if (rmCanvas) {
    rmTexture = new THREE.CanvasTexture(rmCanvas);
    rmTexture.colorSpace = THREE.NoColorSpace;
    rmTexture.anisotropy = anisotropy;
    rmTexture.generateMipmaps = true;
    rmTexture.minFilter = THREE.LinearMipmapLinearFilter;
    rmTexture.magFilter = THREE.LinearFilter;
    rmTexture.needsUpdate = true;
  }

  const perBookUvRects: BookAtlasUvRect[] = catalog.map((book) => {
    const tileIdx = getMasterAtlasTileIndex(book);
    const col = tileIdx % ATLAS_COLS;
    const row = Math.floor(tileIdx / ATLAS_COLS);
    const flippedRow = ATLAS_ROWS - 1 - row;
    return {
      uOffset: col / ATLAS_COLS,
      vOffset: flippedRow / ATLAS_ROWS,
      uScale: 1 / ATLAS_COLS,
      vScale: 1 / ATLAS_ROWS,
    };
  });

  return {
    albedoTexture,
    rmTexture,
    perBookUvRects,
    dispose: () => {
      albedoTexture.dispose();
      rmTexture?.dispose();
    },
  };
}

/**
 * Generates an Unreal Engine 5-grade HD PBR Texture Quadruplet for the Hero Book:
 *  1. `albedoTexture` (sRGB) — Photorealistic cover artwork with 24K gold leaf & micro-grain
 *  2. `rmTexture` (Linear) — Roughness (G) + 0.94 Metalness Hot-Stamped Gold Foil (B)
 *  3. `normalTexture` (Linear RGB Tangent-Space Normal Map) — Synthesized via 3x3 Sobel
 *     from the authored heightfield blended with cellular Moroccan leather pebble / woven linen relief!
 *  4. `bumpTexture` (Linear) — Heightfield backup
 */
export function createSingleBookHdTexture(
  book: IslamicBookEntry,
  resolution: number = 1024,
  anisotropy: number = 8,
  includeRmMap: boolean = true,
  includeNormalMap: boolean = true
): SingleBookHdTextureBundle {
  const { isLeather, microSurface } = classifyBookSurface(book);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = resolution;
  albedoCanvas.height = resolution;
  const ctx = albedoCanvas.getContext('2d');

  let rmCanvas: HTMLCanvasElement | null = null;
  let rmCtx: CanvasRenderingContext2D | null = null;
  if (includeRmMap) {
    rmCanvas = document.createElement('canvas');
    rmCanvas.width = resolution;
    rmCanvas.height = resolution;
    rmCtx = rmCanvas.getContext('2d');
  }

  let heightCanvas: HTMLCanvasElement | null = null;
  let heightCtx: CanvasRenderingContext2D | null = null;
  if (includeNormalMap) {
    heightCanvas = document.createElement('canvas');
    heightCanvas.width = resolution;
    heightCanvas.height = resolution;
    heightCtx = heightCanvas.getContext('2d');
  }

  let usedPhotoHeightPlate = false;
  if (ctx) {
    usedPhotoHeightPlate = drawBookTile(ctx, rmCtx, heightCtx, book, 0, 0, resolution, resolution);
  }

  const albedoTexture = new THREE.CanvasTexture(albedoCanvas);
  albedoTexture.colorSpace = THREE.SRGBColorSpace;
  albedoTexture.anisotropy = anisotropy;
  albedoTexture.generateMipmaps = true;
  albedoTexture.minFilter = THREE.LinearMipmapLinearFilter;
  albedoTexture.magFilter = THREE.LinearFilter;
  albedoTexture.needsUpdate = true;

  let rmTexture: THREE.CanvasTexture | null = null;
  if (rmCanvas) {
    rmTexture = new THREE.CanvasTexture(rmCanvas);
    rmTexture.colorSpace = THREE.NoColorSpace;
    rmTexture.anisotropy = anisotropy;
    rmTexture.generateMipmaps = true;
    rmTexture.minFilter = THREE.LinearMipmapLinearFilter;
    rmTexture.magFilter = THREE.LinearFilter;
    rmTexture.needsUpdate = true;
  }

  let normalTexture: THREE.DataTexture | null = null;
  if (heightCanvas && heightCtx) {
    const heightImg = heightCtx.getImageData(0, 0, resolution, resolution);
    const normalRgba = synthesizeTangentSpaceNormalMap(
      heightImg.data,
      resolution,
      resolution,
      {
        strength: usedPhotoHeightPlate
          ? isLeather
            ? 3.15
            : 2.35
          : isLeather
          ? 2.45
          : 1.75,
        microSurface,
        microAmplitude: usedPhotoHeightPlate
          ? isLeather
            ? 4.2
            : 1.8
          : microSurface === 'leather'
          ? 10.5
          : microSurface === 'linen'
          ? 6.5
          : 2.2,
        pagesStartX: Math.floor(resolution * 0.946),
      }
    );
    normalTexture = new THREE.DataTexture(
      normalRgba,
      resolution,
      resolution,
      THREE.RGBAFormat
    );
    // CRITICAL: Match CanvasTexture's top-left Y origin so normals align pixel-for-pixel!
    normalTexture.flipY = true;
    normalTexture.colorSpace = THREE.NoColorSpace;
    normalTexture.anisotropy = anisotropy;
    normalTexture.generateMipmaps = true;
    normalTexture.minFilter = THREE.LinearMipmapLinearFilter;
    normalTexture.magFilter = THREE.LinearFilter;
    normalTexture.needsUpdate = true;
  }

  return {
    albedoTexture,
    rmTexture,
    normalTexture,
    bumpTexture: null,
    isLeather,
    dispose: () => {
      albedoTexture.dispose();
      rmTexture?.dispose();
      normalTexture?.dispose();
    },
  };
}

/**
 * Generates a crisp data-URL cover preview thumbnail for the 16:9 Glassmorphism Reader header.
 */
export function renderBookCoverThumbnailDataUrl(
  book: IslamicBookEntry,
  size: number = 320
): string {
  if (typeof document === 'undefined') return '';
  const fullCanvas = document.createElement('canvas');
  fullCanvas.width = size;
  fullCanvas.height = size;
  const fullCtx = fullCanvas.getContext('2d');
  if (!fullCtx) return '';

  drawBookTile(fullCtx, null, null, book, 0, 0, size, size);

  const cropX = Math.round(size * 0.236);
  const cropW = Math.round(size * 0.708);
  const outCanvas = document.createElement('canvas');
  outCanvas.width = cropW;
  outCanvas.height = size;
  const outCtx = outCanvas.getContext('2d');
  if (!outCtx) return '';

  outCtx.drawImage(fullCanvas, cropX, 0, cropW, size, 0, 0, cropW, size);
  return outCanvas.toDataURL('image/png');
}

export function renderSingleBookCoverDataUrl(
  book: IslamicBookEntry,
  size: number = 320
): string {
  return renderBookCoverThumbnailDataUrl(book, size);
}
