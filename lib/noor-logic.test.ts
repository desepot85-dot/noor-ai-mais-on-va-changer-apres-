import test from 'node:test';
import assert from 'node:assert/strict';
import {
  INTRO_CHOREOGRAPHY_MS,
  advanceTasbih,
  cycleCategory,
  filterFeaturesCatalog,
  formatPrayerCountdown,
  generateOrbitalCapsules,
  getCardSlotTransform,
  getCircularOffset,
  getNextIntroStage,
  matchScholarlyFallback,
  scoreQuizAnswer,
} from './noor-logic';
import {
  FEATURES_CATALOG,
  PILLARS,
  getFeaturesByPillar,
} from '../src/data/featuresCatalog';

test('cycleCategory loops cleanly across Coran -> Hadiths -> Sîra -> Coran', () => {
  assert.equal(cycleCategory('Coran'), 'Hadiths');
  assert.equal(cycleCategory('Hadiths'), 'Sîra');
  assert.equal(cycleCategory('Sîra'), 'Coran');
});

test('getCircularOffset wraps shortest distance for 10-pillar showcase', () => {
  assert.equal(getCircularOffset(0, 0, 10), 0);
  assert.equal(getCircularOffset(1, 0, 10), 1);
  assert.equal(getCircularOffset(9, 0, 10), -1);
  assert.equal(getCircularOffset(0, 9, 10), 1);
  assert.equal(getCircularOffset(8, 0, 10), -2);
});

test('getCardSlotTransform keeps active center and flanking 3D pillar cards cleanly separated', () => {
  const center = getCardSlotTransform(0, false);
  const left = getCardSlotTransform(-1, false);
  const right = getCardSlotTransform(1, false);
  const far = getCardSlotTransform(3, false);

  assert.equal(center.scale, 1);
  assert.equal(center.opacity, 1);
  assert.equal(center.xOffsetPx, 0);
  assert.ok(left.xOffsetPx <= -250);
  assert.ok(right.xOffsetPx >= 250);
  assert.equal(far.visible, false);
  assert.equal(far.opacity, 0);
});

test('featuresCatalog defines exactly 10 pillars x 10 features = 100 unique features without video artifact strings', () => {
  assert.equal(PILLARS.length, 10);
  assert.equal(FEATURES_CATALOG.length, 100);

  const ids = new Set(FEATURES_CATALOG.map((f) => f.id));
  assert.equal(ids.size, 100);
  assert.equal(FEATURES_CATALOG[0].badge, '#01');
  assert.equal(FEATURES_CATALOG[99].badge, '#100');

  for (const pillar of PILLARS) {
    assert.equal(getFeaturesByPillar(pillar.id).length, 10);
    assert.ok(!pillar.title.toLowerCase().includes('60fps'));
  }
});

test('generateOrbitalCapsules produces 100 distinct concentric orbital capsules', () => {
  const capsules = generateOrbitalCapsules(100);
  assert.equal(capsules.length, 100);
  assert.equal(capsules[0].featureId, 1);
  assert.equal(capsules[99].featureId, 100);
  const rings = new Set(capsules.map((c) => c.ringIndex));
  assert.equal(rings.size, 4);
});

test('filterFeaturesCatalog matches French keywords, diacritics, badge numbers, and pillars', () => {
  const tajwid = filterFeaturesCatalog(FEATURES_CATALOG, 'tajwid', 'all');
  assert.equal(tajwid.length, 1);
  assert.equal(tajwid[0].badge, '#04');

  const byBadge = filterFeaturesCatalog(FEATURES_CATALOG, '#100', 'all');
  assert.equal(byBadge.length, 1);
  assert.equal(byBadge[0].pillarId, 'studio');

  const siraOnly = filterFeaturesCatalog(FEATURES_CATALOG, '', 'sira');
  assert.equal(siraOnly.length, 10);
});

test('formatPrayerCountdown formats Maghrib countdown identically to reference', () => {
  assert.equal(formatPrayerCountdown(1 * 3600 + 42 * 60), '01h 42m');
  assert.equal(formatPrayerCountdown(5 * 60 + 12), '00h 05m');
});

test('matchScholarlyFallback routes each hero suggestion to authentic Arabic + French response', () => {
  assert.equal(
    matchScholarlyFallback('Explique le verset de la Lumière', 'Coran').id,
    'an-nur'
  );
  assert.equal(
    matchScholarlyFallback('Hadith authentique sur la patience', 'Hadiths').id,
    'patience'
  );
});

test('advanceTasbih and scoreQuizAnswer preserve XP progression logic', () => {
  assert.equal(advanceTasbih(32, 33).xpEarned, 15);
  assert.equal(scoreQuizAnswer(1, 1, 0, 850).newXp, 900);
});

test('getNextIntroStage sequences boot -> pillars -> constellation -> home automatically', () => {
  assert.equal(getNextIntroStage('boot'), 'pillars');
  assert.equal(getNextIntroStage('pillars'), 'constellation');
  assert.equal(getNextIntroStage('constellation'), 'home');
  assert.equal(getNextIntroStage('home'), 'home');
  assert.ok(INTRO_CHOREOGRAPHY_MS.bootToPillars > 0);
  assert.ok(INTRO_CHOREOGRAPHY_MS.pillarsDuration > INTRO_CHOREOGRAPHY_MS.pillarGlideStep * 3);
  assert.ok(INTRO_CHOREOGRAPHY_MS.constellationDuration >= 2500);
});

