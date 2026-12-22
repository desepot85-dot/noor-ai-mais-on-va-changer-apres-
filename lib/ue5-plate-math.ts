/**
 * Pure pixel-math utilities for extracting genuine metallic 24K gold-leaf masks
 * and re-dyeing studio-photographed Moroccan leather & archival linen book-cover
 * master plates while preserving authentic microscopic grain, pores, and relief.
 */

export type PlateExtractionMode = 'dark_leather' | 'light_linen';

export function parseHexRgb(hex: string): [number, number, number] {
  const cleaned = hex.replace('#', '').trim();
  const full =
    cleaned.length === 3
      ? cleaned
          .split('')
          .map((c) => c + c)
          .join('')
      : cleaned;
  const num = Number.parseInt(full, 16);
  if (!Number.isFinite(num)) return [14, 68, 44];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

/**
 * Classifies how strongly a pixel in a photographed studio book-cover plate
 * belongs to hot-stamped metallic 24K gold tooling (`0.0` = leather/linen,
 * `1.0` = pure burnished gold leaf).
 */
export function classifyGoldFoilStrength(
  r: number,
  g: number,
  b: number,
  mode: PlateExtractionMode
): number {
  const luma = 0.299 * r + 0.587 * g + 0.114 * b;

  if (mode === 'dark_leather') {
    // Deep emerald/burgundy leather sits around luma 22..72 with low green/red-yellow luminance;
    // hot-stamped 24K gold leaf jumps sharply above luma 92 with warm yellow dominance (r & g >> b).
    const warmGold = (r * 0.58 + g * 0.42) - b * 0.92;
    const lumaFactor = (luma - 76) / 68;
    const warmFactor = (warmGold - 26) / 56;
    const combined = Math.min(lumaFactor, warmFactor * 1.15);
    return combined <= 0 ? 0 : combined >= 1 ? 1 : combined;
  }

  // light_linen: archival ivory-cream cloth has high luma (218..248) and low chroma;
  // hot-stamped 24K gold Mihrab filigree is distinctly warmer & deeper (r > b + 20, luma 80..216).
  const chroma = Math.max(r, g, b) - Math.min(r, g, b);
  const warmth = r - b;
  const darkness = (228 - luma) / 72;
  const goldHue = (warmth - 16) / 42;
  const chromaScore = (chroma - 18) / 38;
  const combined = Math.min(darkness, goldHue, chromaScore);
  return combined <= 0 ? 0 : combined >= 1 ? 1 : combined;
}

export interface RecolorPlateOptions {
  mode: PlateExtractionMode;
  baseHex: string;
  darkHex: string;
  foilHex: string;
  /** Optional strength multiplier for preserving photographic leather pore contrast (default 1.0). */
  grainContrast?: number;
}

export interface RecoloredPlateResult {
  albedoRgba: Uint8ClampedArray;
  goldMask: Uint8Array;
  heightValues: Uint8Array;
}

/**
 * Re-dyes a photographed Moroccan leather or woven linen cover plate to any target
 * binding palette while preserving 100% of the photographic leather grain & lighting
 * AND outputting exact per-pixel gold-foil metallic masks + 3D relief height values.
 */
export function recolorPhotographicPlatePixels(
  srcRgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: RecolorPlateOptions
): RecoloredPlateResult {
  const pixelCount = width * height;
  const albedoRgba = new Uint8ClampedArray(pixelCount * 4);
  const goldMask = new Uint8Array(pixelCount);
  const heightValues = new Uint8Array(pixelCount);

  const [br, bg, bb] = parseHexRgb(options.baseHex);
  const [dr, dg, db] = parseHexRgb(options.darkHex);
  const [fr, fg, fb] = parseHexRgb(options.foilHex);
  const contrast = options.grainContrast ?? 1.08;

  // Reference baseline luminance of the source plate's leather/cloth field
  const refLuma = options.mode === 'dark_leather' ? 46 : 234;

  for (let i = 0; i < pixelCount; i++) {
    const o = i * 4;
    const sr = srcRgba[o];
    const sg = srcRgba[o + 1];
    const sb = srcRgba[o + 2];

    const luma = 0.299 * sr + 0.587 * sg + 0.114 * sb;
    const foil = classifyGoldFoilStrength(sr, sg, sb, options.mode);
    goldMask[i] = clampByte(foil * 255);

    // Preserve authentic photographic leather/cloth micro-shading around reference luma
    const delta = ((luma - refLuma) / (options.mode === 'dark_leather' ? 42 : 34)) * contrast;
    const shade = Math.max(0.42, Math.min(1.48, 1.0 + delta * 0.42));

    // Blend darkHex (pores/crevices) to baseHex (raised leather pebbles)
    const pebbleT = Math.max(0, Math.min(1, 0.55 + delta * 0.55));
    const dyedR = (dr + (br - dr) * pebbleT) * shade;
    const dyedG = (dg + (bg - dg) * pebbleT) * shade;
    const dyedB = (db + (bb - db) * pebbleT) * shade;

    // Metallic foil preserves the real photographic specular shimmer from the source scan
    const foilSpec =
      options.mode === 'dark_leather'
        ? Math.max(0.72, Math.min(1.38, luma / 145))
        : Math.max(0.72, Math.min(1.32, (235 - luma) / 85 + 0.65));

    const foilR = fr * foilSpec;
    const foilG = fg * foilSpec;
    const foilB = fb * foilSpec;

    const inv = 1 - foil;
    albedoRgba[o] = clampByte(dyedR * inv + foilR * foil);
    albedoRgba[o + 1] = clampByte(dyedG * inv + foilG * foil);
    albedoRgba[o + 2] = clampByte(dyedB * inv + foilB * foil);
    albedoRgba[o + 3] = 255;

    // Heightfield for real Sobel Tangent-Space Normal Map:
    // Leather pores vary smoothly around 110..146; hot-stamped 24K gold tooling rises sharply to 246!
    const grainH = 124 + Math.max(-24, Math.min(24, delta * 20));
    const finalH = grainH * inv + (226 + Math.min(26, foilSpec * 20)) * foil;
    heightValues[i] = clampByte(finalH);
  }

  return { albedoRgba, goldMask, heightValues };
}

/**
 * Combines base cover height with real photographed Moroccan leather micro-grain
 * and embossed foil peak mask, staying strictly within [0..255].
 */
export function blendLeatherMicroHeight(
  baseHeight: number,
  microLuma: number,
  goldMaskByte: number,
  microWeight: number
): number {
  const foil = Math.max(0, Math.min(1, goldMaskByte / 255));
  const microOffset = ((microLuma - 128) / 128) * microWeight * (1 - foil * 0.72);
  const raised = baseHeight + microOffset + foil * 78;
  return clampByte(raised);
}
