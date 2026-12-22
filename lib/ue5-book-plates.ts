'use client';

import quranBindingAsset from '@/src/assets/images/ue5_quran_binding_1795826446611.jpg';
import tafsirLeatherAsset from '@/src/assets/images/ue5_tafsir_leather_1795826448817.jpg';
import kaabaStudioAsset from '@/src/assets/images/ue5_kaaba_studio_1795826452168.jpg';
import prophetsDesertAsset from '@/src/assets/images/ue5_prophets_desert_1795826451183.jpg';
import arabesqueIvoryAsset from '@/src/assets/images/ue5_arabesque_ivory_1795826453760.jpg';
import leatherMicroAsset from '@/src/assets/images/ue5_leather_micro_1795826452331.jpg';
import {
  classifyGoldFoilStrength,
  recolorPhotographicPlatePixels,
  type PlateExtractionMode,
} from '@/lib/ue5-plate-math';

export interface ProcessedPlateCanvas {
  albedoCanvas: HTMLCanvasElement;
  goldMaskCanvas: HTMLCanvasElement;
  heightCanvas: HTMLCanvasElement;
}

export interface Ue5BookPlates {
  quranBinding: HTMLImageElement;
  tafsirLeather: HTMLImageElement;
  kaabaStudio: HTMLImageElement;
  prophetsDesert: HTMLImageElement;
  arabesqueIvory: HTMLImageElement;
  leatherMicro: HTMLImageElement;
  /** Pre-extracted 512×682 raw buffers for blazing-fast re-dyeing of any leather/linen color */
  tafsirRaw: { data: Uint8ClampedArray; width: number; height: number };
  ivoryRaw: { data: Uint8ClampedArray; width: number; height: number };
  quranGoldAndHeight: {
    goldMaskCanvas: HTMLCanvasElement;
    heightCanvas: HTMLCanvasElement;
  };
  leatherMicroPatternCanvas: HTMLCanvasElement;
  leatherMicroHeightTile: { data: Uint8Array; size: number };
}

let loadedPlates: Ue5BookPlates | null = null;
let loadingPromise: Promise<Ue5BookPlates | null> | null = null;
const recolorCache = new Map<string, ProcessedPlateCanvas>();

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = src;
  });
}

function rasterizeCroppedImageData(
  img: HTMLImageElement,
  targetW: number,
  targetH: number,
  cropFracX: number,
  cropFracY: number
): { data: Uint8ClampedArray; width: number; height: number } {
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { data: new Uint8ClampedArray(targetW * targetH * 4), width: targetW, height: targetH };
  }
  const sx = Math.round(img.naturalWidth * cropFracX);
  const sy = Math.round(img.naturalHeight * cropFracY);
  const sw = Math.max(1, img.naturalWidth - sx * 2);
  const sh = Math.max(1, img.naturalHeight - sy * 2);
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, targetW, targetH);
  const imgData = ctx.getImageData(0, 0, targetW, targetH);
  return { data: imgData.data, width: targetW, height: targetH };
}

function buildMaskAndHeightCanvasesFromSrc(
  srcData: Uint8ClampedArray,
  width: number,
  height: number,
  mode: PlateExtractionMode
): { goldMaskCanvas: HTMLCanvasElement; heightCanvas: HTMLCanvasElement } {
  const goldCanvas = document.createElement('canvas');
  goldCanvas.width = width;
  goldCanvas.height = height;
  const gctx = goldCanvas.getContext('2d');

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = width;
  heightCanvas.height = height;
  const hctx = heightCanvas.getContext('2d');

  if (gctx && hctx) {
    const gImg = gctx.createImageData(width, height);
    const hImg = hctx.createImageData(width, height);
    const pxCount = width * height;
    for (let i = 0; i < pxCount; i++) {
      const o = i * 4;
      const r = srcData[o];
      const g = srcData[o + 1];
      const b = srcData[o + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const foil = classifyGoldFoilStrength(r, g, b, mode);

      // Alpha-encoded mask for direct Canvas compositing onto rmCtx (gold foil metalness/roughness)
      gImg.data[o] = 255;
      gImg.data[o + 1] = 255;
      gImg.data[o + 2] = 255;
      gImg.data[o + 3] = Math.round(foil * 255);

      // Grayscale heightfield: leather micro-grain + sharp 24K gold leaf embossing peak
      const leatherGrain = Math.max(88, Math.min(156, 124 + (luma - 46) * 0.65));
      const hVal = Math.max(
        0,
        Math.min(255, Math.round(leatherGrain * (1 - foil) + 245 * foil))
      );
      hImg.data[o] = hVal;
      hImg.data[o + 1] = hVal;
      hImg.data[o + 2] = hVal;
      hImg.data[o + 3] = 255;
    }
    gctx.putImageData(gImg, 0, 0);
    hctx.putImageData(hImg, 0, 0);
  }

  return { goldMaskCanvas: goldCanvas, heightCanvas };
}

function buildLeatherMicroAssets(img: HTMLImageElement): {
  patternCanvas: HTMLCanvasElement;
  heightTile: { data: Uint8Array; size: number };
} {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const data = new Uint8Array(size * size);
  data.fill(128);

  if (ctx) {
    ctx.drawImage(img, 0, 0, size, size);
    const imgData = ctx.getImageData(0, 0, size, size);
    const px = imgData.data;
    for (let i = 0; i < size * size; i++) {
      const o = i * 4;
      const luma = Math.round(0.299 * px[o] + 0.587 * px[o + 1] + 0.114 * px[o + 2]);
      data[i] = luma;
    }
  }

  return { patternCanvas: canvas, heightTile: { data, size } };
}

/**
 * Loads all 6 studio-photographed UE5 book-cover master plates once and caches them.
 * Resolves in ~50–100ms from local static assets with zero external network calls.
 */
export function loadUe5BookPlates(): Promise<Ue5BookPlates | null> {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.resolve(null);
  }
  if (loadedPlates) return Promise.resolve(loadedPlates);
  if (loadingPromise) return loadingPromise;

  loadingPromise = Promise.all([
    loadHtmlImage(quranBindingAsset.src),
    loadHtmlImage(tafsirLeatherAsset.src),
    loadHtmlImage(kaabaStudioAsset.src),
    loadHtmlImage(prophetsDesertAsset.src),
    loadHtmlImage(arabesqueIvoryAsset.src),
    loadHtmlImage(leatherMicroAsset.src),
  ])
    .then(
      ([
        quranBinding,
        tafsirLeather,
        kaabaStudio,
        prophetsDesert,
        arabesqueIvory,
        leatherMicro,
      ]) => {
        // Crop off the tiny ~4% dark outer scanner margin on the Quran plate so it bleeds cleanly edge-to-edge
        const quranRaw = rasterizeCroppedImageData(quranBinding, 512, 682, 0.044, 0.032);
        const tafsirRaw = rasterizeCroppedImageData(tafsirLeather, 512, 682, 0.015, 0.012);
        const ivoryRaw = rasterizeCroppedImageData(arabesqueIvory, 512, 682, 0.018, 0.012);

        const quranGoldAndHeight = buildMaskAndHeightCanvasesFromSrc(
          quranRaw.data,
          quranRaw.width,
          quranRaw.height,
          'dark_leather'
        );
        const micro = buildLeatherMicroAssets(leatherMicro);

        loadedPlates = {
          quranBinding,
          tafsirLeather,
          kaabaStudio,
          prophetsDesert,
          arabesqueIvory,
          leatherMicro,
          tafsirRaw,
          ivoryRaw,
          quranGoldAndHeight,
          leatherMicroPatternCanvas: micro.patternCanvas,
          leatherMicroHeightTile: micro.heightTile,
        };
        return loadedPlates;
      }
    )
    .catch(() => null);

  return loadingPromise;
}

export function getLoadedUe5BookPlates(): Ue5BookPlates | null {
  return loadedPlates;
}

/**
 * Returns a cached, studio-photographed re-dyed cover plate (albedo + metallic foil
 * mask + embossed heightfield) from either the Ottoman Moroccan leather master plate
 * or the Archival Ivory Mihrab Linen master plate.
 */
export function getRecoloredStudioPlate(
  plates: Ue5BookPlates,
  sourceKind: 'tafsir_leather' | 'arabesque_ivory',
  baseHex: string,
  darkHex: string,
  foilHex: string
): ProcessedPlateCanvas {
  const key = `${sourceKind}|${baseHex}|${darkHex}|${foilHex}`;
  const cached = recolorCache.get(key);
  if (cached) return cached;

  const raw = sourceKind === 'tafsir_leather' ? plates.tafsirRaw : plates.ivoryRaw;
  const mode: PlateExtractionMode =
    sourceKind === 'tafsir_leather' ? 'dark_leather' : 'light_linen';

  const recolored = recolorPhotographicPlatePixels(raw.data, raw.width, raw.height, {
    mode,
    baseHex,
    darkHex,
    foilHex,
    grainContrast: sourceKind === 'tafsir_leather' ? 1.12 : 1.0,
  });

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = raw.width;
  albedoCanvas.height = raw.height;
  const actx = albedoCanvas.getContext('2d');
  if (actx) {
    const img = actx.createImageData(raw.width, raw.height);
    img.data.set(recolored.albedoRgba);
    actx.putImageData(img, 0, 0);
  }

  const goldMaskCanvas = document.createElement('canvas');
  goldMaskCanvas.width = raw.width;
  goldMaskCanvas.height = raw.height;
  const gctx = goldMaskCanvas.getContext('2d');
  if (gctx) {
    const img = gctx.createImageData(raw.width, raw.height);
    const px = img.data;
    const gm = recolored.goldMask;
    for (let i = 0; i < gm.length; i++) {
      const o = i * 4;
      px[o] = 255;
      px[o + 1] = 255;
      px[o + 2] = 255;
      px[o + 3] = gm[i];
    }
    gctx.putImageData(img, 0, 0);
  }

  const heightCanvas = document.createElement('canvas');
  heightCanvas.width = raw.width;
  heightCanvas.height = raw.height;
  const hctx = heightCanvas.getContext('2d');
  if (hctx) {
    const img = hctx.createImageData(raw.width, raw.height);
    const px = img.data;
    const hv = recolored.heightValues;
    for (let i = 0; i < hv.length; i++) {
      const o = i * 4;
      const v = hv[i];
      px[o] = v;
      px[o + 1] = v;
      px[o + 2] = v;
      px[o + 3] = 255;
    }
    hctx.putImageData(img, 0, 0);
  }

  const result: ProcessedPlateCanvas = {
    albedoCanvas,
    goldMaskCanvas,
    heightCanvas,
  };
  // Bound cache size cleanly (<= 24 distinct palettes across our 50 books)
  if (recolorCache.size > 36) {
    const firstKey = recolorCache.keys().next().value;
    if (firstKey !== undefined) recolorCache.delete(firstKey);
  }
  recolorCache.set(key, result);
  return result;
}
