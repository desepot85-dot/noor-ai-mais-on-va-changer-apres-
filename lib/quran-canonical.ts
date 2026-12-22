import crypto from "node:crypto";

export type RevelationPlace = "makkah" | "madinah";
export type AudioStatus = "pending" | "uploaded" | "published";
export type SajdahType = "recommended" | "obligatory" | null;

export interface QuranSurahRecord {
  id: number;
  name_arabic: string;
  name_simple: string;
  name_french: string;
  revelation_place: RevelationPlace;
  revelation_order: number;
  verses_count: number;
  bismillah_pre: boolean;
  pages_range: [number, number];
  custom_surah_audio_url: string | null;
  audio_status: AudioStatus;
}

export interface QuranAyahRecord {
  id: number;
  surah_id: number;
  ayah_number: number;
  verse_key: string;
  text_uthmani: string;
  text_imlaei_clean: string;
  translation_fr: string;
  juz_number: number;
  hizb_number: number;
  page_number: number;
  sajdah_type: SajdahType;
  custom_audio_url: string | null;
  audio_status: AudioStatus;
}

export interface QuranDataAuditLog {
  id: string;
  imported_at: string;
  primary_source: string;
  mirror_source: string;
  translation_source: string;
  translator_attribution: string;
  surahs_count: number;
  ayahs_count: number;
  sha256_hash: string;
  audio_compliance_flag: "NO_EXTERNAL_AUDIO_COPYRIGHT_CLEAN";
  status: "VERIFIED_6236_COMPLETE";
}

export interface VerifiedQuranDataset {
  audit_log: QuranDataAuditLog;
  surahs: QuranSurahRecord[];
  ayahs: QuranAyahRecord[];
}

export const CANONICAL_SURAH_COUNT = 114;
export const CANONICAL_TOTAL_AYAHS = 6236;

/**
 * Exact canonical verse count per Surah (1..114) for Hafs 'an 'Asim
 * (King Fahd Complex Medina Mushaf). Sum === 6,236.
 */
export const CANONICAL_VERSES_PER_SURAH: readonly number[] = [
  7, 286, 200, 176, 120, 165, 206, 75, 129, 109,
  123, 111, 43, 52, 99, 128, 111, 110, 98, 135,
  112, 78, 118, 64, 77, 227, 93, 88, 69, 60,
  34, 30, 73, 54, 45, 83, 182, 88, 75, 85,
  54, 53, 89, 59, 37, 35, 38, 29, 18, 45,
  60, 49, 62, 55, 78, 96, 29, 22, 24, 13,
  14, 11, 11, 18, 12, 12, 30, 52, 52, 44,
  28, 28, 20, 56, 40, 31, 50, 40, 46, 42,
  29, 19, 36, 25, 22, 17, 19, 26, 30, 20,
  15, 21, 11, 8, 8, 19, 5, 8, 8, 11,
  11, 8, 3, 9, 5, 4, 7, 3, 6, 3,
  5, 4, 5, 6,
];

export const FORBIDDEN_EXTERNAL_AUDIO_HOSTS = [
  "quran.com",
  "verses.quran.com",
  "audio.qurancdn.com",
  "everyayah.com",
  "alquran.cloud",
  "cdn.islamic.network",
  "mp3quran.net",
];

const PROPRIETARY_GCS_URL_REGEX =
  /^(gs:\/\/[a-z0-9._-]+\/[a-zA-Z0-9._/-]+|https:\/\/storage\.googleapis\.com\/[a-z0-9._-]+\/[a-zA-Z0-9._/-]+)$/;

const VERSE_KEY_REGEX = /^([1-9]|[1-9][0-9]|10[0-9]|11[0-4]):[1-9][0-9]{0,2}$/;

/**
 * Strips Arabic diacritics (Harakat/Tashkil) and normalizes Alef variants
 * strictly for exact search indexing (never alters text_uthmani).
 */
export function stripArabicDiacritics(input: string): string {
  return input
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
    .replace(/\u0640/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Removes inline HTML footnote tags (<sup foot_note=...>1</sup>) returned by Quran.com
 * translation endpoints without modifying a single word of the French translation.
 */
export function stripTranslationFootnotes(rawHtml: string): string {
  return rawHtml
    .replace(/<sup[^>]*>[\s\S]*?<\/sup>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Deterministic SHA-256 hash across all 6,236 verified verses sorted by global ID (1..6236).
 */
export function computeQuranDatasetSha256(ayahs: readonly QuranAyahRecord[]): string {
  const sorted = [...ayahs].sort((a, b) => a.id - b.id);
  const hash = crypto.createHash("sha256");
  for (const ayah of sorted) {
    hash.update(
      `${ayah.id}|${ayah.verse_key}|${ayah.text_uthmani}|${ayah.text_imlaei_clean}|${ayah.translation_fr}\n`,
      "utf8"
    );
  }
  return hash.digest("hex");
}

/**
 * Validates that an audio URL is either null or strictly hosted on our own
 * Google Cloud Storage bucket (gs:// or https://storage.googleapis.com/),
 * explicitly blocking all third-party external Quran audio providers and SSRF targets.
 */
export function validateProprietaryAudioUrl(url: string | null): { valid: boolean; reason?: string } {
  if (url === null) return { valid: true };
  if (typeof url !== "string") {
    return { valid: false, reason: "Audio URL must be a string or null" };
  }
  const trimmed = url.trim();
  if (trimmed.length < 8 || trimmed.length > 512) {
    return { valid: false, reason: "Audio URL length must be between 8 and 512 characters" };
  }
  const lower = trimmed.toLowerCase();
  for (const forbidden of FORBIDDEN_EXTERNAL_AUDIO_HOSTS) {
    if (lower.includes(forbidden)) {
      return {
        valid: false,
        reason: `External third-party audio host '${forbidden}' is strictly forbidden`,
      };
    }
  }
  if (trimmed.includes("..")) {
    return { valid: false, reason: "Path traversal segments are forbidden in audio URL" };
  }
  if (!PROPRIETARY_GCS_URL_REGEX.test(trimmed)) {
    return {
      valid: false,
      reason: "Audio URL must be a proprietary Google Cloud Storage URI (gs://... or https://storage.googleapis.com/...)",
    };
  }
  return { valid: true };
}

export function isValidAudioStatus(value: unknown): value is AudioStatus {
  return value === "pending" || value === "uploaded" || value === "published";
}

export function isValidVerseKey(value: unknown): value is string {
  if (typeof value !== "string" || !VERSE_KEY_REGEX.test(value)) return false;
  const [surahStr, ayahStr] = value.split(":");
  const surahId = Number(surahStr);
  const ayahNum = Number(ayahStr);
  const expectedMax = CANONICAL_VERSES_PER_SURAH[surahId - 1];
  return Number.isInteger(expectedMax) && ayahNum >= 1 && ayahNum <= expectedMax;
}

/**
 * Blocking integrity validator executed prior to committing data to database / backup JSON.
 * Throws immediately on even a single-verse discrepancy, missing text, or external audio leak.
 */
export function validateCompleteQuranDataset(
  surahs: readonly QuranSurahRecord[],
  ayahs: readonly QuranAyahRecord[]
): { sha256: string; surahsCount: number; ayahsCount: number } {
  if (surahs.length !== CANONICAL_SURAH_COUNT) {
    throw new Error(
      `BLOCKING_INTEGRITY_ERROR: Expected exactly ${CANONICAL_SURAH_COUNT} surahs, got ${surahs.length}`
    );
  }
  if (ayahs.length !== CANONICAL_TOTAL_AYAHS) {
    throw new Error(
      `BLOCKING_INTEGRITY_ERROR: Expected exactly ${CANONICAL_TOTAL_AYAHS} ayahs, got ${ayahs.length}`
    );
  }

  const surahsById = new Map<number, QuranSurahRecord>();
  for (let i = 0; i < surahs.length; i += 1) {
    const surah = surahs[i];
    const expectedId = i + 1;
    const expectedVerses = CANONICAL_VERSES_PER_SURAH[i];

    if (surah.id !== expectedId) {
      throw new Error(`BLOCKING_INTEGRITY_ERROR: Surah at index ${i} has id ${surah.id}, expected ${expectedId}`);
    }
    if (surah.verses_count !== expectedVerses) {
      throw new Error(
        `BLOCKING_INTEGRITY_ERROR: Surah ${surah.id} has verses_count=${surah.verses_count}, canonical=${expectedVerses}`
      );
    }
    if (!surah.name_arabic.trim() || !surah.name_simple.trim() || !surah.name_french.trim()) {
      throw new Error(`BLOCKING_INTEGRITY_ERROR: Surah ${surah.id} has empty name fields`);
    }
    const expectedBismillah = surah.id !== 1 && surah.id !== 9;
    if (surah.bismillah_pre !== expectedBismillah) {
      throw new Error(
        `BLOCKING_INTEGRITY_ERROR: Surah ${surah.id} bismillah_pre=${surah.bismillah_pre}, expected ${expectedBismillah}`
      );
    }
    if (surah.custom_surah_audio_url !== null || surah.audio_status !== "pending") {
      throw new Error(
        `BLOCKING_AUDIO_POLICY_ERROR: Surah ${surah.id} must have custom_surah_audio_url=null and audio_status='pending'`
      );
    }
    surahsById.set(surah.id, surah);
  }

  const seenKeys = new Set<string>();
  const countPerSurah = new Array<number>(CANONICAL_SURAH_COUNT).fill(0);

  for (let idx = 0; idx < ayahs.length; idx += 1) {
    const ayah = ayahs[idx];
    const expectedGlobalId = idx + 1;
    if (ayah.id !== expectedGlobalId) {
      throw new Error(`BLOCKING_INTEGRITY_ERROR: Ayah at index ${idx} has id ${ayah.id}, expected ${expectedGlobalId}`);
    }
    if (!surahsById.has(ayah.surah_id)) {
      throw new Error(`BLOCKING_INTEGRITY_ERROR: Ayah ${ayah.id} references unknown surah_id=${ayah.surah_id}`);
    }
    const expectedKey = `${ayah.surah_id}:${ayah.ayah_number}`;
    if (ayah.verse_key !== expectedKey) {
      throw new Error(`BLOCKING_INTEGRITY_ERROR: Ayah ${ayah.id} verse_key='${ayah.verse_key}', expected '${expectedKey}'`);
    }
    if (seenKeys.has(ayah.verse_key)) {
      throw new Error(`BLOCKING_INTEGRITY_ERROR: Duplicate verse_key '${ayah.verse_key}'`);
    }
    seenKeys.add(ayah.verse_key);
    countPerSurah[ayah.surah_id - 1] += 1;

    if (!ayah.text_uthmani.trim() || !ayah.text_imlaei_clean.trim() || !ayah.translation_fr.trim()) {
      throw new Error(`BLOCKING_INTEGRITY_ERROR: Empty text field in verse ${ayah.verse_key}`);
    }
    if (ayah.page_number < 1 || ayah.page_number > 604) {
      throw new Error(`BLOCKING_INTEGRITY_ERROR: Invalid page_number=${ayah.page_number} in verse ${ayah.verse_key}`);
    }
    if (ayah.juz_number < 1 || ayah.juz_number > 30) {
      throw new Error(`BLOCKING_INTEGRITY_ERROR: Invalid juz_number=${ayah.juz_number} in verse ${ayah.verse_key}`);
    }
    if (ayah.hizb_number < 1 || ayah.hizb_number > 60) {
      throw new Error(`BLOCKING_INTEGRITY_ERROR: Invalid hizb_number=${ayah.hizb_number} in verse ${ayah.verse_key}`);
    }
    if (ayah.custom_audio_url !== null || ayah.audio_status !== "pending") {
      throw new Error(
        `BLOCKING_AUDIO_POLICY_ERROR: Verse ${ayah.verse_key} must have custom_audio_url=null and audio_status='pending'`
      );
    }
  }

  for (let s = 0; s < CANONICAL_SURAH_COUNT; s += 1) {
    if (countPerSurah[s] !== CANONICAL_VERSES_PER_SURAH[s]) {
      throw new Error(
        `BLOCKING_INTEGRITY_ERROR: Surah ${s + 1} actual ayahs=${countPerSurah[s]}, canonical=${CANONICAL_VERSES_PER_SURAH[s]}`
      );
    }
  }

  const sha256 = computeQuranDatasetSha256(ayahs);
  return {
    sha256,
    surahsCount: surahs.length,
    ayahsCount: ayahs.length,
  };
}

export interface QuranSearchResultItem {
  ayah: QuranAyahRecord;
  surah_name_arabic: string;
  surah_name_simple: string;
  surah_name_french: string;
  match_field: "verse_key" | "text_imlaei_clean" | "text_uthmani" | "translation_fr";
}

/**
 * Exact deterministic search across verified Quran text (zero LLM generation).
 */
export function searchVerifiedAyahs(
  ayahs: readonly QuranAyahRecord[],
  surahsById: ReadonlyMap<number, QuranSurahRecord>,
  rawQuery: string,
  options?: { limit?: number; offset?: number }
): { total: number; results: QuranSearchResultItem[] } {
  const trimmed = rawQuery.trim();
  if (!trimmed) {
    return { total: 0, results: [] };
  }

  const limit = Math.min(Math.max(options?.limit ?? 25, 1), 100);
  const offset = Math.max(options?.offset ?? 0, 0);
  const queryLower = trimmed.toLowerCase();
  const queryArabicClean = stripArabicDiacritics(trimmed);

  const matched: QuranSearchResultItem[] = [];

  for (const ayah of ayahs) {
    let matchField: QuranSearchResultItem["match_field"] | null = null;
    if (ayah.verse_key === trimmed) {
      matchField = "verse_key";
    } else if (queryArabicClean.length > 0 && ayah.text_imlaei_clean.includes(queryArabicClean)) {
      matchField = "text_imlaei_clean";
    } else if (ayah.text_uthmani.includes(trimmed)) {
      matchField = "text_uthmani";
    } else if (ayah.translation_fr.toLowerCase().includes(queryLower)) {
      matchField = "translation_fr";
    }

    if (matchField) {
      const surah = surahsById.get(ayah.surah_id);
      matched.push({
        ayah,
        surah_name_arabic: surah?.name_arabic ?? "",
        surah_name_simple: surah?.name_simple ?? "",
        surah_name_french: surah?.name_french ?? "",
        match_field: matchField,
      });
    }
  }

  return {
    total: matched.length,
    results: matched.slice(offset, offset + limit),
  };
}
