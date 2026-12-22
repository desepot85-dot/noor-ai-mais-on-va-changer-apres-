import type {
  AudioStatus,
  QuranAyahRecord,
  QuranSurahRecord,
  RevelationPlace,
} from "./quran-canonical";

export type QuranTocTab = "surahs" | "juz" | "pages" | "bookmarks";
export type QuranReaderMode = "focus" | "page" | "list";

export interface QuranBookmarkItem {
  verse_key: string;
  surah_id: number;
  ayah_number: number;
  surah_name_simple: string;
  surah_name_french: string;
  surah_name_arabic: string;
  page_number: number;
  saved_at: string;
}

export const QURAN_BOOKMARKS_STORAGE_KEY = "noor_quran_bookmarks_v1";

/**
 * Canonical Bismillah ornament (displayed ONLY when surah.bismillah_pre === true).
 */
export const ORNAMENTAL_BISMILLAH_UTHMANI = "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ";

const ARABIC_INDIC_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"] as const;

export function toArabicIndicNumber(value: number): string {
  const safe = Math.max(0, Math.trunc(value));
  return String(safe)
    .split("")
    .map((ch) => {
      const d = Number(ch);
      return Number.isInteger(d) && d >= 0 && d <= 9 ? ARABIC_INDIC_DIGITS[d] : ch;
    })
    .join("");
}

export function formatSurahNumber(id: number): string {
  return String(Math.max(1, Math.trunc(id))).padStart(2, "0");
}

export function formatRevelationPlaceFr(place: RevelationPlace): string {
  return place === "madinah" ? "Médinoise" : "Mecquoise";
}

function normalizeLatinSearch(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/['’`-]/g, " ")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeArabicQuick(text: string): string {
  return text
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .trim();
}

export function filterSurahsLocally(
  surahs: readonly QuranSurahRecord[],
  rawQuery: string
): QuranSurahRecord[] {
  const trimmed = rawQuery.trim();
  if (!trimmed) return [...surahs];

  const qLatin = normalizeLatinSearch(trimmed);
  const qArabic = normalizeArabicQuick(trimmed);
  const numeric = /^\d{1,3}$/.test(trimmed) ? Number(trimmed) : null;

  return surahs.filter((s) => {
    if (numeric !== null && s.id === numeric) return true;
    if (String(s.id).startsWith(trimmed)) return true;
    if (normalizeLatinSearch(s.name_simple).includes(qLatin)) return true;
    if (normalizeLatinSearch(s.name_french).includes(qLatin)) return true;
    if (qArabic.length > 0 && normalizeArabicQuick(s.name_arabic).includes(qArabic)) {
      return true;
    }
    return false;
  });
}

/**
 * Strictly enforces the Bismillah display rule:
 * - NEVER shown on Surah 1 (where it is verse 1:1) or Surah 9 (At-Tawbah).
 * - Shown ONLY when surah.bismillah_pre === true.
 * - In 'focus' mode, shown on verse index 0; in 'list' mode, shown once at top.
 */
export function shouldShowOrnamentalBismillah(
  surah: Pick<QuranSurahRecord, "id" | "bismillah_pre"> | null,
  mode: QuranReaderMode,
  activeVerseIndex: number
): boolean {
  if (!surah) return false;
  if (surah.id === 1 || surah.id === 9 || !surah.bismillah_pre) return false;
  if (mode === "focus") return activeVerseIndex === 0;
  if (mode === "list") return true;
  return false;
}

export const ARABIC_FONT_STEPS_PX = [24, 28, 32, 38, 44] as const;

export function clampArabicFontStep(step: number): number {
  return Math.min(ARABIC_FONT_STEPS_PX.length - 1, Math.max(0, Math.trunc(step)));
}

export function getArabicFontSizePx(step: number): number {
  return ARABIC_FONT_STEPS_PX[clampArabicFontStep(step)];
}

export function computeReadingProgressPercent(currentIndexZeroBased: number, totalCount: number): number {
  if (totalCount <= 0) return 0;
  const clamped = Math.min(totalCount, Math.max(1, currentIndexZeroBased + 1));
  return Math.round((clamped / totalCount) * 1000) / 10;
}

export function parseStoredBookmarks(raw: string | null): QuranBookmarkItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is QuranBookmarkItem =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as QuranBookmarkItem).verse_key === "string" &&
        typeof (item as QuranBookmarkItem).surah_id === "number" &&
        typeof (item as QuranBookmarkItem).ayah_number === "number"
    );
  } catch {
    return [];
  }
}

export function toggleQuranBookmark(
  existing: readonly QuranBookmarkItem[],
  candidate: QuranBookmarkItem
): { next: QuranBookmarkItem[]; added: boolean } {
  const exists = existing.some((b) => b.verse_key === candidate.verse_key);
  if (exists) {
    return {
      next: existing.filter((b) => b.verse_key !== candidate.verse_key),
      added: false,
    };
  }
  return {
    next: [candidate, ...existing].slice(0, 60),
    added: true,
  };
}

/**
 * Resolves proprietary audio strictly from our own hosted storage URLs.
 * Never returns third-party audio hosts; defaults cleanly to 'pending'.
 */
export function resolveProprietaryAudioTrack(
  ayah: Pick<QuranAyahRecord, "custom_audio_url" | "audio_status"> | null,
  surah: Pick<QuranSurahRecord, "custom_surah_audio_url" | "audio_status"> | null
): { playableUrl: string | null; status: AudioStatus } {
  const isSafePlayableHttpsGcs = (url: string | null | undefined): url is string =>
    typeof url === "string" &&
    url.startsWith("https://storage.googleapis.com/") &&
    !url.includes("..");

  if (ayah && ayah.audio_status === "published" && isSafePlayableHttpsGcs(ayah.custom_audio_url)) {
    return { playableUrl: ayah.custom_audio_url, status: "published" };
  }
  if (
    surah &&
    surah.audio_status === "published" &&
    isSafePlayableHttpsGcs(surah.custom_surah_audio_url)
  ) {
    return { playableUrl: surah.custom_surah_audio_url, status: "published" };
  }
  return { playableUrl: null, status: "pending" };
}

export const FEATURED_MUSHAF_PAGES: ReadonlyArray<{
  page: number;
  label: string;
  sublabel: string;
}> = [
  { page: 1, label: "Page 1", sublabel: "Al-Fatihah" },
  { page: 2, label: "Page 2", sublabel: "Début Al-Baqarah" },
  { page: 42, label: "Page 42", sublabel: "Ayat Al-Kursi (2:255)" },
  { page: 293, label: "Page 293", sublabel: "Sourate Al-Kahf" },
  { page: 354, label: "Page 354", sublabel: "Verset de la Lumière (24:35)" },
  { page: 440, label: "Page 440", sublabel: "Sourate Yasin" },
  { page: 562, label: "Page 562", sublabel: "Sourate Al-Mulk" },
  { page: 582, label: "Page 582", sublabel: "Début Juz 'Amma (Juz 30)" },
  { page: 604, label: "Page 604", sublabel: "Al-Ikhlas · Al-Falaq · An-Nas" },
];
