import test from 'node:test';
import assert from 'node:assert/strict';
import { ISLAMIC_BOOKS_CATALOG } from '../src/data/islamicBooksCatalog';
import {
  EMPTY_HADITH_TOC_TABS,
  cycleHadithFontStep,
  generateObsidianBackdropStars,
  resolveBookReaderKind,
  resolveEmptyHadithHeaderMeta,
} from './hadith-empty-reader-logic';

test('Sahih Muslim resolves to exact title and chapter metadata', () => {
  const muslim = ISLAMIC_BOOKS_CATALOG.find(
    (b) => b.hadithCollectionKey === 'muslim'
  );
  assert.ok(muslim, 'Sahih Muslim must exist in ISLAMIC_BOOKS_CATALOG');

  const meta = resolveEmptyHadithHeaderMeta(muslim);
  assert.equal(meta.title, 'Sahih Muslim');
  assert.equal(meta.chapterLine, 'Chapitre : Le Livre de la Foi');
  assert.equal(meta.tocTitle, 'Sahih Muslim — Table des Matières');
  assert.equal(meta.prevLabel, 'Hadith précédent');
  assert.equal(meta.nextLabel, 'Hadith suivant');
});

test('Only the 20 verified books open populated readers; all 30 other books open the empty reader', () => {
  assert.equal(ISLAMIC_BOOKS_CATALOG.length, 50);

  const counts: Record<string, number> = {
    quran: 0,
    bukhari: 0,
    muslim: 0,
    nawawi: 0,
    tafsir: 0,
    hisn: 0,
    empty: 0,
  };

  for (const book of ISLAMIC_BOOKS_CATALOG) {
    const kind = resolveBookReaderKind(book);
    counts[kind] = (counts[kind] ?? 0) + 1;
  }

  assert.deepEqual(counts, {
    quran: 1,
    bukhari: 1,
    muslim: 1,
    nawawi: 1,
    tafsir: 10,
    hisn: 6,
    empty: 30,
  });
});

test('Non-hadith un-ingested books use neutral Page navigation labels and clean metadata', () => {
  const unIngestedGuide = ISLAMIC_BOOKS_CATALOG.find(
    (b) =>
      b.categoryId === 'guides' &&
      !b.tafsirVolumeKey &&
      !b.hadithCollectionKey &&
      !b.hisnVolumeKey
  );
  assert.ok(unIngestedGuide, 'An un-ingested Guide volume must exist in catalog');

  const meta = resolveEmptyHadithHeaderMeta(unIngestedGuide);
  assert.equal(meta.title, unIngestedGuide.shortTitle);
  assert.equal(meta.prevLabel, 'Page précédente');
  assert.equal(meta.nextLabel, 'Page suivante');
  assert.equal(meta.tocTitle, `${unIngestedGuide.shortTitle} — Table des Matières`);
  assert.ok(!meta.searchPlaceholder.includes('hadith'));
});

test('TOC tabs match Livres, Chapitres, Favoris, Récents in exact order', () => {
  assert.deepEqual(
    EMPTY_HADITH_TOC_TABS.map((t) => t.label),
    ['Livres', 'Chapitres', 'Favoris', 'Récents']
  );
});

test('cycleHadithFontStep cycles deterministically sm -> md -> lg -> sm', () => {
  assert.equal(cycleHadithFontStep('sm'), 'md');
  assert.equal(cycleHadithFontStep('md'), 'lg');
  assert.equal(cycleHadithFontStep('lg'), 'sm');
});

test('generateObsidianBackdropStars produces bounded deterministic coordinates', () => {
  const starsA = generateObsidianBackdropStars(48);
  const starsB = generateObsidianBackdropStars(48);
  assert.equal(starsA.length, 48);
  assert.deepEqual(starsA, starsB);
  for (const s of starsA) {
    assert.ok(s.leftPct >= 0 && s.leftPct <= 100);
    assert.ok(s.topPct >= 0 && s.topPct <= 100);
    assert.ok(s.sizePx >= 1 && s.sizePx <= 4);
  }
});
