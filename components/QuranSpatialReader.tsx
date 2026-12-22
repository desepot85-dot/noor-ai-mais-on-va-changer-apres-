'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type {
  QuranAyahRecord,
  QuranSearchResultItem,
  QuranSurahRecord,
} from '@/lib/quran-canonical';
import {
  QURAN_BOOKMARKS_STORAGE_KEY,
  clampArabicFontStep,
  parseStoredBookmarks,
  toggleQuranBookmark,
  type QuranBookmarkItem,
  type QuranReaderMode,
  type QuranTocTab,
} from '@/lib/quran-reader-logic';
import QuranTableOfContents from '@/components/QuranTableOfContents';
import QuranVerseReader from '@/components/QuranVerseReader';

interface QuranSpatialReaderProps {
  onBackHome: () => void;
  backLabel?: string;
  embeddedInModal?: boolean;
}

type SpatialView = 'toc' | 'reader';

interface SurahsApiResponse {
  surahs: QuranSurahRecord[];
  translator_attribution?: string;
}

interface SurahApiResponse {
  surah: QuranSurahRecord;
  ayahs: QuranAyahRecord[];
  translator_attribution?: string;
}

interface PageApiResponse {
  page_number: number;
  ayahs: QuranAyahRecord[];
  translator_attribution?: string;
}

interface JuzApiResponse {
  juz_number: number;
  ayahs: QuranAyahRecord[];
  translator_attribution?: string;
}

interface SearchApiResponse {
  total: number;
  results: QuranSearchResultItem[];
}

export default function QuranSpatialReader({
  onBackHome,
  backLabel = 'Accueil',
  embeddedInModal = false,
}: QuranSpatialReaderProps) {
  const [view, setView] = useState<SpatialView>('toc');
  const [tocTab, setTocTab] = useState<QuranTocTab>('surahs');

  // Verified 114 Surahs list (fetched live from GET /api/quran/surahs)
  const [surahs, setSurahs] = useState<QuranSurahRecord[]>([]);
  const [isLoadingSurahs, setIsLoadingSurahs] = useState(true);
  const [surahsError, setSurahsError] = useState<string | null>(null);
  const [translatorAttribution, setTranslatorAttribution] = useState(
    'Muhammad Hamidullah'
  );

  // Live verified search state (GET /api/quran/search?q=...)
  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState<QuranSearchResultItem[]>(
    []
  );
  const [searchTotal, setSearchTotal] = useState(0);
  const [isSearching, setIsSearching] = useState(false);

  // View 2 Reader state
  const [readerMode, setReaderMode] = useState<QuranReaderMode>('focus');
  const [activeSurah, setActiveSurah] = useState<QuranSurahRecord | null>(null);
  const [ayahs, setAyahs] = useState<QuranAyahRecord[]>([]);
  const [activeVerseIndex, setActiveVerseIndex] = useState(0);
  const [activePageNumber, setActivePageNumber] = useState(1);
  const [activeJuzNumber, setActiveJuzNumber] = useState<number | null>(null);
  const [pageAyahs, setPageAyahs] = useState<QuranAyahRecord[]>([]);
  const [isLoadingReader, setIsLoadingReader] = useState(false);
  const [readerError, setReaderError] = useState<string | null>(null);
  const [arabicFontStep, setArabicFontStep] = useState(2);
  const [showTranslation, setShowTranslation] = useState(true);

  // LocalStorage bookmarks (lazy client init)
  const [bookmarks, setBookmarks] = useState<QuranBookmarkItem[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const stored = window.localStorage.getItem(QURAN_BOOKMARKS_STORAGE_KEY);
      return parseStoredBookmarks(stored);
    } catch {
      return [];
    }
  });

  // In-memory session cache for instant Surah switching
  const surahCacheRef = useRef<Map<number, SurahApiResponse>>(new Map());
  const pageCacheRef = useRef<Map<number, PageApiResponse>>(new Map());

  const persistBookmarks = useCallback((next: QuranBookmarkItem[]) => {
    setBookmarks(next);
    try {
      window.localStorage.setItem(
        QURAN_BOOKMARKS_STORAGE_KEY,
        JSON.stringify(next)
      );
    } catch {
      // Ignore storage restrictions
    }
  }, []);

  // Load verified 114 Surahs from GET /api/quran/surahs (retry handler)
  const handleRetrySurahs = useCallback(async () => {
    setIsLoadingSurahs(true);
    setSurahsError(null);
    try {
      const res = await fetch('/api/quran/surahs');
      if (!res.ok) throw new Error(`Erreur serveur (${res.status})`);
      const data = (await res.json()) as SurahsApiResponse;
      setSurahs(data.surahs ?? []);
      if (data.translator_attribution) {
        setTranslatorAttribution(data.translator_attribution);
      }
    } catch {
      setSurahsError('Impossible de charger la table des matières du Coran.');
    } finally {
      setIsLoadingSurahs(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    fetch('/api/quran/surahs', { signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Erreur serveur (${res.status})`);
        return (await res.json()) as SurahsApiResponse;
      })
      .then((data) => {
        if (!active) return;
        setSurahs(data.surahs ?? []);
        if (data.translator_attribution) {
          setTranslatorAttribution(data.translator_attribution);
        }
        setSurahsError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof DOMException && err.name === 'AbortError') return;
        setSurahsError('Impossible de charger la table des matières du Coran.');
      })
      .finally(() => {
        if (active) setIsLoadingSurahs(false);
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, []);

  const handleSearchQueryChange = useCallback((next: string) => {
    setSearchQuery(next);
    if (next.trim().length < 2) {
      setSearchResults([]);
      setSearchTotal(0);
      setIsSearching(false);
    }
  }, []);

  // Debounced live search via GET /api/quran/search?q=...
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed.length < 2) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = await fetch(
          `/api/quran/search?q=${encodeURIComponent(trimmed)}&limit=8`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const data = (await res.json()) as SearchApiResponse;
        setSearchResults(data.results ?? []);
        setSearchTotal(data.total ?? 0);
      } catch {
        // Ignore aborted fetches
      } finally {
        setIsSearching(false);
      }
    }, 220);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery]);

  // Open a Surah via GET /api/quran/surah/:id
  const handleSelectSurah = useCallback(
    async (surahId: number, initialAyahNumber = 1) => {
      setView('reader');
      setActiveJuzNumber(null);
      setReaderMode('focus');
      setReaderError(null);

      const cached = surahCacheRef.current.get(surahId);
      if (cached) {
        setActiveSurah(cached.surah);
        setAyahs(cached.ayahs);
        const targetIdx = Math.max(
          0,
          Math.min(cached.ayahs.length - 1, initialAyahNumber - 1)
        );
        setActiveVerseIndex(targetIdx);
        setActivePageNumber(
          cached.ayahs[targetIdx]?.page_number ?? cached.surah.pages_range[0]
        );
        return;
      }

      setIsLoadingReader(true);
      try {
        const res = await fetch(`/api/quran/surah/${surahId}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as SurahApiResponse;
        surahCacheRef.current.set(surahId, data);
        setActiveSurah(data.surah);
        setAyahs(data.ayahs);
        if (data.translator_attribution) {
          setTranslatorAttribution(data.translator_attribution);
        }
        const targetIdx = Math.max(
          0,
          Math.min(data.ayahs.length - 1, initialAyahNumber - 1)
        );
        setActiveVerseIndex(targetIdx);
        setActivePageNumber(
          data.ayahs[targetIdx]?.page_number ?? data.surah.pages_range[0]
        );
      } catch {
        setReaderError('Impossible de charger cette sourate vérifiée.');
      } finally {
        setIsLoadingReader(false);
      }
    },
    []
  );

  // Load Mushaf Page via GET /api/quran/page/:pageNumber
  const handleLoadPage = useCallback(
    async (pageNumber: number) => {
      const clamped = Math.min(604, Math.max(1, Math.trunc(pageNumber)));
      setView('reader');
      setReaderMode('page');
      setActivePageNumber(clamped);
      setActiveJuzNumber(null);
      setReaderError(null);

      const cached = pageCacheRef.current.get(clamped);
      if (cached) {
        setPageAyahs(cached.ayahs);
        const firstSurahId = cached.ayahs[0]?.surah_id;
        if (firstSurahId) {
          const found = surahs.find((s) => s.id === firstSurahId) ?? null;
          if (found) setActiveSurah(found);
        }
        return;
      }

      setIsLoadingReader(true);
      try {
        const res = await fetch(`/api/quran/page/${clamped}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as PageApiResponse;
        pageCacheRef.current.set(clamped, data);
        setPageAyahs(data.ayahs);
        if (data.translator_attribution) {
          setTranslatorAttribution(data.translator_attribution);
        }
        const firstSurahId = data.ayahs[0]?.surah_id;
        if (firstSurahId) {
          const found = surahs.find((s) => s.id === firstSurahId) ?? null;
          if (found) setActiveSurah(found);
        }
      } catch {
        setReaderError(`Impossible de charger la page ${clamped} du Mushaf.`);
      } finally {
        setIsLoadingReader(false);
      }
    },
    [surahs]
  );

  // Load Juz via GET /api/quran/juz/:juzNumber
  const handleSelectJuz = useCallback(
    async (juzNumber: number) => {
      const clamped = Math.min(30, Math.max(1, Math.trunc(juzNumber)));
      setView('reader');
      setActiveJuzNumber(clamped);
      setReaderMode('list');
      setReaderError(null);
      setIsLoadingReader(true);

      try {
        const res = await fetch(`/api/quran/juz/${clamped}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as JuzApiResponse;
        setAyahs(data.ayahs);
        setActiveVerseIndex(0);
        if (data.translator_attribution) {
          setTranslatorAttribution(data.translator_attribution);
        }
        const firstAyah = data.ayahs[0];
        if (firstAyah) {
          setActivePageNumber(firstAyah.page_number);
          const found = surahs.find((s) => s.id === firstAyah.surah_id) ?? null;
          setActiveSurah(found);
        }
      } catch {
        setReaderError(`Impossible de charger le Juz ${clamped}.`);
      } finally {
        setIsLoadingReader(false);
      }
    },
    [surahs]
  );

  const handleChangeMode = useCallback(
    (nextMode: QuranReaderMode) => {
      if (nextMode === 'page') {
        const currentAyah = ayahs[activeVerseIndex];
        const targetPage =
          currentAyah?.page_number ?? activeSurah?.pages_range[0] ?? activePageNumber;
        void handleLoadPage(targetPage);
        return;
      }

      if (readerMode === 'page' && ayahs.length === 0) {
        const firstPageAyah = pageAyahs[0];
        if (firstPageAyah) {
          void handleSelectSurah(
            firstPageAyah.surah_id,
            firstPageAyah.ayah_number
          ).then(() => {
            setReaderMode(nextMode);
          });
          return;
        }
      }

      setReaderMode(nextMode);
    },
    [
      activePageNumber,
      activeSurah,
      activeVerseIndex,
      ayahs,
      handleLoadPage,
      handleSelectSurah,
      pageAyahs,
      readerMode,
    ]
  );

  const handleToggleBookmark = useCallback(
    (ayah: QuranAyahRecord, surah: QuranSurahRecord) => {
      const candidate: QuranBookmarkItem = {
        verse_key: ayah.verse_key,
        surah_id: surah.id,
        ayah_number: ayah.ayah_number,
        surah_name_simple: surah.name_simple,
        surah_name_french: surah.name_french,
        surah_name_arabic: surah.name_arabic,
        page_number: ayah.page_number,
        saved_at: new Date().toISOString(),
      };
      const { next } = toggleQuranBookmark(bookmarks, candidate);
      persistBookmarks(next);
    },
    [bookmarks, persistBookmarks]
  );

  const handleRemoveBookmark = useCallback(
    (bm: QuranBookmarkItem) => {
      const { next } = toggleQuranBookmark(bookmarks, bm);
      persistBookmarks(next);
    },
    [bookmarks, persistBookmarks]
  );

  return (
    <motion.section
      key="quran-spatial-stage"
      data-testid="quran-spatial-stage"
      initial={{ opacity: 0, y: 20, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 14, scale: 0.97 }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="flex w-full max-w-5xl flex-col items-center px-2 sm:px-4"
      aria-label="Lecteur Spatial du Saint Coran"
    >
      {/* Wide Rectangular 16:9 Smoky Frosted-Glass Frame (Exact Match to Reference Mockups) */}
      <div
        className="w-full rounded-3xl p-[1px] shadow-[0_28px_84px_rgba(0,0,0,0.65),0_0_44px_rgba(251,191,36,0.11)]"
        style={{
          background:
            'linear-gradient(135deg, rgba(251,191,36,0.45) 0%, rgba(254,243,199,0.2) 34%, rgba(45,212,191,0.34) 68%, rgba(251,191,36,0.38) 100%)',
        }}
      >
        <div
          className={`relative flex w-full flex-col overflow-hidden rounded-[23px] ${
            embeddedInModal
              ? 'h-[min(600px,84dvh)] min-h-[380px] p-4 sm:aspect-video sm:h-[min(600px,84dvh)] sm:p-6'
              : 'h-[min(520px,calc(100dvh-252px))] min-h-[360px] p-3.5 sm:aspect-video sm:h-[min(548px,calc(100dvh-204px))] sm:p-5'
          }`}
          style={{
            backgroundColor: 'rgba(14, 26, 28, 0.62)',
            backdropFilter: 'blur(24px)',
            WebkitBackdropFilter: 'blur(24px)',
            boxShadow:
              'inset 0 1px 0 rgba(254, 243, 199, 0.12), inset 0 -1px 0 rgba(45, 212, 191, 0.12)',
          }}
        >
          <AnimatePresence mode="wait" initial={false}>
            {view === 'toc' ? (
              <motion.div
                key="quran-view-toc"
                initial={{ opacity: 0, x: -12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -12 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="flex h-full min-h-0 w-full flex-col"
              >
                <QuranTableOfContents
                  surahs={surahs}
                  isLoadingSurahs={isLoadingSurahs}
                  loadError={surahsError}
                  activeTab={tocTab}
                  searchQuery={searchQuery}
                  searchResults={searchResults}
                  searchTotal={searchTotal}
                  isSearching={isSearching}
                  bookmarks={bookmarks}
                  backLabel={backLabel}
                  onBackHome={onBackHome}
                  onChangeTab={setTocTab}
                  onSearchQueryChange={handleSearchQueryChange}
                  onSelectSurah={(id, ayahNum) =>
                    void handleSelectSurah(id, ayahNum)
                  }
                  onSelectJuz={(juz) => void handleSelectJuz(juz)}
                  onSelectPage={(page) => void handleLoadPage(page)}
                  onRemoveBookmark={handleRemoveBookmark}
                  onRetryLoad={() => void handleRetrySurahs()}
                />
              </motion.div>
            ) : (
              <motion.div
                key="quran-view-reader"
                initial={{ opacity: 0, x: 12 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: 12 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="flex h-full min-h-0 w-full flex-col"
              >
                <QuranVerseReader
                  surahs={surahs}
                  activeSurah={activeSurah}
                  ayahs={ayahs}
                  activeVerseIndex={activeVerseIndex}
                  readerMode={readerMode}
                  activePageNumber={activePageNumber}
                  activeJuzNumber={activeJuzNumber}
                  pageAyahs={pageAyahs}
                  isLoadingContent={isLoadingReader}
                  loadError={readerError}
                  arabicFontStep={arabicFontStep}
                  showTranslation={showTranslation}
                  translatorAttribution={translatorAttribution}
                  bookmarks={bookmarks}
                  onBackToToc={() => setView('toc')}
                  onSelectSurah={(id, ayahNum) =>
                    void handleSelectSurah(id, ayahNum)
                  }
                  onChangeMode={handleChangeMode}
                  onChangeVerseIndex={setActiveVerseIndex}
                  onStepPage={(nextPage) => void handleLoadPage(nextPage)}
                  onChangeFontStep={(delta) =>
                    setArabicFontStep((prev) =>
                      clampArabicFontStep(prev + delta)
                    )
                  }
                  onToggleTranslation={() => setShowTranslation((v) => !v)}
                  onToggleBookmark={handleToggleBookmark}
                  onRetry={() => {
                    if (readerMode === 'page') {
                      void handleLoadPage(activePageNumber);
                    } else if (activeJuzNumber !== null) {
                      void handleSelectJuz(activeJuzNumber);
                    } else if (activeSurah) {
                      void handleSelectSurah(activeSurah.id, activeVerseIndex + 1);
                    }
                  }}
                />
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </motion.section>
  );
}
