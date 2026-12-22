import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

import {
  HISN_VOLUME_SLUGS,
  type VerifiedHisnDataset,
  computeHisnDatasetSha256,
  searchVerifiedHisnEntries,
  validateVerifiedHisnDataset,
} from './hisn-canonical';
import {
  formatHisnClipboardText,
  hisnEntryToActiveTick,
  hisnTickToEntryIndex,
  parseStoredHisnNotes,
  parseStoredHisnNumberList,
} from './hisn-reader-logic';

function loadLiveHisnDataset(): VerifiedHisnDataset {
  const gzPath = path.resolve(process.cwd(), 'data/hisn_al_muslim.json.gz');
  assert.ok(fs.existsSync(gzPath), 'data/hisn_al_muslim.json.gz must exist');
  const raw = zlib.gunzipSync(fs.readFileSync(gzPath)).toString('utf8');
  return JSON.parse(raw) as VerifiedHisnDataset;
}

test('live data/hisn_al_muslim.json.gz passes full canonical validation and SHA-256 parity with Python', () => {
  const dataset = loadLiveHisnDataset();
  const report = validateVerifiedHisnDataset(dataset);
  assert.equal(report.ok, true, `Validation errors: ${report.errors.join('; ')}`);
  assert.equal(report.volumesCount, 6);
  assert.equal(report.chaptersCount, 133);
  assert.equal(report.entriesCount, 283);
  assert.equal(dataset.audit.zero_ai_generation, true);
  assert.equal(dataset.audit.arabic_coverage_pct, 100);
  assert.equal(dataset.audit.french_coverage_pct, 100);
  assert.equal(dataset.audit.transliteration_coverage_pct, 100);
  assert.equal(
    computeHisnDatasetSha256(dataset.entries),
    dataset.audit.dataset_sha256
  );

  const slugs = dataset.volumes.map((v) => v.slug);
  assert.deepEqual(slugs, [...HISN_VOLUME_SLUGS]);
});

test('searchVerifiedHisnEntries finds morning/evening dhikr in French, Arabic, transliteration, and canonical number', () => {
  const dataset = loadLiveHisnDataset();
  const morningEntries = dataset.entries.filter(
    (e) => e.volume_slug === 'hisn-matin-soir'
  );
  assert.ok(morningEntries.length >= 40);

  const byFrench = searchVerifiedHisnEntries(morningEntries, 'Trone', 10);
  assert.ok(byFrench.length >= 1, 'Expected French accent-insensitive match for Trône');

  const byArabic = searchVerifiedHisnEntries(morningEntries, 'اصبحنا', 10);
  assert.ok(byArabic.length >= 1, 'Expected Arabic diacritic-free match for أصبحنا');

  const byNum = searchVerifiedHisnEntries(morningEntries, '92', 5);
  assert.ok(byNum.some((h) => h.canonical_number === 92));
});

test('Hisn reader logic maps ticks deterministically, preserves citations in clipboard, and sanitizes storage', () => {
  assert.equal(hisnTickToEntryIndex(0, 24, 24), 1);
  assert.equal(hisnTickToEntryIndex(23, 24, 24), 24);
  assert.equal(hisnEntryToActiveTick(1, 24, 24), 0);
  assert.equal(hisnEntryToActiveTick(24, 24, 24), 23);

  const dataset = loadLiveHisnDataset();
  const vol = dataset.volumes[0];
  const entry = dataset.entries[0];
  const clip = formatHisnClipboardText(entry, vol);
  assert.ok(clip.includes(entry.text_ar));
  assert.ok(clip.includes(entry.text_fr));
  assert.ok(clip.includes(vol.attribution_line));

  assert.deepEqual(parseStoredHisnNumberList('[1, 2, 2, -5, "bad", 7]'), [1, 2, 7]);
  assert.deepEqual(parseStoredHisnNumberList('invalid-json'), []);
  assert.deepEqual(parseStoredHisnNotes('{"1":"Note utile","bad":"x","2":""}'), {
    1: 'Note utile',
  });
});
