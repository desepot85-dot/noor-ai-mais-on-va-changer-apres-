import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import test from "node:test";
import assert from "node:assert/strict";
import { normalizeArabicForSearch } from "./hadith-canonical";
import {
  computeTafsirDatasetSha256,
  formatTafsirClipboard,
  getEntryTafsirAr,
  getEntryTafsirEn,
  isValidTafsirVolumeKey,
  searchVerifiedTafsirEntries,
  tafsirTickIndexToEntryIndex,
  validateVerifiedTafsirVolumeDataset,
  type VerifiedTafsirVolumeDataset,
} from "./tafsir-canonical";
import {
  getTafsirEntryByIndex,
  getTafsirVolumeOverview,
  searchTafsirVolume,
} from "./tafsir-repository";

function loadTafsirJsonFixture(fileName: string): VerifiedTafsirVolumeDataset {
  const basePath = path.resolve(process.cwd(), "data", fileName);
  const gzPath = `${basePath}.gz`;
  if (fs.existsSync(gzPath)) {
    return JSON.parse(
      zlib.gunzipSync(fs.readFileSync(gzPath)).toString("utf8")
    ) as VerifiedTafsirVolumeDataset;
  }
  assert.ok(fs.existsSync(basePath), `data/${fileName} (or .gz) must exist`);
  return JSON.parse(fs.readFileSync(basePath, "utf8")) as VerifiedTafsirVolumeDataset;
}

test("live data/tafsir_ibn_kathir_tome1 passes full canonical validation and SHA-256 parity with Python", () => {
  const dataset = loadTafsirJsonFixture("tafsir_ibn_kathir_tome1.json");

  const check = validateVerifiedTafsirVolumeDataset(dataset, 293);
  assert.equal(check.valid, true, check.reason);
  assert.equal(dataset.surahs.length, 2);
  assert.equal(dataset.entries.length, 293);
  assert.equal(dataset.audit.zero_ai_generation, true);
  assert.equal(dataset.audit.arabic_tashkil_coverage_pct, 100);
  assert.equal(
    computeTafsirDatasetSha256(dataset.entries),
    dataset.audit.dataset_sha256
  );

  // Spot-check Ayat Al-Kursi (2:255)
  const kursi = dataset.entries.find((e) => e.verse_key === "2:255");
  assert.ok(kursi, "Ayat Al-Kursi (2:255) must exist in Tome I");
  assert.equal(kursi.entry_index, 262);
  assert.ok(
    normalizeArabicForSearch(getEntryTafsirAr(kursi)).includes(
      normalizeArabicForSearch("آية الكرسي")
    )
  );
  assert.ok(getEntryTafsirEn(kursi).length > 5000);
  assert.ok(kursi.tafsir_fr_mukhtasar.length > 100);
});

test("searchVerifiedTafsirEntries finds exact verse_key 2:255, French keywords, and diacritic-free Arabic", () => {
  const dataset = loadTafsirJsonFixture("tafsir_ibn_kathir_tome1.json");
  const surahsById = new Map(dataset.surahs.map((s) => [s.surah_id, s]));

  const byKey = searchVerifiedTafsirEntries(dataset.entries, surahsById, "2:255");
  assert.equal(byKey.total, 1);
  assert.equal(byKey.results[0]?.verse_key, "2:255");

  const byArabic = searchVerifiedTafsirEntries(dataset.entries, surahsById, "آية الكرسي");
  assert.ok(byArabic.total >= 1);
  assert.ok(byArabic.results.some((r) => r.verse_key === "2:255"));

  const byFrench = searchVerifiedTafsirEntries(dataset.entries, surahsById, "basmalah");
  assert.ok(byFrench.total >= 1);
});

test("live data/tafsir_ibn_kathir_tome2..6 pass full canonical validation and SHA-256 parity with Python", () => {
  const specs = [
    { file: "tafsir_ibn_kathir_tome2.json", expected: 376, surahs: [3, 4], firstKey: "3:1", lastKey: "4:176" },
    { file: "tafsir_ibn_kathir_tome3.json", expected: 285, surahs: [5, 6], firstKey: "5:1", lastKey: "6:165" },
    { file: "tafsir_ibn_kathir_tome4.json", expected: 410, surahs: [7, 8, 9], firstKey: "7:1", lastKey: "9:129" },
    { file: "tafsir_ibn_kathir_tome5.json", expected: 886, surahs: [10, 11, 12, 13, 14, 15, 16, 17, 18], firstKey: "10:1", lastKey: "18:110" },
    { file: "tafsir_ibn_kathir_tome6.json", expected: 1159, surahs: [19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29], firstKey: "19:1", lastKey: "29:69" },
  ];

  for (const spec of specs) {
    const dataset = loadTafsirJsonFixture(spec.file);
    const check = validateVerifiedTafsirVolumeDataset(dataset, spec.expected);
    assert.equal(check.valid, true, `${spec.file}: ${check.reason}`);
    assert.deepEqual(
      dataset.surahs.map((s) => s.surah_id),
      spec.surahs
    );
    assert.equal(dataset.audit.zero_ai_generation, true);
    assert.equal(dataset.audit.arabic_tashkil_coverage_pct, 100);
    assert.equal(
      computeTafsirDatasetSha256(dataset.entries),
      dataset.audit.dataset_sha256
    );
    assert.equal(dataset.entries[0]?.verse_key, spec.firstKey);
    assert.equal(dataset.entries[dataset.entries.length - 1]?.verse_key, spec.lastKey);
  }
});

test("live Row 2 classical Tafsirs (Al-Jalalayn, As-Sa'di, Al-Qurtubi sharded, At-Tabari) pass full canonical validation and SHA-256 parity", () => {
  // 1. Tafsir Al-Jalalayn (114 surahs, 6,236 verses)
  const jalalayn = loadTafsirJsonFixture("tafsir_al_jalalayn.json");
  const cj = validateVerifiedTafsirVolumeDataset(jalalayn, 6236);
  assert.equal(cj.valid, true, cj.reason);
  assert.equal(jalalayn.surahs.length, 114);
  assert.equal(jalalayn.entries[0]?.verse_key, "1:1");
  assert.equal(jalalayn.entries[jalalayn.entries.length - 1]?.verse_key, "114:6");

  // 2. Tafsir As-Sa'di (114 surahs, 6,236 verses)
  const sadi = loadTafsirJsonFixture("tafsir_as_sadi.json");
  const cs = validateVerifiedTafsirVolumeDataset(sadi, 6236);
  assert.equal(cs.valid, true, cs.reason);
  assert.equal(sadi.surahs.length, 114);
  assert.equal(sadi.volume.has_english_edition, false);
  assert.equal(sadi.audit.zero_ai_generation, true);
  assert.equal(sadi.audit.arabic_grouped_empty_count, 30);

  // 3. Tafsir At-Tabari Anthologie (51 surahs, 1,163 verses)
  const tabari = loadTafsirJsonFixture("tafsir_at_tabari_anthologie.json");
  const ct = validateVerifiedTafsirVolumeDataset(tabari, 1163);
  assert.equal(ct.valid, true, ct.reason);
  assert.equal(tabari.surahs.length, 51);
  assert.equal(tabari.entries[0]?.verse_key, "1:1");
  assert.equal(tabari.entries[tabari.entries.length - 1]?.verse_key, "114:6");

  // 4. Tafsir Al-Qurtubi (sharded per surah: 114 surahs, 6,236 verses)
  const qOverview = getTafsirVolumeOverview("al-qurtubi");
  assert.equal(qOverview.surahs.length, 114);
  assert.equal(qOverview.volume.entries_count, 6236);
  assert.equal(qOverview.audit.zero_ai_generation, true);

  const qFirst = getTafsirEntryByIndex("al-qurtubi", 1);
  assert.ok(qFirst && qFirst.entry.verse_key === "1:1");
  assert.ok(getEntryTafsirAr(qFirst.entry).length > 500);

  const qKursi = getTafsirEntryByIndex("al-qurtubi", 262);
  assert.ok(qKursi && qKursi.entry.verse_key === "2:255");

  const qLast = getTafsirEntryByIndex("al-qurtubi", 6236);
  assert.ok(qLast && qLast.entry.verse_key === "114:6");

  const qSearch = searchTafsirVolume("al-qurtubi", "2:255");
  assert.equal(qSearch.total, 1);
  assert.equal(qSearch.results[0]?.verse_key, "2:255");
});

test("Tafsir helpers validate slugs, map ticks cleanly, and preserve transparent source attribution in clipboard", () => {
  assert.equal(isValidTafsirVolumeKey("ibn-kathir-tome-1"), true);
  assert.equal(isValidTafsirVolumeKey("ibn-kathir-tome-2"), true);
  assert.equal(isValidTafsirVolumeKey("ibn-kathir-tome-3"), true);
  assert.equal(isValidTafsirVolumeKey("ibn-kathir-tome-4"), true);
  assert.equal(isValidTafsirVolumeKey("ibn-kathir-tome-5"), true);
  assert.equal(isValidTafsirVolumeKey("ibn-kathir-tome-6"), true);
  assert.equal(isValidTafsirVolumeKey("al-jalalayn"), true);
  assert.equal(isValidTafsirVolumeKey("as-sadi"), true);
  assert.equal(isValidTafsirVolumeKey("al-qurtubi"), true);
  assert.equal(isValidTafsirVolumeKey("at-tabari"), true);
  assert.equal(isValidTafsirVolumeKey("invalid-slug"), false);

  assert.equal(tafsirTickIndexToEntryIndex(0, 64, 293), 1);
  assert.equal(tafsirTickIndexToEntryIndex(63, 64, 293), 293);

  const sampleText = formatTafsirClipboard(
    {
      entry_index: 1,
      surah_id: 1,
      ayah_number: 1,
      verse_key: "1:1",
      juz_number: 1,
      page_number: 1,
      verse_arabic: "بِسْمِ ٱللَّهِ",
      verse_french: "Au nom d'Allah",
      tafsir_ibn_kathir_ar: "تفسير ابن كثير",
      tafsir_ibn_kathir_en: "Ibn Kathir EN",
      tafsir_fr_mukhtasar: "Al-Mukhtasar FR",
    },
    null,
    "bilingual"
  );
  assert.ok(sampleText.includes("Al-Mukhtasar"));
  assert.ok(sampleText.includes("تفسير ابن كثير"));
});
