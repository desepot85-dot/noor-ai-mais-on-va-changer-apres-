import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blendLeatherMicroHeight,
  classifyGoldFoilStrength,
  parseHexRgb,
  recolorPhotographicPlatePixels,
} from './ue5-plate-math';

test('parseHexRgb handles 6-digit and 3-digit hex strings safely', () => {
  assert.deepEqual(parseHexRgb('#0D442B'), [13, 68, 43]);
  assert.deepEqual(parseHexRgb('#fff'), [255, 255, 255]);
});

test('classifyGoldFoilStrength separates 24K gold leaf cleanly from dark leather and ivory linen', () => {
  // Deep burgundy Moroccan leather pixel -> 0 gold foil
  assert.equal(classifyGoldFoilStrength(68, 22, 26, 'dark_leather'), 0);
  // Deep emerald leather pixel -> 0 gold foil
  assert.equal(classifyGoldFoilStrength(16, 62, 42, 'dark_leather'), 0);
  // Gleaming 24K gold leaf pixel on dark leather -> strong gold foil (> 0.85)
  assert.ok(classifyGoldFoilStrength(228, 192, 92, 'dark_leather') > 0.85);

  // Clean archival ivory-cream linen pixel -> 0 gold foil
  assert.equal(classifyGoldFoilStrength(244, 240, 228, 'light_linen'), 0);
  // Hot-stamped gold Mihrab filigree on ivory cloth -> strong gold foil (> 0.75)
  assert.ok(classifyGoldFoilStrength(172, 142, 74, 'light_linen') > 0.75);
});

test('recolorPhotographicPlatePixels re-dyes leather to royal sapphire while preserving metallic gold mask and relief', () => {
  // 2-pixel synthetic plate: pixel 0 = burgundy leather, pixel 1 = gleaming 24K gold leaf
  const src = new Uint8ClampedArray([
    62, 20, 24, 255,
    226, 188, 86, 255,
  ]);
  const res = recolorPhotographicPlatePixels(src, 2, 1, {
    mode: 'dark_leather',
    baseHex: '#173463',
    darkHex: '#0E2244',
    foilHex: '#E8C667',
  });

  // Pixel 0 should be sapphire blue (B > R) and non-metallic (goldMask == 0)
  assert.ok(res.albedoRgba[2] > res.albedoRgba[0]);
  assert.equal(res.goldMask[0], 0);

  // Pixel 1 should remain bright warm gold (R > B) with high metallic mask & raised height
  assert.ok(res.albedoRgba[4] > res.albedoRgba[6]);
  assert.ok(res.goldMask[1] > 210);
  assert.ok(res.heightValues[1] > res.heightValues[0] + 60);
});

test('blendLeatherMicroHeight stays bounded [0..255] and elevates gold embossing', () => {
  const flatLeather = blendLeatherMicroHeight(126, 128, 0, 18);
  const foilPeak = blendLeatherMicroHeight(126, 128, 255, 18);
  assert.ok(foilPeak > flatLeather + 60);
  assert.ok(foilPeak <= 255);
  assert.ok(blendLeatherMicroHeight(0, 0, 0, 40) >= 0);
});
