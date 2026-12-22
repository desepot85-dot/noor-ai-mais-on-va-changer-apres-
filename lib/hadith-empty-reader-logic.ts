import type { IslamicBookEntry } from '@/src/data/islamicBooksCatalog';

export type EmptyHadithViewMode = 'reading' | 'toc';

export type EmptyHadithTocTab = 'livres' | 'chapitres' | 'favoris' | 'recents';

export interface EmptyHadithTocTabDef {
  id: EmptyHadithTocTab;
  label: string;
}

export const EMPTY_HADITH_TOC_TABS: ReadonlyArray<EmptyHadithTocTabDef> = [
  { id: 'livres', label: 'Livres' },
  { id: 'chapitres', label: 'Chapitres' },
  { id: 'favoris', label: 'Favoris' },
  { id: 'recents', label: 'Récents' },
];

export type HadithFontStep = 'sm' | 'md' | 'lg';

const FONT_STEP_ORDER: ReadonlyArray<HadithFontStep> = ['sm', 'md', 'lg'];

export function cycleHadithFontStep(current: HadithFontStep): HadithFontStep {
  const idx = FONT_STEP_ORDER.indexOf(current);
  return FONT_STEP_ORDER[(idx + 1) % FONT_STEP_ORDER.length];
}

export type BookReaderKind =
  | 'quran'
  | 'bukhari'
  | 'muslim'
  | 'nawawi'
  | 'tafsir'
  | 'hisn'
  | 'empty';

/**
 * Pure routing decision for BookReaderGlassModal:
 * ONLY verified ingested datasets (Saint Coran, Sahih Al-Boukhari, Sahih Muslim,
 * 40 Hadiths d'An-Nawawi, 10 Tafsir volumes, and 6 Hisn Al-Muslim volumes) open populated readers.
 * Every other book in the 50-book library MUST open the completely empty Obsidian
 * frosted glass reader with zero fabricated text or editorial placeholders.
 */
export function resolveBookReaderKind(
  book: Pick<
    IslamicBookEntry,
    'isQuran' | 'hadithCollectionKey' | 'tafsirVolumeKey' | 'hisnVolumeKey'
  >
): BookReaderKind {
  if (book.isQuran) return 'quran';
  if (book.hadithCollectionKey === 'bukhari') return 'bukhari';
  if (book.hadithCollectionKey === 'muslim') return 'muslim';
  if (book.hadithCollectionKey === 'nawawi') return 'nawawi';
  if (book.tafsirVolumeKey) return 'tafsir';
  if (book.hisnVolumeKey) return 'hisn';
  return 'empty';
}

export interface EmptyHadithHeaderMeta {
  title: string;
  chapterLine: string;
  tocTitle: string;
  prevLabel: string;
  nextLabel: string;
  searchPlaceholder: string;
}

/**
 * Resolves the clean header metadata for the empty Obsidian glass reader.
 * Strictly preserves "Sahih Muslim" + "Chapitre : Le Livre de la Foi" for Sahih Muslim.
 */
export function resolveEmptyHadithHeaderMeta(
  book: Pick<IslamicBookEntry, 'shortTitle' | 'hadithCollectionKey' | 'chapters'> &
    Partial<Pick<IslamicBookEntry, 'categoryId' | 'categoryLabel'>>
): EmptyHadithHeaderMeta {
  const isHadith = book.categoryId === 'hadith' || Boolean(book.hadithCollectionKey);
  const prevLabel = isHadith ? 'Hadith précédent' : 'Page précédente';
  const nextLabel = isHadith ? 'Hadith suivant' : 'Page suivante';
  const searchPlaceholder = isHadith
    ? 'Rechercher un hadith, un chapitre, un numéro...'
    : 'Rechercher un chapitre, un passage, un numéro...';

  if (book.hadithCollectionKey === 'muslim') {
    return {
      title: 'Sahih Muslim',
      chapterLine: 'Chapitre : Le Livre de la Foi',
      tocTitle: 'Sahih Muslim — Table des Matières',
      prevLabel,
      nextLabel,
      searchPlaceholder,
    };
  }

  const firstChapter = book.chapters[0]?.trim();
  const title = book.shortTitle;
  return {
    title,
    chapterLine: firstChapter
      ? `Chapitre : ${firstChapter}`
      : (book.categoryLabel ?? ''),
    tocTitle: `${title} — Table des Matières`,
    prevLabel,
    nextLabel,
    searchPlaceholder,
  };
}

export interface ObsidianStarPoint {
  id: number;
  leftPct: number;
  topPct: number;
  sizePx: number;
  opacity: number;
  warm: boolean;
}

/**
 * Generates deterministic starlight & golden dust coordinates for the
 * Bleu Nuit Obsidienne (#070B14) backdrop (no Math.random hydration mismatch).
 */
export function generateObsidianBackdropStars(count: number): ObsidianStarPoint[] {
  const safeCount = Math.max(0, Math.min(120, Math.floor(count)));
  const stars: ObsidianStarPoint[] = [];
  for (let i = 0; i < safeCount; i++) {
    const leftPct = Number((((i * 73 + 17) % 991) / 9.91).toFixed(2));
    const topPct = Number((((i * 197 + 43) % 983) / 9.83).toFixed(2));
    const sizeBucket = (i * 29 + 7) % 10;
    const sizePx = sizeBucket === 0 ? 3.2 : sizeBucket <= 3 ? 2.2 : 1.4;
    const opacity = Number((0.22 + ((i * 53) % 60) / 100).toFixed(2));
    stars.push({
      id: i,
      leftPct,
      topPct,
      sizePx,
      opacity,
      warm: i % 3 !== 0,
    });
  }
  return stars;
}
