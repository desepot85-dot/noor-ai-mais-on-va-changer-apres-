'use client';

import { useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookOpen,
  ChevronRight,
  Loader2,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  QuranSearchResultItem,
  QuranSurahRecord,
} from '@/lib/quran-canonical';
import {
  FEATURED_MUSHAF_PAGES,
  filterSurahsLocally,
  formatRevelationPlaceFr,
  formatSurahNumber,
  type QuranBookmarkItem,
  type QuranTocTab,
} from '@/lib/quran-reader-logic';

interface QuranTableOfContentsProps {
  surahs: QuranSurahRecord[];
  isLoadingSurahs: boolean;
  loadError: string | null;
  activeTab: QuranTocTab;
  searchQuery: string;
  searchResults: QuranSearchResultItem[];
  searchTotal: number;
  isSearching: boolean;
  bookmarks: QuranBookmarkItem[];
  backLabel?: string;
  onBackHome: () => void;
  onChangeTab: (tab: QuranTocTab) => void;
  onSearchQueryChange: (q: string) => void;
  onSelectSurah: (surahId: number, initialAyahNumber?: number) => void;
  onSelectJuz: (juzNumber: number) => void;
  onSelectPage: (pageNumber: number) => void;
  onRemoveBookmark: (bookmark: QuranBookmarkItem) => void;
  onRetryLoad: () => void;
}

const JUZ_NUMBERS = Array.from({ length: 30 }, (_, i) => i + 1);
const PAGE_RANGE_PRESETS = [
  { label: '1 – 100', start: 1 },
  { label: '101 – 200', start: 101 },
  { label: '201 – 300', start: 201 },
  { label: '301 – 400', start: 301 },
  { label: '401 – 500', start: 401 },
  { label: '501 – 604', start: 501 },
];

export default function QuranTableOfContents({
  surahs,
  isLoadingSurahs,
  loadError,
  activeTab,
  searchQuery,
  searchResults,
  searchTotal,
  isSearching,
  bookmarks,
  backLabel = 'Accueil',
  onBackHome,
  onChangeTab,
  onSearchQueryChange,
  onSelectSurah,
  onSelectJuz,
  onSelectPage,
  onRemoveBookmark,
  onRetryLoad,
}: QuranTableOfContentsProps) {
  const [pageJumpInput, setPageJumpInput] = useState('1');
  const [pageJumpError, setPageJumpError] = useState<string | null>(null);

  const filteredSurahs = filterSurahsLocally(surahs, searchQuery);
  const trimmedSearch = searchQuery.trim();
  const hasVerseSearch = trimmedSearch.length >= 2;

  const handlePageJumpSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = Number.parseInt(pageJumpInput.trim(), 10);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 604) {
      setPageJumpError('Veuillez saisir un numéro de page entre 1 et 604.');
      return;
    }
    setPageJumpError(null);
    onSelectPage(parsed);
  };

  return (
    <div
      data-testid="quran-toc-view"
      className="flex h-full min-h-0 w-full flex-col"
    >
      {/* Top Row: ← Accueil + Title + Verified Count */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 pb-3">
        <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onBackHome}
            data-testid="quran-back-home"
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-white/[0.14] bg-white/[0.06] px-3.5 text-xs font-medium text-white/85 transition-all duration-150 hover:border-amber-200/40 hover:bg-white/[0.12] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/60 whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>{backLabel}</span>
          </button>

          <div className="min-w-0">
            <h1 className="truncate text-[16px] font-medium tracking-[-0.01em] text-white sm:text-[20px]">
              Le Saint Coran
              <span className="hidden text-white/50 sm:inline"> — Table des Matières</span>
            </h1>
          </div>
        </div>

        <p
          data-testid="quran-verified-summary"
          className="text-[11.5px] font-medium text-amber-100/72 tabular-nums whitespace-nowrap shrink-0 sm:text-[12.5px]"
        >
          114 Sourates <span aria-hidden="true" className="mx-1 text-white/30">•</span> 6 236 Versets
        </p>
      </div>

      {/* Second Row: Translucent Search Input + 4 View Tabs */}
      <div className="flex shrink-0 flex-col gap-2.5 border-b border-white/[0.08] pb-3.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 min-w-0 lg:max-w-[440px]">
          <label htmlFor="quran-toc-search" className="sr-only">
            Rechercher une sourate, un numéro ou un verset
          </label>
          <input
            id="quran-toc-search"
            data-testid="quran-toc-search"
            type="text"
            value={searchQuery}
            onChange={(e) => onSearchQueryChange(e.target.value)}
            placeholder="Rechercher une sourate, un numéro ou un mot..."
            className="h-10 w-full rounded-full border border-white/[0.14] bg-white/[0.05] pl-4 pr-10 text-[13px] text-white placeholder:text-white/45 transition-colors focus:border-amber-200/45 focus:bg-white/[0.08] focus:outline-none"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchQueryChange('')}
              aria-label="Effacer la recherche"
              className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-white/55 hover:bg-white/10 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          ) : (
            <Search
              aria-hidden="true"
              className="pointer-events-none absolute right-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45"
            />
          )}
        </div>

        {/* 4 Clean Interactive Tabs */}
        <div
          role="tablist"
          aria-label="Navigation du Saint Coran"
          className="noor-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5 lg:pb-0"
        >
          {(
            [
              { id: 'surahs', label: 'Sourates (114)' },
              { id: 'juz', label: 'Juz (30)' },
              { id: 'pages', label: 'Pages (604)' },
              { id: 'bookmarks', label: bookmarks.length > 0 ? `Favoris (${bookmarks.length})` : 'Favoris' },
            ] as Array<{ id: QuranTocTab; label: string }>
          ).map((tab) => {
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                data-testid={`quran-tab-${tab.id}`}
                onClick={() => onChangeTab(tab.id)}
                className={`h-9 rounded-full border px-3.5 text-[12px] font-medium transition-all duration-150 whitespace-nowrap shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/60 ${
                  isActive
                    ? 'border-amber-300/65 bg-amber-300/[0.13] text-amber-50 shadow-[0_0_18px_rgba(251,191,36,0.16)]'
                    : 'border-white/[0.11] bg-white/[0.04] text-white/68 hover:border-white/25 hover:bg-white/[0.08] hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Scrollable Content Area INSIDE the 16:9 Glass Card */}
      <div className="noor-scrollbar mt-3.5 flex-1 min-h-0 overflow-y-auto pr-1">
        {/* Live Search Matches from Verified /api/quran/search when typing */}
        {hasVerseSearch && (
          <div className="mb-4 rounded-2xl border border-amber-200/20 bg-white/[0.03] p-3">
            <div className="mb-2 flex items-center justify-between gap-2 text-[11.5px] text-amber-100/80">
              <span>
                Résultats exacts dans les 6 236 versets vérifiés
                {searchTotal > 0 ? ` (${searchTotal})` : ''}
              </span>
              {isSearching && (
                <span className="inline-flex items-center gap-1.5 text-emerald-200/80">
                  <Loader2 className="h-3 w-3 animate-spin" />
                  Recherche…
                </span>
              )}
            </div>

            {!isSearching && searchResults.length === 0 ? (
              <p className="text-xs text-white/55">
                Aucun verset trouvé pour « {trimmedSearch} ».
              </p>
            ) : (
              <div className="space-y-1.5">
                {searchResults.slice(0, 6).map((hit) => (
                  <button
                    key={hit.ayah.verse_key}
                    type="button"
                    data-testid={`quran-search-hit-${hit.ayah.verse_key}`}
                    onClick={() =>
                      onSelectSurah(hit.ayah.surah_id, hit.ayah.ayah_number)
                    }
                    className="group flex w-full flex-col gap-1 rounded-xl border border-white/[0.07] bg-white/[0.025] px-3 py-2 text-left transition-colors hover:border-emerald-300/45 hover:bg-emerald-400/[0.08]"
                  >
                    <div className="flex items-center justify-between gap-2 text-[11.5px]">
                      <span className="font-medium text-amber-200 tabular-nums">
                        {hit.surah_name_simple} · {hit.ayah.verse_key}
                      </span>
                      <span className="text-white/50 tabular-nums">
                        Page {hit.ayah.page_number} · Juz {hit.ayah.juz_number}
                      </span>
                    </div>
                    <p
                      dir="rtl"
                      lang="ar"
                      className="font-arabic line-clamp-1 text-right text-[18px] leading-[1.8] text-white/95"
                    >
                      {hit.ayah.text_uthmani}
                    </p>
                    <p className="line-clamp-1 text-[12px] text-white/70">
                      {hit.ayah.translation_fr}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Loading & Error States */}
        {isLoadingSurahs ? (
          <div
            data-testid="quran-toc-loading"
            className="flex h-full min-h-[200px] flex-col items-center justify-center gap-3 text-center"
          >
            <Loader2 className="h-6 w-6 animate-spin text-amber-200" />
            <p className="text-sm text-white/75">
              Chargement des 114 sourates vérifiées…
            </p>
          </div>
        ) : loadError ? (
          <div className="flex h-full min-h-[200px] flex-col items-center justify-center gap-3 text-center">
            <p className="text-sm text-rose-200/90">{loadError}</p>
            <button
              type="button"
              onClick={onRetryLoad}
              className="rounded-full border border-amber-200/35 bg-amber-300/15 px-4 py-2 text-xs font-medium text-amber-100 hover:bg-amber-300/25"
            >
              Réessayer
            </button>
          </div>
        ) : (
          <>
            {/* TAB 1: 114 SURAHS GRID (3-Column Desktop, 2 Tablet, 1 Mobile) */}
            {activeTab === 'surahs' && (
              <>
                {filteredSurahs.length === 0 ? (
                  <div className="flex min-h-[180px] items-center justify-center rounded-2xl border border-white/[0.08] bg-white/[0.025] p-6 text-center text-sm text-white/60">
                    Aucune sourate ne correspond à « {trimmedSearch} ».
                  </div>
                ) : (
                  <div
                    data-testid="quran-surah-grid"
                    className="grid grid-cols-1 gap-2.5 md:grid-cols-2 lg:grid-cols-3"
                  >
                    {filteredSurahs.map((surah) => (
                      <button
                        key={surah.id}
                        type="button"
                        data-testid={`quran-surah-card-${surah.id}`}
                        onClick={() => onSelectSurah(surah.id, 1)}
                        className="group relative flex items-center justify-between gap-2.5 rounded-2xl border border-white/[0.11] bg-white/[0.03] px-3 py-2.5 text-left transition-all duration-150 hover:border-emerald-300/60 hover:bg-emerald-400/[0.08] hover:shadow-[0_0_24px_rgba(52,211,153,0.16)] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/60"
                      >
                        {/* Left: Octagonal 8-Pointed Gold-Emerald Medallion */}
                        <div className="relative flex h-10 w-10 shrink-0 items-center justify-center">
                          <span
                            aria-hidden="true"
                            className="absolute inset-1 rounded-[4px] border border-amber-300/70 bg-[#124538]/90 shadow-[inset_0_0_10px_rgba(251,191,36,0.18)] transition-colors group-hover:border-amber-200 group-hover:bg-[#175948]"
                          />
                          <span
                            aria-hidden="true"
                            className="absolute inset-1 rotate-45 rounded-[4px] border border-amber-300/70 bg-[#124538]/90 shadow-[0_0_12px_rgba(251,191,36,0.14)] transition-colors group-hover:border-amber-200 group-hover:bg-[#175948]"
                          />
                          <span className="relative z-10 text-[12px] font-semibold tracking-tight text-amber-100 tabular-nums">
                            {formatSurahNumber(surah.id)}
                          </span>
                        </div>

                        {/* Middle: Transliteration, French Title & Metadata */}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14px] font-semibold text-white group-hover:text-amber-50">
                            {surah.name_simple}
                          </p>
                          <p className="truncate text-[11.5px] text-white/74">
                            {surah.name_french}
                          </p>
                          <p className="mt-0.5 truncate text-[10.5px] text-white/52 tabular-nums">
                            {formatRevelationPlaceFr(surah.revelation_place)} •{' '}
                            {surah.verses_count} v. • p.{' '}
                            {surah.pages_range[0] === surah.pages_range[1]
                              ? surah.pages_range[0]
                              : `${surah.pages_range[0]}–${surah.pages_range[1]}`}
                          </p>
                        </div>

                        {/* Right: Crisp Ivory Arabic Calligraphy */}
                        <span
                          dir="rtl"
                          lang="ar"
                          className="font-arabic shrink-0 text-[20px] leading-none text-white/95 drop-shadow-[0_1px_8px_rgba(251,191,36,0.16)] group-hover:text-amber-100 sm:text-[22px]"
                        >
                          {surah.name_arabic}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {/* TAB 2: JUZ (1..30) GRID */}
            {activeTab === 'juz' && (
              <div
                data-testid="quran-juz-grid"
                className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5"
              >
                {JUZ_NUMBERS.map((juz) => (
                  <button
                    key={juz}
                    type="button"
                    data-testid={`quran-juz-card-${juz}`}
                    onClick={() => onSelectJuz(juz)}
                    className="group flex items-center justify-between gap-2.5 rounded-2xl border border-white/[0.11] bg-white/[0.03] px-3.5 py-3 text-left transition-all duration-150 hover:border-amber-300/55 hover:bg-amber-300/[0.07] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/60"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center">
                        <span
                          aria-hidden="true"
                          className="absolute inset-0.5 rounded-[3px] border border-amber-300/60 bg-[#124538]/85"
                        />
                        <span
                          aria-hidden="true"
                          className="absolute inset-0.5 rotate-45 rounded-[3px] border border-amber-300/60 bg-[#124538]/85"
                        />
                        <span className="relative z-10 text-[12px] font-semibold text-amber-100 tabular-nums">
                          {formatSurahNumber(juz)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[13.5px] font-medium text-white group-hover:text-amber-50 tabular-nums">
                          Juz {juz}
                        </p>
                        <p className="text-[11px] text-white/50">
                          Hizb {juz * 2 - 1}–{juz * 2}
                        </p>
                      </div>
                    </div>
                    <ChevronRight className="h-4 w-4 shrink-0 text-white/35 transition-transform group-hover:translate-x-0.5 group-hover:text-amber-200" />
                  </button>
                ))}
              </div>
            )}

            {/* TAB 3: PAGES (1..604) DIRECT JUMP + FEATURED MUSHAF PAGES */}
            {activeTab === 'pages' && (
              <div data-testid="quran-pages-panel" className="space-y-4">
                <form
                  onSubmit={handlePageJumpSubmit}
                  className="flex flex-col gap-2.5 rounded-2xl border border-white/[0.11] bg-white/[0.03] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="text-sm font-medium text-white">
                      Accès direct à une page du Mushaf de Médine
                    </p>
                    <p className="text-xs text-white/55">
                      Pagination authentique du Complexe Roi Fahd (pages 1 à 604)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <label htmlFor="quran-page-jump-input" className="sr-only">
                      Numéro de page (1 à 604)
                    </label>
                    <input
                      id="quran-page-jump-input"
                      data-testid="quran-page-jump-input"
                      type="number"
                      min={1}
                      max={604}
                      value={pageJumpInput}
                      onChange={(e) => setPageJumpInput(e.target.value)}
                      className="h-10 w-24 rounded-full border border-white/[0.16] bg-white/[0.06] px-3.5 text-center text-sm font-medium text-white tabular-nums focus:border-amber-200/55 focus:outline-none"
                    />
                    <button
                      type="submit"
                      data-testid="quran-page-jump-submit"
                      className="inline-flex h-10 items-center gap-1.5 rounded-full border border-amber-300/55 bg-amber-300/18 px-4 text-xs font-medium text-amber-50 transition-colors hover:bg-amber-300/28 whitespace-nowrap"
                    >
                      <BookOpen className="h-3.5 w-3.5" />
                      <span>Ouvrir la page</span>
                    </button>
                  </div>
                </form>

                {pageJumpError && (
                  <p className="text-xs text-rose-200">{pageJumpError}</p>
                )}

                <div>
                  <p className="mb-2 text-xs font-medium text-white/60">
                    Repères du Mushaf
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {FEATURED_MUSHAF_PAGES.map((item) => (
                      <button
                        key={item.page}
                        type="button"
                        data-testid={`quran-featured-page-${item.page}`}
                        onClick={() => onSelectPage(item.page)}
                        className="group flex items-center justify-between rounded-2xl border border-white/[0.1] bg-white/[0.03] px-3.5 py-2.5 text-left transition-all hover:border-emerald-300/55 hover:bg-emerald-400/[0.07]"
                      >
                        <div className="min-w-0">
                          <p className="text-[13.5px] font-medium text-amber-100 tabular-nums">
                            {item.label}
                          </p>
                          <p className="truncate text-[12px] text-white/65">
                            {item.sublabel}
                          </p>
                        </div>
                        <ChevronRight className="h-4 w-4 shrink-0 text-white/35 group-hover:text-emerald-200" />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {PAGE_RANGE_PRESETS.map((preset) => (
                    <button
                      key={preset.start}
                      type="button"
                      onClick={() => onSelectPage(preset.start)}
                      className="rounded-full border border-white/[0.11] bg-white/[0.035] px-3 py-1.5 text-xs text-white/75 tabular-nums transition-colors hover:border-amber-200/45 hover:text-amber-50"
                    >
                      Pages {preset.label}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* TAB 4: SAVED BOOKMARKS (localStorage) */}
            {activeTab === 'bookmarks' && (
              <div data-testid="quran-bookmarks-panel">
                {bookmarks.length === 0 ? (
                  <div className="flex min-h-[190px] flex-col items-center justify-center gap-2 rounded-2xl border border-white/[0.08] bg-white/[0.025] p-6 text-center">
                    <Bookmark className="h-5 w-5 text-amber-200/65" />
                    <p className="text-sm font-medium text-white/85">
                      Aucun favori enregistré
                    </p>
                    <p className="max-w-md text-xs text-white/55">
                      Ouvre n&apos;importe quelle sourate et clique sur l&apos;icône
                      favori pour sauvegarder un verset et reprendre ta lecture ici.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {bookmarks.map((bm) => (
                      <div
                        key={bm.verse_key}
                        className="flex items-center justify-between gap-2 rounded-2xl border border-white/[0.11] bg-white/[0.03] px-3.5 py-3 transition-colors hover:border-amber-300/45"
                      >
                        <button
                          type="button"
                          onClick={() =>
                            onSelectSurah(bm.surah_id, bm.ayah_number)
                          }
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <div className="relative flex h-9 w-9 shrink-0 items-center justify-center">
                            <span
                              aria-hidden="true"
                              className="absolute inset-0.5 rounded-[3px] border border-amber-300/60 bg-[#124538]/85"
                            />
                            <span
                              aria-hidden="true"
                              className="absolute inset-0.5 rotate-45 rounded-[3px] border border-amber-300/60 bg-[#124538]/85"
                            />
                            <span className="relative z-10 text-[11px] font-semibold text-amber-100 tabular-nums">
                              {formatSurahNumber(bm.surah_id)}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-[13.5px] font-medium text-white">
                              {bm.surah_name_simple} · Verset {bm.ayah_number}
                            </p>
                            <p className="truncate text-[11.5px] text-white/55 tabular-nums">
                              {bm.surah_name_french} • Page {bm.page_number}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveBookmark(bm)}
                          aria-label={`Retirer ${bm.verse_key} des favoris`}
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/45 transition-colors hover:bg-white/10 hover:text-rose-200"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
