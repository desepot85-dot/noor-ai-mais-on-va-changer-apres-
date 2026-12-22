'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react';
import { motion } from 'motion/react';
import {
  ISLAMIC_BOOKS_CATALOG,
  type IslamicBookEntry,
} from '@/src/data/islamicBooksCatalog';
import {
  LIBRARY_FILTER_PILLS,
  MAX_AUTOCOMPLETE_RESULTS,
  buildBookSearchIndex,
  formatBookCounter,
  formatShortBookNumber,
  searchBooksCatalog,
  type LibraryFilterKey,
} from '@/lib/library-navigation-logic';

interface LibraryNavigationHUDProps {
  activeBook: IslamicBookEntry;
  activeSequencePos: number;
  sequenceLength: number;
  activeFilter: LibraryFilterKey;
  isAutoScroll: boolean;
  isReaderOpen: boolean;
  useBackdropBlur: boolean;
  onClose: () => void;
  onSelectFilter: (filter: LibraryFilterKey) => void;
  onSelectSearchBook: (bookId: number) => void;
  onToggleAutoScroll: () => void;
  onPrevBook: () => void;
  onNextBook: () => void;
  onOpenReader: (bookId: number) => void;
  onSearchOpenChange: (isOpen: boolean) => void;
}

/**
 * Splits a book title such as "Le Saint Coran (Mushaf Al-Madinah)" into
 * primary title + parenthetical subtitle so the bottom pedestal matches
 * the exact typography of the reference design.
 */
function splitHeroTitle(book: IslamicBookEntry): {
  mainTitle: string;
  subtitle: string | null;
} {
  const match = book.title.match(/^(.+?)\s*(\(.+\))$/);
  if (match) {
    return {
      mainTitle: match[1].trim(),
      subtitle: match[2].trim(),
    };
  }
  return {
    mainTitle: book.title,
    subtitle: null,
  };
}

export default function LibraryNavigationHUD({
  activeBook,
  activeSequencePos,
  sequenceLength,
  activeFilter,
  isAutoScroll,
  isReaderOpen,
  useBackdropBlur,
  onClose,
  onSelectFilter,
  onSelectSearchBook,
  onToggleAutoScroll,
  onPrevBook,
  onNextBook,
  onOpenReader,
  onSearchOpenChange,
}: LibraryNavigationHUDProps) {
  const [query, setQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [highlightedIdx, setHighlightedIdx] = useState(0);

  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);

  // Pre-indexed 50-book catalog (< 1ms accent-insensitive French & Arabic search)
  const searchIndex = useMemo(
    () => buildBookSearchIndex(ISLAMIC_BOOKS_CATALOG),
    []
  );

  const suggestions = useMemo(
    () => searchBooksCatalog(searchIndex, query, MAX_AUTOCOMPLETE_RESULTS),
    [searchIndex, query]
  );

  const counterText = formatBookCounter(activeSequencePos, sequenceLength);
  const showSuggestionsPanel = isDropdownOpen && query.trim().length >= 2;
  const { mainTitle, subtitle } = splitHeroTitle(activeBook);

  useEffect(() => {
    onSearchOpenChange(showSuggestionsPanel);
  }, [showSuggestionsPanel, onSearchOpenChange]);

  // Global keyboard shortcuts: Ctrl+K / Cmd+K / "/" for search
  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if (isReaderOpen) return;
      const isCtrlK =
        (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k';
      const target = event.target as HTMLElement | null;
      const isTypingTarget =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        Boolean(target?.isContentEditable);

      if (isCtrlK || (event.key === '/' && !isTypingTarget)) {
        event.preventDefault();
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
        setIsDropdownOpen(true);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [isReaderOpen]);

  // Close autocomplete dropdown on outside click
  useEffect(() => {
    const handlePointerDownOutside = (event: PointerEvent) => {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };

    window.addEventListener('pointerdown', handlePointerDownOutside);
    return () =>
      window.removeEventListener('pointerdown', handlePointerDownOutside);
  }, []);

  const handleChooseSuggestion = (book: IslamicBookEntry) => {
    setQuery('');
    setIsDropdownOpen(false);
    setHighlightedIdx(0);
    searchInputRef.current?.blur();
    onSelectSearchBook(book.id);
  };

  const handleSearchKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (event.key === 'Escape') {
      setIsDropdownOpen(false);
      searchInputRef.current?.blur();
      return;
    }

    if (!isDropdownOpen || suggestions.length === 0) return;

    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setHighlightedIdx((prev) => (prev + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setHighlightedIdx(
        (prev) => (prev - 1 + suggestions.length) % suggestions.length
      );
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const chosen = suggestions[highlightedIdx] ?? suggestions[0];
      if (chosen) {
        handleChooseSuggestion(chosen);
      }
    }
  };

  // Frosted Obsidian Night-Blue Glass surface (translucent smoked obsidian glass on both hardware & software renderers)
  const obsidianGlass = useBackdropBlur
    ? 'bg-[rgba(7,11,20,0.44)] backdrop-blur-[16px]'
    : 'bg-[rgba(10,16,30,0.68)]';

  const obsidianGlassStrong = useBackdropBlur
    ? 'bg-[rgba(11,18,32,0.52)] backdrop-blur-[18px]'
    : 'bg-[rgba(13,20,36,0.66)]';

  return (
    <>
      {/* TOP FLOATING 3D NOOR MASCOT WITH COMPACT EMERALD & GOLD ORBITS — CLEAR OF FILTER PILLS */}
      {!isReaderOpen && (
        <div
          aria-hidden="true"
          data-testid="library-mascot-orbital"
          className="pointer-events-none fixed left-1/2 top-0 z-40 -translate-x-1/2"
        >
          <div className="relative flex h-[56px] w-[124px] items-center justify-center sm:h-[68px] sm:w-[144px]">
            {/* Warm ambient emerald-gold halo behind mascot */}
            <div
              className="absolute h-12 w-12 rounded-full opacity-75 blur-lg sm:h-16 sm:w-16"
              style={{
                background:
                  'radial-gradient(circle, rgba(253,224,128,0.62) 0%, rgba(52,211,153,0.34) 55%, transparent 78%)',
              }}
            />

            {/* Back orbital rings (behind 3D star mascot) */}
            <div
              className="absolute h-[26px] w-[96px] -rotate-[16deg] rounded-full border border-emerald-300/45 shadow-[0_0_10px_rgba(52,211,153,0.38)] sm:h-[32px] sm:w-[116px]"
              style={{ clipPath: 'inset(0 0 50% 0)' }}
            />
            <div
              className="absolute h-[24px] w-[92px] rotate-[18deg] rounded-full border border-amber-300/50 shadow-[0_0_10px_rgba(251,191,36,0.4)] sm:h-[30px] sm:w-[112px]"
              style={{ clipPath: 'inset(0 0 50% 0)' }}
            />

            {/* Floating 3D Noor Star Mascot */}
            <div className="animate-noor-float relative z-10 h-[44px] w-[44px] sm:h-[56px] sm:w-[56px]">
              <Image
                src="/images/noor-mascot.png"
                alt="Mascotte 3D Noor AI"
                fill
                priority
                sizes="60px"
                referrerPolicy="no-referrer"
                className="object-contain drop-shadow-[0_6px_16px_rgba(251,191,36,0.48)]"
              />
            </div>

            {/* Front luminous orbital arcs (sweeping in front of 3D star mascot) */}
            <div
              className="absolute z-20 h-[26px] w-[96px] -rotate-[16deg] rounded-full border-[1.5px] border-emerald-300/85 shadow-[0_0_12px_rgba(52,211,153,0.62)] sm:h-[32px] sm:w-[116px]"
              style={{ clipPath: 'inset(50% 0 0 0)' }}
            />
            <div
              className="absolute z-20 h-[24px] w-[92px] rotate-[18deg] rounded-full border-[1.5px] border-amber-200/90 shadow-[0_0_12px_rgba(251,191,36,0.65)] sm:h-[30px] sm:w-[112px]"
              style={{ clipPath: 'inset(50% 0 0 0)' }}
            />
          </div>
        </div>
      )}

      {/* TOP HEADER BAR: RETURN BUTTON + 3D SEARCH / AUTO-SCROLL / COUNTER + FILTER PILLS */}
      <header
        data-testid="library-nav-hud"
        data-auto-scroll={isAutoScroll ? 'on' : 'off'}
        data-active-index={String(activeBook.id)}
        data-active-filter={activeFilter}
        className="pointer-events-none fixed inset-x-0 top-7 z-30 flex flex-col items-center px-3 sm:top-8 sm:px-6"
      >
        <div className="relative flex w-full max-w-[1260px] items-center justify-between gap-2.5 sm:gap-4">
          {/* Left: Glass Return Pill ("< Retour") */}
          <button
            type="button"
            data-testid="floating-library-back"
            onClick={onClose}
            aria-label="Retour à Noor AI"
            className={`pointer-events-auto inline-flex h-[42px] shrink-0 items-center gap-1.5 rounded-full border border-white/[0.14] px-3.5 text-xs font-medium text-slate-100 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08),0_12px_32px_rgba(0,0,0,0.52)] transition-all hover:border-amber-300/45 hover:text-amber-50 hover:shadow-[inset_0_0_0_1px_rgba(251,191,36,0.22),0_12px_32px_rgba(0,0,0,0.6)] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:h-[46px] sm:px-4 sm:text-[13px] ${obsidianGlass}`}
          >
            <ChevronLeft className="h-4 w-4 text-amber-200/90" />
            <span>Retour</span>
          </button>

          {/* Center: 3D Frosted Obsidian Bar (Search | Auto-Scroll | Livre 01 / 50) */}
          <div
            className={`pointer-events-auto flex min-w-0 flex-1 max-w-[780px] items-center gap-2 rounded-full border border-white/[0.14] px-2.5 py-1.5 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08),0_18px_48px_rgba(0,0,0,0.58)] sm:gap-3.5 sm:px-4 sm:py-2 ${obsidianGlass}`}
          >
            {/* Search Field */}
            <div ref={searchContainerRef} className="relative min-w-0 flex-1">
              <label htmlFor="library-3d-search" className="sr-only">
                Rechercher parmi les {ISLAMIC_BOOKS_CATALOG.length} livres
              </label>
              <div className="flex items-center gap-2 rounded-full px-2 py-1 transition-colors sm:gap-2.5">
                <Search
                  className="h-4 w-4 shrink-0 text-slate-300/80"
                  aria-hidden="true"
                />
                <input
                  ref={searchInputRef}
                  id="library-3d-search"
                  type="text"
                  role="combobox"
                  aria-autocomplete="list"
                  aria-expanded={showSuggestionsPanel}
                  aria-controls="library-search-listbox"
                  value={query}
                  onFocus={() => setIsDropdownOpen(true)}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setHighlightedIdx(0);
                    setIsDropdownOpen(true);
                  }}
                  onKeyDown={handleSearchKeyDown}
                  placeholder={`Rechercher parmi les ${ISLAMIC_BOOKS_CATALOG.length} livres...`}
                  className="w-full min-w-0 bg-transparent text-xs text-slate-100 placeholder:text-slate-400/80 focus:outline-none sm:text-[13.5px]"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setHighlightedIdx(0);
                      searchInputRef.current?.focus();
                    }}
                    aria-label="Effacer la recherche"
                    className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-slate-300/75 transition-colors hover:bg-white/10 hover:text-amber-100"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {/* Instant Autocomplete Dropdown */}
              {showSuggestionsPanel && (
                <div
                  id="library-search-listbox"
                  role="listbox"
                  data-testid="library-search-results"
                  className={`absolute left-0 right-0 top-[calc(100%+14px)] z-50 max-h-[340px] overflow-y-auto rounded-[20px] border border-amber-200/25 p-1.5 shadow-[0_24px_60px_rgba(0,0,0,0.82)] ${
                    useBackdropBlur
                      ? 'bg-[#080D18]/94 backdrop-blur-[20px]'
                      : 'bg-[#080D18]/98'
                  }`}
                >
                  {suggestions.length === 0 ? (
                    <div className="px-3.5 py-4 text-center text-xs text-slate-300/80">
                      Aucun ouvrage trouvé pour « {query.trim()} ».
                    </div>
                  ) : (
                    suggestions.map((book, idx) => {
                      const isHighlighted = idx === highlightedIdx;
                      return (
                        <button
                          key={book.id}
                          type="button"
                          role="option"
                          aria-selected={isHighlighted}
                          onMouseEnter={() => setHighlightedIdx(idx)}
                          onClick={() => handleChooseSuggestion(book)}
                          className={`flex w-full items-center gap-3 rounded-[12px] px-3 py-2 text-left transition-colors ${
                            isHighlighted
                              ? 'bg-emerald-400/16 text-white'
                              : 'text-slate-100/90 hover:bg-white/[0.06]'
                          }`}
                        >
                          <span
                            aria-hidden="true"
                            className="relative flex h-9 w-6 shrink-0 flex-col items-center justify-center overflow-hidden rounded-[4px] border border-amber-200/35 shadow-sm"
                            style={{
                              background: `linear-gradient(155deg, ${book.primaryColor}, ${book.secondaryColor})`,
                            }}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full opacity-90"
                              style={{ backgroundColor: book.accentColor }}
                            />
                          </span>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 text-[11px]">
                              <span className="font-mono font-semibold text-amber-300 tabular-nums">
                                {formatShortBookNumber(book.id)}
                              </span>
                              <span aria-hidden="true" className="text-white/25">
                                ·
                              </span>
                              <span className="truncate text-emerald-200/85">
                                {book.categoryLabel}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[13px] font-medium text-white">
                              {book.title}
                            </p>
                          </div>

                          <span
                            dir="rtl"
                            className="hidden max-w-[130px] shrink-0 truncate font-serif text-sm text-amber-200/90 sm:inline"
                          >
                            {book.arabicTitle}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              )}
            </div>

            <span
              aria-hidden="true"
              className="hidden h-5 w-[1px] bg-white/[0.12] sm:block"
            />

            {/* Auto-Scroll Glass Toggle Switch */}
            <button
              type="button"
              role="switch"
              aria-checked={isAutoScroll}
              data-testid="auto-scroll-switch"
              onClick={onToggleAutoScroll}
              className="inline-flex shrink-0 items-center gap-2 rounded-full px-1 py-0.5 text-xs font-medium text-slate-100/95 transition-colors hover:text-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 sm:gap-2.5 sm:text-[13px]"
            >
              <span className="hidden whitespace-nowrap md:inline">
                Auto-Scroll
              </span>
              <span className="whitespace-nowrap md:hidden">Auto</span>
              <span
                aria-hidden="true"
                className={`relative inline-flex h-[22px] w-[42px] shrink-0 items-center rounded-full border transition-all duration-300 ${
                  isAutoScroll
                    ? 'border-emerald-300/65 bg-gradient-to-r from-[#134F3A] via-[#1C6B50] to-[#349C74] shadow-[0_0_14px_rgba(52,211,153,0.42)]'
                    : 'border-white/[0.18] bg-[rgba(15,23,40,0.85)]'
                }`}
              >
                <span
                  className={`inline-block h-[16px] w-[16px] rounded-full transition-transform duration-300 ${
                    isAutoScroll
                      ? 'translate-x-[22px] bg-amber-100 shadow-[0_0_8px_rgba(251,191,36,0.65)]'
                      : 'translate-x-[3px] bg-emerald-200/70'
                  }`}
                />
              </span>
            </button>

            <span
              aria-hidden="true"
              className="hidden h-5 w-[1px] bg-white/[0.12] sm:block"
            />

            {/* Live Book Counter: "Livre 01 / 50" */}
            <div
              data-testid="library-book-counter"
              className="shrink-0 whitespace-nowrap pr-1 text-xs font-medium tracking-[0.01em] text-slate-100 tabular-nums sm:text-[13.5px]"
            >
              {counterText}
            </div>
          </div>

          {/* Right symmetry spacer on desktop so center bar aligns dead-center */}
          <div className="hidden w-[92px] shrink-0 lg:block" aria-hidden="true" />
        </div>

        {/* CATEGORY FILTER PILLS ROW: "• Coran • Hadiths • Sîra • Tafsir • Arabe" */}
        {!isReaderOpen && (
          <nav
            aria-label="Filtres de la bibliothèque"
            data-testid="library-filter-bar"
            className="pointer-events-auto mt-2.5 flex max-w-full flex-wrap items-center justify-center gap-1.5 sm:mt-3 sm:gap-2"
          >
            <span className="mr-0.5 text-[11.5px] font-medium text-slate-300/80 sm:text-xs">
              Filtres
            </span>

            {LIBRARY_FILTER_PILLS.map((pill) => {
              const isSelected = activeFilter === pill.id;
              return (
                <button
                  key={pill.id}
                  type="button"
                  data-testid={`library-filter-${pill.id}`}
                  aria-pressed={isSelected}
                  onClick={() =>
                    onSelectFilter(isSelected ? 'all' : pill.id)
                  }
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1 text-[11.5px] font-medium transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:px-3.5 sm:py-1.5 sm:text-xs ${
                    isSelected
                      ? 'border-amber-300/65 bg-gradient-to-r from-emerald-900/75 via-[#0F2A28]/85 to-amber-900/55 text-amber-100 shadow-[inset_0_0_0_1px_rgba(251,191,36,0.22),0_0_18px_rgba(212,175,55,0.28)]'
                      : `${obsidianGlass} border-white/[0.12] text-slate-200/88 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06)] hover:border-amber-200/40 hover:text-amber-50 hover:shadow-[0_0_14px_rgba(212,175,55,0.16)]`
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={
                      isSelected ? 'text-amber-300' : 'text-emerald-300/75'
                    }
                  >
                    •
                  </span>
                  <span>{pill.label}</span>
                </button>
              );
            })}

            {activeFilter !== 'all' && (
              <button
                type="button"
                data-testid="library-filter-reset"
                onClick={() => onSelectFilter('all')}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-white/[0.14] bg-white/[0.06] px-2.5 py-1 text-[11px] font-medium text-amber-200/90 transition-colors hover:border-amber-200/45 hover:bg-white/[0.1] sm:py-1.5"
              >
                <X className="h-3 w-3" />
                <span>Tous (50)</span>
              </button>
            )}
          </nav>
        )}
      </header>

      {/* CENTER-FLANKING TRANSPARENT GLASSY CHEVRON BUTTONS ('<' AND '>') */}
      {!isReaderOpen && sequenceLength > 1 && (
        <>
          <button
            type="button"
            data-testid="carousel-prev-btn"
            onClick={onPrevBook}
            aria-label="Livre précédent"
            className={`fixed left-3 top-[49%] z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/[0.22] text-amber-50/90 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08),0_10px_28px_rgba(0,0,0,0.48)] transition-all duration-200 hover:scale-105 hover:border-amber-300/65 hover:text-amber-100 hover:shadow-[0_0_22px_rgba(245,196,95,0.32)] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 lg:left-[calc(50%-236px)] ${obsidianGlass}`}
          >
            <ChevronLeft className="h-5 w-5" />
          </button>

          <button
            type="button"
            data-testid="carousel-next-btn"
            onClick={onNextBook}
            aria-label="Livre suivant"
            className={`fixed right-3 top-[49%] z-20 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-white/[0.22] text-amber-50/90 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.08),0_10px_28px_rgba(0,0,0,0.48)] transition-all duration-200 hover:scale-105 hover:border-amber-300/65 hover:text-amber-100 hover:shadow-[0_0_22px_rgba(245,196,95,0.32)] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 lg:right-[calc(50%-236px)] ${obsidianGlass}`}
          >
            <ChevronRight className="h-5 w-5" />
          </button>
        </>
      )}

      {/* MAIN BOOK PEDESTAL (CURVED OBSIDIAN GLASS CARD + DEEP EMERALD & GOLD "OUVRIR" PILL) */}
      {!isReaderOpen && (
        <div className="pointer-events-none fixed bottom-4 left-1/2 z-30 flex w-[calc(100vw-2rem)] max-w-[530px] -translate-x-1/2 flex-col items-center sm:bottom-5">
          <div className="relative w-full">
            {/* Subtle recessed upper curved glass rim matching reference pedestal */}
            <div
              aria-hidden="true"
              className="pointer-events-none mx-auto -mb-3 h-6 w-[84%] rounded-t-[20px] border border-b-0 border-white/[0.16] bg-[rgba(255,255,255,0.05)]"
            />

            {/* Primary Curved Obsidian Frosted Glass Pedestal Card */}
            <div
              data-testid="hero-book-title-card"
              className={`pointer-events-auto relative overflow-hidden rounded-[22px] border border-[rgba(236,204,132,0.56)] px-6 pb-8 pt-4 text-center shadow-[inset_0_1px_0_rgba(255,255,255,0.16),inset_0_0_28px_rgba(255,220,140,0.08),0_22px_58px_rgba(0,0,0,0.68),0_0_32px_rgba(212,175,55,0.16)] sm:px-10 sm:pb-9 sm:pt-5 ${obsidianGlassStrong}`}
            >
              {/* Soft translucent glass surface sheen matching reference backlit pedestal */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-b from-white/[0.1] via-amber-200/[0.04] to-transparent"
              />
              {/* Delicate golden top-center & bottom-left glass edge glints */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute left-1/2 top-0 h-[1.5px] w-56 -translate-x-1/2 bg-gradient-to-r from-transparent via-amber-100/95 to-transparent"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-0 left-1/4 h-[1px] w-40 bg-gradient-to-r from-transparent via-amber-200/75 to-transparent"
              />

              <motion.div
                key={activeBook.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col items-center"
              >
                <div className="flex items-center justify-center gap-3">
                  <span
                    aria-hidden="true"
                    className="text-xs text-amber-300/90"
                  >
                    ♦
                  </span>
                  <h1 className="font-serif text-xl font-medium tracking-[0.015em] text-[#FFFDF6] sm:text-[26px] sm:leading-tight">
                    {mainTitle}
                  </h1>
                  <span
                    aria-hidden="true"
                    className="text-xs text-amber-300/90"
                  >
                    ♦
                  </span>
                </div>

                {subtitle ? (
                  <p className="mt-1 font-serif text-sm font-normal text-slate-200/85 sm:text-[16.5px]">
                    {subtitle}
                  </p>
                ) : (
                  <p className="mt-1 text-xs font-normal text-slate-200/80 sm:text-[13.5px]">
                    <span>{activeBook.author}</span>
                    <span
                      aria-hidden="true"
                      className="mx-2 text-amber-200/45"
                    >
                      ·
                    </span>
                    <span dir="rtl" className="font-serif text-amber-200/90">
                      {activeBook.arabicTitle}
                    </span>
                  </p>
                )}
              </motion.div>
            </div>

            {/* Deep Emerald Green & Gold "Ouvrir" Pill Button straddling bottom edge */}
            <div className="relative z-10 -mt-5 flex justify-center">
              <button
                type="button"
                data-testid="hero-book-open-btn"
                onClick={() => onOpenReader(activeBook.id)}
                aria-label={`Ouvrir ${activeBook.title}`}
                className="pointer-events-auto inline-flex min-w-[132px] items-center justify-center rounded-full border border-[#EBC975]/80 bg-gradient-to-b from-[#1A5E42] via-[#10422D] to-[#0A2C1D] px-9 py-2.5 text-sm font-medium tracking-[0.02em] text-[#FFF9E8] shadow-[inset_0_1px_0_rgba(255,244,204,0.34),0_10px_28px_rgba(0,0,0,0.62),0_0_22px_rgba(16,185,129,0.28)] transition-all duration-200 hover:-translate-y-0.5 hover:border-amber-200 hover:from-[#21704F] hover:to-[#0D3825] hover:shadow-[inset_0_1px_0_rgba(255,244,204,0.45),0_14px_32px_rgba(0,0,0,0.7),0_0_28px_rgba(245,196,95,0.36)] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                Ouvrir
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
