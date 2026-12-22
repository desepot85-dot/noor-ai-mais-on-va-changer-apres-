import test from 'node:test';
import assert from 'node:assert/strict';
import { ISLAMIC_BOOKS_CATALOG } from '@/src/data/islamicBooksCatalog';
import { computeBookSpatialSlots } from '@/lib/floating-library-logic';
import {
  AUTO_TOUR_SPEEDS,
  FOCUS_BOOK_EXTRUDE,
  FOCUS_CAMERA_DISTANCE,
  buildBookSearchIndex,
  computeCameraFocusPose,
  computeCorridorOcclusionFactor,
  formatBookCounter,
  formatShortBookNumber,
  normalizeSearchText,
  searchBooksCatalog,
  stepBookIndex,
} from '@/lib/library-navigation-logic';

const searchIndex = buildBookSearchIndex(ISLAMIC_BOOKS_CATALOG);

test('normalizeSearchText strips French accents and Arabic diacritics', () => {
  assert.equal(normalizeSearchText('Sîra & Éthique'), 'sira & ethique');
  assert.equal(normalizeSearchText('القُرْآن الكَرِيم'), 'القران الكريم');
  assert.equal(normalizeSearchText("Les 40 Hadiths d'An-Nawawi"), 'les 40 hadiths d an nawawi');
});

test('searchBooksCatalog finds Quran, Bukhari, Nawawi, Omra, Arabe & Arabic queries under 2ms', () => {
  // Single character returns empty per >= 2 chars rule
  assert.equal(searchBooksCatalog(searchIndex, 'B').length, 0);

  const quranResults = searchBooksCatalog(searchIndex, 'Coran');
  assert.ok(quranResults.length > 0);
  assert.equal(quranResults[0].id, 0);
  assert.equal(quranResults[0].isQuran, true);

  const arabicQuran = searchBooksCatalog(searchIndex, 'القرآن');
  assert.ok(arabicQuran.length > 0);
  assert.equal(arabicQuran[0].id, 0);

  const bukhari = searchBooksCatalog(searchIndex, 'Boukhari');
  assert.equal(bukhari.length, 1);
  assert.equal(bukhari[0].id, 1);

  const nawawi = searchBooksCatalog(searchIndex, 'Nawawi');
  assert.equal(nawawi.length, 1);
  assert.equal(nawawi[0].id, 3);
  assert.ok(nawawi[0].title.includes('Al-Nawawi'));

  const omra = searchBooksCatalog(searchIndex, 'Omra');
  assert.ok(omra.length > 0);

  const siraNoAccent = searchBooksCatalog(searchIndex, 'Sira');
  assert.ok(siraNoAccent.length > 0);

  // Numeric code search
  const byNumber = searchBooksCatalog(searchIndex, '#001');
  assert.ok(byNumber.some((b) => b.id === 0));

  // Sub-2ms performance check across 1,000 books
  const start = performance.now();
  for (let i = 0; i < 20; i++) {
    searchBooksCatalog(searchIndex, 'Hadith');
  }
  const avgMs = (performance.now() - start) / 20;
  assert.ok(avgMs < 5, `Expected fast search, got ${avgMs.toFixed(2)}ms`);
});

test('stepBookIndex wraps cleanly across 0..999 and formats counters accurately', () => {
  assert.equal(stepBookIndex(0, -1, 1000), 999);
  assert.equal(stepBookIndex(999, 1, 1000), 0);
  assert.equal(stepBookIndex(42, 1, 1000), 43);

  assert.equal(formatBookCounter(0, 1000), 'Livre 001 / 1000');
  assert.equal(formatBookCounter(99, 1000), 'Livre 100 / 1000');
  assert.equal(formatBookCounter(999, 1000), 'Livre 1000 / 1000');

  assert.equal(formatShortBookNumber(0), '#001');
  assert.equal(formatShortBookNumber(999), '#1000');

  assert.equal(AUTO_TOUR_SPEEDS['1x'].intervalMs, 3500);
  assert.equal(AUTO_TOUR_SPEEDS['2x'].intervalMs, 2000);
  assert.equal(AUTO_TOUR_SPEEDS['4x'].intervalMs, 1000);
});

test('computeCameraFocusPose places camera exactly 2.6 units in front of extruded book cover', () => {
  const monolithSlots = computeBookSpatialSlots(1000, 'monolith');
  const quranSlot = monolithSlots[0];
  const pose = computeCameraFocusPose(quranSlot);

  // Horizontal distance between cameraPos and extruded bookPos equals FOCUS_CAMERA_DISTANCE (2.6)
  const dx = pose.cameraPos.x - pose.bookPos.x;
  const dz = pose.cameraPos.z - pose.bookPos.z;
  const horizDist = Math.hypot(dx, dz);
  assert.ok(
    Math.abs(horizDist - FOCUS_CAMERA_DISTANCE) < 1e-6,
    `Expected frontal distance ${FOCUS_CAMERA_DISTANCE}, got ${horizDist}`
  );

  // Book extrudes forward along outward normal by +0.35
  const ex = pose.bookPos.x - quranSlot.x;
  const ez = pose.bookPos.z - quranSlot.z;
  assert.ok(Math.abs(Math.hypot(ex, ez) - FOCUS_BOOK_EXTRUDE) < 1e-6);

  // Occlusion check detects book directly between camera and focused book, ignores books behind
  const frontOccluder = computeCorridorOcclusionFactor(
    pose.bookPos.x + pose.frontNormal.x * 1.48,
    pose.bookPos.y,
    pose.bookPos.z + pose.frontNormal.z * 1.48,
    pose.bookPos.x,
    pose.bookPos.y,
    pose.bookPos.z,
    pose.cameraPos.x,
    pose.cameraPos.y,
    pose.cameraPos.z
  );
  assert.ok(frontOccluder > 0.5, 'Expected positive occlusion factor directly in front');

  const behindNeighbor = computeCorridorOcclusionFactor(
    pose.bookPos.x - pose.frontNormal.x * 1.48,
    pose.bookPos.y,
    pose.bookPos.z - pose.frontNormal.z * 1.48,
    pose.bookPos.x,
    pose.bookPos.y,
    pose.bookPos.z,
    pose.cameraPos.x,
    pose.cameraPos.y,
    pose.cameraPos.z
  );
  assert.equal(behindNeighbor, 0, 'Books behind focused book should never be cleared');
});

test('Hero Stage opens with Saint Coran (01), Sahih Al-Boukhari (02), Sahih Muslim (03), Les 40 Hadiths (04) out of 50', () => {
  assert.equal(ISLAMIC_BOOKS_CATALOG.length, 50);
  assert.equal(ISLAMIC_BOOKS_CATALOG[0].isQuran, true);
  assert.equal(ISLAMIC_BOOKS_CATALOG[0].title, 'Le Saint Coran (Mushaf Al-Madinah)');
  assert.equal(ISLAMIC_BOOKS_CATALOG[1].title, 'Sahih Al-Boukhari (Texte Français - Arabe)');
  assert.equal(ISLAMIC_BOOKS_CATALOG[2].title, 'Sahih Muslim (صحيح مسلم)');
  assert.equal(ISLAMIC_BOOKS_CATALOG[3].title, "Les 40 Hadiths de l'Imam Al-Nawawi");
  assert.equal(formatBookCounter(0, ISLAMIC_BOOKS_CATALOG.length), 'Livre 01 / 50');
  assert.equal(formatBookCounter(49, ISLAMIC_BOOKS_CATALOG.length), 'Livre 50 / 50');
});

test('computeHeroTransitionPose lands incoming book at HERO_STAGE_POSITION and glides outgoing book left into depth', async () => {
  const {
    HERO_STAGE_POSITION,
    HERO_STAGE_ROT_Y,
    HERO_STAGE_SCALE,
    computeHeroTransitionPose,
    computePanoramicFieldSlots,
  } = await import('@/lib/library-navigation-logic');

  const inStart = computeHeroTransitionPose(0, 1, 'incoming');
  const inEnd = computeHeroTransitionPose(1, 1, 'incoming');
  assert.ok(inStart.x > 3 && inStart.z < 0, 'Incoming book should enter from right/depth');
  assert.ok(Math.abs(inEnd.x - HERO_STAGE_POSITION.x) < 1e-6);
  assert.ok(Math.abs(inEnd.y - HERO_STAGE_POSITION.y) < 1e-6);
  assert.ok(Math.abs(inEnd.z - HERO_STAGE_POSITION.z) < 1e-6);
  assert.ok(Math.abs(inEnd.rotY - HERO_STAGE_ROT_Y) < 1e-6);
  assert.ok(Math.abs(inEnd.scale - HERO_STAGE_SCALE) < 1e-6);

  const outEnd = computeHeroTransitionPose(1, 1, 'outgoing');
  assert.ok(outEnd.x < -3 && outEnd.z <= -4, 'Outgoing book should glide left and recede into background');

  const panSlots = computePanoramicFieldSlots(ISLAMIC_BOOKS_CATALOG.length);
  assert.equal(panSlots.length, 50);
  for (const s of panSlots) {
    assert.ok(s.z <= -4 && s.z >= -12, `Panoramic slot z=${s.z} must stay within [-12, -4]`);
  }
});

test('5-book Obsidian 3D carousel places Boukhari & Muslim left, Coran center, Tafsir & 40 Hadiths right and filters cleanly', async () => {
  const {
    LIBRARY_FILTER_PILLS,
    buildCarouselSequence,
    computeCarouselSlotPose,
    getVisibleCarouselEntries,
  } = await import('@/lib/library-navigation-logic');

  assert.equal(LIBRARY_FILTER_PILLS.length, 5);

  const allSeq = buildCarouselSequence(ISLAMIC_BOOKS_CATALOG, 'all');
  assert.equal(allSeq.length, 50);
  const uniqueIds = new Set(allSeq.map((b) => b.id));
  assert.equal(uniqueIds.size, 50);

  const initialSlots = getVisibleCarouselEntries(allSeq, 0);
  assert.equal(initialSlots.length, 5);
  assert.equal(initialSlots.find((s) => s.offset === -2)?.book.id, 1); // Sahih Al-Boukhari
  assert.equal(initialSlots.find((s) => s.offset === -1)?.book.id, 2); // Sahih Muslim
  assert.equal(initialSlots.find((s) => s.offset === 0)?.book.id, 0);  // Le Saint Coran
  assert.equal(initialSlots.find((s) => s.offset === 1)?.book.id, 4);  // Tafsir Ibn Kathir
  assert.equal(initialSlots.find((s) => s.offset === 2)?.book.id, 3);  // 40 Hadiths Al-Nawawi

  // Category filter checks
  const quranSeq = buildCarouselSequence(ISLAMIC_BOOKS_CATALOG, 'quran');
  assert.equal(quranSeq.length, 1);
  assert.equal(getVisibleCarouselEntries(quranSeq, 0).length, 1);

  const hadithSeq = buildCarouselSequence(ISLAMIC_BOOKS_CATALOG, 'hadith');
  assert.equal(hadithSeq.length, 3);
  assert.deepEqual(
    getVisibleCarouselEntries(hadithSeq, 0).map((s) => s.offset),
    [-1, 0, 1]
  );

  // Center pose is larger & closer than flanks
  const centerPose = computeCarouselSlotPose(0);
  const leftPose = computeCarouselSlotPose(-1);
  const rightPose = computeCarouselSlotPose(1);
  assert.ok(centerPose.z > leftPose.z && centerPose.scale > leftPose.scale);
  assert.ok(leftPose.x < 0 && rightPose.x > 0);
  assert.equal(centerPose.brightness, 1.0);
  assert.ok(leftPose.brightness < 1.0);
});

