'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Flag,
  Loader2,
  Pencil,
  Search,
  Share2,
  Star,
  X,
} from 'lucide-react';
import { motion } from 'motion/react';
import type {
  HadithSearchResultItem,
  SahihMuslimChapterRecord,
  SahihMuslimHadithRecord,
} from '@/lib/hadith-canonical';
import {
  EMPTY_HADITH_TOC_TABS,
  generateObsidianBackdropStars,
  type EmptyHadithTocTab,
  type EmptyHadithViewMode,
  type HadithFontStep,
} from '@/lib/hadith-empty-reader-logic';
import {
  HADITH_ERROR_REPORT_CATEGORIES,
  appendHadithErrorReport,
  computeSegmentedProgress,
  decreaseHadithFontStep,
  formatHadithErrorReportForReviewer,
  formatHadithForClipboard,
  formatHadithReferenceBadge,
  getHadithAttributionLabel,
  getHadithTypographyScale,
  getVerifiedHadithCollectionConfig,
  increaseHadithFontStep,
  isLongHadithEntry,
  parseStoredErrorReports,
  parseStoredNotesMap,
  parseStoredNumberList,
  recordRecentHadith,
  tickIndexToHadithNumber,
  validateHadithErrorReportMessage,
  type HadithErrorReportCategory,
  type HadithErrorReportRecord,
  type VerifiedHadithCollectionId,
} from '@/lib/sahih-muslim-reader-logic';

interface SahihMuslimGlassReaderProps {
  onClose: () => void;
  collection?: VerifiedHadithCollectionId;
}

interface SingleHadithApiPayload {
  source: string;
  hadith: SahihMuslimHadithRecord;
  chapter: SahihMuslimChapterRecord | null;
  prev_hadith_number: number | null;
  next_hadith_number: number | null;
}

interface OverviewApiPayload {
  book: {
    name_en: string;
    name_fr: string;
    name_ar: string;
    total_chapters: number;
    total_hadiths: number;
  };
  chapters: SahihMuslimChapterRecord[];
}

interface SearchApiPayload {
  query: string;
  total: number;
  results: HadithSearchResultItem[];
}

const LEFT_TICKS = 18;
const RIGHT_TICKS = 18;
const TOTAL_TICKS = LEFT_TICKS + RIGHT_TICKS;

export default function SahihMuslimGlassReader({
  onClose,
  collection = 'muslim',
}: SahihMuslimGlassReaderProps) {
  const config = getVerifiedHadithCollectionConfig(collection);
  const storageFavoritesKey = `${config.storagePrefix}_favorites_v1`;
  const storageNotesKey = `${config.storagePrefix}_notes_v1`;
  const storageRecentsKey = `${config.storagePrefix}_recents_v1`;
  const storageErrorReportsKey = `${config.storagePrefix}_error_reports_v1`;

  const [viewMode, setViewMode] = useState<EmptyHadithViewMode>('reading');
  const [focusMode, setFocusMode] = useState<boolean>(false);
  const [fontStep, setFontStep] = useState<HadithFontStep>('md');
  const [currentNumber, setCurrentNumber] = useState<number>(
    config.defaultStartHadith
  );
  const [totalHadiths, setTotalHadiths] = useState<number>(config.defaultTotalHadiths);
  const [chapters, setChapters] = useState<SahihMuslimChapterRecord[]>([]);

  const [hadithData, setHadithData] = useState<SingleHadithApiPayload | null>(null);
  const [isLoadingHadith, setIsLoadingHadith] = useState<boolean>(true);
  const [hadithError, setHadithError] = useState<string | null>(null);

  const [isExpandedFullText, setIsExpandedFullText] = useState<boolean>(false);
  const [showEnglishFallback, setShowEnglishFallback] = useState<boolean>(false);

  // User study state (lazily hydrated from localStorage on client)
  const [favorites, setFavorites] = useState<number[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      return parseStoredNumberList(window.localStorage.getItem(storageFavoritesKey));
    } catch {
      return [];
    }
  });
  const [recents, setRecents] = useState<number[]>(() => {
    if (typeof window === 'undefined') return [config.defaultStartHadith];
    try {
      const stored = parseStoredNumberList(window.localStorage.getItem(storageRecentsKey), 25);
      return stored.length > 0 ? stored : [config.defaultStartHadith];
    } catch {
      return [config.defaultStartHadith];
    }
  });
  const [notesMap, setNotesMap] = useState<Record<string, string>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      return parseStoredNotesMap(window.localStorage.getItem(storageNotesKey));
    } catch {
      return {};
    }
  });
  const [isNoteOpen, setIsNoteOpen] = useState<boolean>(false);
  const [noteDraft, setNoteDraft] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      const stored = parseStoredNotesMap(window.localStorage.getItem(storageNotesKey));
      return stored[String(config.defaultStartHadith)] ?? '';
    } catch {
      return '';
    }
  });
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied'>('idle');
  const [shareStatus, setShareStatus] = useState<'idle' | 'shared'>('idle');
  const [errorReports, setErrorReports] = useState<HadithErrorReportRecord[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      return parseStoredErrorReports(window.localStorage.getItem(storageErrorReportsKey));
    } catch {
      return [];
    }
  });
  const [isReportOpen, setIsReportOpen] = useState<boolean>(false);
  const [reportCategory, setReportCategory] =
    useState<HadithErrorReportCategory>('translation_error');
  const [reportDraft, setReportDraft] = useState<string>('');
  const [reportValidationError, setReportValidationError] = useState<string | null>(null);
  const [reportStatus, setReportStatus] = useState<'idle' | 'saved' | 'copied'>('idle');

  // TOC & live search state
  const [activeTocTab, setActiveTocTab] = useState<EmptyHadithTocTab>('chapitres');
  const [tocQuery, setTocQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<HadithSearchResultItem[]>([]);
  const [searchTotal, setSearchTotal] = useState<number>(0);
  const [isSearching, setIsSearching] = useState<boolean>(false);

  const hadithCacheRef = useRef<Map<number, SingleHadithApiPayload>>(new Map());
  const readingScrollRef = useRef<HTMLDivElement | null>(null);
  const [retryCounter, setRetryCounter] = useState<number>(0);

  const backdropStars = useMemo(() => generateObsidianBackdropStars(56), []);
  const typography = useMemo(() => getHadithTypographyScale(fontStep), [fontStep]);

  const navigateToHadith = useCallback(
    (targetNumber: number) => {
      const clamped = Math.max(1, Math.min(totalHadiths, targetNumber));
      setCurrentNumber(clamped);
      setIsExpandedFullText(false);
      setShowEnglishFallback(false);
      setHadithError(null);
      setIsReportOpen(false);
      setReportValidationError(null);
      setReportStatus('idle');
      setNoteDraft(notesMap[String(clamped)] ?? '');
      setRecents((prev) => {
        const next = recordRecentHadith(prev, clamped, 25);
        try {
          window.localStorage.setItem(storageRecentsKey, JSON.stringify(next));
        } catch {
          // Ignore storage errors in restricted frames
        }
        return next;
      });
      const cached = hadithCacheRef.current.get(clamped);
      if (cached) {
        setHadithData(cached);
        setIsLoadingHadith(false);
        if (readingScrollRef.current) {
          readingScrollRef.current.scrollTop = 0;
        }
      } else {
        setIsLoadingHadith(true);
      }
    },
    [notesMap, storageRecentsKey, totalHadiths]
  );

  // Load verified chapters & exact book total once
  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    fetch(config.apiBase, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<OverviewApiPayload>;
      })
      .then((payload) => {
        if (!active) return;
        setChapters(payload.chapters ?? []);
        if (payload.book?.total_hadiths > 0) {
          setTotalHadiths(payload.book.total_hadiths);
        }
      })
      .catch(() => {
        // Non-blocking: individual hadith endpoint still works
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [config.apiBase]);

  // Load active hadith verbatim from verified backend API (async callbacks only)
  useEffect(() => {
    if (hadithCacheRef.current.has(currentNumber)) {
      return;
    }

    let active = true;
    const controller = new AbortController();

    fetch(`${config.apiBase}/${currentNumber}`, { signal: controller.signal })
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<SingleHadithApiPayload>;
      })
      .then((payload) => {
        if (!active) return;
        hadithCacheRef.current.set(currentNumber, payload);
        setHadithData(payload);
        setHadithError(null);
        setIsLoadingHadith(false);
        if (readingScrollRef.current) {
          readingScrollRef.current.scrollTop = 0;
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setHadithError('Impossible de charger ce hadith depuis la base vérifiée.');
        setIsLoadingHadith(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [config.apiBase, currentNumber, retryCounter]);

  // Live debounced search when inside Table des Matières
  useEffect(() => {
    const q = tocQuery.trim();
    if (viewMode !== 'toc' || q.length < 2) {
      return;
    }

    let active = true;
    const controller = new AbortController();

    const timer = window.setTimeout(() => {
      if (!active) return;
      setIsSearching(true);
      fetch(`${config.apiBase}/search?q=${encodeURIComponent(q)}&limit=30`, {
        signal: controller.signal,
      })
        .then((res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return res.json() as Promise<SearchApiPayload>;
        })
        .then((payload) => {
          if (!active) return;
          setSearchResults(payload.results ?? []);
          setSearchTotal(payload.total ?? 0);
          setIsSearching(false);
        })
        .catch((err: unknown) => {
          if (!active) return;
          if (err instanceof DOMException && err.name === 'AbortError') return;
          setIsSearching(false);
        });
    }, 220);

    return () => {
      active = false;
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [config.apiBase, tocQuery, viewMode]);

  const handleTocQueryChange = (nextValue: string) => {
    setTocQuery(nextValue);
    if (nextValue.trim().length < 2) {
      setSearchResults([]);
      setSearchTotal(0);
      setIsSearching(false);
    }
  };

  const goToPrevious = useCallback(() => {
    navigateToHadith(currentNumber - 1);
  }, [currentNumber, navigateToHadith]);

  const goToNext = useCallback(() => {
    navigateToHadith(currentNumber + 1);
  }, [currentNumber, navigateToHadith]);

  // Keyboard shortcuts (ArrowLeft/ArrowRight when not typing)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);
      if (isTyping) return;

      if (e.key === 'Escape') {
        if (isNoteOpen) {
          setIsNoteOpen(false);
        } else if (viewMode === 'toc') {
          setViewMode('reading');
        } else {
          onClose();
        }
        return;
      }

      if (viewMode === 'reading') {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          goToPrevious();
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          goToNext();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goToNext, goToPrevious, isNoteOpen, onClose, viewMode]);

  const activeHadith = hadithData?.hadith ?? null;
  const activeChapter = hadithData?.chapter ?? null;

  const chapterFrTitle = activeChapter?.name_fr ?? config.defaultChapterFr;
  const chapterArTitle = activeChapter?.name_ar ?? config.defaultChapterAr;

  const isFavorited = favorites.includes(currentNumber);
  const savedNoteForCurrent = notesMap[String(currentNumber)] ?? '';
  const hasSavedNote = savedNoteForCurrent.trim().length > 0;
  const isLong = useMemo(
    () => isLongHadithEntry(activeHadith?.text_ar, activeHadith?.text_fr),
    [activeHadith]
  );

  const progress = useMemo(
    () => computeSegmentedProgress(currentNumber, totalHadiths, LEFT_TICKS, RIGHT_TICKS),
    [currentNumber, totalHadiths]
  );

  const handleToggleFavorite = () => {
    setFavorites((prev) => {
      const next = prev.includes(currentNumber)
        ? prev.filter((id) => id !== currentNumber)
        : [currentNumber, ...prev];
      try {
        window.localStorage.setItem(storageFavoritesKey, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  };

  const handleCopyHadith = async () => {
    if (!activeHadith) return;
    const formatted = formatHadithForClipboard(activeHadith, activeChapter, collection);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(formatted);
      }
      setCopyStatus('copied');
      window.setTimeout(() => setCopyStatus('idle'), 1800);
    } catch {
      setCopyStatus('copied');
      window.setTimeout(() => setCopyStatus('idle'), 1800);
    }
  };

  const handleShareHadith = async () => {
    if (!activeHadith) return;
    const formatted = formatHadithForClipboard(activeHadith, activeChapter, collection);
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: `${config.title} — ${chapterFrTitle}`,
          text: formatted,
        });
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(formatted);
      }
      setShareStatus('shared');
      window.setTimeout(() => setShareStatus('idle'), 1800);
    } catch {
      // User dismissed native share dialog or clipboard unavailable
    }
  };

  const handleSaveNote = () => {
    const trimmed = noteDraft.trim().slice(0, 1200);
    setNotesMap((prev) => {
      const next = { ...prev };
      if (trimmed.length === 0) {
        delete next[String(currentNumber)];
      } else {
        next[String(currentNumber)] = trimmed;
      }
      try {
        window.localStorage.setItem(storageNotesKey, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
    setIsNoteOpen(false);
  };

  const handleToggleReportDrawer = () => {
    setIsNoteOpen(false);
    setReportValidationError(null);
    setReportStatus('idle');
    setIsReportOpen((prev) => {
      const next = !prev;
      if (next && activeHadith && !activeHadith.text_fr) {
        setReportCategory('missing_translation');
      } else if (next) {
        setReportCategory('translation_error');
      }
      return next;
    });
  };

  const handleSubmitErrorReport = () => {
    if (!activeHadith) return;
    const validation = validateHadithErrorReportMessage(reportDraft);
    if (!validation.valid) {
      setReportValidationError(
        validation.error ?? 'Veuillez préciser le problème constaté.'
      );
      return;
    }
    const prefix = collection === 'bukhari' ? 'sb' : collection === 'nawawi' ? 'nw' : 'sm';
    const newReport: HadithErrorReportRecord = {
      id: `${prefix}-${activeHadith.hadith_number}-${Date.now()}`,
      hadith_number: activeHadith.hadith_number,
      reference_badge: formatHadithReferenceBadge(activeHadith),
      chapter_name_fr: chapterFrTitle,
      category: reportCategory,
      message: validation.trimmed,
      source_fr: activeHadith.source_fr ?? null,
      created_at: new Date().toISOString(),
    };
    setErrorReports((prev) => {
      const next = appendHadithErrorReport(prev, newReport, 100);
      try {
        window.localStorage.setItem(storageErrorReportsKey, JSON.stringify(next));
      } catch {
        // Ignore storage errors in restricted frames
      }
      return next;
    });
    setReportDraft('');
    setReportValidationError(null);
    setReportStatus('saved');
  };

  const handleCopyErrorReportForReviewer = async () => {
    if (!activeHadith) return;
    const validation = validateHadithErrorReportMessage(reportDraft);
    if (!validation.valid) {
      setReportValidationError(
        validation.error ?? 'Veuillez préciser le problème constaté avant de copier.'
      );
      return;
    }
    const formatted = formatHadithErrorReportForReviewer(
      activeHadith,
      activeChapter,
      reportCategory,
      validation.trimmed,
      collection
    );
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(formatted);
      }
      setReportValidationError(null);
      setReportStatus('copied');
    } catch {
      setReportStatus('copied');
    }
  };

  const openHadithFromToc = (hadithNum: number) => {
    navigateToHadith(hadithNum);
    setViewMode('reading');
  };

  const filteredChapters = useMemo(() => {
    const q = tocQuery.trim().toLowerCase();
    if (!q) return chapters;
    return chapters.filter(
      (ch) =>
        ch.name_fr.toLowerCase().includes(q) ||
        ch.name_en.toLowerCase().includes(q) ||
        ch.name_ar.includes(tocQuery.trim()) ||
        String(ch.chapter_number) === q
    );
  }, [chapters, tocQuery]);

  const isPrevDisabled = currentNumber <= 1;
  const isNextDisabled = currentNumber >= totalHadiths;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        viewMode === 'reading'
          ? `${config.title} — ${chapterFrTitle}`
          : `${config.title} — Table des Matières`
      }
      data-testid="book-reader-glass-modal"
      data-hadith-collection={collection}
      data-sahih-muslim-reader={collection === 'muslim' ? 'true' : undefined}
      data-view-mode={viewMode}
      data-focus-mode={focusMode ? 'on' : 'off'}
      data-font-step={fontStep}
      data-hadith-number={currentNumber}
      data-book-id={
        collection === 'bukhari'
          ? 'sahih-bukhari'
          : collection === 'nawawi'
            ? 'nawawi-40'
            : 'sahih-muslim'
      }
      data-is-quran="false"
      className="fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col items-center justify-center overflow-hidden bg-[#070B14] px-3 py-4 text-white sm:px-6 sm:py-6"
      style={{
        background:
          'radial-gradient(ellipse 84% 78% at 50% 48%, #0E1628 0%, #070B14 58%, #04070D 100%)',
      }}
    >
      {/* Starry Bleu Nuit Obsidienne & Anthracite Ambient Backdrop */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 transition-opacity duration-500 ${
          focusMode ? 'opacity-25' : 'opacity-100'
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

      {/* Subtle Warm Amber & Smoky Slate Ambient Glow Behind the Reading Panel */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 top-[48%] h-[620px] w-[960px] -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-500 ${
          focusMode ? 'opacity-30' : 'opacity-95'
        }`}
        style={{
          background:
            'radial-gradient(ellipse 68% 58% at 32% 28%, rgba(220,206,178,0.14) 0%, rgba(215,175,55,0.11) 34%, rgba(44,58,86,0.12) 60%, rgba(7,11,20,0) 82%)',
        }}
      />

      {/* Outer Top-Left "< Retour" Glass Pill Button */}
      <button
        type="button"
        data-testid="hadith-outer-back-btn"
        onClick={onClose}
        aria-label="Retour à la bibliothèque"
        className={`fixed left-3.5 top-3.5 z-40 inline-flex h-10 items-center gap-1.5 rounded-full border border-white/[0.14] bg-[rgba(7,11,20,0.52)] px-4 text-xs font-medium text-slate-100/90 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06),0_10px_28px_rgba(0,0,0,0.48)] backdrop-blur-[16px] transition-all hover:border-amber-300/45 hover:text-amber-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:left-7 sm:top-6 sm:h-[42px] sm:px-4.5 sm:text-[13px] ${
          focusMode ? 'opacity-45 hover:opacity-100' : 'opacity-100'
        }`}
      >
        <ChevronLeft className="h-3.5 w-3.5 text-slate-200/85" />
        <span className="whitespace-nowrap">Retour</span>
      </button>

      {/* External Top-Center Glowing 3D Noor Spark Mascot Hovering Above the Main Panel */}
      <div
        aria-hidden="true"
        data-testid="hadith-reader-mascot"
        className={`pointer-events-none fixed left-1/2 top-1 z-30 -translate-x-1/2 transition-opacity duration-500 sm:top-2 ${
          focusMode ? 'opacity-40' : 'opacity-100'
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
              priority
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

      {/* Main Centered Transparent Obsidian Glass Reading Panel */}
      <motion.div
        initial={{ opacity: 0, scale: 0.985, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-20 mt-14 flex h-[min(81dvh,725px)] w-full max-w-[1140px] flex-col rounded-[24px] shadow-[0_28px_90px_rgba(0,0,0,0.74),0_0_48px_rgba(215,175,55,0.12)] sm:mt-16"
      >
        {/* Border-Only Warm Golden Rim (Never Bleeds Into Glass Interior) */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 rounded-[24px] p-[1.25px]"
          style={{
            background:
              'linear-gradient(142deg, rgba(238,205,132,0.82) 0%, rgba(215,175,55,0.44) 38%, rgba(205,178,108,0.34) 72%, rgba(238,205,132,0.68) 100%)',
            WebkitMask:
              'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
          }}
        />

        {/* Inner Frosted Obsidian Glass Surface */}
        <div
          className="relative flex h-full w-full flex-col overflow-hidden rounded-[24px] backdrop-blur-[16px]"
          style={{
            background: 'rgba(7, 11, 20, 0.4)',
            boxShadow: 'inset 0 0 0 1px rgba(215, 175, 55, 0.15)',
          }}
        >
          {/* Delicate Frosted Crystal Specular Veil (Matches Smoky Slate Glass Depth) */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              background:
                'radial-gradient(ellipse 75% 65% at 14% 8%, rgba(255,244,218,0.11) 0%, rgba(164,180,210,0.05) 38%, rgba(12,18,32,0.02) 72%, transparent 100%), linear-gradient(180deg, rgba(255,255,255,0.055) 0%, rgba(255,255,255,0.015) 42%, rgba(5,8,15,0.18) 100%)',
            }}
          />
          {/* Subtle Top & Bottom Golden Specular Glass Glints */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-0 h-[1.5px] w-80 -translate-x-1/2 bg-gradient-to-r from-transparent via-amber-100/80 to-transparent"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-1/2 h-[1.5px] w-80 -translate-x-1/2 bg-gradient-to-r from-transparent via-amber-200/70 to-transparent"
          />

          {viewMode === 'reading' ? (
            <>
              {/* =================================================================
                  READING HEADER: < Retour | Sahih Muslim + Chapitre + كتاب | A-/A+ + Focus Mode
              ================================================================= */}
              <header className="relative z-10 grid shrink-0 grid-cols-[1fr_auto_1fr] items-start gap-2 px-4 pb-2 pt-4 sm:px-8 sm:pb-3 sm:pt-6">
                {/* Inner-Left: "< Retour" (Opens Sahih Muslim Table des Matières) */}
                <div className="flex items-center justify-start pt-1">
                  <button
                    type="button"
                    data-testid="hadith-inner-back-btn"
                    onClick={() => setViewMode('toc')}
                    aria-label={`Ouvrir la table des matières de ${config.title}`}
                    className={`inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-normal text-slate-200/85 transition-all hover:text-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:text-[13.5px] ${
                      focusMode ? 'opacity-50 hover:opacity-100' : 'opacity-100'
                    }`}
                  >
                    <ChevronLeft className="h-3.5 w-3.5 text-slate-300/80" />
                    <span className="whitespace-nowrap">Retour</span>
                  </button>
                </div>

                {/* Center: Golden Collection Title + "Chapitre : ..." + Arabic Title */}
                <div className="flex min-w-0 flex-col items-center text-center">
                  <h1
                    data-testid="hadith-reader-title"
                    className="font-serif text-[23px] font-normal tracking-[0.018em] text-[#ECD39B] sm:text-[31px] sm:leading-[1.15]"
                  >
                    {config.title}
                  </h1>
                  <p
                    data-testid="hadith-reader-chapter"
                    className="mt-1 max-w-[240px] truncate text-xs font-normal tracking-[0.01em] text-[#DFBA62] sm:max-w-[520px] sm:text-[15px]"
                  >
                    Chapitre : {chapterFrTitle}
                  </p>
                  <p
                    dir="rtl"
                    lang="ar"
                    data-testid="hadith-reader-chapter-ar"
                    className="font-arabic mt-0.5 text-[16px] leading-snug text-[#F2E7CF]/95 sm:text-[19px]"
                  >
                    {chapterArTitle}
                  </p>
                </div>

                {/* Far Right: A-/A+ Control + Focus Mode Switch */}
                <div className="flex items-center justify-end gap-2 pt-1 sm:gap-3.5">
                  <div
                    role="group"
                    aria-label="Taille du texte"
                    className={`inline-flex items-center text-xs font-normal tracking-[0.02em] text-slate-200/85 sm:text-[13.5px] ${
                      focusMode ? 'opacity-65 hover:opacity-100' : 'opacity-100'
                    }`}
                  >
                    <button
                      type="button"
                      data-testid="hadith-font-decrease-btn"
                      onClick={() => setFontStep((prev) => decreaseHadithFontStep(prev))}
                      disabled={fontStep === 'sm'}
                      aria-label="Réduire la taille du texte"
                      className="rounded-l-md px-0.5 py-1 transition-colors hover:bg-white/[0.08] hover:text-amber-100 disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                    >
                      A-
                    </button>
                    <span aria-hidden="true" className="text-slate-400/70">
                      /
                    </span>
                    <button
                      type="button"
                      data-testid="hadith-font-increase-btn"
                      onClick={() => setFontStep((prev) => increaseHadithFontStep(prev))}
                      disabled={fontStep === 'lg'}
                      aria-label="Agrandir la taille du texte"
                      className="rounded-r-md px-0.5 py-1 transition-colors hover:bg-white/[0.08] hover:text-amber-100 disabled:opacity-40 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                    >
                      A+
                    </button>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={focusMode}
                    data-testid="hadith-focus-mode-switch"
                    onClick={() => setFocusMode((v) => !v)}
                    aria-label="Activer le mode Focus"
                    className="inline-flex items-center gap-2 rounded-full py-0.5 text-xs font-normal text-slate-200/85 transition-colors hover:text-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:text-[13px]"
                  >
                    <span
                      aria-hidden="true"
                      className={`relative inline-flex h-[20px] w-[36px] shrink-0 items-center rounded-full border transition-all duration-300 ${
                        focusMode
                          ? 'border-emerald-300/70 bg-gradient-to-r from-[#134D38] via-[#1C6B4E] to-[#349E76] shadow-[0_0_12px_rgba(52,211,153,0.38)]'
                          : 'border-white/[0.22] bg-[rgba(22,30,48,0.72)]'
                      }`}
                    >
                      <span
                        className={`inline-block h-[14px] w-[14px] rounded-full transition-transform duration-300 ${
                          focusMode
                            ? 'translate-x-[18px] bg-amber-100 shadow-[0_0_8px_rgba(251,191,36,0.6)]'
                            : 'translate-x-[2px] bg-[#A7B2C4]'
                        }`}
                      />
                    </span>
                    <span className="hidden whitespace-nowrap sm:inline">
                      Focus Mode
                    </span>
                  </button>
                </div>
              </header>

              {/* =================================================================
                  CENTER LIVE BILINGUAL HADITH READING STAGE (100% VERBATIM API)
              ================================================================= */}
              <main
                ref={readingScrollRef}
                data-testid="hadith-reading-content"
                aria-live="polite"
                className="noor-scrollbar relative flex flex-1 min-h-0 flex-col overflow-y-auto px-5 py-3 select-text sm:px-12 sm:py-4"
              >
                {isLoadingHadith && !activeHadith ? (
                  <div className="my-auto flex flex-col items-center justify-center gap-3 py-10 text-slate-300/80">
                    <Loader2 className="h-6 w-6 animate-spin text-amber-300/80" />
                    <p className="text-xs tracking-wide text-slate-300/75">
                      Chargement du hadith authentique…
                    </p>
                  </div>
                ) : hadithError ? (
                  <div className="my-auto flex flex-col items-center justify-center gap-3 py-10 text-center">
                    <p className="text-sm text-amber-200/90">{hadithError}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setHadithError(null);
                        setIsLoadingHadith(true);
                        setRetryCounter((c) => c + 1);
                      }}
                      className="rounded-full border border-amber-300/40 bg-amber-300/10 px-4 py-1.5 text-xs text-amber-100 transition-colors hover:bg-amber-300/20"
                    >
                      Réessayer
                    </button>
                  </div>
                ) : activeHadith ? (
                  <div className="my-auto mx-auto flex w-full max-w-[960px] flex-col items-center text-center">
                    {/* Original Vocalized Arabic Hadith (Tashkil/Harakat preserved 100% verbatim) */}
                    <p
                      dir="rtl"
                      lang="ar"
                      data-testid="hadith-text-arabic"
                      className={`font-arabic w-full text-center font-normal text-[#FAF5E8] drop-shadow-[0_1px_10px_rgba(0,0,0,0.42)] ${
                        typography.arabicClass
                      } ${isLong && !isExpandedFullText ? 'line-clamp-4' : ''}`}
                    >
                      {activeHadith.text_ar}
                    </p>

                    {/* Verified French Translation (or honest notice if untranslated in source) */}
                    {activeHadith.text_fr ? (
                      <p
                        lang="fr"
                        data-testid="hadith-text-french"
                        className={`mt-4 w-full max-w-[880px] text-center font-light tracking-[0.006em] text-[#D3DAE6] sm:mt-5 ${
                          typography.frenchClass
                        } ${isLong && !isExpandedFullText ? 'line-clamp-3' : ''}`}
                      >
                        {activeHadith.text_fr}
                      </p>
                    ) : (
                      <div
                        data-testid="hadith-text-french-unavailable"
                        className="mt-4 flex flex-col items-center gap-2 sm:mt-5"
                      >
                        <p className="text-xs italic text-slate-400/90 sm:text-[13.5px]">
                          {activeHadith.reference_book === 0
                            ? 'Traduction française écartée par mesure de rigueur (décalage détecté dans la source externe). Le texte arabe intégral ci-dessus est vérifié sur Sunnah.com.'
                            : 'Traduction française non disponible dans la source vérifiée (texte arabe intégral vérifié sur Sunnah.com).'}
                        </p>
                        {activeHadith.text_en && (
                          <>
                            <button
                              type="button"
                              onClick={() => setShowEnglishFallback((v) => !v)}
                              className="text-xs text-amber-200/85 underline-offset-4 transition-colors hover:text-amber-100 hover:underline"
                            >
                              {showEnglishFallback
                                ? 'Masquer la référence anglaise (Sunnah.com)'
                                : 'Afficher la référence anglaise (Sunnah.com)'}
                            </button>
                            {showEnglishFallback && (
                              <p
                                lang="en"
                                className="mt-1 max-w-[800px] text-center text-xs leading-relaxed text-slate-300/85 sm:text-sm"
                              >
                                {activeHadith.text_en}
                              </p>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    {/* Attribution Metadata + Full-Text Disclosure for Long Narrations */}
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5 text-[12px] font-light tracking-[0.015em] text-[#98A4B8] sm:mt-5 sm:text-[13.5px]">
                      <span data-testid="hadith-attribution-label">
                        {getHadithAttributionLabel(activeHadith, collection)}
                      </span>
                      <span aria-hidden="true" className="text-slate-500/70">
                        ·
                      </span>
                      <span
                        data-testid="hadith-ref-meta"
                        className="text-[#C8B27D]/85 tabular-nums"
                      >
                        {formatHadithReferenceBadge(activeHadith)}
                      </span>
                      {isLong && (
                        <>
                          <span aria-hidden="true" className="text-slate-500/70">
                            ·
                          </span>
                          <button
                            type="button"
                            data-testid="hadith-toggle-fulltext-btn"
                            onClick={() => setIsExpandedFullText((v) => !v)}
                            className="font-normal text-[#E6C574] underline-offset-4 transition-colors hover:text-amber-100 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                          >
                            {isExpandedFullText
                              ? 'Réduire l’aperçu'
                              : 'Lire le hadith intégral'}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ) : null}
              </main>

              {/* Optional Inline Personal Study Note Drawer */}
              {isNoteOpen && (
                <div
                  data-testid="hadith-note-drawer"
                  className="relative z-20 mx-4 mb-2 rounded-2xl border border-amber-200/25 bg-[rgba(9,14,26,0.88)] p-3.5 shadow-[0_12px_32px_rgba(0,0,0,0.55)] backdrop-blur-md sm:mx-8"
                >
                  <div className="mb-2 flex items-center justify-between">
                    <label
                      htmlFor="hadith-personal-note"
                      className="text-xs font-medium text-[#E5C57B]"
                    >
                      Note personnelle — Hadith {currentNumber}
                    </label>
                    <button
                      type="button"
                      onClick={() => setIsNoteOpen(false)}
                      aria-label="Fermer la note"
                      className="rounded-md p-1 text-slate-400 transition-colors hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <textarea
                    id="hadith-personal-note"
                    rows={2}
                    maxLength={1200}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Ajouter une réflexion, un enseignement ou un repère sur ce hadith…"
                    className="w-full resize-none rounded-xl border border-white/[0.12] bg-[rgba(7,11,20,0.75)] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-400/75 focus:border-amber-300/45 focus:outline-none sm:text-[13px]"
                  />
                  <div className="mt-2 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setIsNoteOpen(false)}
                      className="rounded-full px-3 py-1 text-xs text-slate-300/80 transition-colors hover:text-white"
                    >
                      Annuler
                    </button>
                    <button
                      type="button"
                      data-testid="hadith-note-save-btn"
                      onClick={handleSaveNote}
                      className="rounded-full border border-amber-300/45 bg-amber-300/18 px-3.5 py-1 text-xs font-medium text-amber-100 transition-colors hover:bg-amber-300/28"
                    >
                      Enregistrer
                    </button>
                  </div>
                </div>
              )}

              {/* Discreet Inline Error Report Drawer (Community / Scholarly Review) */}
              {isReportOpen && activeHadith && (
                <div
                  data-testid="hadith-report-drawer"
                  className="relative z-20 mx-4 mb-2 rounded-2xl border border-amber-200/25 bg-[rgba(9,14,26,0.92)] p-3.5 shadow-[0_14px_34px_rgba(0,0,0,0.62)] backdrop-blur-md sm:mx-8"
                >
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <div>
                      <label
                        htmlFor="hadith-error-report-input"
                        className="text-xs font-medium text-[#E5C57B]"
                      >
                        Signaler une erreur — Hadith {activeHadith.hadith_number} (
                        {formatHadithReferenceBadge(activeHadith)})
                      </label>
                      <p className="text-[11px] text-slate-400">
                        Votre remarque est enregistrée pour relecture humaine et peut être copiée pour un relecteur qualifié.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsReportOpen(false)}
                      aria-label="Fermer le signalement"
                      className="rounded-md p-1 text-slate-400 transition-colors hover:text-white"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div
                    role="radiogroup"
                    aria-label="Type de signalement"
                    className="mb-2 flex flex-wrap gap-1.5"
                  >
                    {HADITH_ERROR_REPORT_CATEGORIES.map((cat) => {
                      const active = reportCategory === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          data-testid={`hadith-report-cat-${cat.id}`}
                          onClick={() => setReportCategory(cat.id)}
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] transition-colors ${
                            active
                              ? 'border-[#DFBA62]/80 bg-[rgba(180,138,48,0.2)] text-amber-100'
                              : 'border-white/[0.12] bg-[rgba(15,22,38,0.5)] text-slate-300/80 hover:border-amber-200/35 hover:text-white'
                          }`}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>

                  <textarea
                    id="hadith-error-report-input"
                    data-testid="hadith-report-textarea"
                    rows={2}
                    maxLength={1000}
                    value={reportDraft}
                    onChange={(e) => {
                      setReportDraft(e.target.value);
                      if (reportValidationError) setReportValidationError(null);
                      if (reportStatus !== 'idle') setReportStatus('idle');
                    }}
                    placeholder="Décrivez précisément l’erreur constatée (mot, nuance, nom du rapporteur, référence)…"
                    className="w-full resize-none rounded-xl border border-white/[0.12] bg-[rgba(7,11,20,0.78)] px-3 py-2 text-xs text-slate-100 placeholder:text-slate-400/75 focus:border-amber-300/45 focus:outline-none sm:text-[13px]"
                  />

                  {reportValidationError && (
                    <p
                      role="alert"
                      data-testid="hadith-report-validation-error"
                      className="mt-1.5 text-[11px] text-amber-300"
                    >
                      {reportValidationError}
                    </p>
                  )}

                  {reportStatus === 'saved' && (
                    <p
                      data-testid="hadith-report-confirmation"
                      className="mt-1.5 text-[11px] text-emerald-300"
                    >
                      Signalement enregistré pour relecture ({errorReports.length} au total sur cet appareil).
                    </p>
                  )}

                  {reportStatus === 'copied' && (
                    <p
                      data-testid="hadith-report-confirmation"
                      className="mt-1.5 text-[11px] text-emerald-300"
                    >
                      Fiche complète (arabe + français + anglais + remarque) copiée pour un relecteur.
                    </p>
                  )}

                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      {errorReports.length > 0
                        ? `${errorReports.length} signalement${errorReports.length > 1 ? 's' : ''} enregistré${errorReports.length > 1 ? 's' : ''}`
                        : 'Aucun signalement enregistré'}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        data-testid="hadith-report-copy-btn"
                        onClick={handleCopyErrorReportForReviewer}
                        className="rounded-full border border-white/[0.14] bg-[rgba(16,24,40,0.65)] px-3 py-1 text-xs text-slate-200 transition-colors hover:border-amber-200/40 hover:text-amber-100"
                      >
                        Copier pour relecteur
                      </button>
                      <button
                        type="button"
                        data-testid="hadith-report-submit-btn"
                        onClick={handleSubmitErrorReport}
                        className="rounded-full border border-amber-300/45 bg-amber-300/18 px-3.5 py-1 text-xs font-medium text-amber-100 transition-colors hover:bg-amber-300/28"
                      >
                        Enregistrer
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* =================================================================
                  FOOTER: Navigation Pills + Segmented Progress & Counter + 4 Icons
              ================================================================= */}
              <footer className="relative z-10 shrink-0 px-4 pb-3.5 pt-1 sm:px-7 sm:pb-4">
                {/* Bottom Navigation Row (Stacks cleanly on narrow mobile, 3-column on sm+) */}
                <div className="flex flex-wrap items-center justify-between gap-x-2.5 gap-y-2 sm:flex-nowrap sm:gap-5">
                  <button
                    type="button"
                    disabled={isPrevDisabled}
                    data-testid="hadith-prev-btn"
                    onClick={goToPrevious}
                    className={`order-2 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-normal transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:order-1 sm:h-[42px] sm:gap-2 sm:px-5 sm:text-[13.5px] ${
                      isPrevDisabled
                        ? 'cursor-not-allowed border-white/[0.1] bg-[rgba(16,24,40,0.36)] text-slate-300/38'
                        : 'border-white/[0.16] bg-[rgba(16,24,40,0.52)] text-slate-200/85 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.04)] hover:border-amber-300/45 hover:bg-[rgba(24,34,54,0.68)] hover:text-amber-50'
                    }`}
                  >
                    <ArrowLeft className="h-3.5 w-3.5 opacity-80" />
                    <span className="whitespace-nowrap">Hadith précédent</span>
                  </button>

                  {/* Segmented Golden/Dim Progress Track + Centered "Hadith X / N" Counter */}
                  <div className="order-1 flex w-full min-w-0 items-center justify-center gap-3 sm:order-2 sm:w-auto sm:flex-1 sm:gap-4">
                    {/* Left Segmented Tick Bank */}
                    <div
                      aria-hidden="true"
                      className="hidden flex-1 items-center justify-end gap-[4px] sm:flex"
                    >
                      {Array.from({ length: LEFT_TICKS }, (_, idx) => {
                        const isActive = idx < progress.leftActiveCount;
                        return (
                          <button
                            key={`l-${idx}`}
                            type="button"
                            tabIndex={-1}
                            onClick={() =>
                              navigateToHadith(
                                tickIndexToHadithNumber(idx, TOTAL_TICKS, totalHadiths)
                              )
                            }
                            aria-label={`Aller au hadith ${tickIndexToHadithNumber(
                              idx,
                              TOTAL_TICKS,
                              totalHadiths
                            )}`}
                            className={`h-[10px] w-[3px] shrink-0 rounded-full transition-colors ${
                              isActive
                                ? 'bg-[#E6C26D] shadow-[0_0_8px_rgba(230,194,109,0.55)]'
                                : 'bg-slate-400/28 hover:bg-amber-200/55'
                            }`}
                          />
                        );
                      })}
                    </div>

                    {/* Centered Tabular Counter */}
                    <div
                      data-testid="hadith-progress-counter"
                      className="shrink-0 whitespace-nowrap text-xs font-normal tracking-[0.015em] tabular-nums sm:text-[14px]"
                    >
                      <span className="text-[#E6C26D]">Hadith {currentNumber}</span>
                      <span className="text-slate-400/85"> / {totalHadiths}</span>
                    </div>

                    {/* Right Segmented Tick Bank */}
                    <div
                      aria-hidden="true"
                      className="hidden flex-1 items-center justify-start gap-[4px] sm:flex"
                    >
                      {Array.from({ length: RIGHT_TICKS }, (_, idx) => {
                        const isActive = idx < progress.rightActiveCount;
                        const globalIdx = LEFT_TICKS + idx;
                        return (
                          <button
                            key={`r-${idx}`}
                            type="button"
                            tabIndex={-1}
                            onClick={() =>
                              navigateToHadith(
                                tickIndexToHadithNumber(globalIdx, TOTAL_TICKS, totalHadiths)
                              )
                            }
                            aria-label={`Aller au hadith ${tickIndexToHadithNumber(
                              globalIdx,
                              TOTAL_TICKS,
                              totalHadiths
                            )}`}
                            className={`h-[10px] w-[3px] shrink-0 rounded-full transition-colors ${
                              isActive
                                ? 'bg-[#E6C26D] shadow-[0_0_8px_rgba(230,194,109,0.55)]'
                                : 'bg-slate-400/28 hover:bg-amber-200/55'
                            }`}
                          />
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isNextDisabled}
                    data-testid="hadith-next-btn"
                    onClick={goToNext}
                    className={`order-3 inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-normal transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:h-[42px] sm:gap-2 sm:px-5 sm:text-[13.5px] ${
                      isNextDisabled
                        ? 'cursor-not-allowed border-white/[0.1] bg-[rgba(16,24,40,0.36)] text-slate-300/38'
                        : 'border-white/[0.16] bg-[rgba(16,24,40,0.52)] text-slate-200/85 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.04)] hover:border-amber-300/45 hover:bg-[rgba(24,34,54,0.68)] hover:text-amber-50'
                    }`}
                  >
                    <span className="whitespace-nowrap">Hadith suivant</span>
                    <ArrowRight className="h-3.5 w-3.5 opacity-80" />
                  </button>
                </div>

                {/* Hairline Divider Above 4-Icon Action Row */}
                <div
                  aria-hidden="true"
                  className="my-3 h-[1px] w-full bg-gradient-to-r from-transparent via-white/[0.12] to-transparent"
                />

                {/* Minimal 4-Icon Action Row: Favoris, Copier, Note, Partager */}
                <div
                  data-testid="hadith-action-row"
                  className={`flex items-center justify-center gap-8 transition-opacity duration-300 sm:gap-12 ${
                    focusMode ? 'opacity-55 hover:opacity-100' : 'opacity-100'
                  }`}
                >
                  <button
                    type="button"
                    data-testid="hadith-action-favoris"
                    aria-pressed={isFavorited}
                    onClick={handleToggleFavorite}
                    className={`group flex flex-col items-center gap-1 text-[11px] font-light tracking-[0.015em] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:text-xs ${
                      isFavorited
                        ? 'text-amber-200'
                        : 'text-slate-300/80 hover:text-amber-100'
                    }`}
                  >
                    <Star
                      className={`h-[17px] w-[17px] stroke-[1.45] transition-transform group-hover:scale-105 ${
                        isFavorited ? 'fill-amber-300/85 text-amber-200' : ''
                      }`}
                    />
                    <span>Favoris</span>
                  </button>

                  <button
                    type="button"
                    data-testid="hadith-action-copier"
                    onClick={handleCopyHadith}
                    className={`group flex flex-col items-center gap-1 text-[11px] font-light tracking-[0.015em] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:text-xs ${
                      copyStatus === 'copied'
                        ? 'text-emerald-300'
                        : 'text-slate-300/80 hover:text-amber-100'
                    }`}
                  >
                    {copyStatus === 'copied' ? (
                      <Check className="h-[17px] w-[17px] stroke-[1.6]" />
                    ) : (
                      <Copy className="h-[17px] w-[17px] stroke-[1.45] transition-transform group-hover:scale-105" />
                    )}
                    <span>{copyStatus === 'copied' ? 'Copié' : 'Copier'}</span>
                  </button>

                  <button
                    type="button"
                    data-testid="hadith-action-note"
                    aria-expanded={isNoteOpen}
                    onClick={() => {
                      setIsReportOpen(false);
                      setIsNoteOpen((v) => !v);
                    }}
                    className={`group flex flex-col items-center gap-1 text-[11px] font-light tracking-[0.015em] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:text-xs ${
                      hasSavedNote || isNoteOpen
                        ? 'text-amber-200'
                        : 'text-slate-300/80 hover:text-amber-100'
                    }`}
                  >
                    <Pencil className="h-[17px] w-[17px] stroke-[1.45] transition-transform group-hover:scale-105" />
                    <span>Note</span>
                  </button>

                  <button
                    type="button"
                    data-testid="hadith-action-partager"
                    onClick={handleShareHadith}
                    className={`group flex flex-col items-center gap-1 text-[11px] font-light tracking-[0.015em] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:text-xs ${
                      shareStatus === 'shared'
                        ? 'text-emerald-300'
                        : 'text-slate-300/80 hover:text-amber-100'
                    }`}
                  >
                    {shareStatus === 'shared' ? (
                      <Check className="h-[17px] w-[17px] stroke-[1.6]" />
                    ) : (
                      <Share2 className="h-[17px] w-[17px] stroke-[1.45] transition-transform group-hover:scale-105" />
                    )}
                    <span>{shareStatus === 'shared' ? 'Partagé' : 'Partager'}</span>
                  </button>

                  <button
                    type="button"
                    data-testid="hadith-action-signaler"
                    aria-expanded={isReportOpen}
                    aria-label="Signaler une erreur sur ce hadith"
                    onClick={handleToggleReportDrawer}
                    className={`group flex flex-col items-center gap-1 text-[11px] font-light tracking-[0.015em] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:text-xs ${
                      isReportOpen ||
                      errorReports.some((r) => r.hadith_number === currentNumber)
                        ? 'text-amber-200'
                        : 'text-slate-300/80 hover:text-amber-100'
                    }`}
                  >
                    <Flag className="h-[17px] w-[17px] stroke-[1.45] transition-transform group-hover:scale-105" />
                    <span>Signaler</span>
                  </button>
                </div>
              </footer>
            </>
          ) : (
            /* ===================================================================
               VIEW B — LIVE SAHIH MUSLIM TABLE DES MATIÈRES (57 VERIFIED KITABS)
            =================================================================== */
            <>
              <header className="relative z-10 flex shrink-0 flex-col px-5 pt-5 sm:px-7 sm:pt-6">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <div className="flex items-center justify-start">
                    <button
                      type="button"
                      data-testid="hadith-toc-library-btn"
                      onClick={() => setViewMode('reading')}
                      className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-normal text-slate-200/85 transition-colors hover:text-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:text-[13.5px]"
                    >
                      <ChevronLeft className="h-3.5 w-3.5 text-slate-300/80" />
                      <span>Lecture</span>
                    </button>
                  </div>

                  <h1
                    data-testid="hadith-toc-title"
                    className="text-center font-serif text-lg font-normal tracking-[0.01em] text-[#ECD39B] sm:text-[24px]"
                  >
                    {config.title} — Table des Matières
                  </h1>

                  <div className="flex items-center justify-end text-xs text-slate-400/85 tabular-nums">
                    {chapters.length === 1 ? '1 recueil' : `${chapters.length} livres`} · {totalHadiths} hadiths
                  </div>
                </div>

                {/* Live Search Bar (French, Arabic with/without Tashkil, or 1:1 ref) */}
                <div className="mt-3.5">
                  <label htmlFor={`sahih-${collection}-toc-search`} className="sr-only">
                    Rechercher un chapitre, un hadith, un mot ou une référence
                  </label>
                  <div className="flex h-10 items-center gap-2 rounded-full border border-white/[0.14] bg-[rgba(15,22,38,0.52)] px-4 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.04)]">
                    <input
                      id={`sahih-${collection}-toc-search`}
                      data-testid="hadith-toc-search-input"
                      type="text"
                      value={tocQuery}
                      onChange={(e) => handleTocQueryChange(e.target.value)}
                      placeholder="Rechercher un mot (français/arabe), un chapitre ou une réf. (ex: 1:1)…"
                      className="w-full min-w-0 bg-transparent text-xs text-slate-100 placeholder:text-slate-400/80 focus:outline-none sm:text-[13.5px]"
                    />
                    {tocQuery && (
                      <button
                        type="button"
                        onClick={() => handleTocQueryChange('')}
                        aria-label="Effacer la recherche"
                        className="text-slate-400 hover:text-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <Search
                      className="h-4 w-4 shrink-0 text-slate-300/75"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                {/* 4 Glass Tabs: Livres, Chapitres, Favoris, Récents */}
                <nav
                  aria-label="Onglets de la table des matières"
                  className="mt-3 flex flex-wrap items-center justify-center gap-2 sm:gap-2.5"
                >
                  {EMPTY_HADITH_TOC_TABS.map((tab) => {
                    const isActive = activeTocTab === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        data-testid={`hadith-toc-tab-${tab.id}`}
                        aria-pressed={isActive}
                        onClick={() => setActiveTocTab(tab.id)}
                        className={`rounded-full border px-4 py-1.5 text-xs font-normal transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:px-5 sm:text-[13px] ${
                          isActive
                            ? 'border-[#DFBA62]/85 bg-[rgba(180,138,48,0.16)] text-amber-50 shadow-[0_0_18px_rgba(215,175,55,0.24)]'
                            : 'border-white/[0.14] bg-[rgba(15,22,38,0.44)] text-slate-200/80 hover:border-amber-200/40 hover:text-white'
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </nav>
              </header>

              {/* Scrollable Verified Chapters / Live Search Results / Favorites / Recents */}
              <main
                data-testid="hadith-toc-content"
                className="noor-scrollbar relative flex-1 min-h-0 overflow-y-auto px-5 py-4 sm:px-7"
              >
                {tocQuery.trim().length >= 2 ? (
                  <div className="space-y-2">
                    <p className="pb-1 text-xs text-slate-400 tabular-nums">
                      {isSearching
                        ? `Recherche dans les ${totalHadiths.toLocaleString('fr-FR')} hadiths vérifiés…`
                        : `${searchTotal} résultat${searchTotal > 1 ? 's' : ''} trouvé${searchTotal > 1 ? 's' : ''}`}
                    </p>
                    {searchResults.map((item) => (
                      <button
                        key={item.hadith.hadith_number}
                        type="button"
                        data-testid={`hadith-search-result-${item.hadith.hadith_number}`}
                        onClick={() => openHadithFromToc(item.hadith.hadith_number)}
                        className="flex w-full flex-col gap-1 rounded-2xl border border-white/[0.08] bg-[rgba(12,18,32,0.52)] px-4 py-3 text-left transition-colors hover:border-amber-300/40 hover:bg-[rgba(18,27,46,0.68)]"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-[#E5C57B]">
                            Hadith {item.hadith.hadith_number} · {item.chapter_name_fr}
                          </span>
                          <span className="text-[11px] text-slate-400 tabular-nums">
                            {formatHadithReferenceBadge(item.hadith)}
                          </span>
                        </div>
                        <p
                          dir="rtl"
                          lang="ar"
                          className="font-arabic line-clamp-1 text-right text-base text-[#FAF5E8]/90"
                        >
                          {item.hadith.text_ar}
                        </p>
                        {item.hadith.text_fr && (
                          <p className="line-clamp-1 text-xs text-slate-300/80">
                            {item.hadith.text_fr}
                          </p>
                        )}
                      </button>
                    ))}
                    {!isSearching && searchResults.length === 0 && (
                      <p className="py-8 text-center text-xs text-slate-400">
                        Aucun hadith ne correspond à « {tocQuery.trim()} ».
                      </p>
                    )}
                  </div>
                ) : activeTocTab === 'favoris' ? (
                  <div className="space-y-2">
                    {favorites.length === 0 ? (
                      <p className="py-10 text-center text-xs text-slate-400">
                        Aucun hadith enregistré dans vos favoris pour le moment.
                      </p>
                    ) : (
                      favorites.map((num) => (
                        <button
                          key={num}
                          type="button"
                          onClick={() => openHadithFromToc(num)}
                          className="flex w-full items-center justify-between rounded-2xl border border-white/[0.08] bg-[rgba(12,18,32,0.52)] px-4 py-3 text-left text-xs transition-colors hover:border-amber-300/40 hover:text-amber-100"
                        >
                          <span className="font-medium text-[#E5C57B] tabular-nums">
                            Hadith #{num}
                          </span>
                          <ChevronRight className="h-4 w-4 text-slate-400" />
                        </button>
                      ))
                    )}
                  </div>
                ) : activeTocTab === 'recents' ? (
                  <div className="space-y-2">
                    {recents.map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => openHadithFromToc(num)}
                        className="flex w-full items-center justify-between rounded-2xl border border-white/[0.08] bg-[rgba(12,18,32,0.52)] px-4 py-3 text-left text-xs transition-colors hover:border-amber-300/40 hover:text-amber-100"
                      >
                        <span className="font-medium text-slate-200 tabular-nums">
                          Hadith #{num}
                        </span>
                        <ChevronRight className="h-4 w-4 text-slate-400" />
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {filteredChapters.map((ch) => {
                      const isCurrentChapter = activeChapter?.chapter_number === ch.chapter_number;
                      return (
                        <button
                          key={ch.chapter_number}
                          type="button"
                          data-testid={`hadith-chapter-item-${ch.chapter_number}`}
                          onClick={() => openHadithFromToc(ch.hadithnumber_first || 1)}
                          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-left transition-colors ${
                            isCurrentChapter
                              ? 'border-[#DFBA62]/65 bg-[rgba(180,138,48,0.14)]'
                              : 'border-white/[0.08] bg-[rgba(12,18,32,0.48)] hover:border-amber-300/35 hover:bg-[rgba(18,26,44,0.68)]'
                          }`}
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-medium text-slate-100 sm:text-[13px]">
                              <span className="mr-1.5 text-[#DFBA62] tabular-nums">
                                {String(ch.chapter_number).padStart(2, '0')}.
                              </span>
                              {ch.name_fr}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                              {ch.hadith_count} hadiths
                            </p>
                          </div>
                          <span
                            dir="rtl"
                            lang="ar"
                            className="font-arabic shrink-0 text-right text-sm text-[#F1E5CB]/90 sm:text-base"
                          >
                            {ch.name_ar}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </main>

              {/* Bottom Minimal Navigation Chevrons */}
              <footer className="relative z-10 flex shrink-0 items-center justify-center gap-36 pb-4 pt-2 sm:gap-48 sm:pb-5">
                <button
                  type="button"
                  data-testid="hadith-toc-prev-btn"
                  onClick={() => setViewMode('reading')}
                  aria-label="Retour à la lecture"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-slate-200/80 transition-colors hover:bg-white/[0.08] hover:text-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  data-testid="hadith-toc-next-btn"
                  onClick={() => setViewMode('reading')}
                  aria-label="Ouvrir la vue de lecture"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-slate-200/80 transition-colors hover:bg-white/[0.08] hover:text-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </footer>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
}
