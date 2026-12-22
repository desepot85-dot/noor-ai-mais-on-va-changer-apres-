import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import {
  computeHadithDatasetSha256,
  normalizeArabicForSearch,
  normalizeLatinForSearch,
  parseBoundedPagination,
  searchVerifiedHadiths,
  validateVerifiedNawawi40Dataset,
  validateVerifiedSahihBukhariDataset,
  validateVerifiedSahihMuslimDataset,
  type SahihMuslimChapterRecord,
  type SahihMuslimHadithRecord,
  type VerifiedSahihMuslimDataset,
} from "./hadith-canonical";

test("normalizeArabicForSearch strips tashkil and normalizes Alef without altering originals", () => {
  const original = "إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ";
  const normalized = normalizeArabicForSearch(original);
  assert.equal(normalized, "انما الاعمال بالنيات");
  assert.equal(original, "إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ");
});

test("normalizeLatinForSearch folds French accents and casing cleanly", () => {
  assert.equal(
    normalizeLatinForSearch("Le Livre de la Foi — Évocation & Prière"),
    "le livre de la foi — evocation & priere"
  );
});

test("parseBoundedPagination clamps limits and rejects negative offsets", () => {
  assert.deepEqual(parseBoundedPagination(500, -5, 100, 25), { limit: 100, offset: 0 });
  assert.deepEqual(parseBoundedPagination(undefined, undefined, 100, 25), {
    limit: 25,
    offset: 0,
  });
  assert.deepEqual(parseBoundedPagination(10, 40, 100, 25), { limit: 10, offset: 40 });
});

test("searchVerifiedHadiths supports exact numbers, ref pairs, diacritic-free Arabic, and French", () => {
  const chapters = new Map<number, SahihMuslimChapterRecord>([
    [
      0,
      {
        chapter_number: 0,
        name_en: "Introduction",
        name_fr: "Introduction",
        name_ar: "المقدمة",
        hadithnumber_first: 1,
        hadithnumber_last: 1,
        arabicnumber_first: null,
        arabicnumber_last: null,
        hadith_count: 1,
        sunnah_cross_verified: true,
      },
    ],
    [
      1,
      {
        chapter_number: 1,
        name_en: "The Book of Faith",
        name_fr: "Le Livre de la Foi",
        name_ar: "كتاب الإيمان",
        hadithnumber_first: 2,
        hadithnumber_last: 2,
        arabicnumber_first: "8.01",
        arabicnumber_last: "8.01",
        hadith_count: 1,
        sunnah_cross_verified: true,
      },
    ],
  ]);

  const hadiths: SahihMuslimHadithRecord[] = [
    {
      hadith_number: 1,
      fawaz_hadith_number: 1,
      arabic_number: null,
      chapter_number: 0,
      reference_book: 0,
      reference_hadith: 1,
      text_ar: "وَحَدَّثَنَا أَبُو بَكْرِ بْنُ أَبِي شَيْبَةَ",
      text_fr: "Rapporté par Ali : ne mentez pas à mon sujet.",
      text_en: "Narrated Ali: Do not lie upon me.",
      has_tashkil: true,
      grades: [],
      sha256_ar: "a".repeat(64),
      sha256_fr: "b".repeat(64),
      source_ar: "AhmedBaset/hadith-json@main:muslim.json (Sunnah.com)",
      source_fr: "fawazahmed0/hadith-api@1:fra-muslim",
    },
    {
      hadith_number: 2,
      fawaz_hadith_number: 93,
      arabic_number: "8.01",
      chapter_number: 1,
      reference_book: 1,
      reference_hadith: 1,
      text_ar: "حَدَّثَنِي أَبُو خَيْثَمَةَ عَنِ الإِيمَانِ",
      text_fr: "Informe-moi au sujet de la foi (Iman).",
      text_en: "Inform me about Iman (faith).",
      has_tashkil: true,
      grades: [],
      sha256_ar: "c".repeat(64),
      sha256_fr: "d".repeat(64),
      source_ar: "AhmedBaset/hadith-json@main:muslim.json (Sunnah.com)",
      source_fr: "fawazahmed0/hadith-api@1:fra-muslim",
    },
  ];

  const byRef = searchVerifiedHadiths(hadiths, chapters, "1:1");
  assert.equal(byRef.total, 1);
  assert.equal(byRef.results[0].hadith.hadith_number, 2);
  assert.equal(byRef.results[0].matched_field, "number");

  const byArNum = searchVerifiedHadiths(hadiths, chapters, "8");
  assert.equal(byArNum.total, 1);
  assert.equal(byArNum.results[0].hadith.hadith_number, 2);

  const byArNoTashkil = searchVerifiedHadiths(hadiths, chapters, "الايمان");
  assert.equal(byArNoTashkil.total, 1);
  assert.equal(byArNoTashkil.results[0].matched_field, "arabic");

  const byFrench = searchVerifiedHadiths(hadiths, chapters, "mentez");
  assert.equal(byFrench.total, 1);
  assert.equal(byFrench.results[0].matched_field, "french");
});

function readHadithFixture(fileName: string): VerifiedSahihMuslimDataset {
  const basePath = path.resolve(process.cwd(), "data", fileName);
  const gzPath = `${basePath}.gz`;
  if (fs.existsSync(gzPath)) {
    return JSON.parse(
      zlib.gunzipSync(fs.readFileSync(gzPath)).toString("utf8")
    ) as VerifiedSahihMuslimDataset;
  }
  assert.equal(fs.existsSync(basePath), true, `data/${fileName} (or .gz) must exist on disk`);
  return JSON.parse(fs.readFileSync(basePath, "utf8")) as VerifiedSahihMuslimDataset;
}

test("live data/sahih_muslim.json passes full canonical validation and SHA-256 parity with Python", () => {
  const parsed = readHadithFixture("sahih_muslim.json");
  const validation = validateVerifiedSahihMuslimDataset(parsed);
  assert.equal(validation.valid, true, validation.reason);
  assert.equal(parsed.chapters.length, 57);
  assert.equal(parsed.hadiths.length, 7459);
  assert.equal(parsed.audit.tashkil_coverage_pct, 100);
  assert.equal(parsed.audit.utf8_replacement_chars, 0);
  assert.equal(parsed.audit.sunnah_intro_verified_count, 91);
  assert.equal(parsed.audit.sunnah_cross_verified_books, 57);

  // Verify tamper detection catches a single altered character
  const tampered: VerifiedSahihMuslimDataset = {
    ...parsed,
    hadiths: [
      { ...parsed.hadiths[0], text_ar: `${parsed.hadiths[0].text_ar} ` },
      ...parsed.hadiths.slice(1),
    ],
  };
  assert.notEqual(
    computeHadithDatasetSha256(tampered.hadiths),
    parsed.audit.dataset_sha256
  );
  assert.equal(validateVerifiedSahihMuslimDataset(tampered).valid, false);
});

test("live data/sahih_bukhari.json passes full canonical validation and SHA-256 parity with Python", () => {
  const parsed = readHadithFixture("sahih_bukhari.json");
  const validation = validateVerifiedSahihBukhariDataset(parsed);
  assert.equal(validation.valid, true, validation.reason);
  assert.equal(parsed.chapters.length, 97);
  assert.equal(parsed.hadiths.length, 7277);
  assert.equal(parsed.audit.tashkil_coverage_pct, 100);
  assert.equal(parsed.audit.french_coverage_pct, 100);
  assert.equal(parsed.audit.utf8_replacement_chars, 0);
  assert.equal(parsed.audit.sunnah_cross_verified_books, 97);

  // Verify Book 1 Hadith 1 (Intentions) & resolved Book 61:137/138 swap
  assert.ok(parsed.hadiths[0].text_ar.includes("الأَعْمَالُ بِالنِّيَّاتِ") || parsed.hadiths[0].text_ar.includes("الْأَعْمَالُ بِالنِّيَّاتِ"));
  const h61_137 = parsed.hadiths.find((h) => h.reference_book === 61 && h.reference_hadith === 137);
  const h61_138 = parsed.hadiths.find((h) => h.reference_book === 61 && h.reference_hadith === 138);
  assert.ok(h61_137?.text_fr?.includes("Abdullah"));
  assert.ok(h61_138?.text_fr?.includes("Abu `Uthman") || h61_138?.text_fr?.includes("Gabriel"));

  // Tamper detection catches single character alteration
  const tampered: VerifiedSahihMuslimDataset = {
    ...parsed,
    hadiths: [
      { ...parsed.hadiths[0], text_ar: `${parsed.hadiths[0].text_ar} ` },
      ...parsed.hadiths.slice(1),
    ],
  };
  assert.equal(validateVerifiedSahihBukhariDataset(tampered).valid, false);
});

test("live data/nawawi40.json passes full canonical validation and SHA-256 parity with Python", () => {
  const jsonPath = path.resolve(process.cwd(), "data", "nawawi40.json");
  assert.equal(fs.existsSync(jsonPath), true, "data/nawawi40.json must exist on disk");

  const parsed = JSON.parse(fs.readFileSync(jsonPath, "utf8")) as VerifiedSahihMuslimDataset;
  const validation = validateVerifiedNawawi40Dataset(parsed);
  assert.equal(validation.valid, true, validation.reason);
  assert.equal(parsed.chapters.length, 1);
  assert.equal(parsed.hadiths.length, 42);
  assert.equal(parsed.audit.tashkil_coverage_pct, 100);
  assert.equal(parsed.audit.french_coverage_pct, 100);
  assert.equal(parsed.audit.utf8_replacement_chars, 0);
  assert.equal(parsed.audit.sunnah_intro_verified_count, 42);
  assert.ok(normalizeArabicForSearch(parsed.hadiths[0].text_ar).includes("الاعمال بالنيات"));
  assert.ok(parsed.hadiths[41].text_fr?.includes("Anas"));

  const tampered: VerifiedSahihMuslimDataset = {
    ...parsed,
    hadiths: [
      { ...parsed.hadiths[0], text_ar: `${parsed.hadiths[0].text_ar} ` },
      ...parsed.hadiths.slice(1),
    ],
  };
  assert.equal(validateVerifiedNawawi40Dataset(tampered).valid, false);
});
