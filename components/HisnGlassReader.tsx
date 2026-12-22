'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  Copy,
  FileText,
  RotateCcw,
  Search,
  Share2,
  Star,
  X,
} from 'lucide-react';
import type { IslamicBookEntry } from '@/src/data/islamicBooksCatalog';
import type {
  HisnEntry,
  HisnSearchHit,
  HisnVolumeMeta,
  HisnVolumeSlug,
} from '@/lib/hisn-canonical';
import {
  type HisnDisplayMode,
  type HisnTocTab,
  clampHisnEntryIndex,
  computeHisnTickCount,
  formatHisnClipboardText,
  formatHisnReference,
  getHisnStorageKeys,
  hisnEntryToActiveTick,
  hisnTickToEntryIndex,
  parseStoredHisnNotes,
  parseStoredHisnNumberList,
} from '@/lib/hisn-reader-logic';
import {
  type HadithFontStep,
  generateObsidianBackdropStars,
} from '@/lib/hadith-empty-reader-logic';

interface HisnGlassReaderProps {
  volumeKey: HisnVolumeSlug;
  book: IslamicBookEntry;
  onClose: () => void;
}

const FONT_STEP_ORDER: ReadonlyArray<HadithFontStep> = ['sm', 'md', 'lg'];

const DISPLAY_TABS: ReadonlyArray<{ id: HisnDisplayMode; label: string }> = [
  { id: 'bilingual', label: 'Bilingue (FR + AR)' },
  { id: 'arabic', label: 'Arabe vocalisé' },
  { id: 'transliteration', label: 'Phonétique' },
  { id: 'french', label: 'Français' },
];

export default function HisnGlassReader({
  volumeKey,
  book,
  onClose,
}: HisnGlassReaderProps) {
  const storageKeys = useMemo(() => getHisnStorageKeys(volumeKey), [volumeKey]);
  const backdropStars = useMemo(() => generateObsidianBackdropStars(44), []);

  const [volumeMeta, setVolumeMeta] = useState<HisnVolumeMeta | null>(null);
  const [entry, setEntry] = useState<HisnEntry | null>(null);
  const [currentIndex, setCurrentIndex] = useState<number>(() => {
    if (typeof window === 'undefined') return 1;
    try {
      const saved = Number(window.localStorage.getItem(storageKeys.lastIndex) ?? '1');
      return Number.isInteger(saved) && saved >= 1 ? saved : 1;
    } catch {
      return 1;
    }
  });
  const [totalEntries, setTotalEntries] = useState<number>(1);
  const [loading, setLoading] = useState<boolean>(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [viewMode, setViewMode] = useState<'reading' | 'toc'>('reading');
  const [tocTab, setTocTab] = useState<HisnTocTab>('chapitres');
  const [displayMode, setDisplayMode] = useState<HisnDisplayMode>('bilingual');
  const [fontStep, setFontStep] = useState<HadithFontStep>('md');
  const [focusMode, setFocusMode] = useState<boolean>(false);

  // Interactive dhikr repetition counter keyed by currentIndex
  const [dhikrState, setDhikrState] = useState<{ index: number; count: number }>({
    index: 1,
    count: 0,
  });
  const dhikrCount = dhikrState.index === currentIndex ? dhikrState.count : 0;

  // Search
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchHits, setSearchHits] = useState<HisnSearchHit[]>([]);
  const [searching, setSearching] = useState<boolean>(false);

  // Local user state (bookmarks, recents, personal notes)
  const [bookmarks, setBookmarks] = useState<number[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      return parseStoredHisnNumberList(window.localStorage.getItem(storageKeys.bookmarks));
    } catch {
      return [];
    }
  });
  const [recents, setRecents] = useState<number[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      return parseStoredHisnNumberList(window.localStorage.getItem(storageKeys.recents), 30);
    } catch {
      return [];
    }
  });
  const [notes, setNotes] = useState<Record<number, string>>(() => {
    if (typeof window === 'undefined') return {};
    try {
      return parseStoredHisnNotes(window.localStorage.getItem(storageKeys.notes));
    } catch {
      return {};
    }
  });
  const [noteOpen, setNoteOpen] = useState<boolean>(false);
  const [noteDraft, setNoteDraft] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Load volume overview
  useEffect(() => {
    let cancelled = false;
    fetch(`/api/hisn/${encodeURIComponent(volumeKey)}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as { volume: HisnVolumeMeta };
      })
      .then((data) => {
        if (cancelled) return;
        setVolumeMeta(data.volume);
        setTotalEntries(data.volume.entries_count);
        setCurrentIndex((prev) => clampHisnEntryIndex(prev, data.volume.entries_count));
      })
      .catch((err) => {
        if (cancelled) return;
        setErrorMessage(
          err instanceof Error ? err.message : 'Impossible de charger ce tome de Hisn Al-Muslim.'
        );
      });
    return () => {
      cancelled = true;
    };
  }, [volumeKey]);

  // Load current invocation
  useEffect(() => {
    let cancelled = false;

    fetch(`/api/hisn/${encodeURIComponent(volumeKey)}/entry/${currentIndex}`)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return (await res.json()) as {
          volume: HisnVolumeMeta;
          entry: HisnEntry;
          totalEntries: number;
        };
      })
      .then((data) => {
        if (cancelled) return;
        setEntry(data.entry);
        setTotalEntries(data.totalEntries);
        setVolumeMeta((prev) => prev ?? data.volume);
        setErrorMessage(null);
        setLoading(false);
        scrollContainerRef.current?.scrollTo({ top: 0, behavior: 'smooth' });

        try {
          window.localStorage.setItem(storageKeys.lastIndex, String(currentIndex));
          setRecents((prev) => {
            const next = [currentIndex, ...prev.filter((n) => n !== currentIndex)].slice(0, 30);
            window.localStorage.setItem(storageKeys.recents, JSON.stringify(next));
            return next;
          });
        } catch {
          // Ignore storage quota issues
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setLoading(false);
        setErrorMessage(
          err instanceof Error ? err.message : "Impossible de charger l'invocation demandée."
        );
      });

    return () => {
      cancelled = true;
    };
  }, [volumeKey, currentIndex, storageKeys]);

  // Search debounce in TOC
  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) return;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setSearching(true);
      fetch(
        `/api/hisn/${encodeURIComponent(volumeKey)}/search?q=${encodeURIComponent(q)}&limit=25`
      )
        .then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          return (await res.json()) as { hits: HisnSearchHit[] };
        })
        .then((data) => {
          if (cancelled) return;
          setSearchHits(data.hits);
          setSearching(false);
        })
        .catch(() => {
          if (cancelled) return;
          setSearchHits([]);
          setSearching(false);
        });
    }, 180);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [volumeKey, searchQuery]);

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (noteOpen) {
          setNoteOpen(false);
          return;
        }
        if (viewMode === 'toc') {
          setViewMode('reading');
          return;
        }
        onClose();
        return;
      }
      if (viewMode !== 'reading' || noteOpen) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'ArrowLeft') {
        setCurrentIndex((prev) => Math.max(1, prev - 1));
      } else if (e.key === 'ArrowRight') {
        setCurrentIndex((prev) => Math.min(totalEntries, prev + 1));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose, viewMode, noteOpen, totalEntries]);

  const isBookmarked = bookmarks.includes(currentIndex);
  const hasNote = Boolean(notes[currentIndex]?.trim());

  const toggleBookmark = () => {
    setBookmarks((prev) => {
      const exists = prev.includes(currentIndex);
      const next = exists
        ? prev.filter((n) => n !== currentIndex)
        : [currentIndex, ...prev];
      try {
        window.localStorage.setItem(storageKeys.bookmarks, JSON.stringify(next));
      } catch {
        // ignore
      }
      showToast(exists ? 'Retiré des favoris' : 'Ajouté aux favoris');
      return next;
    });
  };

  const handleSaveNote = () => {
    const trimmed = noteDraft.trim();
    setNotes((prev) => {
      const next = { ...prev };
      if (trimmed) {
        next[currentIndex] = trimmed;
      } else {
        delete next[currentIndex];
      }
      try {
        window.localStorage.setItem(storageKeys.notes, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
    setNoteOpen(false);
    showToast(trimmed ? 'Note enregistrée' : 'Note supprimée');
  };

  const handleCopy = async () => {
    if (!entry || !volumeMeta) return;
    const text = formatHisnClipboardText(entry, volumeMeta);
    try {
      await navigator.clipboard.writeText(text);
      showToast('Invocation et source copiées');
    } catch {
      showToast('Copie indisponible dans ce navigateur');
    }
  };

  const handleShare = async () => {
    if (!entry || !volumeMeta) return;
    const text = formatHisnClipboardText(entry, volumeMeta);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `${volumeMeta.short_title} — #${entry.canonical_number}`,
          text,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    await handleCopy();
  };

  const decreaseFont = () => {
    const idx = FONT_STEP_ORDER.indexOf(fontStep);
    if (idx > 0) setFontStep(FONT_STEP_ORDER[idx - 1]);
  };
  const increaseFont = () => {
    const idx = FONT_STEP_ORDER.indexOf(fontStep);
    if (idx < FONT_STEP_ORDER.length - 1) setFontStep(FONT_STEP_ORDER[idx + 1]);
  };

  const arabicTextSize =
    fontStep === 'sm'
      ? 'text-[22px] sm:text-[25px] leading-[2.05]'
      : fontStep === 'lg'
        ? 'text-[28px] sm:text-[34px] leading-[2.15]'
        : 'text-[25px] sm:text-[29px] leading-[2.1]';

  const frenchTextSize =
    fontStep === 'sm'
      ? 'text-[13.5px] sm:text-[14.5px] leading-[1.7]'
      : fontStep === 'lg'
        ? 'text-[16px] sm:text-[17.5px] leading-[1.8]'
        : 'text-[14.5px] sm:text-[15.5px] leading-[1.75]';

  const translitTextSize =
    fontStep === 'sm'
      ? 'text-[12.5px] sm:text-[13.5px] leading-[1.65]'
      : fontStep === 'lg'
        ? 'text-[15px] sm:text-[16px] leading-[1.75]'
        : 'text-[13.5px] sm:text-[14.5px] leading-[1.7]';

  const tickCount = computeHisnTickCount(totalEntries, 56);
  const activeTick = hisnEntryToActiveTick(currentIndex, tickCount, totalEntries);

  const openIndex = (idx: number) => {
    setCurrentIndex(clampHisnEntryIndex(idx, totalEntries));
    setViewMode('reading');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={volumeMeta?.title_fr ?? book.title}
      data-testid="hisn-glass-reader"
      data-hisn-volume={volumeKey}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center overflow-hidden bg-[#060A13] px-3 py-4 text-slate-100 sm:px-6 sm:py-6"
    >
      {/* Subtle Obsidian Starlight Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_18%,rgba(16,185,129,0.09),transparent_55%),radial-gradient(ellipse_at_50%_88%,rgba(217,178,95,0.07),transparent_55%)]"
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {backdropStars.map((st) => (
          <span
            key={st.id}
            className={`absolute rounded-full ${st.warm ? 'bg-amber-200' : 'bg-emerald-200'}`}
            style={{
              left: `${st.leftPct}%`,
              top: `${st.topPct}%`,
              width: `${st.sizePx}px`,
              height: `${st.sizePx}px`,
              opacity: st.opacity,
            }}
          />
        ))}
      </div>

      {/* Top-Left Floating Return Pill */}
      {!focusMode && (
        <button
          type="button"
          onClick={onClose}
          aria-label="Retour à la bibliothèque"
          className="fixed left-4 top-4 z-40 inline-flex h-10 items-center gap-1.5 rounded-full border border-white/[0.14] bg-[#0A101E]/85 px-4 text-xs font-medium text-slate-100 backdrop-blur-md transition-all hover:border-amber-300/45 hover:text-amber-50 sm:left-6 sm:top-5"
        >
          <ChevronLeft className="h-4 w-4 text-amber-200/90" />
          <span>Retour</span>
        </button>
      )}

      {/* Noor Star Emblem Above Reader */}
      {!focusMode && (
        <div
          aria-hidden="true"
          className="pointer-events-none relative z-20 mb-2.5 flex h-12 w-28 items-center justify-center sm:mb-3"
        >
          <div className="absolute h-7 w-24 -rotate-[16deg] rounded-full border border-emerald-300/60" />
          <div className="absolute h-7 w-24 rotate-[18deg] rounded-full border border-amber-200/70" />
          <Image
            src="/images/noor-mascot.png"
            alt=""
            width={36}
            height={36}
            referrerPolicy="no-referrer"
            className="relative z-10 h-9 w-9 object-contain drop-shadow-[0_0_12px_rgba(251,191,36,0.4)]"
          />
        </div>
      )}

      {/* Main 16:9 Obsidian Frosted Glass Frame */}
      <div className="relative z-20 flex h-[86vh] w-full max-w-[1060px] flex-col overflow-hidden rounded-[22px] border border-amber-300/35 bg-[#090F1C]/88 shadow-[0_32px_90px_rgba(0,0,0,0.78),inset_0_0_0_1px_rgba(255,255,255,0.06)] backdrop-blur-2xl sm:h-[82vh]">
        {viewMode === 'reading' ? (
          <>
            {/* HEADER */}
            <header className="flex flex-col gap-3 border-b border-white/[0.08] px-4 py-3.5 sm:px-7 sm:py-4">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setViewMode('toc')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-amber-200/90 transition-colors hover:border-amber-300/45 hover:bg-amber-300/10"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Sommaire</span>
                </button>

                <div className="min-w-0 flex-1 text-center">
                  <h1 className="truncate font-serif text-lg font-medium tracking-wide text-slate-50 sm:text-2xl">
                    {volumeMeta?.short_title ?? book.shortTitle}
                  </h1>
                  <p className="truncate text-[11px] text-amber-300/90 sm:text-xs">
                    {entry
                      ? `Chapitre ${entry.chapter_id} · ${entry.chapter_title_fr} — Invocation #${entry.canonical_number}`
                      : volumeMeta?.subtitle_fr ?? book.title}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <div className="hidden items-center overflow-hidden rounded-lg border border-white/[0.12] bg-white/[0.04] sm:flex">
                    <button
                      type="button"
                      onClick={decreaseFont}
                      disabled={fontStep === 'sm'}
                      aria-label="Réduire la taille du texte"
                      className="px-2 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-40"
                    >
                      A-
                    </button>
                    <span className="h-3.5 w-px bg-white/10" />
                    <button
                      type="button"
                      onClick={increaseFont}
                      disabled={fontStep === 'lg'}
                      aria-label="Agrandir la taille du texte"
                      className="px-2 py-1 text-[11px] font-medium text-slate-200 transition-colors hover:bg-white/10 disabled:opacity-40"
                    >
                      A+
                    </button>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={focusMode}
                    onClick={() => setFocusMode((v) => !v)}
                    className="hidden items-center gap-2 text-xs text-slate-300 transition-colors hover:text-white sm:inline-flex"
                  >
                    <span
                      className={`flex h-5 w-9 items-center rounded-full border p-0.5 transition-colors ${
                        focusMode
                          ? 'border-emerald-300/60 bg-emerald-500/35 justify-end'
                          : 'border-white/15 bg-white/10 justify-start'
                      }`}
                    >
                      <span className="h-3.5 w-3.5 rounded-full bg-emerald-200 shadow" />
                    </span>
                    <span>Focus Mode</span>
                  </button>
                </div>
              </div>

              {/* Display Mode Tabs */}
              <div
                role="tablist"
                aria-label="Mode d'affichage de l'invocation"
                className="flex flex-wrap items-center justify-center gap-1.5"
              >
                {DISPLAY_TABS.map((tab) => {
                  const active = displayMode === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setDisplayMode(tab.id)}
                      className={`rounded-full border px-3 py-1 text-[11.5px] font-medium transition-all ${
                        active
                          ? 'border-amber-300/65 bg-amber-300/15 text-amber-100 shadow-[0_0_16px_rgba(251,191,36,0.16)]'
                          : 'border-white/[0.1] bg-white/[0.03] text-slate-300 hover:border-white/25 hover:text-white'
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            </header>

            {/* READING BODY */}
            <main
              ref={scrollContainerRef}
              className="flex-1 overflow-y-auto px-4 py-5 sm:px-9 sm:py-6"
            >
              {loading && !entry ? (
                <div className="flex h-full items-center justify-center">
                  <p className="text-sm text-slate-300/80">
                    Chargement de l&apos;invocation authentifiée…
                  </p>
                </div>
              ) : errorMessage ? (
                <div className="mx-auto max-w-xl rounded-2xl border border-rose-400/30 bg-rose-950/30 p-5 text-center text-sm text-rose-100">
                  {errorMessage}
                </div>
              ) : entry ? (
                <div className="mx-auto flex max-w-[820px] flex-col gap-4">
                  {/* Chapter & Repetition Meta Card */}
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.025] px-4 py-2.5">
                    <div className="flex flex-col">
                      <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-emerald-300/90">
                        Chapitre {entry.chapter_id} · Invocation n° {entry.canonical_number}
                      </span>
                      <span className="text-xs text-slate-200/90">
                        {entry.chapter_title_fr}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        dir="rtl"
                        lang="ar"
                        className="font-serif text-sm text-amber-200/90 sm:text-base"
                      >
                        {entry.chapter_title_ar}
                      </span>
                      {entry.repeat_count > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDhikrState((prev) => {
                              const cur = prev.index === currentIndex ? prev.count : 0;
                              return {
                                index: currentIndex,
                                count: cur < entry.repeat_count ? cur + 1 : cur,
                              };
                            })
                          }
                          aria-label={`Compteur de répétition ${dhikrCount} sur ${entry.repeat_count}`}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all ${
                            dhikrCount >= entry.repeat_count
                              ? 'border-emerald-300/70 bg-emerald-500/25 text-emerald-100'
                              : 'border-amber-300/50 bg-amber-400/15 text-amber-100 hover:bg-amber-400/25'
                          }`}
                        >
                          {dhikrCount >= entry.repeat_count ? (
                            <Check className="h-3.5 w-3.5" />
                          ) : null}
                          <span>
                            {dhikrCount} / {entry.repeat_count}×
                          </span>
                        </button>
                      )}
                      {entry.repeat_count > 1 && dhikrCount > 0 && (
                        <button
                          type="button"
                          onClick={() => setDhikrState({ index: currentIndex, count: 0 })}
                          aria-label="Réinitialiser le compteur"
                          className="rounded-full border border-white/10 p-1 text-slate-300 hover:border-white/30 hover:text-white"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Vocalized Arabic Panel */}
                  {(displayMode === 'bilingual' || displayMode === 'arabic') && (
                    <section className="rounded-2xl border border-amber-300/25 bg-[#0D1526]/80 px-5 py-5 sm:px-7 sm:py-6">
                      <div className="mb-3 flex items-center justify-between text-[11px] uppercase tracking-[0.14em] text-amber-200/80">
                        <span>Texte Arabe Vocalisé</span>
                        <span dir="rtl" lang="ar" className="font-serif text-xs tracking-normal">
                          حصن المسلم · الشيخ سعيد القحطاني
                        </span>
                      </div>
                      <p
                        dir="rtl"
                        lang="ar"
                        className={`whitespace-pre-line text-right font-serif text-amber-50 ${arabicTextSize}`}
                      >
                        {entry.text_ar}
                      </p>
                    </section>
                  )}

                  {/* Phonetic Transliteration Panel */}
                  {(displayMode === 'bilingual' || displayMode === 'transliteration') && (
                    <section className="rounded-2xl border border-white/[0.09] bg-white/[0.025] px-5 py-4 sm:px-6">
                      <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.14em] text-amber-300/85">
                        Translittération Phonétique
                      </div>
                      <p className={`italic text-slate-200/90 ${translitTextSize}`}>
                        {entry.transliteration}
                      </p>
                    </section>
                  )}

                  {/* Authentic French Translation Panel */}
                  {(displayMode === 'bilingual' || displayMode === 'french') && (
                    <section className="rounded-2xl border border-emerald-400/20 bg-emerald-950/15 px-5 py-4 sm:px-6 sm:py-5">
                      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-emerald-300/90">
                          Traduction Française Authentifiée
                        </span>
                        <span className="text-[11px] text-slate-400">
                          La Citadelle du Musulman · Al-Qahtânî
                        </span>
                      </div>
                      <p className={`whitespace-pre-line text-slate-100/95 ${frenchTextSize}`}>
                        {entry.text_fr}
                      </p>
                    </section>
                  )}

                  {/* Hadith / Quran Primary Reference Card */}
                  <div className="rounded-xl border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-xs text-slate-300/90">
                    <span className="font-semibold text-amber-200/90">
                      Référence canonique :{' '}
                    </span>
                    <span>{formatHisnReference(entry)}</span>
                  </div>

                  {/* Personal Note Drawer */}
                  {noteOpen && (
                    <div className="rounded-2xl border border-amber-300/30 bg-[#0D1628]/95 p-4">
                      <div className="mb-2 flex items-center justify-between">
                        <span className="text-xs font-medium text-amber-200">
                          Note personnelle — Invocation #{entry.canonical_number}
                        </span>
                        <button
                          type="button"
                          onClick={() => setNoteOpen(false)}
                          className="text-slate-400 hover:text-white"
                          aria-label="Fermer la note"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <textarea
                        value={noteDraft}
                        onChange={(e) => setNoteDraft(e.target.value)}
                        rows={3}
                        placeholder="Écrire une réflexion personnelle ou un rappel sur cette invocation..."
                        className="w-full rounded-xl border border-white/10 bg-[#070C17] p-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-amber-300/50 focus:outline-none"
                      />
                      <div className="mt-2.5 flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setNoteOpen(false)}
                          className="rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:bg-white/5"
                        >
                          Annuler
                        </button>
                        <button
                          type="button"
                          onClick={handleSaveNote}
                          className="rounded-lg border border-emerald-400/50 bg-emerald-500/20 px-3.5 py-1.5 text-xs font-medium text-emerald-100 hover:bg-emerald-500/30"
                        >
                          Enregistrer
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Transparent Scholarly Attribution Line */}
                  {volumeMeta && (
                    <p className="pt-1 text-center text-[11px] text-slate-400/80">
                      {volumeMeta.attribution_line}
                    </p>
                  )}
                </div>
              ) : null}
            </main>

            {/* FOOTER NAVIGATION & ACTION BAR */}
            <footer className="border-t border-white/[0.08] px-4 py-3 sm:px-7 sm:py-3.5">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setCurrentIndex((prev) => Math.max(1, prev - 1))}
                  disabled={currentIndex <= 1}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-amber-300/45 hover:text-white disabled:opacity-35"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Précédente</span>
                </button>

                <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <div
                    role="group"
                    aria-label="Progression dans le tome"
                    className="flex items-center justify-center gap-[3px] overflow-hidden"
                  >
                    {Array.from({ length: tickCount }, (_, i) => {
                      const isActive = i === activeTick;
                      const target = hisnTickToEntryIndex(i, tickCount, totalEntries);
                      return (
                        <button
                          key={i}
                          type="button"
                          onClick={() => openIndex(target)}
                          aria-label={`Aller à l'invocation ${target}`}
                          className={`rounded-full transition-all ${
                            isActive
                              ? 'h-4 w-[3px] bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.8)]'
                              : 'h-2.5 w-[2px] bg-white/20 hover:bg-amber-200/60'
                          }`}
                        />
                      );
                    })}
                  </div>
                  <span className="text-[11px] tabular-nums text-slate-400">
                    {entry ? `#${entry.canonical_number} · ` : ''}
                    {currentIndex} / {totalEntries}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setCurrentIndex((prev) => Math.min(totalEntries, prev + 1))
                  }
                  disabled={currentIndex >= totalEntries}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3.5 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-amber-300/45 hover:text-white disabled:opacity-35"
                >
                  <span className="hidden sm:inline">Suivante</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="mt-2.5 flex items-center justify-center gap-6 text-[11px] text-slate-300/85">
                <button
                  type="button"
                  onClick={toggleBookmark}
                  className={`flex flex-col items-center gap-0.5 transition-colors hover:text-amber-200 ${
                    isBookmarked ? 'text-amber-300' : ''
                  }`}
                >
                  <Star className={`h-4 w-4 ${isBookmarked ? 'fill-amber-300' : ''}`} />
                  <span>Favoris</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex flex-col items-center gap-0.5 transition-colors hover:text-amber-200"
                >
                  <Copy className="h-4 w-4" />
                  <span>Copier</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!noteOpen) {
                      setNoteDraft(notes[currentIndex] ?? '');
                    }
                    setNoteOpen((v) => !v);
                  }}
                  className={`flex flex-col items-center gap-0.5 transition-colors hover:text-amber-200 ${
                    hasNote ? 'text-emerald-300' : ''
                  }`}
                >
                  <FileText className="h-4 w-4" />
                  <span>Note</span>
                </button>
                <button
                  type="button"
                  onClick={handleShare}
                  className="flex flex-col items-center gap-0.5 transition-colors hover:text-amber-200"
                >
                  <Share2 className="h-4 w-4" />
                  <span>Partager</span>
                </button>
              </div>
            </footer>
          </>
        ) : (
          /* SOMMAIRE & SEARCH VIEW */
          <div className="flex h-full flex-col">
            <header className="flex flex-col gap-3 border-b border-white/[0.08] px-5 py-4 sm:px-7">
              <div className="flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => setViewMode('reading')}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-xs text-slate-200 hover:border-amber-300/45 hover:text-white"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Lecture</span>
                </button>
                <h2 className="font-serif text-base font-medium text-slate-100 sm:text-lg">
                  {volumeMeta?.short_title ?? book.shortTitle} — Sommaire
                </h2>
                <button
                  type="button"
                  onClick={onClose}
                  className="inline-flex items-center gap-1 rounded-full border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-xs text-slate-300 hover:text-white"
                >
                  <span>Bibliothèque</span>
                </button>
              </div>

              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher une invocation (français, arabe, phonétique ou n°)..."
                  className="w-full rounded-full border border-white/[0.12] bg-white/[0.04] py-2 pl-10 pr-9 text-xs text-slate-100 placeholder:text-slate-400 focus:border-amber-300/50 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    aria-label="Effacer la recherche"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {!searchQuery.trim() && (
                <div className="flex items-center justify-center gap-2">
                  {(
                    [
                      { id: 'chapitres', label: `Chapitres (${volumeMeta?.chapters_count ?? 0})` },
                      { id: 'favoris', label: `Favoris (${bookmarks.length})` },
                      { id: 'recents', label: `Récents (${recents.length})` },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setTocTab(t.id)}
                      className={`rounded-full border px-3 py-1 text-xs transition-colors ${
                        tocTab === t.id
                          ? 'border-amber-300/60 bg-amber-300/15 text-amber-100'
                          : 'border-white/10 bg-white/[0.03] text-slate-300 hover:text-white'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              )}
            </header>

            <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-7">
              {searchQuery.trim() ? (
                searching ? (
                  <p className="py-8 text-center text-xs text-slate-400">Recherche en cours…</p>
                ) : searchHits.length === 0 ? (
                  <p className="py-8 text-center text-xs text-slate-400">
                    Aucune invocation trouvée pour « {searchQuery.trim()} ».
                  </p>
                ) : (
                  <div className="grid gap-2">
                    {searchHits.map((hit) => (
                      <button
                        key={hit.entry_index}
                        type="button"
                        onClick={() => openIndex(hit.entry_index)}
                        className="flex flex-col gap-1 rounded-xl border border-white/[0.08] bg-white/[0.025] p-3.5 text-left transition-colors hover:border-amber-300/40 hover:bg-white/[0.05]"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium text-amber-200">
                            Ch. {hit.chapter_id} · {hit.chapter_title_fr}
                          </span>
                          <span className="shrink-0 text-[11px] text-slate-400">
                            #{hit.canonical_number}
                          </span>
                        </div>
                        <p className="line-clamp-2 text-xs text-slate-200/85">
                          {hit.snippet_fr}
                        </p>
                      </button>
                    ))}
                  </div>
                )
              ) : tocTab === 'chapitres' ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {(volumeMeta?.chapters ?? []).map((ch) => {
                    const isCurrent =
                      currentIndex >= ch.start_entry_index &&
                      currentIndex <= ch.end_entry_index;
                    return (
                      <button
                        key={ch.chapter_id}
                        type="button"
                        onClick={() => openIndex(ch.start_entry_index)}
                        className={`flex flex-col gap-1 rounded-xl border p-3.5 text-left transition-all ${
                          isCurrent
                            ? 'border-amber-300/55 bg-amber-300/10'
                            : 'border-white/[0.08] bg-white/[0.025] hover:border-amber-300/35 hover:bg-white/[0.05]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-emerald-300/90">
                            Chapitre {ch.chapter_id}
                          </span>
                          <span className="text-[11px] text-slate-400">
                            {ch.entries_count} inv.
                          </span>
                        </div>
                        <span className="text-xs font-medium text-slate-100">
                          {ch.title_fr}
                        </span>
                        <span
                          dir="rtl"
                          lang="ar"
                          className="font-serif text-sm text-amber-200/80"
                        >
                          {ch.title_ar}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : tocTab === 'favoris' ? (
                bookmarks.length === 0 ? (
                  <p className="py-10 text-center text-xs text-slate-400">
                    Aucun favori enregistré dans ce tome.
                  </p>
                ) : (
                  <div className="grid gap-2 sm:grid-cols-2">
                    {bookmarks.map((idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => openIndex(idx)}
                        className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-left text-xs text-slate-100 hover:border-amber-300/45"
                      >
                        <span>Invocation {idx} / {totalEntries}</span>
                        <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" />
                      </button>
                    ))}
                  </div>
                )
              ) : recents.length === 0 ? (
                <p className="py-10 text-center text-xs text-slate-400">
                  Aucune lecture récente dans ce tome.
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {recents.map((idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => openIndex(idx)}
                      className="flex items-center justify-between rounded-xl border border-white/[0.08] bg-white/[0.03] px-4 py-3 text-left text-xs text-slate-100 hover:border-amber-300/45"
                    >
                      <span>Invocation {idx} / {totalEntries}</span>
                      <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Toast Feedback */}
        {toastMessage && (
          <div
            role="status"
            className="pointer-events-none fixed bottom-8 left-1/2 z-50 -translate-x-1/2 rounded-full border border-emerald-300/40 bg-[#08131E]/95 px-4 py-2 text-xs font-medium text-emerald-100 shadow-xl"
          >
            {toastMessage}
          </div>
        )}
      </div>
    </div>
  );
}
