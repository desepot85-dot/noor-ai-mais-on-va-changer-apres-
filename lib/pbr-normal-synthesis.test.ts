import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sampleLeatherPebbleHeight,
  sampleMattePaperHeight,
  sampleWovenLinenHeight,
  synthesizeTangentSpaceNormalMap,
} from './pbr-normal-synthesis';

test('flat heightfield with zero microAmplitude produces neutral (128, 128, 255) tangent normals', () => {
  const w = 16;
  const h = 16;
  const src = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) {
    src[i * 4] = 128;
    src[i * 4 + 1] = 128;
    src[i * 4 + 2] = 128;
    src[i * 4 + 3] = 255;
  }

  const out = synthesizeTangentSpaceNormalMap(src, w, h, {
    strength: 3.0,
    microSurface: 'leather',
    microAmplitude: 0,
    pagesStartX: w,
  });

  assert.equal(out.length, w * h * 4);
  const centerIdx = (8 * w + 8) * 4;
  assert.equal(out[centerIdx], 128);
  assert.equal(out[centerIdx + 1], 128);
  assert.equal(out[centerIdx + 2], 255);
  assert.equal(out[centerIdx + 3], 255);
});

test('raised embossed vertical bar creates opposing left/right X-normal bevel slopes', () => {
  const w = 24;
  const h = 24;
  const src = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const val = x >= 8 && x <= 15 ? 240 : 120;
      src[idx] = val;
      src[idx + 1] = val;
      src[idx + 2] = val;
      src[idx + 3] = 255;
    }
  }

  const out = synthesizeTangentSpaceNormalMap(src, w, h, {
    strength: 3.2,
    microSurface: 'matte_paper',
    microAmplitude: 0,
    pagesStartX: w,
  });

  // Left step edge (height rises going right -> normal tilts left -> R < 128)
  const leftEdgeR = out[(12 * w + 8) * 4];
  // Right step edge (height falls going right -> normal tilts right -> R > 128)
  const rightEdgeR = out[(12 * w + 15) * 4];

  assert.ok(leftEdgeR < 100, `Expected left bevel normal R < 100, got ${leftEdgeR}`);
  assert.ok(rightEdgeR > 155, `Expected right bevel normal R > 155, got ${rightEdgeR}`);
});

test('Moroccan leather pebble, woven linen, and matte paper samplers stay finite and bounded', () => {
  for (let i = 0; i < 64; i++) {
    const l = sampleLeatherPebbleHeight(i * 1.7, i * 2.3);
    const w = sampleWovenLinenHeight(i * 1.7, i * 2.3);
    const p = sampleMattePaperHeight(i * 1.7, i * 2.3);
    assert.ok(Number.isFinite(l) && l >= -1.2 && l <= 1.2);
    assert.ok(Number.isFinite(w) && w >= -1 && w <= 1);
    assert.ok(Number.isFinite(p) && p >= -1 && p <= 1);
  }
});
