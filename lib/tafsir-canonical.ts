import crypto from "node:crypto";
import {
  normalizeArabicForSearch,
  normalizeLatinForSearch,
  parseBoundedPagination,
} from "./hadith-canonical";
import {
  formatTafsirClipboard,
  getEntryTafsirAr,
  getEntryTafsirEn,
  resolveTafsirDisplayMeta,
  tafsirTickIndexToEntryIndex,
  type TafsirDisplayMeta,
  type TafsirEntryRecord,
  type TafsirLanguageView,
  type TafsirSearchResultItem,
  type TafsirSurahRecord,
  type TafsirVolumeKey,
  type TafsirVolumeMeta,
} from "./tafsir-reader-logic";

export {
  formatTafsirClipboard,
  getEntryTafsirAr,
  getEntryTafsirEn,
  resolveTafsirDisplayMeta,
  tafsirTickIndexToEntryIndex,
  type TafsirDisplayMeta,
  type TafsirEntryRecord,
  type TafsirLanguageView,
  type TafsirSearchResultItem,
  type TafsirSurahRecord,
  type TafsirVolumeKey,
  type TafsirVolumeMeta,
};

export interface TafsirAuditSummary {
  status: string;
  ingested_at: string;
  zero_ai_generation: boolean;
  surahs_count: number;
  entries_count: number;
  arabic_ibn_kathir_coverage_pct?: number;
  english_ibn_kathir_coverage_pct?: number;
  arabic_coverage_pct?: number;
  arabic_fallback_verses_used?: number;
  arabic_grouped_empty_count?: number;
  english_coverage_pct?: number;
  french_mukhtasar_coverage_pct: number;
  arabic_tashkil_coverage_pct: number;
  replacement_char_count: number;
  dataset_sha256: string;
}

export interface TafsirSourcesMeta {
  quran_verses: { name: string; path: string };
  tafsir_ibn_kathir_ar?: { name: string; upstream: string; url_pattern: string };
  tafsir_ibn_kathir_en?: { name: string; upstream: string; url_pattern: string };
  tafsir_ar?: { name: string; upstream: string; url_pattern: string };
  tafsir_en?: { name: string; upstream: string; url_pattern: string };
  tafsir_fr_mukhtasar: {
    name: string;
    upstream: string;
    url_pattern: string;
    attribution_note: string;
  };
}

export interface VerifiedTafsirVolumeDataset {
  volume: TafsirVolumeMeta;
  sources: TafsirSourcesMeta;
  audit: TafsirAuditSummary;
  surahs: TafsirSurahRecord[];
  entries: TafsirEntryRecord[];
}

export interface VerifiedShardedPartMeta {
  part_id: number;
  file: string;
  start_surah: number;
  end_surah: number;
  start_entry_index: number;
  end_entry_index: number;
  entries_count: number;
  part_sha256: string;
}

export interface VerifiedShardedTafsirManifest {
  storage_format: "sharded_by_surah_v1" | "sharded_by_parts_v1";
  volume: TafsirVolumeMeta;
  sources: TafsirSourcesMeta;
  audit: TafsirAuditSummary;
  surahs: TafsirSurahRecord[];
  parts?: VerifiedShardedPartMeta[];
}

export interface VerifiedShardedTafsirSurah {
  surah_id: number;
  surah_sha256: string;
  entries: TafsirEntryRecord[];
}

export interface VerifiedShardedTafsirPart {
  part_id: number;
  start_surah: number;
  end_surah: number;
  entries_count: number;
  part_sha256: string;
  entries: TafsirEntryRecord[];
}

const VALID_TAFSIR_VOLUME_KEYS: ReadonlySet<string> = new Set<TafsirVolumeKey>([
  "ibn-kathir-tome-1",
  "ibn-kathir-tome-2",
  "ibn-kathir-tome-3",
  "ibn-kathir-tome-4",
  "ibn-kathir-tome-5",
  "ibn-kathir-tome-6",
  "al-jalalayn",
  "as-sadi",
  "al-qurtubi",
  "at-tabari",
]);

export function isValidTafsirVolumeKey(value: string): value is TafsirVolumeKey {
  return VALID_TAFSIR_VOLUME_KEYS.has(value);
}

/**
 * Deterministic SHA-256 over all canonical Tafsir entries sorted by (surah_id, ayah_number).
 * Exact byte-for-byte parity with Python importers.
 */
export function computeTafsirDatasetSha256(entries: TafsirEntryRecord[]): string {
  const ordered = [...entries].sort((a, b) =>
    a.surah_id !== b.surah_id
      ? a.surah_id - b.surah_id
      : a.ayah_number - b.ayah_number
  );
  const hash = crypto.createHash("sha256");
  for (const e of ordered) {
    const ar = getEntryTafsirAr(e);
    const en = getEntryTafsirEn(e);
    const line =
      `${e.entry_index}|${e.verse_key}|${e.surah_id}|${e.ayah_number}|` +
      `${e.verse_arabic}|${e.verse_french}|` +
      `${ar}|${en}|` +
      `${e.tafsir_fr_mukhtasar}\n`;
    hash.update(line, "utf8");
  }
  return hash.digest("hex");
}

export function validateVerifiedTafsirVolumeDataset(
  dataset: VerifiedTafsirVolumeDataset,
  expectedEntriesCount?: number
): { valid: boolean; reason?: string } {
  if (!dataset || !dataset.volume || !dataset.audit) {
    return { valid: false, reason: "Missing top-level volume or audit metadata" };
  }
  if (!dataset.audit.zero_ai_generation) {
    return { valid: false, reason: "zero_ai_generation must be true" };
  }
  if (!Array.isArray(dataset.surahs) || dataset.surahs.length === 0) {
    return { valid: false, reason: "No surahs found" };
  }
  if (!Array.isArray(dataset.entries) || dataset.entries.length === 0) {
    return { valid: false, reason: "No tafsir entries found" };
  }
  if (
    expectedEntriesCount !== undefined &&
    dataset.entries.length !== expectedEntriesCount
  ) {
    return {
      valid: false,
      reason: `Expected ${expectedEntriesCount} entries, got ${dataset.entries.length}`,
    };
  }
  const requireEnglish = dataset.volume.has_english_edition !== false;
  const expectedGroupedEmptyAr = dataset.audit.arabic_grouped_empty_count ?? 0;
  let actualEmptyAr = 0;

  for (const e of dataset.entries) {
    const ar = getEntryTafsirAr(e);
    const en = getEntryTafsirEn(e);
    if (!ar.trim()) {
      actualEmptyAr += 1;
    }
    if (
      !e.verse_arabic.trim() ||
      !e.verse_french.trim() ||
      (expectedGroupedEmptyAr === 0 && !ar.trim()) ||
      (requireEnglish && !en.trim()) ||
      !e.tafsir_fr_mukhtasar.trim()
    ) {
      return { valid: false, reason: `Empty verified field at ${e.verse_key}` };
    }
    if (
      e.verse_arabic.includes("\ufffd") ||
      e.verse_french.includes("\ufffd") ||
      ar.includes("\ufffd") ||
      en.includes("\ufffd") ||
      e.tafsir_fr_mukhtasar.includes("\ufffd")
    ) {
      return { valid: false, reason: `Replacement character found at ${e.verse_key}` };
    }
  }
  if (actualEmptyAr !== expectedGroupedEmptyAr) {
    return {
      valid: false,
      reason: `Grouped empty Arabic count mismatch: actual ${actualEmptyAr} vs audited ${expectedGroupedEmptyAr}`,
    };
  }
  const actualSha = computeTafsirDatasetSha256(dataset.entries);
  if (actualSha !== dataset.audit.dataset_sha256) {
    return {
      valid: false,
      reason: `SHA-256 mismatch: computed ${actualSha} vs audit ${dataset.audit.dataset_sha256}`,
    };
  }
  return { valid: true };
}

export function validateVerifiedShardedSurahFile(
  surahFile: VerifiedShardedTafsirSurah,
  expectedSurahRecord: TafsirSurahRecord,
  requireEnglish: boolean
): { valid: boolean; reason?: string } {
  if (!surahFile || !Array.isArray(surahFile.entries)) {
    return { valid: false, reason: "Invalid sharded surah payload" };
  }
  if (surahFile.surah_id !== expectedSurahRecord.surah_id) {
    return {
      valid: false,
      reason: `Surah ID mismatch: got ${surahFile.surah_id}, expected ${expectedSurahRecord.surah_id}`,
    };
  }
  if (surahFile.entries.length !== expectedSurahRecord.verses_count) {
    return {
      valid: false,
      reason: `Surah ${surahFile.surah_id} expected ${expectedSurahRecord.verses_count} entries, got ${surahFile.entries.length}`,
    };
  }
  for (const e of surahFile.entries) {
    const ar = getEntryTafsirAr(e);
    const en = getEntryTafsirEn(e);
    if (
      !e.verse_arabic.trim() ||
      !e.verse_french.trim() ||
      !ar.trim() ||
      (requireEnglish && !en.trim()) ||
      !e.tafsir_fr_mukhtasar.trim()
    ) {
      return { valid: false, reason: `Empty verified field at ${e.verse_key}` };
    }
    if (
      e.verse_arabic.includes("\ufffd") ||
      e.verse_french.includes("\ufffd") ||
      ar.includes("\ufffd") ||
      en.includes("\ufffd") ||
      e.tafsir_fr_mukhtasar.includes("\ufffd")
    ) {
      return { valid: false, reason: `Replacement character found at ${e.verse_key}` };
    }
  }
  const actualSha = computeTafsirDatasetSha256(surahFile.entries);
  if (
    actualSha !== surahFile.surah_sha256 ||
    (expectedSurahRecord.surah_sha256 && actualSha !== expectedSurahRecord.surah_sha256)
  ) {
    return {
      valid: false,
      reason: `Surah ${surahFile.surah_id} SHA-256 mismatch: computed ${actualSha}`,
    };
  }
  return { valid: true };
}

export function validateVerifiedShardedPartFile(
  partFile: VerifiedShardedTafsirPart,
  expectedPart: VerifiedShardedPartMeta,
  requireEnglish: boolean
): { valid: boolean; reason?: string } {
  if (!partFile || !Array.isArray(partFile.entries)) {
    return { valid: false, reason: "Invalid sharded part payload" };
  }
  if (partFile.part_id !== expectedPart.part_id) {
    return {
      valid: false,
      reason: `Part ID mismatch: got ${partFile.part_id}, expected ${expectedPart.part_id}`,
    };
  }
  if (partFile.entries.length !== expectedPart.entries_count) {
    return {
      valid: false,
      reason: `Part ${partFile.part_id} expected ${expectedPart.entries_count} entries, got ${partFile.entries.length}`,
    };
  }
  for (const e of partFile.entries) {
    const ar = getEntryTafsirAr(e);
    const en = getEntryTafsirEn(e);
    if (
      !e.verse_arabic.trim() ||
      !e.verse_french.trim() ||
      !ar.trim() ||
      (requireEnglish && !en.trim()) ||
      !e.tafsir_fr_mukhtasar.trim()
    ) {
      return { valid: false, reason: `Empty verified field at ${e.verse_key}` };
    }
    if (
      e.verse_arabic.includes("\ufffd") ||
      e.verse_french.includes("\ufffd") ||
      ar.includes("\ufffd") ||
      en.includes("\ufffd") ||
      e.tafsir_fr_mukhtasar.includes("\ufffd")
    ) {
      return { valid: false, reason: `Replacement character found at ${e.verse_key}` };
    }
  }
  const actualSha = computeTafsirDatasetSha256(partFile.entries);
  if (actualSha !== partFile.part_sha256 || actualSha !== expectedPart.part_sha256) {
    return {
      valid: false,
      reason: `Part ${partFile.part_id} SHA-256 mismatch: computed ${actualSha}`,
    };
  }
  return { valid: true };
}

function makeSnippet(text: string, maxLen = 170): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen - 1).trimEnd()}…`;
}

export function searchVerifiedTafsirEntries(
  entries: TafsirEntryRecord[],
  surahsById: Map<number, TafsirSurahRecord>,
  rawQuery: string,
  options?: { surahId?: number; limit?: number; offset?: number }
): { total: number; results: TafsirSearchResultItem[] } {
  const trimmed = rawQuery.trim();
  const { limit, offset } = parseBoundedPagination(
    options?.limit,
    options?.offset,
    30,
    100
  );

  const pool =
    options?.surahId !== undefined
      ? entries.filter((e) => e.surah_id === options.surahId)
      : entries;

  if (!trimmed) {
    const slice = pool.slice(offset, offset + limit);
    return {
      total: pool.length,
      results: slice.map((e) => toSearchItem(e, surahsById)),
    };
  }

  const verseKeyMatch = /^(\d{1,3})\s*[:./-]\s*(\d{1,3})$/.exec(trimmed);
  if (verseKeyMatch) {
    const sId = Number(verseKeyMatch[1]);
    const aNum = Number(verseKeyMatch[2]);
    const exact = pool.filter((e) => e.surah_id === sId && e.ayah_number === aNum);
    return {
      total: exact.length,
      results: exact.slice(offset, offset + limit).map((e) => toSearchItem(e, surahsById)),
    };
  }

  const numericOnly = /^\d{1,3}$/.test(trimmed) ? Number(trimmed) : null;
  const latinNeedle = normalizeLatinForSearch(trimmed);
  const arabicNeedle = normalizeArabicForSearch(trimmed);

  const matched: TafsirEntryRecord[] = [];
  for (const e of pool) {
    const ar = getEntryTafsirAr(e);
    const en = getEntryTafsirEn(e);
    if (numericOnly !== null && (e.ayah_number === numericOnly || e.entry_index === numericOnly)) {
      matched.push(e);
      continue;
    }
    if (
      latinNeedle.length >= 2 &&
      (normalizeLatinForSearch(e.verse_french).includes(latinNeedle) ||
        normalizeLatinForSearch(e.tafsir_fr_mukhtasar).includes(latinNeedle) ||
        (en && normalizeLatinForSearch(en).includes(latinNeedle)))
    ) {
      matched.push(e);
      continue;
    }
    if (
      arabicNeedle.length >= 2 &&
      (normalizeArabicForSearch(e.verse_arabic).includes(arabicNeedle) ||
        normalizeArabicForSearch(ar).includes(arabicNeedle))
    ) {
      matched.push(e);
    }
  }

  return {
    total: matched.length,
    results: matched.slice(offset, offset + limit).map((e) => toSearchItem(e, surahsById)),
  };
}

function toSearchItem(
  e: TafsirEntryRecord,
  surahsById: Map<number, TafsirSurahRecord>
): TafsirSearchResultItem {
  const s = surahsById.get(e.surah_id);
  return {
    entry_index: e.entry_index,
    surah_id: e.surah_id,
    ayah_number: e.ayah_number,
    verse_key: e.verse_key,
    surah_name_simple: s?.name_simple ?? `Sourate ${e.surah_id}`,
    surah_name_french: s?.name_french ?? "",
    surah_name_arabic: s?.name_arabic ?? "",
    verse_arabic: e.verse_arabic,
    verse_french: e.verse_french,
    excerpt_fr: makeSnippet(e.tafsir_fr_mukhtasar, 165),
    excerpt_ar: makeSnippet(getEntryTafsirAr(e), 150),
  };
}
