import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SAHIH_MUSLIM_START_HADITH,
  appendHadithErrorReport,
  computeSegmentedProgress,
  decreaseHadithFontStep,
  formatHadithErrorReportForReviewer,
  formatHadithForClipboard,
  formatHadithReferenceBadge,
  getHadithAttributionLabel,
  getHadithTypographyScale,
  getVerifiedHadithCollectionConfig,
  increaseHadithFontStep,
  isLongHadithEntry,
  parseStoredErrorReports,
  parseStoredNotesMap,
  parseStoredNumberList,
  recordRecentHadith,
  tickIndexToHadithNumber,
  validateHadithErrorReportMessage,
} from './sahih-muslim-reader-logic';

test('default start hadith targets Book 1 Hadith 1 (Hadith of Jibril, #92)', () => {
  assert.equal(DEFAULT_SAHIH_MUSLIM_START_HADITH, 92);
});

test('decreaseHadithFontStep and increaseHadithFontStep clamp cleanly at sm and lg', () => {
  assert.equal(decreaseHadithFontStep('md'), 'sm');
  assert.equal(decreaseHadithFontStep('sm'), 'sm');
  assert.equal(increaseHadithFontStep('md'), 'lg');
  assert.equal(increaseHadithFontStep('lg'), 'lg');
  assert.notEqual(
    getHadithTypographyScale('sm').arabicClass,
    getHadithTypographyScale('lg').arabicClass
  );
});

test('computeSegmentedProgress and tickIndexToHadithNumber span full 1..7459 range', () => {
  const atStart = computeSegmentedProgress(1, 7459, 18, 18);
  assert.equal(atStart.leftActiveCount, 1);
  assert.equal(atStart.rightActiveCount, 0);

  const atMid = computeSegmentedProgress(3730, 7459, 18, 18);
  assert.equal(atMid.leftActiveCount, 18);
  assert.equal(atMid.rightActiveCount, 1);

  const atEnd = computeSegmentedProgress(7459, 7459, 18, 18);
  assert.equal(atEnd.leftActiveCount, 18);
  assert.equal(atEnd.rightActiveCount, 18);

  assert.equal(tickIndexToHadithNumber(0, 36, 7459), 1);
  assert.equal(tickIndexToHadithNumber(35, 36, 7459), 7459);
  const midJump = tickIndexToHadithNumber(18, 36, 7459);
  assert.ok(midJump > 3500 && midJump < 4200);
});

test('isLongHadithEntry detects long narrations without mutating text', () => {
  assert.equal(isLongHadithEntry('قصير', 'Court'), false);
  assert.equal(isLongHadithEntry('ح'.repeat(600), 'Court'), true);
  assert.equal(isLongHadithEntry('قصير', 'a'.repeat(600)), true);
});

test('formatHadithReferenceBadge, attribution, and clipboard cite exact upstream sources', () => {
  assert.equal(
    formatHadithReferenceBadge({ reference_book: 1, reference_hadith: 1, arabic_number: '8.01' }),
    'Livre 1 · Hadith 1 · n° 8.01'
  );
  assert.equal(
    formatHadithReferenceBadge({ reference_book: 0, reference_hadith: 3, arabic_number: null }),
    'Muqaddimah · Entrée 3'
  );

  assert.equal(
    getHadithAttributionLabel({ reference_book: 1, text_fr: 'Texte vérifié' }),
    'Arabe : Sunnah.com · FR : fawazahmed0 (fra-muslim) • Sahih'
  );
  assert.equal(
    getHadithAttributionLabel({
      reference_book: 5,
      text_fr: "D'après Abû Hurayrah...",
      source_fr: 'HadeethEnc.com (ID #3104)',
    }),
    'Arabe : Sunnah.com · FR : HadeethEnc.com (traduction humaine) • Sahih'
  );
  assert.equal(
    getHadithAttributionLabel({ reference_book: 0, text_fr: null }),
    'Muqaddimah (Introduction) • Source arabe vérifiée : Sunnah.com'
  );
  // Muqaddimah must never receive a blanket Sahih label
  assert.ok(!getHadithAttributionLabel({ reference_book: 0, text_fr: 'Texte' }).includes('Sahih'));

  const clip = formatHadithForClipboard(
    {
      hadith_number: 92,
      reference_book: 1,
      reference_hadith: 1,
      arabic_number: '8.01',
      text_ar: 'حَدَّثَنِي أَبُو خَيْثَمَةَ',
      text_fr: 'Rapporté par Yahya b. Ya’mur.',
    },
    { name_fr: 'Le Livre de la Foi', name_ar: 'كتاب الإيمان' }
  );
  assert.ok(clip.includes('Sahih Muslim — Le Livre de la Foi (كتاب الإيمان)'));
  assert.ok(clip.includes('حَدَّثَنِي أَبُو خَيْثَمَةَ'));
  assert.ok(clip.includes('Rapporté par Yahya b. Ya’mur.'));
  assert.ok(clip.includes('Sunnah.com'));
  assert.equal(
    getHadithAttributionLabel({
      reference_book: 1,
      text_fr: 'Texte vérifié Boukhari',
      source_fr: 'fawazahmed0/hadith-api@1:fra-bukhari',
    }),
    'Arabe : Sunnah.com · FR : fawazahmed0 (fra-bukhari) • Sahih'
  );
  const bukhariCfg = getVerifiedHadithCollectionConfig('bukhari');
  assert.equal(bukhariCfg.title, 'Sahih Al-Boukhari');
  assert.equal(bukhariCfg.apiBase, '/api/hadith/bukhari');
  assert.equal(bukhariCfg.defaultStartHadith, 1);

  const nawawiCfg = getVerifiedHadithCollectionConfig('nawawi');
  assert.equal(nawawiCfg.title, "Les 40 Hadiths d'An-Nawawi");
  assert.equal(nawawiCfg.apiBase, '/api/hadith/nawawi');
  assert.equal(nawawiCfg.defaultTotalHadiths, 42);
  const nawawiAttr = getHadithAttributionLabel(
    {
      reference_book: 1,
      text_fr: 'Il est rapporté...',
      source_fr: 'fawazahmed0/hadith-api@1:fra-nawawi',
    },
    'nawawi'
  );
  assert.equal(
    nawawiAttr,
    "Arabe : Sunnah.com · FR : fawazahmed0 (fra-nawawi) • Al-Arba'un An-Nawawiyya"
  );
  assert.ok(!nawawiAttr.includes('Sahih'));

  assert.ok(!clip.includes('Noor AI'));
});

test('error report validation, storage parsing, appending, and reviewer formatting', () => {
  assert.equal(validateHadithErrorReportMessage('   ').valid, false);
  assert.equal(validateHadithErrorReportMessage('abc').valid, false);
  const ok = validateHadithErrorReportMessage('  Coquille sur le nom du Compagnon  ');
  assert.equal(ok.valid, true);
  assert.equal(ok.trimmed, 'Coquille sur le nom du Compagnon');

  assert.deepEqual(parseStoredErrorReports('corrupted'), []);
  const stored = parseStoredErrorReports(
    JSON.stringify([
      {
        id: 'rep-1',
        hadith_number: 1343,
        reference_badge: 'Livre 5 · Hadith 190',
        chapter_name_fr: 'Le Livre des Mosquées et Lieux de Prière',
        category: 'typo',
        message: 'Mot manquant dans la phrase',
        source_fr: 'HadeethEnc.com (ID #3104)',
        created_at: '2026-12-05T16:30:00Z',
      },
      { id: 'bad', hadith_number: -5, category: 'invalid' },
    ])
  );
  assert.equal(stored.length, 1);
  assert.equal(stored[0].hadith_number, 1343);

  const appended = appendHadithErrorReport(stored, {
    ...stored[0],
    id: 'rep-2',
    hadith_number: 92,
  });
  assert.equal(appended.length, 2);
  assert.equal(appended[0].id, 'rep-2');

  const reviewerText = formatHadithErrorReportForReviewer(
    {
      hadith_number: 1343,
      reference_book: 5,
      reference_hadith: 190,
      arabic_number: null,
      text_ar: 'حَدَّثَنِي زُهَيْرُ بْنُ حَرْبٍ',
      text_fr: "D'après Abû Hurayrah...",
      text_en: 'Abu Huraira reported...',
      source_fr: 'HadeethEnc.com (ID #3104)',
    },
    { name_fr: 'Le Livre des Mosquées et Lieux de Prière', name_ar: 'كتاب المساجد' },
    'typo',
    'Vérifier la virgule après Takbîr'
  );
  assert.ok(reviewerText.includes('Hadith : #1343'));
  assert.ok(reviewerText.includes('HadeethEnc.com (ID #3104)'));
  assert.ok(reviewerText.includes('Vérifier la virgule après Takbîr'));
  assert.ok(reviewerText.includes('حَدَّثَنِي زُهَيْرُ بْنُ حَرْبٍ'));
});

test('storage parsers reject corrupted payloads and maintain deduplicated recents', () => {
  assert.deepEqual(parseStoredNumberList('not-json'), []);
  assert.deepEqual(parseStoredNumberList('[92, -1, 92, "x", 105]'), [92, 105]);
  assert.deepEqual(parseStoredNotesMap('{"92":"Note test","bad":"ignored"}'), {
    '92': 'Note test',
  });
  assert.deepEqual(recordRecentHadith([10, 92, 5], 92, 5), [92, 10, 5]);
});
