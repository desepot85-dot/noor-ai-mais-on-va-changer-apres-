'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Loader2,
  Pencil,
  Search,
  Share2,
  Star,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { IslamicBookEntry } from '@/src/data/islamicBooksCatalog';
import {
  generateObsidianBackdropStars,
  type HadithFontStep,
} from '@/lib/hadith-empty-reader-logic';
import {
  decreaseHadithFontStep,
  increaseHadithFontStep,
} from '@/lib/sahih-muslim-reader-logic';
import {
  formatTafsirClipboard,
  getEntryTafsirAr,
  getEntryTafsirEn,
  resolveTafsirDisplayMeta,
  tafsirTickIndexToEntryIndex,
  type TafsirEntryRecord,
  type TafsirLanguageView,
  type TafsirSearchResultItem,
  type TafsirSurahRecord,
  type TafsirVolumeKey,
  type TafsirVolumeMeta,
} from '@/lib/tafsir-reader-logic';

interface TafsirGlassReaderProps {
  volumeKey: TafsirVolumeKey;
  book: IslamicBookEntry;
  onClose: () => void;
}

type TafsirViewMode = 'reading' | 'toc';
type TafsirTocTab = 'sourates' | 'versets' | 'favoris' | 'recents';

interface EntryApiPayload {
  entry: TafsirEntryRecord;
  surah: TafsirSurahRecord | null;
  total_entries: number;
  prev_entry_index: number | null;
  next_entry_index: number | null;
}

interface OverviewApiPayload {
  volume: TafsirVolumeMeta;
  surahs: TafsirSurahRecord[];
}

const PROGRESS_TICK_COUNT = 64;

const TOC_TABS: ReadonlyArray<{ id: TafsirTocTab; label: string }> = [
  { id: 'sourates', label: 'Sourates' },
  { id: 'versets', label: 'Versets' },
  { id: 'favoris', label: 'Favoris' },
  { id: 'recents', label: 'Récents' },
];

const ARABIC_FONT_CLASS: Record<HadithFontStep, string> = {
  sm: 'text-[19px] leading-[2.05] sm:text-[21px]',
  md: 'text-[22px] leading-[2.1] sm:text-[25px]',
  lg: 'text-[26px] leading-[2.15] sm:text-[29px]',
};

const LATIN_FONT_CLASS: Record<HadithFontStep, string> = {
  sm: 'text-[13.5px] leading-[1.78] sm:text-[14.5px]',
  md: 'text-[15px] leading-[1.85] sm:text-[16px]',
  lg: 'text-[17px] leading-[1.9] sm:text-[18.5px]',
};

function readNumberArrayStorage(key: string): number[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 1);
  } catch {
    return [];
  }
}

function readNotesStorage(key: string): Record<string, string> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string') out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export default function TafsirGlassReader({
  volumeKey,
  book,
  onClose,
}: TafsirGlassReaderProps) {
  const storagePrefix = `noor:tafsir:${volumeKey}`;
  const [viewMode, setViewMode] = useState<TafsirViewMode>('reading');
  const [langView, setLangView] = useState<TafsirLanguageView>('bilingual');
  const [focusMode, setFocusMode] = useState<boolean>(false);
  const [fontStep, setFontStep] = useState<HadithFontStep>('md');

  const [overview, setOverview] = useState<OverviewApiPayload | null>(null);
  const [currentIndex, setCurrentIndex] = useState<number>(1);
  const [entryData, setEntryData] = useState<EntryApiPayload | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  // TOC & Search state
  const [activeTocTab, setActiveTocTab] = useState<TafsirTocTab>('sourates');
  const [tocQuery, setTocQuery] = useState<string>('');
  const [selectedSurahId, setSelectedSurahId] = useState<number>(1);
  const [surahEntriesState, setSurahEntriesState] = useState<{
    surahId: number | null;
    entries: TafsirEntryRecord[];
  }>({ surahId: null, entries: [] });
  const [searchState, setSearchState] = useState<{
    query: string;
    total: number;
    results: TafsirSearchResultItem[];
  }>({ query: '', total: 0, results: [] });

  // Personal state (favorites, recents, notes, toast)
  const [favorites, setFavorites] = useState<number[]>(() =>
    readNumberArrayStorage(`${storagePrefix}:favorites`)
  );
  const [recents, setRecents] = useState<number[]>(() =>
    readNumberArrayStorage(`${storagePrefix}:recents`)
  );
  const [notesMap, setNotesMap] = useState<Record<string, string>>(() =>
    readNotesStorage(`${storagePrefix}:notes`)
  );
  const [noteDrawerOpen, setNoteDrawerOpen] = useState<boolean>(false);
  const [noteDraft, setNoteDraft] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const scrollAreaRef = useRef<HTMLDivElement | null>(null);
  const backdropStars = useMemo(() => generateObsidianBackdropStars(54), []);
  const progressTicks = useMemo(
    () => Array.from({ length: PROGRESS_TICK_COUNT }, (_, idx) => idx),
    []
  );

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === msg ? null : prev));
    }, 2200);
  }, []);

  // Load overview (surahs + volume metadata)
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/tafsir/${volumeKey}`)
      .then((res) => {
        if (!res.ok) throw new Error('Erreur lors du chargement du sommaire.');
        return res.json() as Promise<OverviewApiPayload>;
      })
      .then((data) => {
        if (!cancelled) {
          setOverview(data);
          if (data.surahs[0]) setSelectedSurahId(data.surahs[0].surah_id);
        }
      })
      .catch(() => {
        // Non-blocking; entry fetch handles critical error display
      });
    return () => {
      cancelled = true;
    };
  }, [volumeKey]);

  // Load active verse tafsir entry
  useEffect(() => {
    let cancelled = false;

    fetch(`/api/tafsir/${volumeKey}/entry/${currentIndex}`)
      .then((res) => {
        if (!res.ok) throw new Error('Impossible de charger ce verset.');
        return res.json() as Promise<EntryApiPayload>;
      })
      .then((data) => {
        if (cancelled) return;
        setLoadError(null);
        setEntryData(data);
        if (scrollAreaRef.current) {
          scrollAreaRef.current.scrollTo({ top: 0, behavior: 'auto' });
        }
        setRecents((prev) => {
          const next = [data.entry.entry_index, ...prev.filter((n) => n !== data.entry.entry_index)].slice(0, 40);
          try {
            window.localStorage.setItem(`${storagePrefix}:recents`, JSON.stringify(next));
          } catch {
            // ignore storage quota errors
          }
          return next;
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(err instanceof Error ? err.message : 'Erreur de chargement');
      });

    return () => {
      cancelled = true;
    };
  }, [volumeKey, currentIndex, storagePrefix]);

  // Load surah entries when viewing 'versets' tab in TOC
  useEffect(() => {
    if (viewMode !== 'toc' || activeTocTab !== 'versets') return;
    let cancelled = false;
    fetch(`/api/tafsir/${volumeKey}/surah/${selectedSurahId}?limit=300&offset=0`)
      .then((res) => res.json() as Promise<{ entries?: TafsirEntryRecord[] }>)
      .then((data) => {
        if (!cancelled) {
          setSurahEntriesState({
            surahId: selectedSurahId,
            entries: data.entries ?? [],
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSurahEntriesState({ surahId: selectedSurahId, entries: [] });
        }
      });
    return () => {
      cancelled = true;
    };
  }, [viewMode, activeTocTab, selectedSurahId, volumeKey]);

  // Live debounced search inside TOC
  useEffect(() => {
    if (viewMode !== 'toc') return;
    const trimmed = tocQuery.trim();
    if (!trimmed) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      fetch(`/api/tafsir/${volumeKey}/search?q=${encodeURIComponent(trimmed)}&limit=40`)
        .then((res) => res.json() as Promise<{ total?: number; results?: TafsirSearchResultItem[] }>)
        .then((data) => {
          if (!cancelled) {
            setSearchState({
              query: trimmed,
              results: data.results ?? [],
              total: data.total ?? 0,
            });
          }
        })
        .catch(() => {
          if (!cancelled) {
            setSearchState({ query: trimmed, results: [], total: 0 });
          }
        });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [viewMode, tocQuery, volumeKey]);

  const loadingEntry = !loadError && entryData?.entry.entry_index !== currentIndex;
  const loadingSurah = surahEntriesState.surahId !== selectedSurahId;
  const surahEntries = surahEntriesState.entries;
  const trimmedTocQuery = tocQuery.trim();
  const searching = Boolean(trimmedTocQuery) && searchState.query !== trimmedTocQuery;
  const searchResults =
    searchState.query === trimmedTocQuery ? searchState.results : [];
  const searchTotal =
    searchState.query === trimmedTocQuery ? searchState.total : 0;

  const totalEntries = entryData?.total_entries ?? overview?.volume.entries_count ?? 293;
  const activeEntry = entryData?.entry ?? null;
  const activeSurah = entryData?.surah ?? null;
  const displayMeta = useMemo(
    () => resolveTafsirDisplayMeta(overview?.volume ?? null),
    [overview]
  );
  const languageTabs = useMemo(() => {
    const tabs: Array<{ id: TafsirLanguageView; label: string }> = [
      { id: 'bilingual', label: 'Bilingue (FR + AR)' },
      { id: 'ar_ibn_kathir', label: displayMeta.arTabLabel },
    ];
    if (displayMeta.hasEnglishEdition) {
      tabs.push({ id: 'en_ibn_kathir', label: displayMeta.enTabLabel });
    }
    tabs.push({ id: 'fr_mukhtasar', label: 'Français · Al-Mukhtasar' });
    return tabs;
  }, [displayMeta]);

  const isFavorited = activeEntry ? favorites.includes(activeEntry.entry_index) : false;
  const hasSavedNote = activeEntry ? Boolean(notesMap[String(activeEntry.entry_index)]?.trim()) : false;

  const progress = useMemo(() => {
    const activeTickIndex =
      totalEntries <= 1
        ? 0
        : Math.max(
            0,
            Math.min(
              PROGRESS_TICK_COUNT - 1,
              Math.round(((currentIndex - 1) / (totalEntries - 1)) * (PROGRESS_TICK_COUNT - 1))
            )
          );
    return { activeTickIndex, filledTicks: activeTickIndex + 1 };
  }, [currentIndex, totalEntries]);

  const goToEntry = useCallback(
    (idx: number) => {
      const clamped = Math.max(1, Math.min(totalEntries, idx));
      setCurrentIndex(clamped);
      setViewMode('reading');
      setNoteDrawerOpen(false);
    },
    [totalEntries]
  );

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;
      if (e.key === 'Escape') {
        if (noteDrawerOpen) {
          setNoteDrawerOpen(false);
        } else if (viewMode === 'toc') {
          setViewMode('reading');
        } else {
          onClose();
        }
      } else if (viewMode === 'reading' && e.key === 'ArrowRight' && entryData?.next_entry_index) {
        goToEntry(entryData.next_entry_index);
      } else if (viewMode === 'reading' && e.key === 'ArrowLeft' && entryData?.prev_entry_index) {
        goToEntry(entryData.prev_entry_index);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [viewMode, noteDrawerOpen, entryData, goToEntry, onClose]);

  const toggleFavorite = () => {
    if (!activeEntry) return;
    const idx = activeEntry.entry_index;
    setFavorites((prev) => {
      const exists = prev.includes(idx);
      const next = exists ? prev.filter((n) => n !== idx) : [idx, ...prev];
      try {
        window.localStorage.setItem(`${storagePrefix}:favorites`, JSON.stringify(next));
      } catch {
        // ignore
      }
      showToast(exists ? 'Retiré des favoris' : `Verset ${activeEntry.verse_key} ajouté aux favoris`);
      return next;
    });
  };

  const handleCopy = async () => {
    if (!activeEntry) return;
    try {
      await navigator.clipboard.writeText(
        formatTafsirClipboard(activeEntry, activeSurah, langView, overview?.volume ?? null)
      );
      showToast(`Tafsir ${activeEntry.verse_key} copié`);
    } catch {
      showToast('Copie indisponible');
    }
  };

  const handleShare = async () => {
    if (!activeEntry) return;
    const text = formatTafsirClipboard(
      activeEntry,
      activeSurah,
      langView,
      overview?.volume ?? null
    );
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `${book.shortTitle} · ${activeEntry.verse_key}`,
          text,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await handleCopy();
  };

  const openNoteDrawer = () => {
    if (!activeEntry) return;
    setNoteDraft(notesMap[String(activeEntry.entry_index)] ?? '');
    setNoteDrawerOpen((v) => !v);
  };

  const saveNote = () => {
    if (!activeEntry) return;
    const key = String(activeEntry.entry_index);
    const trimmed = noteDraft.trim();
    const next = { ...notesMap };
    if (trimmed) {
      next[key] = trimmed;
    } else {
      delete next[key];
    }
    setNotesMap(next);
    try {
      window.localStorage.setItem(`${storagePrefix}:notes`, JSON.stringify(next));
    } catch {
      // ignore
    }
    setNoteDrawerOpen(false);
    showToast(trimmed ? 'Note enregistrée' : 'Note supprimée');
  };

  const renderParagraphs = (raw: string, rtl = false) => {
    const blocks = raw
      .split(/\n{2,}/)
      .map((b) => b.trim())
      .filter(Boolean);
    return blocks.map((para, idx) => (
      <p
        key={idx}
        dir={rtl ? 'rtl' : 'ltr'}
        className={
          rtl
            ? `mb-3.5 text-right font-serif text-[#F8F3E4] last:mb-0 ${ARABIC_FONT_CLASS[fontStep]}`
            : `mb-3 text-left text-slate-100/90 last:mb-0 ${LATIN_FONT_CLASS[fontStep]}`
        }
      >
        {para}
      </p>
    ));
  };

  const headerTitle = overview?.volume.short_title ?? book.shortTitle;
  const headerSubtitle = activeEntry && activeSurah
    ? `Sourate ${activeSurah.surah_id} · ${activeSurah.name_simple} (${activeSurah.name_french}) — Verset ${activeEntry.verse_key}`
    : overview?.volume.surah_range_label ?? book.title;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${book.title} — Lecteur Vérifié`}
      data-testid="book-reader-glass-modal"
      data-tafsir-reader="true"
      data-tafsir-volume={volumeKey}
      data-view-mode={viewMode}
      data-focus-mode={focusMode ? 'on' : 'off'}
      data-font-step={fontStep}
      data-book-id={book.id}
      data-is-quran="false"
      className="fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col items-center justify-center overflow-hidden bg-[#070B14] px-3 py-4 text-white sm:px-6 sm:py-6"
      style={{
        background:
          'radial-gradient(ellipse 84% 78% at 50% 48%, #0E1628 0%, #070B14 58%, #04070D 100%)',
      }}
    >
      {/* Starry Bleu Nuit Obsidienne Backdrop */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
          focusMode ? 'opacity-35' : 'opacity-100'
        }`}
      >
        {backdropStars.map((star) => (
          <span
            key={star.id}
            className="absolute rounded-full"
            style={{
              left: `${star.leftPct}%`,
              top: `${star.topPct}%`,
              width: `${star.sizePx}px`,
              height: `${star.sizePx}px`,
              opacity: star.opacity,
              backgroundColor: star.warm ? '#F5D587' : '#D4E4FF',
              boxShadow: star.warm
                ? '0 0 6px rgba(245, 213, 135, 0.55)'
                : '0 0 5px rgba(212, 228, 255, 0.35)',
            }}
          />
        ))}
      </div>

      {/* Warm Golden-Amber Backlit Glow */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 top-[51%] h-[540px] w-[660px] -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-500 ${
          focusMode ? 'opacity-50' : 'opacity-90'
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(226,184,96,0.20) 0%, rgba(196,148,62,0.10) 36%, rgba(56,48,28,0.04) 62%, rgba(7,11,20,0) 80%)',
        }}
      />

      {/* Outer Top-Left "< Retour" Button */}
      <button
        type="button"
        data-testid="tafsir-outer-back-btn"
        onClick={onClose}
        aria-label="Retour à la bibliothèque"
        className={`fixed left-3.5 top-3.5 z-40 inline-flex h-10 items-center gap-1.5 rounded-full border border-white/[0.14] bg-[rgba(7,11,20,0.56)] px-4 text-xs font-medium text-slate-100/90 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06),0_10px_28px_rgba(0,0,0,0.48)] backdrop-blur-[16px] transition-all hover:border-amber-300/45 hover:text-amber-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:left-7 sm:top-6 sm:h-[42px] sm:px-4.5 sm:text-[13px] ${
          focusMode ? 'opacity-65 hover:opacity-100' : 'opacity-100'
        }`}
      >
        <ChevronLeft className="h-3.5 w-3.5 text-slate-200/85" />
        <span>Retour</span>
      </button>

      {/* External Top-Center Floating 3D Noor Spark Mascot */}
      <div
        aria-hidden="true"
        className={`pointer-events-none fixed left-1/2 top-1 z-30 -translate-x-1/2 transition-opacity duration-500 sm:top-2 ${
          focusMode ? 'opacity-55' : 'opacity-100'
        }`}
      >
        <div className="relative flex h-[60px] w-[124px] items-center justify-center sm:h-[72px] sm:w-[144px]">
          <div
            className="absolute h-12 w-12 rounded-full opacity-75 blur-lg sm:h-14 sm:w-14"
            style={{
              background:
                'radial-gradient(circle, rgba(253,224,128,0.56) 0%, rgba(52,211,153,0.28) 55%, transparent 78%)',
            }}
          />
          <div
            className="absolute h-[26px] w-[96px] -rotate-[16deg] rounded-full border border-emerald-300/45 sm:h-[30px] sm:w-[116px]"
            style={{ clipPath: 'inset(0 0 50% 0)' }}
          />
          <div
            className="absolute h-[24px] w-[92px] rotate-[18deg] rounded-full border border-amber-300/50 sm:h-[28px] sm:w-[112px]"
            style={{ clipPath: 'inset(0 0 50% 0)' }}
          />
          <div className="animate-noor-float relative z-10 h-[44px] w-[44px] sm:h-[54px] sm:w-[54px]">
            <Image
              src="/images/noor-mascot.png"
              alt="Mascotte 3D Noor AI"
              fill
              sizes="58px"
              referrerPolicy="no-referrer"
              className="object-contain drop-shadow-[0_4px_14px_rgba(251,191,36,0.45)]"
            />
          </div>
          <div
            className="absolute z-20 h-[26px] w-[96px] -rotate-[16deg] rounded-full border-[1.3px] border-emerald-300/80 sm:h-[30px] sm:w-[116px]"
            style={{ clipPath: 'inset(50% 0 0 0)' }}
          />
          <div
            className="absolute z-20 h-[24px] w-[92px] rotate-[18deg] rounded-full border-[1.3px] border-amber-200/85 sm:h-[28px] sm:w-[112px]"
            style={{ clipPath: 'inset(50% 0 0 0)' }}
          />
        </div>
      </div>

      {/* Main Obsidian Frosted Glass Panel */}
      <motion.div
        initial={{ opacity: 0, scale: 0.985, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-20 mt-14 flex h-[min(82dvh,740px)] w-full max-w-[1040px] flex-col rounded-[24px] shadow-[0_28px_90px_rgba(0,0,0,0.72),0_0_46px_rgba(215,175,55,0.12)] sm:mt-16"
      >
        {/* Golden-to-Emerald Razor Rim */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 rounded-[24px] p-[1.25px]"
          style={{
            background:
              'linear-gradient(142deg, rgba(236,204,132,0.78) 0%, rgba(215,175,55,0.44) 38%, rgba(52,211,153,0.34) 72%, rgba(236,204,132,0.62) 100%)',
            WebkitMask:
              'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
          }}
        />

        <div
          className="relative flex h-full w-full flex-col overflow-hidden rounded-[24px] backdrop-blur-[18px]"
          style={{
            background: 'rgba(7, 11, 20, 0.56)',
            boxShadow: 'inset 0 0 0 1px rgba(215, 175, 55, 0.15)',
          }}
        >
          {/* Specular Top & Bottom Glints */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-0 h-[1.5px] w-64 -translate-x-1/2 bg-gradient-to-r from-transparent via-amber-100/80 to-transparent"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-1/2 h-[1.5px] w-72 -translate-x-1/2 bg-gradient-to-r from-transparent via-amber-200/75 to-transparent"
          />

          {/* Floating Toast Feedback */}
          {toastMsg ? (
            <div className="pointer-events-none absolute right-5 top-5 z-50 flex items-center gap-1.5 rounded-full border border-emerald-300/45 bg-[#08221A]/95 px-3.5 py-1.5 text-xs text-emerald-100 shadow-lg">
              <Check className="h-3.5 w-3.5 text-emerald-300" />
              <span>{toastMsg}</span>
            </div>
          ) : null}

          {viewMode === 'reading' ? (
            <>
              {/* Reading Header */}
              <header className="relative z-10 grid shrink-0 grid-cols-[1fr_auto_1fr] items-start gap-2 px-5 pb-3 pt-4 sm:px-7 sm:pt-5">
                <div className="flex items-center justify-start pt-1">
                  <button
                    type="button"
                    data-testid="tafsir-toc-open-btn"
                    onClick={() => setViewMode('toc')}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-normal text-slate-200/85 transition-colors hover:bg-white/[0.06] hover:text-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:text-[13.5px]"
                  >
                    <BookOpen className="h-3.5 w-3.5 text-amber-300/85" />
                    <span>Sommaire</span>
                  </button>
                </div>

                <div className="flex flex-col items-center text-center">
                  <h1
                    data-testid="tafsir-reader-title"
                    className="font-serif text-[20px] font-normal tracking-[0.015em] text-[#FBF7EC] sm:text-[26px] sm:leading-tight"
                  >
                    {headerTitle}
                  </h1>
                  <p
                    data-testid="tafsir-reader-subtitle"
                    className="mt-1 text-xs font-normal tracking-[0.01em] text-[#DFBE74] sm:text-[14px]"
                  >
                    {headerSubtitle}
                  </p>
                </div>

                <div className="flex items-center justify-end gap-1.5 pt-1 sm:gap-2.5">
                  <div className="inline-flex items-center rounded-md border border-white/[0.1] bg-white/[0.03]">
                    <button
                      type="button"
                      data-testid="tafsir-font-dec"
                      onClick={() => setFontStep((s) => decreaseHadithFontStep(s))}
                      aria-label="Réduire la police"
                      className="px-1.5 py-0.5 text-xs text-slate-200/85 transition-colors hover:text-amber-100"
                    >
                      A-
                    </button>
                    <span className="h-3 w-[1px] bg-white/15" aria-hidden="true" />
                    <button
                      type="button"
                      data-testid="tafsir-font-inc"
                      onClick={() => setFontStep((s) => increaseHadithFontStep(s))}
                      aria-label="Agrandir la police"
                      className="px-1.5 py-0.5 text-xs text-slate-200/85 transition-colors hover:text-amber-100"
                    >
                      A+
                    </button>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={focusMode}
                    data-testid="tafsir-focus-switch"
                    onClick={() => setFocusMode((v) => !v)}
                    aria-label="Activer le mode Focus"
                    className="inline-flex items-center gap-2 rounded-full py-0.5 text-xs font-normal text-slate-200/85 transition-colors hover:text-amber-100"
                  >
                    <span
                      aria-hidden="true"
                      className={`relative inline-flex h-[20px] w-[36px] shrink-0 items-center rounded-full border transition-all duration-300 ${
                        focusMode
                          ? 'border-emerald-300/70 bg-gradient-to-r from-[#134D38] via-[#1C6B4E] to-[#349E76]'
                          : 'border-white/[0.2] bg-[rgba(15,24,42,0.72)]'
                      }`}
                    >
                      <span
                        className={`inline-block h-[14px] w-[14px] rounded-full transition-transform duration-300 ${
                          focusMode
                            ? 'translate-x-[18px] bg-amber-100'
                            : 'translate-x-[2px] bg-[#6BC5A8]'
                        }`}
                      />
                    </span>
                    <span className="hidden whitespace-nowrap sm:inline">Focus Mode</span>
                  </button>
                </div>
              </header>

              {/* Language / Source Selector Bar */}
              <div
                data-testid="tafsir-mode-tabs"
                className="flex shrink-0 flex-wrap items-center justify-center gap-1.5 border-b border-white/[0.08] px-4 pb-3 pt-0.5 sm:gap-2"
              >
                {languageTabs.map((tab) => {
                  const active = langView === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      data-testid={`tafsir-mode-${tab.id}`}
                      aria-pressed={active}
                      onClick={() => setLangView(tab.id)}
                      className={`rounded-full border px-3 py-1 text-[11.5px] transition-all sm:px-3.5 sm:text-xs ${
                        active
                          ? 'border-[#DFBA62]/80 bg-[rgba(180,138,48,0.18)] text-amber-50 shadow-[0_0_14px_rgba(215,175,55,0.2)]'
                          : 'border-white/[0.12] bg-[rgba(15,22,38,0.45)] text-slate-300/80 hover:border-amber-200/35 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Scrollable Reading Surface */}
              <main
                ref={scrollAreaRef}
                data-testid="tafsir-reading-content"
                className="noor-scrollbar relative flex-1 overflow-y-auto px-5 py-4 sm:px-8 sm:py-5"
              >
                {loadingEntry ? (
                  <div className="flex h-full min-h-[260px] items-center justify-center gap-2.5 text-sm text-amber-100/75">
                    <Loader2 className="h-4 w-4 animate-spin text-amber-300" />
                    <span>Chargement du tafsir vérifié...</span>
                  </div>
                ) : loadError || !activeEntry ? (
                  <div className="flex h-full min-h-[260px] flex-col items-center justify-center gap-2 text-center text-sm text-rose-200/85">
                    <p>{loadError ?? 'Verset introuvable.'}</p>
                  </div>
                ) : (
                  <div className="mx-auto max-w-[820px] space-y-5">
                    {/* Verified Quranic Verse Card */}
                    <section
                      data-testid="tafsir-verse-card"
                      className="rounded-2xl border border-amber-300/25 bg-[rgba(14,22,38,0.68)] px-5 py-4 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.03)]"
                    >
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-200/80">
                        <span className="font-medium tracking-wide">
                          Verset {activeEntry.verse_key}
                          {activeSurah ? ` · ${activeSurah.name_simple} (${activeSurah.name_arabic})` : ''}
                        </span>
                        <span className="text-slate-300/70 tabular-nums">
                          Juz {activeEntry.juz_number} · Page {activeEntry.page_number}
                        </span>
                      </div>

                      <p
                        dir="rtl"
                        data-testid="tafsir-verse-arabic"
                        className={`text-right font-serif text-[#FCF6E3] ${ARABIC_FONT_CLASS[fontStep]}`}
                      >
                        {activeEntry.verse_arabic}
                      </p>

                      <p
                        data-testid="tafsir-verse-french"
                        className={`mt-3 border-t border-white/[0.08] pt-3 italic text-emerald-100/85 ${LATIN_FONT_CLASS[fontStep]}`}
                      >
                        « {activeEntry.verse_french} »
                      </p>
                    </section>

                    {/* French Al-Mukhtasar Block (shown in bilingual + fr_mukhtasar) */}
                    {(langView === 'bilingual' || langView === 'fr_mukhtasar') && (
                      <section
                        data-testid="tafsir-fr-mukhtasar-section"
                        className="rounded-2xl border border-emerald-300/20 bg-[rgba(10,20,30,0.58)] px-5 py-4"
                      >
                        <div className="mb-2.5 flex flex-wrap items-baseline justify-between gap-2 border-b border-white/[0.08] pb-2">
                          <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-emerald-300/90">
                            Explication Abrégée en Français
                          </h2>
                          <span className="text-[11px] text-slate-300/70">
                            Al-Mukhtasar fi Tafsir Al-Quran · Markaz Tafsir
                          </span>
                        </div>
                        <div>{renderParagraphs(activeEntry.tafsir_fr_mukhtasar, false)}</div>
                      </section>
                    )}

                    {/* Original Arabic Tafsir Block (shown in bilingual + ar_ibn_kathir) */}
                    {(langView === 'bilingual' || langView === 'ar_ibn_kathir') && (
                      <section
                        data-testid="tafsir-ar-ibn-kathir-section"
                        className="rounded-2xl border border-amber-200/20 bg-[rgba(12,18,32,0.62)] px-5 py-4"
                      >
                        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-white/[0.08] pb-2">
                          <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-amber-200/90">
                            {displayMeta.arSectionTitle}
                          </h2>
                          <span dir="rtl" className="font-serif text-sm text-amber-200/85">
                            {displayMeta.arSectionSubtitle}
                          </span>
                        </div>
                        {getEntryTafsirAr(activeEntry).trim() ? (
                          <div>{renderParagraphs(getEntryTafsirAr(activeEntry), true)}</div>
                        ) : (
                          <p className="text-sm italic text-slate-300/80">
                            Dans l’édition originale, ce verset est commenté au sein du groupe de versets adjacent. Utilisez « Verset précédent » pour lire l’exégèse arabe groupée sans aucun ajout artificiel.
                          </p>
                        )}
                      </section>
                    )}

                    {/* English Tafsir Block (shown in en_ibn_kathir when available) */}
                    {langView === 'en_ibn_kathir' && displayMeta.hasEnglishEdition && (
                      <section
                        data-testid="tafsir-en-ibn-kathir-section"
                        className="rounded-2xl border border-amber-200/20 bg-[rgba(12,18,32,0.62)] px-5 py-4"
                      >
                        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2 border-b border-white/[0.08] pb-2">
                          <h2 className="text-xs font-semibold uppercase tracking-[0.06em] text-amber-200/90">
                            {displayMeta.enSectionTitle}
                          </h2>
                          <span className="text-[11px] text-slate-300/70">
                            {displayMeta.enSectionSubtitle}
                          </span>
                        </div>
                        <div>{renderParagraphs(getEntryTafsirEn(activeEntry), false)}</div>
                      </section>
                    )}

                    {/* Transparent Scholarly Attribution Line */}
                    <p
                      data-testid="tafsir-attribution-line"
                      className="pb-1 text-center text-[11px] text-slate-400/80"
                    >
                      {displayMeta.attributionLine}
                    </p>
                  </div>
                )}

                {/* Inline Note Drawer */}
                {noteDrawerOpen && activeEntry ? (
                  <div className="mx-auto mt-4 max-w-[820px] rounded-2xl border border-amber-300/35 bg-[#0C1425]/95 p-4 shadow-xl">
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-xs font-medium text-amber-200">
                        Note personnelle — Verset {activeEntry.verse_key}
                      </span>
                      <button
                        type="button"
                        onClick={() => setNoteDrawerOpen(false)}
                        aria-label="Fermer la note"
                        className="text-slate-300 hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                    <textarea
                      rows={3}
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      placeholder="Écrire une réflexion personnelle sur ce verset..."
                      className="w-full rounded-xl border border-white/15 bg-[#070B14]/80 p-3 text-xs text-slate-100 placeholder:text-slate-400 focus:border-amber-300/60 focus:outline-none"
                    />
                    <div className="mt-2.5 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setNoteDrawerOpen(false)}
                        className="rounded-full border border-white/15 px-3.5 py-1.5 text-xs text-slate-300 hover:text-white"
                      >
                        Annuler
                      </button>
                      <button
                        type="button"
                        onClick={saveNote}
                        className="rounded-full border border-amber-300/60 bg-amber-400/20 px-4 py-1.5 text-xs font-medium text-amber-100 hover:bg-amber-400/30"
                      >
                        Enregistrer
                      </button>
                    </div>
                  </div>
                ) : null}
              </main>

              {/* Footer: Prev / Segmented Progress Track / Next + 4 Action Icons */}
              <footer className="relative z-10 shrink-0 px-4 pb-3.5 pt-1 sm:px-6 sm:pb-4">
                <div
                  aria-hidden="true"
                  className="mb-3 h-[1px] w-full bg-gradient-to-r from-transparent via-amber-200/35 to-transparent"
                />

                <div className="flex items-center justify-between gap-3 sm:gap-5">
                  <button
                    type="button"
                    data-testid="tafsir-prev-btn"
                    disabled={!entryData?.prev_entry_index}
                    onClick={() =>
                      entryData?.prev_entry_index && goToEntry(entryData.prev_entry_index)
                    }
                    className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-xs transition-all sm:h-[42px] sm:px-5 sm:text-[13.5px] ${
                      entryData?.prev_entry_index
                        ? 'border-white/[0.18] bg-[rgba(16,24,40,0.62)] text-slate-100 hover:border-amber-300/55 hover:text-amber-50'
                        : 'cursor-default border-white/[0.1] bg-[rgba(16,24,40,0.35)] text-slate-300/40'
                    }`}
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span className="whitespace-nowrap">Verset précédent</span>
                  </button>

                  {/* Interactive 64-tick Segmented Progress Track */}
                  <div className="hidden flex-1 flex-col items-center gap-1 sm:flex">
                    <div
                      role="group"
                      aria-label="Progression dans le tome"
                      className="flex w-full items-center justify-between gap-[3px] px-2"
                    >
                      {progressTicks.map((tick) => {
                        const isFilled = tick < progress.filledTicks;
                        const isActive = tick === progress.activeTickIndex;
                        return (
                          <button
                            key={tick}
                            type="button"
                            onClick={() =>
                              goToEntry(
                                tafsirTickIndexToEntryIndex(
                                  tick,
                                  PROGRESS_TICK_COUNT,
                                  totalEntries
                                )
                              )
                            }
                            aria-label={`Aller vers le verset ${tafsirTickIndexToEntryIndex(
                              tick,
                              PROGRESS_TICK_COUNT,
                              totalEntries
                            )}`}
                            className={`h-[10px] w-[2px] shrink-0 rounded-full transition-all hover:scale-y-125 ${
                              isActive
                                ? 'h-[14px] bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.8)]'
                                : isFilled
                                ? 'bg-emerald-300/75'
                                : 'bg-slate-200/24 hover:bg-amber-200/55'
                            }`}
                          />
                        );
                      })}
                    </div>
                    <span
                      data-testid="tafsir-counter"
                      className="text-[11px] text-slate-300/75 tabular-nums"
                    >
                      {activeEntry ? `${activeEntry.verse_key} · ` : ''}
                      {currentIndex} / {totalEntries}
                    </span>
                  </div>

                  <button
                    type="button"
                    data-testid="tafsir-next-btn"
                    disabled={!entryData?.next_entry_index}
                    onClick={() =>
                      entryData?.next_entry_index && goToEntry(entryData.next_entry_index)
                    }
                    className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-3.5 text-xs transition-all sm:h-[42px] sm:px-5 sm:text-[13.5px] ${
                      entryData?.next_entry_index
                        ? 'border-white/[0.18] bg-[rgba(16,24,40,0.62)] text-slate-100 hover:border-amber-300/55 hover:text-amber-50'
                        : 'cursor-default border-white/[0.1] bg-[rgba(16,24,40,0.35)] text-slate-300/40'
                    }`}
                  >
                    <span className="whitespace-nowrap">Verset suivant</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                <div
                  aria-hidden="true"
                  className="my-2.5 h-[1px] w-full bg-gradient-to-r from-transparent via-white/[0.1] to-transparent"
                />

                {/* 4 Action Buttons */}
                <div className="flex items-center justify-center gap-7 sm:gap-11">
                  <button
                    type="button"
                    data-testid="tafsir-action-favoris"
                    aria-pressed={isFavorited}
                    onClick={toggleFavorite}
                    className={`group flex flex-col items-center gap-1 text-[11px] transition-colors sm:text-xs ${
                      isFavorited ? 'text-amber-200' : 'text-slate-300/75 hover:text-amber-100'
                    }`}
                  >
                    <Star
                      className={`h-[17px] w-[17px] stroke-[1.5] ${
                        isFavorited ? 'fill-amber-300/80 text-amber-200' : ''
                      }`}
                    />
                    <span>Favoris</span>
                  </button>

                  <button
                    type="button"
                    data-testid="tafsir-action-copier"
                    onClick={handleCopy}
                    className="group flex flex-col items-center gap-1 text-[11px] text-slate-300/75 transition-colors hover:text-amber-100 sm:text-xs"
                  >
                    <Copy className="h-[17px] w-[17px] stroke-[1.5]" />
                    <span>Copier</span>
                  </button>

                  <button
                    type="button"
                    data-testid="tafsir-action-note"
                    aria-pressed={hasSavedNote}
                    onClick={openNoteDrawer}
                    className={`group flex flex-col items-center gap-1 text-[11px] transition-colors sm:text-xs ${
                      hasSavedNote ? 'text-emerald-200' : 'text-slate-300/75 hover:text-amber-100'
                    }`}
                  >
                    <Pencil className="h-[17px] w-[17px] stroke-[1.5]" />
                    <span>Note</span>
                  </button>

                  <button
                    type="button"
                    data-testid="tafsir-action-partager"
                    onClick={handleShare}
                    className="group flex flex-col items-center gap-1 text-[11px] text-slate-300/75 transition-colors hover:text-amber-100 sm:text-xs"
                  >
                    <Share2 className="h-[17px] w-[17px] stroke-[1.5]" />
                    <span>Partager</span>
                  </button>
                </div>
              </footer>
            </>
          ) : (
            /* ===================================================================
               TABLE DES MATIÈRES & RECHERCHE
            =================================================================== */
            <>
              <header className="relative z-10 flex shrink-0 flex-col px-5 pt-5 sm:px-7 sm:pt-6">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <div className="flex items-center justify-start">
                    <button
                      type="button"
                      data-testid="tafsir-toc-back-reading"
                      onClick={() => setViewMode('reading')}
                      className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs text-slate-200/85 hover:text-amber-100 sm:text-[13.5px]"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                      <span>Lecture</span>
                    </button>
                  </div>

                  <h1 className="text-center font-serif text-lg font-normal text-[#FBF7EC] sm:text-[23px]">
                    {headerTitle} — Table des Matières
                  </h1>

                  <div className="flex items-center justify-end">
                    <button
                      type="button"
                      onClick={onClose}
                      className="text-xs text-slate-300/80 hover:text-amber-100"
                    >
                      Bibliothèque
                    </button>
                  </div>
                </div>

                {/* Search Input */}
                <div className="mt-3.5">
                  <label htmlFor="tafsir-toc-search" className="sr-only">
                    Rechercher un verset (ex. 2:255) ou un mot-clé
                  </label>
                  <div className="flex h-10 items-center gap-2 rounded-full border border-white/[0.14] bg-[rgba(15,22,38,0.58)] px-4">
                    <input
                      id="tafsir-toc-search"
                      data-testid="tafsir-toc-search"
                      type="text"
                      value={tocQuery}
                      onChange={(e) => setTocQuery(e.target.value)}
                      placeholder="Rechercher un verset (ex. 2:255), un mot en français ou en arabe..."
                      className="w-full min-w-0 bg-transparent text-xs text-slate-100 placeholder:text-slate-400/80 focus:outline-none sm:text-[13.5px]"
                    />
                    {tocQuery ? (
                      <button
                        type="button"
                        onClick={() => setTocQuery('')}
                        aria-label="Effacer la recherche"
                        className="text-slate-400 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    ) : (
                      <Search className="h-4 w-4 shrink-0 text-slate-300/75" aria-hidden="true" />
                    )}
                  </div>
                </div>

                {/* TOC Tabs */}
                {!tocQuery.trim() && (
                  <nav
                    aria-label="Onglets du sommaire"
                    className="mt-3 flex flex-wrap items-center justify-center gap-2"
                  >
                    {TOC_TABS.map((tab) => {
                      const isActive = activeTocTab === tab.id;
                      return (
                        <button
                          key={tab.id}
                          type="button"
                          data-testid={`tafsir-toc-tab-${tab.id}`}
                          aria-pressed={isActive}
                          onClick={() => setActiveTocTab(tab.id)}
                          className={`rounded-full border px-4 py-1.5 text-xs transition-all sm:px-5 sm:text-[13px] ${
                            isActive
                              ? 'border-[#DFBA62]/85 bg-[rgba(180,138,48,0.16)] text-amber-50'
                              : 'border-white/[0.14] bg-[rgba(15,22,38,0.44)] text-slate-200/80 hover:border-amber-200/40'
                          }`}
                        >
                          {tab.label}
                        </button>
                      );
                    })}
                  </nav>
                )}
              </header>

              {/* TOC Content */}
              <main className="noor-scrollbar relative mt-4 flex-1 overflow-y-auto px-5 pb-5 sm:px-7">
                {tocQuery.trim() ? (
                  <div className="space-y-2.5">
                    <p className="text-xs text-amber-200/80">
                      {searching
                        ? 'Recherche en cours...'
                        : `${searchTotal} résultat${searchTotal > 1 ? 's' : ''} pour « ${tocQuery.trim()} »`}
                    </p>
                    {searchResults.map((item) => (
                      <button
                        key={item.verse_key}
                        type="button"
                        data-testid={`tafsir-search-hit-${item.verse_key}`}
                        onClick={() => goToEntry(item.entry_index)}
                        className="flex w-full flex-col gap-1.5 rounded-2xl border border-white/[0.1] bg-[rgba(14,22,38,0.58)] px-4 py-3 text-left transition-colors hover:border-amber-300/50 hover:bg-[rgba(22,32,54,0.72)]"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-amber-200">
                            Verset {item.verse_key} · {item.surah_name_simple}
                          </span>
                          <span dir="rtl" className="font-serif text-sm text-amber-100/85">
                            {item.surah_name_arabic}
                          </span>
                        </div>
                        <p className="line-clamp-2 text-xs text-slate-200/85">
                          {item.excerpt_fr}
                        </p>
                      </button>
                    ))}
                  </div>
                ) : activeTocTab === 'sourates' ? (
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    {(overview?.surahs ?? []).map((s) => (
                      <div
                        key={s.surah_id}
                        className="flex flex-col justify-between rounded-2xl border border-amber-200/20 bg-[rgba(14,22,38,0.58)] p-4"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="text-[11px] font-medium text-amber-300/90 tabular-nums">
                              Sourate {s.surah_id} · {s.verses_count} versets
                            </p>
                            <h2 className="mt-0.5 font-serif text-lg text-[#FBF7EC]">
                              {s.name_simple}
                            </h2>
                            <p className="text-xs text-slate-300/80">{s.name_french}</p>
                          </div>
                          <span dir="rtl" className="font-serif text-2xl text-amber-200">
                            {s.name_arabic}
                          </span>
                        </div>

                        <div className="mt-4 flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => goToEntry(s.start_entry_index)}
                            className="flex-1 rounded-full border border-amber-300/45 bg-amber-400/15 px-3.5 py-1.5 text-xs font-medium text-amber-100 hover:bg-amber-400/25"
                          >
                            Lire dès le verset {s.surah_id}:1
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSurahId(s.surah_id);
                              setActiveTocTab('versets');
                            }}
                            className="rounded-full border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs text-slate-200 hover:border-amber-200/40"
                          >
                            Liste
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : activeTocTab === 'versets' ? (
                  <div className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      {(overview?.surahs ?? []).map((s) => (
                        <button
                          key={s.surah_id}
                          type="button"
                          onClick={() => setSelectedSurahId(s.surah_id)}
                          className={`rounded-full border px-3.5 py-1 text-xs ${
                            selectedSurahId === s.surah_id
                              ? 'border-amber-300/75 bg-amber-400/20 text-amber-50'
                              : 'border-white/15 bg-white/[0.04] text-slate-300'
                          }`}
                        >
                          {s.surah_id}. {s.name_simple} ({s.verses_count})
                        </button>
                      ))}
                    </div>

                    {loadingSurah ? (
                      <div className="flex items-center justify-center py-10 text-xs text-amber-100/75">
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Chargement des versets...
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {surahEntries.map((e) => (
                          <button
                            key={e.verse_key}
                            type="button"
                            onClick={() => goToEntry(e.entry_index)}
                            className="flex w-full items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[rgba(14,22,38,0.52)] px-4 py-2.5 text-left transition-colors hover:border-amber-300/45"
                          >
                            <div className="min-w-0">
                              <span className="text-xs font-semibold text-amber-200 tabular-nums">
                                {e.verse_key}
                              </span>
                              <p className="mt-0.5 truncate text-xs text-slate-200/85">
                                {e.verse_french}
                              </p>
                            </div>
                            <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ) : activeTocTab === 'favoris' ? (
                  favorites.length === 0 ? (
                    <p className="py-12 text-center text-xs text-slate-400">
                      Aucun verset enregistré en favori dans ce tome.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {favorites.map((idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => goToEntry(idx)}
                          className="rounded-xl border border-amber-300/30 bg-[rgba(180,138,48,0.12)] px-3 py-2.5 text-xs font-medium text-amber-100 hover:border-amber-300/60"
                        >
                          Entrée #{idx}
                        </button>
                      ))}
                    </div>
                  )
                ) : recents.length === 0 ? (
                  <p className="py-12 text-center text-xs text-slate-400">
                    Aucun verset consulté récemment.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                    {recents.map((idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => goToEntry(idx)}
                        className="rounded-xl border border-white/15 bg-[rgba(14,22,38,0.55)] px-3 py-2.5 text-xs text-slate-200 hover:border-amber-300/50"
                      >
                        Entrée #{idx}
                      </button>
                    ))}
                  </div>
                )}
              </main>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
