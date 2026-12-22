/**
 * Pure, deterministic Unreal Engine 5-grade Tangent-Space Normal Map &
 * Micro-Surface Relief synthesizer (Moroccan pebble leather + woven linen cloth).
 *
 * Converts a 2D grayscale heightfield RGBA buffer (from embossed gold foil,
 * calligraphy, Ottoman filigree, French-joint creases, and striated pages)
 * blended with cellular leather pebble or woven cotton linen relief into a
 * genuine RGB Tangent-Space Normal Map using a 3x3 Sobel kernel.
 */

export type BookMicroSurfaceKind = 'leather' | 'linen' | 'matte_paper';

/**
 * Deterministic fast hash in [0, 1] for 2D integer cell coordinates.
 */
function hash2d(ix: number, iy: number): number {
  const n = Math.sin(ix * 127.1 + iy * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

/**
 * Smooth cellular Moroccan goat-skin leather pebble height in [-1, 1].
 * Creates realistic tactile rounded pebbles separated by crisp micro-crevices
 * when sampled across the book cover at high resolution.
 */
export function sampleLeatherPebbleHeight(
  x: number,
  y: number,
  cellSize: number = 5.5
): number {
  const gx = x / cellSize;
  const gy = y / cellSize;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);

  let minD1 = 9.0;
  let minD2 = 9.0;

  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = ix + ox;
      const cy = iy + oy;
      const px = cx + 0.18 + hash2d(cx, cy) * 0.64;
      const py = cy + 0.18 + hash2d(cx + 37, cy + 91) * 0.64;
      const dx = px - gx;
      const dy = py - gy;
      const d = dx * dx + dy * dy;
      if (d < minD1) {
        minD2 = minD1;
        minD1 = d;
      } else if (d < minD2) {
        minD2 = d;
      }
    }
  }

  // Edge distance produces crisp leather pores/veins; rounded dome inside each pebble
  const edge = Math.sqrt(minD2) - Math.sqrt(minD1);
  const dome = Math.min(1, edge * 2.65);
  const fineGrain =
    Math.sin(x * 0.73 + y * 0.41) * Math.cos(x * 0.37 - y * 0.89) * 0.18;
  return dome * 1.4 - 0.72 + fineGrain;
}

/**
 * Fine woven bookcloth linen height in [-1, 1] with realistic warp/weft threads.
 */
export function sampleWovenLinenHeight(x: number, y: number): number {
  const warp = Math.sin(x * 1.55);
  const weft = Math.sin(y * 1.55);
  const weaveToggle = Math.sin((x + y) * 0.775) >= 0 ? 1 : -1;
  const thread = (warp * 0.55 + weft * 0.55) * (0.75 + 0.25 * weaveToggle);
  const fiberNoise = Math.sin(x * 0.31 + y * 0.67) * 0.16;
  return Math.max(-1, Math.min(1, thread * 0.72 + fiberNoise));
}

/**
 * Isotropic smooth museum cotton paper tooth height in [-1, 1] (zero directional striping).
 */
export function sampleMattePaperHeight(x: number, y: number): number {
  const sampleGrid = (gx: number, gy: number, period: number): number => {
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    const fx = gx - ix;
    const fy = gy - iy;
    const sx = fx * fx * (3 - 2 * fx);
    const sy = fy * fy * (3 - 2 * fy);
    const w0x = ((ix % period) + period) % period;
    const w1x = (((ix + 1) % period) + period) % period;
    const w0y = ((iy % period) + period) % period;
    const w1y = (((iy + 1) % period) + period) % period;
    const n00 = hash2d(w0x, w0y);
    const n10 = hash2d(w1x, w0y);
    const n01 = hash2d(w0x, w1y);
    const n11 = hash2d(w1x, w1y);
    const nx0 = n00 + (n10 - n00) * sx;
    const nx1 = n01 + (n11 - n01) * sx;
    return (nx0 + (nx1 - nx0) * sy) * 2 - 1;
  };

  const fine = sampleGrid(x * 0.5, y * 0.5, 64) * 0.65;
  const micro = sampleGrid(x * 0.25 + 11, y * 0.25 + 7, 32) * 0.35;
  return Math.max(-1, Math.min(1, fine + micro));
}

export interface SobelNormalOptions {
  /** Gradient amplification (typical UE5 book embossing: 2.4 - 4.2) */
  strength: number;
  /** Micro-surface physical relief type */
  microSurface: BookMicroSurfaceKind;
  /** Micro-surface amplitude in height units [0..255] */
  microAmplitude: number;
  /** X pixel start of front/back cover region (micro-grain skips striated pages) */
  pagesStartX: number;
}

/**
 * Converts a grayscale height RGBA buffer (`width * height * 4`) into an RGB
 * Tangent-Space Normal Map RGBA Uint8Array (`width * height * 4`) using a
 * 3x3 Sobel operator + micro-surface pebble/linen height synthesis.
 *
 * Output convention matches Three.js OpenGL tangent-space normalMap:
 *  - R = nx * 0.5 + 0.5
 *  - G = ny * 0.5 + 0.5 (Y-up in UV space)
 *  - B = nz * 0.5 + 0.5
 *  - A = 255
 */
const TILE_SIZE = 128;
const TILE_MASK = TILE_SIZE - 1;
const LEATHER_CELLS_PER_TILE = 22;

let cachedLeatherTile: Float32Array | null = null;
let cachedLinenTile: Float32Array | null = null;
let cachedPaperTile: Float32Array | null = null;

function getSeamlessMicroTile(kind: BookMicroSurfaceKind): Float32Array {
  if (kind === 'leather' && cachedLeatherTile) return cachedLeatherTile;
  if (kind === 'linen' && cachedLinenTile) return cachedLinenTile;
  if (kind === 'matte_paper' && cachedPaperTile) return cachedPaperTile;

  const tile = new Float32Array(TILE_SIZE * TILE_SIZE);
  if (kind === 'leather') {
    const cellPx = TILE_SIZE / LEATHER_CELLS_PER_TILE;
    for (let y = 0; y < TILE_SIZE; y++) {
      const gy = y / cellPx;
      const iy = Math.floor(gy);
      for (let x = 0; x < TILE_SIZE; x++) {
        const gx = x / cellPx;
        const ix = Math.floor(gx);
        let minD1 = 9.0;
        let minD2 = 9.0;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const cx = ix + ox;
            const cy = iy + oy;
            // Periodic wrap guarantees 100% seamless tiling across 128px boundary
            const wx = ((cx % LEATHER_CELLS_PER_TILE) + LEATHER_CELLS_PER_TILE) % LEATHER_CELLS_PER_TILE;
            const wy = ((cy % LEATHER_CELLS_PER_TILE) + LEATHER_CELLS_PER_TILE) % LEATHER_CELLS_PER_TILE;
            const px = cx + 0.18 + hash2d(wx, wy) * 0.64;
            const py = cy + 0.18 + hash2d(wx + 37, wy + 91) * 0.64;
            const dx = px - gx;
            const dy = py - gy;
            const d = dx * dx + dy * dy;
            if (d < minD1) {
              minD2 = minD1;
              minD1 = d;
            } else if (d < minD2) {
              minD2 = d;
            }
          }
        }
        const edge = Math.sqrt(minD2) - Math.sqrt(minD1);
        const dome = Math.min(1, edge * 2.65);
        tile[y * TILE_SIZE + x] = dome * 1.45 - 0.72;
      }
    }
    cachedLeatherTile = tile;
    return tile;
  }

  for (let y = 0; y < TILE_SIZE; y++) {
    for (let x = 0; x < TILE_SIZE; x++) {
      tile[y * TILE_SIZE + x] =
        kind === 'linen'
          ? sampleWovenLinenHeight(x, y)
          : sampleMattePaperHeight(x, y);
    }
  }
  if (kind === 'linen') cachedLinenTile = tile;
  else cachedPaperTile = tile;
  return tile;
}

export function synthesizeTangentSpaceNormalMap(
  heightRgba: Uint8ClampedArray,
  width: number,
  height: number,
  options: SobelNormalOptions
): Uint8Array {
  const { strength, microSurface, microAmplitude, pagesStartX } = options;
  const totalPixels = width * height;
  const scalarHeight = new Float32Array(totalPixels);

  // 1. Combine authored embossing heightfield with O(1) seamless micro-surface tile
  const microTile = microAmplitude > 0 ? getSeamlessMicroTile(microSurface) : null;
  for (let y = 0; y < height; y++) {
    const rowOff = y * width;
    const tileRow = (y & TILE_MASK) * TILE_SIZE;
    for (let x = 0; x < width; x++) {
      const idx = rowOff + x;
      const baseH = heightRgba[idx * 4]; // 0..255
      const micro =
        microTile && x < pagesStartX
          ? microTile[tileRow + (x & TILE_MASK)] * microAmplitude
          : 0;
      scalarHeight[idx] = (baseH + micro) / 255.0;
    }
  }

  // 2. Run 3x3 Sobel filter to produce crisp beveled tangent-space normals
  const normalRgba = new Uint8Array(totalPixels * 4);
  const wMax = width - 1;
  const hMax = height - 1;

  for (let y = 0; y < height; y++) {
    const ym1 = y > 0 ? y - 1 : 0;
    const yp1 = y < hMax ? y + 1 : hMax;
    const rowM1 = ym1 * width;
    const row0 = y * width;
    const rowP1 = yp1 * width;

    for (let x = 0; x < width; x++) {
      const xm1 = x > 0 ? x - 1 : 0;
      const xp1 = x < wMax ? x + 1 : wMax;

      const tl = scalarHeight[rowM1 + xm1];
      const tc = scalarHeight[rowM1 + x];
      const tr = scalarHeight[rowM1 + xp1];
      const ml = scalarHeight[row0 + xm1];
      const mr = scalarHeight[row0 + xp1];
      const bl = scalarHeight[rowP1 + xm1];
      const bc = scalarHeight[rowP1 + x];
      const br = scalarHeight[rowP1 + xp1];

      // Sobel horizontal (dH/dx) & vertical (dH/dy in canvas Y-down -> flip for OpenGL Y-up)
      const dX = tr + 2 * mr + br - (tl + 2 * ml + bl);
      const dY = bl + 2 * bc + br - (tl + 2 * tc + tr);

      let nx = -dX * strength;
      let ny = dY * strength;
      let nz = 1.0;

      const invLen = 1.0 / Math.hypot(nx, ny, nz);
      nx *= invLen;
      ny *= invLen;
      nz *= invLen;

      const outIdx = (row0 + x) * 4;
      normalRgba[outIdx] = Math.max(0, Math.min(255, Math.round((nx * 0.5 + 0.5) * 255)));
      normalRgba[outIdx + 1] = Math.max(0, Math.min(255, Math.round((ny * 0.5 + 0.5) * 255)));
      normalRgba[outIdx + 2] = Math.max(0, Math.min(255, Math.round((nz * 0.5 + 0.5) * 255)));
      normalRgba[outIdx + 3] = 255;
    }
  }

  return normalRgba;
}
