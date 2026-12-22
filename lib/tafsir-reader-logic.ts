export type TafsirVolumeKey =
  | "ibn-kathir-tome-1"
  | "ibn-kathir-tome-2"
  | "ibn-kathir-tome-3"
  | "ibn-kathir-tome-4"
  | "ibn-kathir-tome-5"
  | "ibn-kathir-tome-6"
  | "al-jalalayn"
  | "as-sadi"
  | "al-qurtubi"
  | "at-tabari";

export type TafsirLanguageView =
  | "bilingual"
  | "ar_ibn_kathir"
  | "en_ibn_kathir"
  | "fr_mukhtasar";

export interface TafsirVolumeMeta {
  slug: TafsirVolumeKey;
  catalog_book_id: number;
  title_fr: string;
  short_title: string;
  title_ar: string;
  author_fr: string;
  author_ar: string;
  surah_range_label: string;
  surahs_count: number;
  entries_count: number;
  ar_tab_label?: string;
  en_tab_label?: string;
  ar_section_title?: string;
  ar_section_subtitle?: string;
  en_section_title?: string;
  en_section_subtitle?: string;
  attribution_line?: string;
  has_english_edition?: boolean;
}

export interface TafsirSurahRecord {
  surah_id: number;
  name_arabic: string;
  name_simple: string;
  name_french: string;
  revelation_place: string;
  verses_count: number;
  start_entry_index: number;
  end_entry_index: number;
  surah_sha256?: string;
}

export interface TafsirEntryRecord {
  entry_index: number;
  surah_id: number;
  ayah_number: number;
  verse_key: string;
  juz_number: number;
  page_number: number;
  verse_arabic: string;
  verse_french: string;
  tafsir_ibn_kathir_ar?: string;
  tafsir_ibn_kathir_en?: string;
  tafsir_ar?: string;
  tafsir_en?: string;
  tafsir_fr_mukhtasar: string;
}

export interface TafsirSearchResultItem {
  entry_index: number;
  surah_id: number;
  ayah_number: number;
  verse_key: string;
  surah_name_simple: string;
  surah_name_french: string;
  surah_name_arabic: string;
  verse_arabic: string;
  verse_french: string;
  excerpt_fr: string;
  excerpt_ar: string;
}

export interface TafsirDisplayMeta {
  arTabLabel: string;
  enTabLabel: string;
  arSectionTitle: string;
  arSectionSubtitle: string;
  enSectionTitle: string;
  enSectionSubtitle: string;
  attributionLine: string;
  hasEnglishEdition: boolean;
}

export function getEntryTafsirAr(entry: TafsirEntryRecord): string {
  return entry.tafsir_ar ?? entry.tafsir_ibn_kathir_ar ?? "";
}

export function getEntryTafsirEn(entry: TafsirEntryRecord): string {
  return entry.tafsir_en ?? entry.tafsir_ibn_kathir_en ?? "";
}

export function resolveTafsirDisplayMeta(
  volume: TafsirVolumeMeta | null
): TafsirDisplayMeta {
  return {
    arTabLabel: volume?.ar_tab_label ?? "Arabe · Ibn Kathir",
    enTabLabel: volume?.en_tab_label ?? "Anglais · Ibn Kathir",
    arSectionTitle:
      volume?.ar_section_title ?? "Tafsir Ibn Kathir — Texte Arabe Original",
    arSectionSubtitle:
      volume?.ar_section_subtitle ?? "تفسير القرآن العظيم · الإمام ابن كثير",
    enSectionTitle:
      volume?.en_section_title ?? "Tafsir Ibn Kathir — English Abridged Edition",
    enSectionSubtitle:
      volume?.en_section_subtitle ?? "Darussalam / Quran.com (Verified)",
    attributionLine:
      volume?.attribution_line ??
      "Coran : Tanzil Uthmani & Hamidullah FR · Tafsir AR : Imam Ibn Kathir (Quran.com) · Tafsir EN : Darussalam Ibn Kathir · Explication FR : Al-Mukhtasar (Markaz Tafsir)",
    hasEnglishEdition: volume?.has_english_edition ?? true,
  };
}

export function tafsirTickIndexToEntryIndex(
  tickIndex: number,
  totalTicks: number,
  totalEntries: number
): number {
  if (totalEntries <= 1 || totalTicks <= 1) return 1;
  const clampedTick = Math.max(0, Math.min(totalTicks - 1, tickIndex));
  const ratio = clampedTick / (totalTicks - 1);
  return Math.max(
    1,
    Math.min(totalEntries, Math.round(1 + ratio * (totalEntries - 1)))
  );
}

export function formatTafsirClipboard(
  entry: TafsirEntryRecord,
  surah: TafsirSurahRecord | null,
  view: TafsirLanguageView,
  volume: TafsirVolumeMeta | null = null
): string {
  const display = resolveTafsirDisplayMeta(volume);
  const titlePrefix = volume?.short_title ?? "Tafsir Ibn Kathir";
  const arText = getEntryTafsirAr(entry);
  const enText = getEntryTafsirEn(entry);
  const header = `${titlePrefix} — Sourate ${entry.surah_id} (${surah?.name_simple ?? ""}) · Verset ${entry.verse_key}`;
  const verseBlock = `${entry.verse_arabic}\n« ${entry.verse_french} »`;
  if (view === "ar_ibn_kathir") {
    return `${header}\n\n${verseBlock}\n\n[${display.arSectionSubtitle}]\n${arText}`;
  }
  if (view === "en_ibn_kathir" && enText) {
    return `${header}\n\n${verseBlock}\n\n[${display.enSectionTitle} — ${display.enSectionSubtitle}]\n${enText}`;
  }
  if (view === "fr_mukhtasar") {
    return `${header}\n\n${verseBlock}\n\n[Explication abrégée — Al-Mukhtasar fi Tafsir Al-Quran, Markaz Tafsir]\n${entry.tafsir_fr_mukhtasar}`;
  }
  return `${header}\n\n${verseBlock}\n\n[Explication abrégée FR — Al-Mukhtasar, Markaz Tafsir]\n${entry.tafsir_fr_mukhtasar}\n\n[${display.arSectionTitle}]\n${arText}`;
}
