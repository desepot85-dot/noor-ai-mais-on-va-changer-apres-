import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ISLAMIC_BOOKS_CATALOG,
  TOTAL_ISLAMIC_BOOKS,
} from './islamicBooksCatalog';

test('ISLAMIC_BOOKS_CATALOG contains strictly 50 unique sequentially indexed books (0..49)', () => {
  assert.equal(TOTAL_ISLAMIC_BOOKS, 50);
  assert.equal(ISLAMIC_BOOKS_CATALOG.length, 50);

  const seenIds = new Set<number>();
  const seenTitles = new Set<string>();
  for (let i = 0; i < ISLAMIC_BOOKS_CATALOG.length; i++) {
    const b = ISLAMIC_BOOKS_CATALOG[i];
    assert.equal(b.id, i, `Expected sequential id ${i}, got ${b.id}`);
    assert.ok(!seenIds.has(b.id));
    assert.ok(!seenTitles.has(b.title), `Duplicate book title detected: ${b.title}`);
    seenIds.add(b.id);
    seenTitles.add(b.title);
    assert.ok(b.title.trim().length > 0);
    assert.ok(b.arabicTitle.trim().length > 0);
    assert.ok(b.chapters.length >= 4);
  }
});

test('Index 0 is strictly the unique Saint Coran (Mushaf Al-Madinah)', () => {
  const quran = ISLAMIC_BOOKS_CATALOG[0];
  assert.equal(quran.id, 0);
  assert.equal(quran.isQuran, true);
  assert.equal(quran.coverStyle, 'quran_mushaf');
  assert.equal(quran.title, 'Le Saint Coran (Mushaf Al-Madinah)');

  const quranEntries = ISLAMIC_BOOKS_CATALOG.filter(
    (b) => b.isQuran || b.coverStyle === 'quran_mushaf'
  );
  assert.equal(quranEntries.length, 1);
});

test('All 5 rows match the exact 50-book reference composition (1 Coran, 3 Hadiths, 10 Tafsir, 2 Umrah, 4 Hajj, 10 Medina Arabic, 6 Hisn, 4 Spirituality, 3 Seerah, 7 Prophets)', () => {
  const countStyle = (style: string) =>
    ISLAMIC_BOOKS_CATALOG.filter((b) => b.coverStyle === style).length;

  // Row 1 & Row 2
  assert.equal(countStyle('quran_mushaf'), 1);
  assert.equal(countStyle('editorial_bukhari'), 1);
  assert.equal(countStyle('editorial_muslim'), 1);
  assert.equal(countStyle('editorial_nawawi'), 1);
  assert.equal(countStyle('tafsir_burgundy'), 9);
  assert.equal(countStyle('tafsir_emerald'), 1);
  assert.equal(countStyle('editorial_umrah'), 2);
  assert.equal(countStyle('editorial_hajj'), 4);

  // Row 3 (10 Medina Arabic: 3 Royal Blue + 7 Blue & Gold)
  assert.equal(countStyle('medina_blue'), 3);
  assert.equal(countStyle('medina_blue_gold'), 7);

  // Row 4 (6 Hisn Al-Muslim + 4 Islamic Spirituality)
  assert.equal(countStyle('hisn_filigree'), 6);
  assert.equal(countStyle('spirituality_editorial'), 4);

  // Row 5 (3 Seerah + 7 Stories of the Prophets)
  assert.equal(countStyle('seerah_emerald'), 2);
  assert.equal(countStyle('seerah_desert'), 1);
  assert.equal(countStyle('prophets_illustrated'), 7);

  // Strictly 3 Hadith books with jsDelivr collection keys
  const hadiths = ISLAMIC_BOOKS_CATALOG.filter((b) => b.categoryId === 'hadith');
  assert.equal(hadiths.length, 3);
  assert.deepEqual(
    hadiths.map((h) => h.hadithCollectionKey),
    ['bukhari', 'muslim', 'nawawi']
  );
});
