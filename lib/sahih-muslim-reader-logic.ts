import type {
  SahihMuslimChapterRecord,
  SahihMuslimHadithRecord,
} from './hadith-canonical';
import type { HadithFontStep } from './hadith-empty-reader-logic';

/**
 * Canonical Book 1, Hadith 1 ("Le Livre de la Foi" — Hadith of Jibril).
 * In our verified 7,459-hadith dataset (Introduction 1..91 + Kitabs 92..7459),
 * #92 is Book 1, Hadith 1 (arabic_number "8.01").
 */
export const DEFAULT_SAHIH_MUSLIM_START_HADITH = 92;
export const DEFAULT_SAHIH_BUKHARI_START_HADITH = 1;
export const DEFAULT_NAWAWI_40_START_HADITH = 1;

export type VerifiedHadithCollectionId = 'muslim' | 'bukhari' | 'nawawi';

export interface VerifiedHadithCollectionConfig {
  id: VerifiedHadithCollectionId;
  title: string;
  apiBase: string;
  defaultStartHadith: number;
  defaultTotalHadiths: number;
  defaultChapterFr: string;
  defaultChapterAr: string;
  fawazFrTag: string;
  storagePrefix: string;
}

export function getVerifiedHadithCollectionConfig(
  collection: VerifiedHadithCollectionId = 'muslim'
): VerifiedHadithCollectionConfig {
  if (collection === 'bukhari') {
    return {
      id: 'bukhari',
      title: 'Sahih Al-Boukhari',
      apiBase: '/api/hadith/bukhari',
      defaultStartHadith: DEFAULT_SAHIH_BUKHARI_START_HADITH,
      defaultTotalHadiths: 7277,
      defaultChapterFr: 'Le Livre de la Révélation',
      defaultChapterAr: 'كتاب بدء الوحى',
      fawazFrTag: 'fra-bukhari',
      storagePrefix: 'noor_sahih_bukhari',
    };
  }
  if (collection === 'nawawi') {
    return {
      id: 'nawawi',
      title: "Les 40 Hadiths d'An-Nawawi",
      apiBase: '/api/hadith/nawawi',
      defaultStartHadith: DEFAULT_NAWAWI_40_START_HADITH,
      defaultTotalHadiths: 42,
      defaultChapterFr: "Les 40 Hadiths de l'Imam An-Nawawi",
      defaultChapterAr: 'الأربعون النووية',
      fawazFrTag: 'fra-nawawi',
      storagePrefix: 'noor_nawawi_40',
    };
  }
  return {
    id: 'muslim',
    title: 'Sahih Muslim',
    apiBase: '/api/hadith/muslim',
    defaultStartHadith: DEFAULT_SAHIH_MUSLIM_START_HADITH,
    defaultTotalHadiths: 7459,
    defaultChapterFr: 'Le Livre de la Foi',
    defaultChapterAr: 'كتاب الإيمان',
    fawazFrTag: 'fra-muslim',
    storagePrefix: 'noor_sahih_muslim',
  };
}

export const LONG_HADITH_PREVIEW_THRESHOLD_AR = 460;
export const LONG_HADITH_PREVIEW_THRESHOLD_FR = 520;

const ORDERED_FONT_STEPS: ReadonlyArray<HadithFontStep> = ['sm', 'md', 'lg'];

export function decreaseHadithFontStep(current: HadithFontStep): HadithFontStep {
  const idx = ORDERED_FONT_STEPS.indexOf(current);
  return ORDERED_FONT_STEPS[Math.max(0, idx - 1)];
}

export function increaseHadithFontStep(current: HadithFontStep): HadithFontStep {
  const idx = ORDERED_FONT_STEPS.indexOf(current);
  return ORDERED_FONT_STEPS[Math.min(ORDERED_FONT_STEPS.length - 1, idx + 1)];
}

export interface HadithTypographyScale {
  arabicClass: string;
  frenchClass: string;
}

export function getHadithTypographyScale(step: HadithFontStep): HadithTypographyScale {
  switch (step) {
    case 'sm':
      return {
        arabicClass: 'text-[20px] leading-[2.0] sm:text-[25px] sm:leading-[2.05]',
        frenchClass: 'text-[14px] leading-[1.68] sm:text-[16px] sm:leading-[1.7]',
      };
    case 'lg':
      return {
        arabicClass: 'text-[27px] leading-[2.1] sm:text-[36px] sm:leading-[2.15]',
        frenchClass: 'text-[16.5px] leading-[1.75] sm:text-[20px] sm:leading-[1.76]',
      };
    case 'md':
    default:
      return {
        arabicClass: 'text-[23px] leading-[2.05] sm:text-[31px] sm:leading-[2.12]',
        frenchClass: 'text-[15px] leading-[1.7] sm:text-[18px] sm:leading-[1.72]',
      };
  }
}

export function isLongHadithEntry(
  textAr: string | null | undefined,
  textFr: string | null | undefined
): boolean {
  return (
    (textAr?.length ?? 0) > LONG_HADITH_PREVIEW_THRESHOLD_AR ||
    (textFr?.length ?? 0) > LONG_HADITH_PREVIEW_THRESHOLD_FR
  );
}

export interface SegmentedProgressState {
  ratio: number;
  leftActiveCount: number;
  rightActiveCount: number;
  totalTicks: number;
}

/**
 * Computes active golden tick counts across the split left/right segmented
 * progress bars flanking the central "Hadith X / N" counter.
 */
export function computeSegmentedProgress(
  currentHadithNumber: number,
  totalHadiths: number,
  leftTickCount: number,
  rightTickCount: number
): SegmentedProgressState {
  const safeTotal = Math.max(1, totalHadiths);
  const clampedCurrent = Math.max(1, Math.min(safeTotal, currentHadithNumber));
  const totalTicks = Math.max(2, leftTickCount + rightTickCount);
  const ratio = clampedCurrent / safeTotal;
  const activeTotal = Math.max(1, Math.min(totalTicks, Math.ceil(ratio * totalTicks)));
  const leftActiveCount = Math.min(leftTickCount, activeTotal);
  const rightActiveCount = Math.max(0, activeTotal - leftTickCount);
  return {
    ratio,
    leftActiveCount,
    rightActiveCount,
    totalTicks,
  };
}

/**
 * Maps a clicked tick index (0 .. totalTicks - 1) back to a valid canonical
 * hadith number (1 .. totalHadiths).
 */
export function tickIndexToHadithNumber(
  tickIndex: number,
  totalTicks: number,
  totalHadiths: number
): number {
  const safeTotal = Math.max(1, totalHadiths);
  const safeTicks = Math.max(2, totalTicks);
  const clampedIdx = Math.max(0, Math.min(safeTicks - 1, tickIndex));
  if (clampedIdx === 0) return 1;
  if (clampedIdx === safeTicks - 1) return safeTotal;
  return Math.max(1, Math.min(safeTotal, Math.round(((clampedIdx + 0.5) / safeTicks) * safeTotal)));
}

export function formatHadithReferenceBadge(
  hadith: Pick<SahihMuslimHadithRecord, 'reference_book' | 'reference_hadith' | 'arabic_number'>
): string {
  const base =
    hadith.reference_book === 0
      ? `Muqaddimah · Entrée ${hadith.reference_hadith}`
      : `Livre ${hadith.reference_book} · Hadith ${hadith.reference_hadith}`;
  return hadith.arabic_number ? `${base} · n° ${hadith.arabic_number}` : base;
}

/**
 * Returns strictly honest scholarly & provenance attribution for the active entry:
 * - Distinguishes Imam Muslim's Muqaddimah (Introduction, Book 0) from canonical Sahih Books.
 * - Credits the actual verified upstream sources (Sunnah.com for Arabic, HadeethEnc.com or fawazahmed0 for French).
 */
export function getHadithAttributionLabel(
  hadith: Pick<SahihMuslimHadithRecord, 'reference_book' | 'text_fr'> & {
    source_fr?: string | null;
  },
  collection: VerifiedHadithCollectionId = 'muslim'
): string {
  const hasFrench = Boolean(hadith.text_fr && hadith.text_fr.trim().length > 0);
  const isHadeethEnc = Boolean(hadith.source_fr && hadith.source_fr.startsWith('HadeethEnc.com'));
  const isNawawi =
    collection === 'nawawi' || Boolean(hadith.source_fr?.includes('fra-nawawi'));

  if (isNawawi) {
    // Scholarly rigor: Nawawi's 40 includes Sahih & Hasan narrations, so do not stamp a blanket "Sahih" label.
    return hasFrench
      ? "Arabe : Sunnah.com · FR : fawazahmed0 (fra-nawawi) • Al-Arba'un An-Nawawiyya"
      : "Source arabe vérifiée : Sunnah.com • Al-Arba'un An-Nawawiyya";
  }

  const fawazTag =
    hadith.source_fr?.includes('fra-bukhari') || collection === 'bukhari'
      ? 'fra-bukhari'
      : 'fra-muslim';
  if (hadith.reference_book === 0) {
    return hasFrench
      ? 'Muqaddimah (Introduction) • Arabe : Sunnah.com · FR : fawazahmed0'
      : 'Muqaddimah (Introduction) • Source arabe vérifiée : Sunnah.com';
  }
  if (hasFrench && isHadeethEnc) {
    return 'Arabe : Sunnah.com · FR : HadeethEnc.com (traduction humaine) • Sahih';
  }
  return hasFrench
    ? `Arabe : Sunnah.com · FR : fawazahmed0 (${fawazTag}) • Sahih`
    : 'Source arabe vérifiée : Sunnah.com • Sahih (Authentique)';
}

export function formatHadithForClipboard(
  hadith: Pick<
    SahihMuslimHadithRecord,
    'hadith_number' | 'reference_book' | 'reference_hadith' | 'arabic_number' | 'text_ar' | 'text_fr'
  > & { source_fr?: string | null },
  chapter: Pick<SahihMuslimChapterRecord, 'name_fr' | 'name_ar'> | null,
  collection: VerifiedHadithCollectionId = 'muslim'
): string {
  const title = getVerifiedHadithCollectionConfig(collection).title;
  const chapterHeader = chapter
    ? `${title} — ${chapter.name_fr} (${chapter.name_ar})`
    : title;
  const refLine = formatHadithReferenceBadge(hadith);
  const parts = [chapterHeader, refLine, '', hadith.text_ar];
  if (hadith.text_fr) {
    parts.push('', hadith.text_fr);
  }
  parts.push('', getHadithAttributionLabel(hadith, collection));
  return parts.join('\n');
}

export type HadithErrorReportCategory =
  | 'translation_error'
  | 'typo'
  | 'missing_translation'
  | 'other';

export const HADITH_ERROR_REPORT_CATEGORIES: ReadonlyArray<{
  id: HadithErrorReportCategory;
  label: string;
}> = [
  { id: 'translation_error', label: 'Erreur de traduction' },
  { id: 'typo', label: 'Faute de frappe' },
  { id: 'missing_translation', label: 'Traduction manquante' },
  { id: 'other', label: 'Autre remarque' },
];

export interface HadithErrorReportRecord {
  id: string;
  hadith_number: number;
  reference_badge: string;
  chapter_name_fr: string;
  category: HadithErrorReportCategory;
  message: string;
  source_fr: string | null;
  created_at: string;
}

const VALID_REPORT_CATEGORIES = new Set<string>(
  HADITH_ERROR_REPORT_CATEGORIES.map((c) => c.id)
);

export function validateHadithErrorReportMessage(raw: string): {
  valid: boolean;
  trimmed: string;
  error?: string;
} {
  const trimmed = raw.trim().slice(0, 1000);
  if (trimmed.length < 5) {
    return {
      valid: false,
      trimmed,
      error: 'Veuillez préciser l’erreur ou la correction souhaitée (au moins 5 caractères).',
    };
  }
  return { valid: true, trimmed };
}

export function parseStoredErrorReports(
  raw: string | null,
  maxItems = 100
): HadithErrorReportRecord[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const clean: HadithErrorReportRecord[] = [];
    for (const item of parsed) {
      if (!item || typeof item !== 'object') continue;
      const rec = item as Record<string, unknown>;
      if (
        typeof rec.id === 'string' &&
        typeof rec.hadith_number === 'number' &&
        Number.isInteger(rec.hadith_number) &&
        rec.hadith_number >= 1 &&
        typeof rec.reference_badge === 'string' &&
        typeof rec.chapter_name_fr === 'string' &&
        typeof rec.category === 'string' &&
        VALID_REPORT_CATEGORIES.has(rec.category) &&
        typeof rec.message === 'string' &&
        rec.message.trim().length > 0 &&
        typeof rec.created_at === 'string'
      ) {
        clean.push({
          id: rec.id,
          hadith_number: rec.hadith_number,
          reference_badge: rec.reference_badge,
          chapter_name_fr: rec.chapter_name_fr,
          category: rec.category as HadithErrorReportCategory,
          message: rec.message.slice(0, 1000),
          source_fr: typeof rec.source_fr === 'string' ? rec.source_fr : null,
          created_at: rec.created_at,
        });
        if (clean.length >= maxItems) break;
      }
    }
    return clean;
  } catch {
    return [];
  }
}

export function appendHadithErrorReport(
  existing: readonly HadithErrorReportRecord[],
  report: HadithErrorReportRecord,
  maxItems = 100
): HadithErrorReportRecord[] {
  return [report, ...existing.filter((r) => r.id !== report.id)].slice(0, maxItems);
}

export function formatHadithErrorReportForReviewer(
  hadith: Pick<
    SahihMuslimHadithRecord,
    | 'hadith_number'
    | 'reference_book'
    | 'reference_hadith'
    | 'arabic_number'
    | 'text_ar'
    | 'text_fr'
    | 'text_en'
    | 'source_fr'
  >,
  chapter: Pick<SahihMuslimChapterRecord, 'name_fr' | 'name_ar'> | null,
  category: HadithErrorReportCategory,
  message: string,
  collection: VerifiedHadithCollectionId = 'muslim'
): string {
  const title = getVerifiedHadithCollectionConfig(collection).title;
  const catLabel =
    HADITH_ERROR_REPORT_CATEGORIES.find((c) => c.id === category)?.label ?? category;
  const chapterLine = chapter ? `${chapter.name_fr} (${chapter.name_ar})` : title;
  const lines = [
    `=== SIGNALEMENT DE RELECTURE — ${title.toUpperCase()} ===`,
    `Hadith : #${hadith.hadith_number} (${formatHadithReferenceBadge(hadith)})`,
    `Chapitre : ${chapterLine}`,
    `Source FR actuelle : ${hadith.source_fr ?? 'Aucune (arabe uniquement)'}`,
    `Type : ${catLabel}`,
    `Remarque du lecteur : ${message.trim()}`,
    '',
    '--- Texte arabe (Sunnah.com) ---',
    hadith.text_ar,
  ];
  if (hadith.text_fr) {
    lines.push('', '--- Traduction française actuelle ---', hadith.text_fr);
  }
  if (hadith.text_en) {
    lines.push('', '--- Référence anglaise (Sunnah.com) ---', hadith.text_en);
  }
  return lines.join('\n');
}

export function parseStoredNumberList(raw: string | null, maxItems = 120): number[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<number>();
    const clean: number[] = [];
    for (const item of parsed) {
      if (typeof item === 'number' && Number.isInteger(item) && item >= 1 && !seen.has(item)) {
        seen.add(item);
        clean.push(item);
        if (clean.length >= maxItems) break;
      }
    }
    return clean;
  } catch {
    return [];
  }
}

export function parseStoredNotesMap(raw: string | null): Record<string, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const clean: Record<string, string> = {};
    for (const [key, val] of Object.entries(parsed)) {
      if (/^\d{1,5}$/.test(key) && typeof val === 'string' && val.trim().length > 0) {
        clean[key] = val.slice(0, 1200);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function recordRecentHadith(
  existing: readonly number[],
  hadithNumber: number,
  maxRecent = 25
): number[] {
  const filtered = existing.filter((n) => n !== hadithNumber);
  return [hadithNumber, ...filtered].slice(0, maxRecent);
}
