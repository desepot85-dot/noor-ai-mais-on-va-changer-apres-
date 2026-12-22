import crypto from "node:crypto";

export const SAHIH_MUSLIM_MIN_CHAPTERS = 54;
export const SAHIH_MUSLIM_MIN_HADITHS = 7400;
export const SAHIH_MUSLIM_BOOK_NAME_EN = "Sahih Muslim";
export const SAHIH_MUSLIM_BOOK_NAME_FR = "Sahih Muslim";
export const SAHIH_MUSLIM_BOOK_NAME_AR = "صحيح مسلم";

export const SAHIH_BUKHARI_MIN_CHAPTERS = 97;
export const SAHIH_BUKHARI_MIN_HADITHS = 7200;
export const SAHIH_BUKHARI_BOOK_NAME_EN = "Sahih al-Bukhari";
export const SAHIH_BUKHARI_BOOK_NAME_FR = "Sahih Al-Boukhari";
export const SAHIH_BUKHARI_BOOK_NAME_AR = "صحيح البخاري";

export const NAWAWI_40_EXPECTED_CHAPTERS = 1;
export const NAWAWI_40_EXPECTED_HADITHS = 42;
export const NAWAWI_40_BOOK_NAME_EN = "Forty Hadith of an-Nawawi";
export const NAWAWI_40_BOOK_NAME_FR = "Les 40 Hadiths de l'Imam An-Nawawi";
export const NAWAWI_40_BOOK_NAME_AR = "الأربعون النووية";

export interface SahihMuslimBookMeta {
  id: number;
  name_en: string;
  name_fr: string;
  name_ar: string;
  total_chapters: number;
  total_hadiths: number;
}

export interface SahihMuslimSources {
  arabic_and_canonical_spine: string;
  french_edition: string;
  reference_index: string;
  arabic_cross_check: string;
  sunnah_books_cross_check: string;
  sunnah_intro_cross_check: string;
  zero_ai_generation: boolean;
}

export interface SahihMuslimChapterRecord {
  chapter_number: number;
  name_en: string;
  name_fr: string;
  name_ar: string;
  hadithnumber_first: number;
  hadithnumber_last: number;
  arabicnumber_first: string | null;
  arabicnumber_last: string | null;
  hadith_count: number;
  sunnah_cross_verified: boolean;
}

export interface SahihMuslimHadithRecord {
  hadith_number: number;
  fawaz_hadith_number: number | null;
  arabic_number: string | null;
  chapter_number: number;
  reference_book: number;
  reference_hadith: number;
  text_ar: string;
  text_fr: string | null;
  text_en: string | null;
  has_tashkil: boolean;
  grades: unknown[];
  sha256_ar: string;
  sha256_fr: string | null;
  source_ar: string;
  source_fr: string | null;
}

export interface SahihMuslimAuditSummary {
  ingested_at: string;
  status: string;
  zero_ai_generation: boolean;
  total_chapters: number;
  canonical_kitab_count_excluding_intro: number;
  total_hadiths: number;
  hadiths_with_arabic: number;
  hadiths_with_french: number;
  hadiths_with_english: number;
  hadiths_arabic_only: number;
  arabic_coverage_pct: number;
  french_coverage_pct: number;
  tashkil_verified_count: number;
  tashkil_coverage_pct: number;
  utf8_replacement_chars: number;
  sunnah_cross_verified_books: number;
  sunnah_intro_verified_count: number;
  fawaz_cross_matched_count: number;
  arabic_numbers_mapped_count: number;
  untranslated_french_references: string[];
  dataset_sha256: string;
  sha256_ahmedbaset_json: string;
  sha256_info_json: string;
  sha256_ara_json: string;
  sha256_fra_json: string;
}

export interface VerifiedSahihMuslimDataset {
  book: SahihMuslimBookMeta;
  sources: SahihMuslimSources;
  audit: SahihMuslimAuditSummary;
  chapters: SahihMuslimChapterRecord[];
  hadiths: SahihMuslimHadithRecord[];
}

export interface HadithSearchResultItem {
  hadith: SahihMuslimHadithRecord;
  chapter_name_fr: string;
  chapter_name_ar: string;
  chapter_name_en: string;
  matched_field: "number" | "arabic" | "french" | "english" | "chapter";
}

const ARABIC_DIACRITICS_RE = /[\u064B-\u065F\u0670\u0640]/g;
const ARABIC_ALEF_RE = /[\u0622\u0623\u0625\u0671]/g;

/**
 * Strips Arabic tashkil/harakat and normalizes Alef variants strictly for
 * search matching. Never alters stored verbatim Arabic text.
 */
export function normalizeArabicForSearch(input: string): string {
  return input
    .replace(ARABIC_DIACRITICS_RE, "")
    .replace(ARABIC_ALEF_RE, "\u0627")
    .replace(/\u0649/g, "\u064A")
    .replace(/\u0629/g, "\u0647")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeLatinForSearch(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Deterministic SHA-256 digest matching scripts/import_sahih_muslim.py
 * (`compute_dataset_sha256`) byte-for-byte.
 */
export function computeHadithDatasetSha256(
  hadiths: readonly SahihMuslimHadithRecord[]
): string {
  const hash = crypto.createHash("sha256");
  for (const h of hadiths) {
    hash.update(
      `${h.hadith_number}|${h.reference_book}:${h.reference_hadith}|${h.text_ar}|${h.text_fr ?? ""}\n`,
      "utf8"
    );
  }
  return hash.digest("hex");
}

export function validateVerifiedSahihMuslimDataset(
  dataset: VerifiedSahihMuslimDataset
): { valid: boolean; reason?: string } {
  if (!dataset || typeof dataset !== "object") {
    return { valid: false, reason: "Dataset payload is missing or malformed." };
  }
  if (!Array.isArray(dataset.chapters) || dataset.chapters.length < SAHIH_MUSLIM_MIN_CHAPTERS) {
    return {
      valid: false,
      reason: `Expected at least ${SAHIH_MUSLIM_MIN_CHAPTERS} chapters, found ${dataset.chapters?.length ?? 0}.`,
    };
  }
  if (!Array.isArray(dataset.hadiths) || dataset.hadiths.length < SAHIH_MUSLIM_MIN_HADITHS) {
    return {
      valid: false,
      reason: `Expected at least ${SAHIH_MUSLIM_MIN_HADITHS} hadiths, found ${dataset.hadiths?.length ?? 0}.`,
    };
  }
  if (!dataset.audit?.zero_ai_generation) {
    return { valid: false, reason: "Dataset missing zero_ai_generation attestation." };
  }
  if (dataset.audit.utf8_replacement_chars !== 0) {
    return { valid: false, reason: "Dataset contains UTF-8 replacement corruption." };
  }
  const computed = computeHadithDatasetSha256(dataset.hadiths);
  if (computed !== dataset.audit.dataset_sha256) {
    return { valid: false, reason: "Dataset SHA-256 digest mismatch." };
  }
  return { valid: true };
}

export function validateVerifiedSahihBukhariDataset(
  dataset: VerifiedSahihMuslimDataset
): { valid: boolean; reason?: string } {
  if (!dataset || typeof dataset !== "object") {
    return { valid: false, reason: "Dataset payload is missing or malformed." };
  }
  if (!Array.isArray(dataset.chapters) || dataset.chapters.length < SAHIH_BUKHARI_MIN_CHAPTERS) {
    return {
      valid: false,
      reason: `Expected at least ${SAHIH_BUKHARI_MIN_CHAPTERS} chapters, found ${dataset.chapters?.length ?? 0}.`,
    };
  }
  if (!Array.isArray(dataset.hadiths) || dataset.hadiths.length < SAHIH_BUKHARI_MIN_HADITHS) {
    return {
      valid: false,
      reason: `Expected at least ${SAHIH_BUKHARI_MIN_HADITHS} hadiths, found ${dataset.hadiths?.length ?? 0}.`,
    };
  }
  if (!dataset.audit?.zero_ai_generation) {
    return { valid: false, reason: "Dataset missing zero_ai_generation attestation." };
  }
  if (dataset.audit.utf8_replacement_chars !== 0) {
    return { valid: false, reason: "Dataset contains UTF-8 replacement corruption." };
  }
  const computed = computeHadithDatasetSha256(dataset.hadiths);
  if (computed !== dataset.audit.dataset_sha256) {
    return { valid: false, reason: "Dataset SHA-256 digest mismatch." };
  }
  return { valid: true };
}

export function validateVerifiedNawawi40Dataset(
  dataset: VerifiedSahihMuslimDataset
): { valid: boolean; reason?: string } {
  if (!dataset || typeof dataset !== "object") {
    return { valid: false, reason: "Dataset payload is missing or malformed." };
  }
  if (!Array.isArray(dataset.chapters) || dataset.chapters.length !== NAWAWI_40_EXPECTED_CHAPTERS) {
    return {
      valid: false,
      reason: `Expected ${NAWAWI_40_EXPECTED_CHAPTERS} chapter, found ${dataset.chapters?.length ?? 0}.`,
    };
  }
  if (!Array.isArray(dataset.hadiths) || dataset.hadiths.length !== NAWAWI_40_EXPECTED_HADITHS) {
    return {
      valid: false,
      reason: `Expected ${NAWAWI_40_EXPECTED_HADITHS} hadiths, found ${dataset.hadiths?.length ?? 0}.`,
    };
  }
  if (!dataset.audit?.zero_ai_generation) {
    return { valid: false, reason: "Dataset missing zero_ai_generation attestation." };
  }
  if (dataset.audit.utf8_replacement_chars !== 0) {
    return { valid: false, reason: "Dataset contains UTF-8 replacement corruption." };
  }
  const computed = computeHadithDatasetSha256(dataset.hadiths);
  if (computed !== dataset.audit.dataset_sha256) {
    return { valid: false, reason: "Dataset SHA-256 digest mismatch." };
  }
  return { valid: true };
}

export function parseBoundedPagination(
  rawLimit: number | undefined,
  rawOffset: number | undefined,
  maxLimit = 100,
  defaultLimit = 25
): { limit: number; offset: number } {
  const limit =
    typeof rawLimit === "number" && Number.isInteger(rawLimit) && rawLimit >= 1
      ? Math.min(rawLimit, maxLimit)
      : defaultLimit;
  const offset =
    typeof rawOffset === "number" && Number.isInteger(rawOffset) && rawOffset >= 0
      ? rawOffset
      : 0;
  return { limit, offset };
}

export function searchVerifiedHadiths(
  hadiths: readonly SahihMuslimHadithRecord[],
  chaptersByNumber: ReadonlyMap<number, SahihMuslimChapterRecord>,
  rawQuery: string,
  options?: { chapterNumber?: number; limit?: number; offset?: number }
): { total: number; results: HadithSearchResultItem[] } {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return { total: 0, results: [] };
  }

  const { limit, offset } = parseBoundedPagination(options?.limit, options?.offset, 100, 25);
  const chapterFilter =
    typeof options?.chapterNumber === "number" && Number.isInteger(options.chapterNumber)
      ? options.chapterNumber
      : null;

  const isNumericQuery = /^\d+(\.\d+)?$/.test(trimmed);
  const isRefPairQuery = /^(\d+):(\d+)$/.exec(trimmed);
  const queryArNorm = normalizeArabicForSearch(trimmed);
  const queryLatNorm = normalizeLatinForSearch(trimmed);
  const hasArabicChars = /[\u0600-\u06FF]/.test(trimmed);

  const matches: HadithSearchResultItem[] = [];

  for (const h of hadiths) {
    if (chapterFilter !== null && h.chapter_number !== chapterFilter) {
      continue;
    }

    const chapter = chaptersByNumber.get(h.chapter_number);
    const chFr = chapter?.name_fr ?? `Livre ${h.chapter_number}`;
    const chAr = chapter?.name_ar ?? "";
    const chEn = chapter?.name_en ?? `Book ${h.chapter_number}`;

    let matchedField: HadithSearchResultItem["matched_field"] | null = null;

    if (isRefPairQuery) {
      const targetBook = Number.parseInt(isRefPairQuery[1], 10);
      const targetHadith = Number.parseInt(isRefPairQuery[2], 10);
      if (h.reference_book === targetBook && h.reference_hadith === targetHadith) {
        matchedField = "number";
      }
    } else if (isNumericQuery) {
      if (
        String(h.hadith_number) === trimmed ||
        (h.fawaz_hadith_number !== null && String(h.fawaz_hadith_number) === trimmed) ||
        (h.arabic_number !== null &&
          (h.arabic_number === trimmed || h.arabic_number.startsWith(`${trimmed}.`)))
      ) {
        matchedField = "number";
      }
    }

    if (!matchedField && hasArabicChars && queryArNorm.length > 0) {
      if (normalizeArabicForSearch(h.text_ar).includes(queryArNorm)) {
        matchedField = "arabic";
      } else if (normalizeArabicForSearch(chAr).includes(queryArNorm)) {
        matchedField = "chapter";
      }
    }

    if (!matchedField && !hasArabicChars && queryLatNorm.length > 0) {
      if (h.text_fr && normalizeLatinForSearch(h.text_fr).includes(queryLatNorm)) {
        matchedField = "french";
      } else if (h.text_en && normalizeLatinForSearch(h.text_en).includes(queryLatNorm)) {
        matchedField = "english";
      } else if (
        normalizeLatinForSearch(chFr).includes(queryLatNorm) ||
        normalizeLatinForSearch(chEn).includes(queryLatNorm)
      ) {
        matchedField = "chapter";
      }
    }

    if (matchedField) {
      matches.push({
        hadith: h,
        chapter_name_fr: chFr,
        chapter_name_ar: chAr,
        chapter_name_en: chEn,
        matched_field: matchedField,
      });
    }
  }

  return {
    total: matches.length,
    results: matches.slice(offset, offset + limit),
  };
}
