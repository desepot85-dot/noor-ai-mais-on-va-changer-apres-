'use client';

import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  Languages,
  Loader2,
  Mic,
  Pause,
  Play,
} from 'lucide-react';
import type {
  QuranAyahRecord,
  QuranSurahRecord,
} from '@/lib/quran-canonical';
import {
  ORNAMENTAL_BISMILLAH_UTHMANI,
  computeReadingProgressPercent,
  formatRevelationPlaceFr,
  formatSurahNumber,
  getArabicFontSizePx,
  resolveProprietaryAudioTrack,
  shouldShowOrnamentalBismillah,
  toArabicIndicNumber,
  type QuranBookmarkItem,
  type QuranReaderMode,
} from '@/lib/quran-reader-logic';

interface QuranVerseReaderProps {
  surahs: QuranSurahRecord[];
  activeSurah: QuranSurahRecord | null;
  ayahs: QuranAyahRecord[];
  activeVerseIndex: number;
  readerMode: QuranReaderMode;
  activePageNumber: number;
  activeJuzNumber: number | null;
  pageAyahs: QuranAyahRecord[];
  isLoadingContent: boolean;
  loadError: string | null;
  arabicFontStep: number;
  showTranslation: boolean;
  translatorAttribution: string;
  bookmarks: QuranBookmarkItem[];
  onBackToToc: () => void;
  onSelectSurah: (surahId: number, initialAyahNumber?: number) => void;
  onChangeMode: (mode: QuranReaderMode) => void;
  onChangeVerseIndex: (index: number) => void;
  onStepPage: (nextPage: number) => void;
  onChangeFontStep: (delta: number) => void;
  onToggleTranslation: () => void;
  onToggleBookmark: (ayah: QuranAyahRecord, surah: QuranSurahRecord) => void;
  onRetry: () => void;
}

export default function QuranVerseReader({
  surahs,
  activeSurah,
  ayahs,
  activeVerseIndex,
  readerMode,
  activePageNumber,
  activeJuzNumber,
  pageAyahs,
  isLoadingContent,
  loadError,
  arabicFontStep,
  showTranslation,
  translatorAttribution,
  bookmarks,
  onBackToToc,
  onSelectSurah,
  onChangeMode,
  onChangeVerseIndex,
  onStepPage,
  onChangeFontStep,
  onToggleTranslation,
  onToggleBookmark,
  onRetry,
}: QuranVerseReaderProps) {
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const surahsById = new Map<number, QuranSurahRecord>(
    surahs.map((s) => [s.id, s])
  );

  const clampedVerseIdx = Math.min(
    Math.max(0, activeVerseIndex),
    Math.max(0, ayahs.length - 1)
  );
  const currentAyah = ayahs[clampedVerseIdx] ?? null;
  const resolvedSurahForCurrent =
    (currentAyah ? surahsById.get(currentAyah.surah_id) : null) ?? activeSurah;

  const fontSizePx = getArabicFontSizePx(arabicFontStep);
  const showBismillah =
    activeJuzNumber === null &&
    shouldShowOrnamentalBismillah(
      resolvedSurahForCurrent,
      readerMode,
      clampedVerseIdx
    );

  const isCurrentBookmarked = currentAyah
    ? bookmarks.some((b) => b.verse_key === currentAyah.verse_key)
    : false;

  const audioTrack = resolveProprietaryAudioTrack(
    currentAyah,
    resolvedSurahForCurrent
  );

  // Stop audio cleanly if track changes or unmounts
  useEffect(() => {
    const audioEl = audioRef.current;
    return () => {
      if (audioEl) {
        audioEl.pause();
      }
    };
  }, [audioTrack.playableUrl]);

  // Keyboard Left/Right navigation in Focus Verset & Vue Page Mushaf modes
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA')
      ) {
        return;
      }
      if (readerMode === 'focus') {
        if (e.key === 'ArrowRight' && clampedVerseIdx < ayahs.length - 1) {
          e.preventDefault();
          onChangeVerseIndex(clampedVerseIdx + 1);
        } else if (e.key === 'ArrowLeft' && clampedVerseIdx > 0) {
          e.preventDefault();
          onChangeVerseIndex(clampedVerseIdx - 1);
        }
      } else if (readerMode === 'page') {
        if (e.key === 'ArrowRight' && activePageNumber < 604) {
          e.preventDefault();
          onStepPage(activePageNumber + 1);
        } else if (e.key === 'ArrowLeft' && activePageNumber > 1) {
          e.preventDefault();
          onStepPage(activePageNumber - 1);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    readerMode,
    clampedVerseIdx,
    ayahs.length,
    activePageNumber,
    onChangeVerseIndex,
    onStepPage,
  ]);

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const deltaX = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(deltaX) < 48) return;

    if (readerMode === 'focus') {
      if (deltaX < 0 && clampedVerseIdx < ayahs.length - 1) {
        onChangeVerseIndex(clampedVerseIdx + 1);
      } else if (deltaX > 0 && clampedVerseIdx > 0) {
        onChangeVerseIndex(clampedVerseIdx - 1);
      }
    } else if (readerMode === 'page') {
      if (deltaX < 0 && activePageNumber < 604) {
        onStepPage(activePageNumber + 1);
      } else if (deltaX > 0 && activePageNumber > 1) {
        onStepPage(activePageNumber - 1);
      }
    }
  };

  const handleToggleProprietaryAudio = async () => {
    if (!audioTrack.playableUrl || !audioRef.current) return;
    try {
      if (isPlayingAudio) {
        audioRef.current.pause();
        setIsPlayingAudio(false);
      } else {
        await audioRef.current.play();
        setIsPlayingAudio(true);
      }
    } catch {
      setIsPlayingAudio(false);
    }
  };

  const progressPercent =
    readerMode === 'page'
      ? computeReadingProgressPercent(activePageNumber - 1, 604)
      : computeReadingProgressPercent(clampedVerseIdx, ayahs.length);

  const displayedPage =
    readerMode === 'page'
      ? activePageNumber
      : currentAyah?.page_number ?? resolvedSurahForCurrent?.pages_range[0] ?? 1;
  const displayedJuz =
    readerMode === 'page'
      ? pageAyahs[0]?.juz_number ?? 1
      : activeJuzNumber ?? currentAyah?.juz_number ?? 1;
  const displayedHizb =
    readerMode === 'page'
      ? pageAyahs[0]?.hizb_number ?? 1
      : currentAyah?.hizb_number ?? 1;

  const canGoPrev =
    readerMode === 'page' ? activePageNumber > 1 : clampedVerseIdx > 0;
  const canGoNext =
    readerMode === 'page'
      ? activePageNumber < 604
      : clampedVerseIdx < ayahs.length - 1;

  return (
    <div
      data-testid="quran-reader-view"
      data-reader-mode={readerMode}
      className="flex h-full min-h-0 w-full flex-col"
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {/* HEADER BAR — Single-row 3-column layout on desktop matching reference */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-1.5 border-b border-white/[0.08] pb-2.5 lg:grid lg:grid-cols-[auto_minmax(0,1fr)_auto] lg:items-center lg:gap-2.5">
        {/* Left: ← Table des matières + Surah Dropdown */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            type="button"
            onClick={onBackToToc}
            data-testid="quran-back-to-toc"
            className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-white/[0.14] bg-white/[0.06] px-3 text-[11.5px] font-medium text-white/88 transition-all hover:border-amber-200/45 hover:bg-white/[0.12] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/60 whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Table des matières</span>
            <span className="sm:hidden">Index</span>
          </button>

          {surahs.length > 0 && (
            <label className="sr-only" htmlFor="quran-surah-select">
              Choisir une sourate
            </label>
          )}
          {surahs.length > 0 && (
            <select
              id="quran-surah-select"
              data-testid="quran-surah-select"
              value={resolvedSurahForCurrent?.id ?? 1}
              onChange={(e) => onSelectSurah(Number(e.target.value), 1)}
              className="h-8 max-w-[126px] truncate rounded-full border border-white/[0.13] bg-[#0B1B1D]/90 px-2.5 text-[11.5px] font-medium text-white/90 focus:border-amber-200/50 focus:outline-none sm:max-w-[138px]"
            >
              {surahs.map((s) => (
                <option key={s.id} value={s.id} className="bg-[#081517] text-white">
                  {formatSurahNumber(s.id)}. {s.name_simple}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Center: Surah Title + Clean Metadata */}
        <div className="order-3 w-full text-center lg:order-none lg:w-auto lg:min-w-0 lg:px-1">
          <h1
            data-testid="quran-reader-title"
            className="truncate text-[16px] font-medium tracking-[-0.01em] text-white sm:text-[18.5px]"
          >
            {activeJuzNumber !== null && readerMode !== 'page' ? (
              <span>
                Juz {activeJuzNumber}{' '}
                {resolvedSurahForCurrent
                  ? `• ${resolvedSurahForCurrent.name_simple}`
                  : ''}
              </span>
            ) : readerMode === 'page' ? (
              <span>
                Page {activePageNumber} / 604
                {resolvedSurahForCurrent
                  ? ` • ${resolvedSurahForCurrent.name_simple}`
                  : ''}
              </span>
            ) : resolvedSurahForCurrent ? (
              <span>
                Sourate {resolvedSurahForCurrent.name_simple} •{' '}
                {resolvedSurahForCurrent.name_french}
              </span>
            ) : (
              <span>Le Saint Coran</span>
            )}
          </h1>
          <p
            data-testid="quran-reader-meta"
            className="mt-0.5 truncate text-[11.5px] text-white/60 tabular-nums"
          >
            {resolvedSurahForCurrent
              ? `${formatRevelationPlaceFr(resolvedSurahForCurrent.revelation_place)} • ${resolvedSurahForCurrent.verses_count} versets • `
              : ''}
            Page {displayedPage} / 604 • Juz {displayedJuz} • Hizb {displayedHizb}
          </p>
        </div>

        {/* Right: Mode Switcher + A-/A+ + FR Toggle + Bookmark */}
        <div className="order-2 flex shrink-0 items-center gap-1 lg:order-none">
          {/* Mode Switcher */}
          <div
            role="group"
            aria-label="Mode de lecture"
            className="flex items-center rounded-full border border-white/[0.12] bg-white/[0.04] p-0.5"
          >
            {(
              [
                { id: 'focus', label: 'Focus' },
                { id: 'page', label: 'Page' },
                { id: 'list', label: 'Sourate' },
              ] as Array<{ id: QuranReaderMode; label: string }>
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                data-testid={`quran-mode-${m.id}`}
                onClick={() => onChangeMode(m.id)}
                className={`h-6.5 rounded-full px-2 text-[10.5px] font-medium transition-colors whitespace-nowrap ${
                  readerMode === m.id
                    ? 'bg-amber-300/20 text-amber-100 shadow-[inset_0_0_0_1px_rgba(251,191,36,0.45)]'
                    : 'text-white/60 hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          {/* Font Size A- / A+ */}
          <button
            type="button"
            data-testid="quran-font-decrease"
            onClick={() => onChangeFontStep(-1)}
            aria-label="Diminuer la taille du texte arabe"
            title="A-"
            className="hidden h-8 w-8 items-center justify-center rounded-full border border-white/[0.13] bg-white/[0.05] text-[11px] font-medium text-white/80 transition-colors hover:border-amber-200/40 hover:bg-white/[0.12] hover:text-white sm:flex"
          >
            A-
          </button>
          <button
            type="button"
            data-testid="quran-font-increase"
            onClick={() => onChangeFontStep(1)}
            aria-label="Augmenter la taille du texte arabe"
            title="A+"
            className="flex h-8 w-8 items-center justify-center rounded-full border border-white/[0.13] bg-white/[0.05] text-[11px] font-medium text-white/80 transition-colors hover:border-amber-200/40 hover:bg-white/[0.12] hover:text-white"
          >
            A+
          </button>

          {/* French Translation Toggle */}
          <button
            type="button"
            data-testid="quran-toggle-translation"
            onClick={onToggleTranslation}
            aria-pressed={showTranslation}
            aria-label={
              showTranslation
                ? 'Masquer la traduction française'
                : 'Afficher la traduction française'
            }
            title="Traduction FR"
            className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors ${
              showTranslation
                ? 'border-emerald-300/50 bg-emerald-400/18 text-emerald-100'
                : 'border-white/[0.13] bg-white/[0.05] text-white/55 hover:text-white'
            }`}
          >
            <Languages className="h-3.5 w-3.5" />
          </button>

          {/* Bookmark Current Verse */}
          <button
            type="button"
            data-testid="quran-toggle-bookmark"
            disabled={!currentAyah || !resolvedSurahForCurrent}
            onClick={() => {
              if (currentAyah && resolvedSurahForCurrent) {
                onToggleBookmark(currentAyah, resolvedSurahForCurrent);
              }
            }}
            aria-label={
              isCurrentBookmarked
                ? 'Retirer ce verset des favoris'
                : 'Enregistrer ce verset en favori'
            }
            title="Favori"
            className={`flex h-8 w-8 items-center justify-center rounded-full border transition-colors disabled:opacity-40 ${
              isCurrentBookmarked
                ? 'border-amber-300/55 bg-amber-300/20 text-amber-100'
                : 'border-white/[0.13] bg-white/[0.05] text-white/75 hover:border-amber-200/40 hover:text-white'
            }`}
          >
            {isCurrentBookmarked ? (
              <BookmarkCheck className="h-3.5 w-3.5" />
            ) : (
              <Bookmark className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* MAIN READING CANVAS */}
      <div className="noor-scrollbar relative flex-1 min-h-0 overflow-y-auto px-1 py-3 sm:px-3">
        {isLoadingContent ? (
          <div
            data-testid="quran-reader-loading"
            className="flex h-full min-h-[200px] flex-col items-center justify-center gap-3"
          >
            <Loader2 className="h-6 w-6 animate-spin text-amber-200" />
            <p className="text-xs text-white/70">
              Chargement du texte coranique vérifié…
            </p>
          </div>
        ) : loadError ? (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-3 text-center">
            <p className="text-sm text-rose-200">{loadError}</p>
            <button
              type="button"
              onClick={onRetry}
              className="rounded-full border border-amber-200/35 bg-amber-300/15 px-4 py-2 text-xs font-medium text-amber-100 hover:bg-amber-300/25"
            >
              Réessayer
            </button>
          </div>
        ) : (
          <>
            {/* Ornamental Bismillah ONLY when surah.bismillah_pre === true */}
            {showBismillah && (
              <p
                dir="rtl"
                lang="ar"
                data-testid="quran-ornamental-bismillah"
                className="font-arabic mb-3 text-center text-[22px] leading-[1.85] text-amber-100/90 drop-shadow-[0_2px_12px_rgba(251,191,36,0.2)] sm:text-[26px]"
              >
                {ORNAMENTAL_BISMILLAH_UTHMANI}
              </p>
            )}

            {/* MODE 1: FOCUS VERSET (SIGNATURE DEFAULT — EXACT REFERENCE IMAGE 1 LOOK) */}
            {readerMode === 'focus' && currentAyah && (() => {
              const verseLen = currentAyah.text_uthmani.length;
              const maxPx =
                verseLen > 240
                  ? Math.max(22, fontSizePx - 10)
                  : verseLen > 140
                  ? Math.max(24, fontSizePx - 6)
                  : fontSizePx;
              const minPx = Math.max(18, maxPx - 9);
              const fluidVw = verseLen > 240 ? '2.1vw' : verseLen > 140 ? '2.45vw' : '3vw';
              return (
                <div
                  data-testid="quran-focus-verse"
                  data-verse-key={currentAyah.verse_key}
                  className="flex min-h-full flex-col items-center px-1.5 py-1 text-center sm:px-6"
                >
                  <div className="my-auto flex w-full flex-col items-center">
                    <div
                      dir="rtl"
                      lang="ar"
                      data-testid="quran-focus-arabic"
                      className="font-arabic max-w-4xl text-center text-white drop-shadow-[0_2px_18px_rgba(251,191,36,0.16)]"
                      style={{
                        fontSize: `clamp(${minPx}px, ${fluidVw}, ${maxPx}px)`,
                        lineHeight: verseLen > 140 ? 1.86 : 2.08,
                      }}
                    >
                      <span>{currentAyah.text_uthmani}</span>{' '}
                      {/* Ornamental 8-Pointed Golden Verse Medallion */}
                      <span
                        aria-label={`Verset ${currentAyah.ayah_number}`}
                        className="relative mx-1.5 inline-flex h-8 w-8 align-middle items-center justify-center sm:h-9 sm:w-9"
                      >
                        <span
                          aria-hidden="true"
                          className="absolute inset-1 rounded-[3px] border border-amber-300/80 bg-[#173D31]/90"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute inset-1 rotate-45 rounded-[3px] border border-amber-300/80 bg-[#173D31]/90 shadow-[0_0_12px_rgba(251,191,36,0.24)]"
                        />
                        <span className="relative z-10 font-sans text-[12px] font-semibold text-amber-100">
                          {toArabicIndicNumber(currentAyah.ayah_number)}
                        </span>
                      </span>
                    </div>

                    {showTranslation && (
                      <div className="mt-3 max-w-3xl space-y-1.5">
                        <p
                          data-testid="quran-focus-translation"
                          className="text-[13px] leading-[1.6] text-[rgba(248,250,252,0.88)] sm:text-[15px]"
                        >
                          {currentAyah.translation_fr}
                        </p>
                        <p className="text-[11px] text-white/48">
                          Traduction {translatorAttribution}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              );
            })()}

            {/* MODE 2: VUE PAGE MUSHAF (1..604) */}
            {readerMode === 'page' && (
              <div data-testid="quran-page-verses" className="divide-y divide-white/[0.08]">
                {pageAyahs.map((ayah) => {
                  const ayahSurah = surahsById.get(ayah.surah_id);
                  const isBm = bookmarks.some(
                    (b) => b.verse_key === ayah.verse_key
                  );
                  return (
                    <article
                      key={ayah.verse_key}
                      className="py-3.5 first:pt-1"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-[11.5px]">
                        <button
                          type="button"
                          onClick={() =>
                            onSelectSurah(ayah.surah_id, ayah.ayah_number)
                          }
                          className="font-medium text-amber-200/90 hover:text-amber-100 tabular-nums"
                        >
                          {ayahSurah ? `${ayahSurah.name_simple} • ` : ''}
                          {ayah.verse_key}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (ayahSurah) onToggleBookmark(ayah, ayahSurah);
                          }}
                          aria-label={`Favori ${ayah.verse_key}`}
                          className={`rounded-full p-1 transition-colors ${
                            isBm
                              ? 'text-amber-200'
                              : 'text-white/40 hover:text-amber-100'
                          }`}
                        >
                          {isBm ? (
                            <BookmarkCheck className="h-3.5 w-3.5" />
                          ) : (
                            <Bookmark className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                      <p
                        dir="rtl"
                        lang="ar"
                        className="font-arabic text-right text-white/95"
                        style={{
                          fontSize: `${Math.max(22, fontSizePx - 4)}px`,
                          lineHeight: 2.05,
                        }}
                      >
                        {ayah.text_uthmani}{' '}
                        <span className="text-amber-300/90">
                          ﴿{toArabicIndicNumber(ayah.ayah_number)}﴾
                        </span>
                      </p>
                      {showTranslation && (
                        <p className="mt-2 text-[13.5px] leading-relaxed text-white/80">
                          {ayah.translation_fr}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            {/* MODE 3: LISTE SOURATE (OR FULL JUZ SCROLL) */}
            {readerMode === 'list' && (
              <div data-testid="quran-list-verses" className="divide-y divide-white/[0.08]">
                {ayahs.map((ayah, idx) => {
                  const ayahSurah =
                    surahsById.get(ayah.surah_id) ?? resolvedSurahForCurrent;
                  const isBm = bookmarks.some(
                    (b) => b.verse_key === ayah.verse_key
                  );
                  return (
                    <article
                      key={ayah.verse_key}
                      className="py-3.5 first:pt-1"
                    >
                      <div className="mb-1.5 flex items-center justify-between gap-2 text-[11.5px]">
                        <button
                          type="button"
                          onClick={() => {
                            onChangeVerseIndex(idx);
                            onChangeMode('focus');
                          }}
                          className="font-medium text-amber-200/85 hover:text-amber-100 tabular-nums"
                        >
                          {ayah.verse_key} · Page {ayah.page_number}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (ayahSurah) onToggleBookmark(ayah, ayahSurah);
                          }}
                          aria-label={`Favori ${ayah.verse_key}`}
                          className={`rounded-full p-1 transition-colors ${
                            isBm
                              ? 'text-amber-200'
                              : 'text-white/40 hover:text-amber-100'
                          }`}
                        >
                          {isBm ? (
                            <BookmarkCheck className="h-3.5 w-3.5" />
                          ) : (
                            <Bookmark className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                      <p
                        dir="rtl"
                        lang="ar"
                        className="font-arabic text-right text-white/95"
                        style={{
                          fontSize: `${Math.max(22, fontSizePx - 4)}px`,
                          lineHeight: 2.05,
                        }}
                      >
                        {ayah.text_uthmani}{' '}
                        <span className="text-amber-300/90">
                          ﴿{toArabicIndicNumber(ayah.ayah_number)}﴾
                        </span>
                      </p>
                      {showTranslation && (
                        <p className="mt-2 text-[13.5px] leading-relaxed text-white/80">
                          {ayah.translation_fr}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      {/* BOTTOM FOOTER BAR: Prev / Progress / Next + Proprietary Audio Slot */}
      <div className="mt-2 flex shrink-0 flex-col gap-2 border-t border-white/[0.08] pt-3">
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            data-testid="quran-prev-btn"
            disabled={!canGoPrev || isLoadingContent}
            onClick={() => {
              if (readerMode === 'page') {
                onStepPage(Math.max(1, activePageNumber - 1));
              } else {
                onChangeVerseIndex(Math.max(0, clampedVerseIdx - 1));
              }
            }}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/[0.14] bg-white/[0.05] px-3.5 text-xs font-medium text-white/85 transition-all hover:border-amber-200/45 hover:bg-white/[0.11] hover:text-white disabled:cursor-not-allowed disabled:opacity-35 whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">
              {readerMode === 'page' ? 'Page précédente' : 'Verset précédent'}
            </span>
            <span className="sm:hidden">Préc.</span>
          </button>

          {/* Glowing Champagne-Gold Progress Bar + Counter */}
          <div className="flex min-w-0 flex-1 flex-col items-center gap-1 px-1 sm:max-w-md">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/[0.1]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-200 via-amber-300 to-emerald-300 transition-[width] duration-200"
                style={{ width: `${progressPercent}%` }}
              />
            </div>
            <span className="text-[11px] text-white/58 tabular-nums">
              {readerMode === 'page'
                ? `Page ${activePageNumber} / 604`
                : ayahs.length > 0
                ? `Verset ${clampedVerseIdx + 1} / ${ayahs.length}`
                : '—'}
            </span>
          </div>

          <button
            type="button"
            data-testid="quran-next-btn"
            disabled={!canGoNext || isLoadingContent}
            onClick={() => {
              if (readerMode === 'page') {
                onStepPage(Math.min(604, activePageNumber + 1));
              } else {
                onChangeVerseIndex(Math.min(ayahs.length - 1, clampedVerseIdx + 1));
              }
            }}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/[0.14] bg-white/[0.05] px-3.5 text-xs font-medium text-white/85 transition-all hover:border-amber-200/45 hover:bg-white/[0.11] hover:text-white disabled:cursor-not-allowed disabled:opacity-35 whitespace-nowrap"
          >
            <span className="hidden sm:inline">
              {readerMode === 'page' ? 'Page suivante' : 'Verset suivant'}
            </span>
            <span className="sm:hidden">Suiv.</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Proprietary Audio Slot (100% Copyright-Clean — ZERO External Audio URLs) */}
        <div className="flex items-center justify-end">
          {audioTrack.playableUrl && audioTrack.status === 'published' ? (
            <div
              data-testid="quran-proprietary-audio-player"
              className="inline-flex items-center gap-2 rounded-full border border-emerald-300/35 bg-emerald-400/12 px-3 py-1 text-[11.5px] text-emerald-100"
            >
              <button
                type="button"
                onClick={handleToggleProprietaryAudio}
                aria-label={
                  isPlayingAudio
                    ? 'Mettre en pause la récitation'
                    : 'Écouter la récitation propriétaire'
                }
                className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-300/20 text-emerald-100 hover:bg-emerald-300/35"
              >
                {isPlayingAudio ? (
                  <Pause className="h-3 w-3" />
                ) : (
                  <Play className="h-3 w-3" />
                )}
              </button>
              <span>Récitation propriétaire</span>
              <audio
                ref={audioRef}
                src={audioTrack.playableUrl}
                onEnded={() => setIsPlayingAudio(false)}
                preload="none"
              />
            </div>
          ) : (
            <div
              data-testid="quran-audio-pending-pill"
              className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.11] bg-white/[0.04] px-3 py-1 text-[11px] text-amber-100/72"
            >
              <Mic className="h-3 w-3 text-amber-300/85" />
              <span>Audio propriétaire en préparation</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
