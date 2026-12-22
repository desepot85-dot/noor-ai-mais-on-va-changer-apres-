'use client';

import { useMemo, useState } from 'react';
import Image from 'next/image';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Copy,
  Pencil,
  Search,
  Share2,
  Star,
} from 'lucide-react';
import { motion } from 'motion/react';
import type { IslamicBookEntry } from '@/src/data/islamicBooksCatalog';
import {
  EMPTY_HADITH_TOC_TABS,
  cycleHadithFontStep,
  generateObsidianBackdropStars,
  resolveEmptyHadithHeaderMeta,
  type EmptyHadithTocTab,
  type EmptyHadithViewMode,
  type HadithFontStep,
} from '@/lib/hadith-empty-reader-logic';

interface HadithEmptyGlassReaderProps {
  book: IslamicBookEntry;
  onClose: () => void;
}

const PROGRESS_TICK_COUNT = 64;

export default function HadithEmptyGlassReader({
  book,
  onClose,
}: HadithEmptyGlassReaderProps) {
  const [viewMode, setViewMode] = useState<EmptyHadithViewMode>('reading');
  const [focusMode, setFocusMode] = useState<boolean>(false);
  const [fontStep, setFontStep] = useState<HadithFontStep>('md');
  const [activeTocTab, setActiveTocTab] = useState<EmptyHadithTocTab>('chapitres');
  const [tocQuery, setTocQuery] = useState<string>('');
  const [isFavorited, setIsFavorited] = useState<boolean>(false);

  const headerMeta = useMemo(() => resolveEmptyHadithHeaderMeta(book), [book]);
  const backdropStars = useMemo(() => generateObsidianBackdropStars(54), []);
  const progressTicks = useMemo(
    () => Array.from({ length: PROGRESS_TICK_COUNT }, (_, idx) => idx),
    []
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={
        viewMode === 'reading'
          ? `${headerMeta.title} — Lecture`
          : headerMeta.tocTitle
      }
      data-testid="book-reader-glass-modal"
      data-hadith-empty-reader="true"
      data-view-mode={viewMode}
      data-focus-mode={focusMode ? 'on' : 'off'}
      data-font-step={fontStep}
      data-book-id={book.id}
      data-is-quran="false"
      className="fixed inset-0 z-50 flex h-[100dvh] w-screen flex-col items-center justify-center overflow-hidden bg-[#070B14] px-3 py-4 text-white select-none sm:px-6 sm:py-6"
      style={{
        background:
          'radial-gradient(ellipse 84% 78% at 50% 48%, #0E1628 0%, #070B14 58%, #04070D 100%)',
      }}
    >
      {/* Starry Bleu Nuit Obsidienne & Anthracite Ambient Backdrop */}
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

      {/* Warm Golden-Amber Backlit Sunburst Rays Glowing Behind the Frosted Glass Panel */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 top-[51%] h-[520px] w-[620px] -translate-x-1/2 -translate-y-1/2 rounded-full transition-opacity duration-500 ${
          focusMode ? 'opacity-55' : 'opacity-90'
        }`}
        style={{
          background:
            'radial-gradient(circle, rgba(226,184,96,0.22) 0%, rgba(196,148,62,0.12) 34%, rgba(56,48,28,0.04) 60%, rgba(7,11,20,0) 78%)',
        }}
      />
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute left-1/2 top-[51%] h-[420px] w-[420px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl transition-opacity duration-500 ${
          focusMode ? 'opacity-25' : 'opacity-55'
        }`}
        style={{
          background:
            'conic-gradient(from 14deg, transparent 0deg, rgba(235,194,106,0.16) 24deg, transparent 52deg, rgba(235,194,106,0.12) 86deg, transparent 118deg, rgba(235,194,106,0.15) 152deg, transparent 188deg, rgba(235,194,106,0.13) 224deg, transparent 260deg, rgba(235,194,106,0.15) 298deg, transparent 334deg, rgba(235,194,106,0.12) 360deg)',
        }}
      />

      {/* Outer Top-Left "< Retour" Pill Button */}
      <button
        type="button"
        data-testid="hadith-outer-back-btn"
        onClick={onClose}
        aria-label="Retour à la bibliothèque"
        className={`fixed left-3.5 top-3.5 z-40 inline-flex h-10 items-center gap-1.5 rounded-full border border-white/[0.14] bg-[rgba(7,11,20,0.52)] px-4 text-xs font-medium text-slate-100/90 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.06),0_10px_28px_rgba(0,0,0,0.48)] backdrop-blur-[16px] transition-all hover:border-amber-300/45 hover:text-amber-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:left-7 sm:top-6 sm:h-[42px] sm:px-4.5 sm:text-[13px] ${
          focusMode ? 'opacity-65 hover:opacity-100' : 'opacity-100'
        }`}
      >
        <ChevronLeft className="h-3.5 w-3.5 text-slate-200/85" />
        <span>Retour</span>
      </button>

      {/* External Top-Center Glowing 3D Noor Spark Mascot Hovering Above the Main Panel */}
      <div
        aria-hidden="true"
        data-testid="hadith-reader-mascot"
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
          {/* Back Orbital Rings */}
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
          {/* Front Luminous Orbital Arcs */}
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

      {/* Main Centered Transparent Obsidian Glass Panel with Razor-Thin Golden-to-Emerald Border Glow */}
      <motion.div
        initial={{ opacity: 0, scale: 0.985, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        className="relative z-20 mt-14 flex h-[min(78dvh,690px)] w-full max-w-[1000px] flex-col rounded-[24px] shadow-[0_28px_90px_rgba(0,0,0,0.72),0_0_46px_rgba(215,175,55,0.12)] sm:mt-16"
      >
        {/* Border-Only Golden-to-Emerald Gradient Rim (Never Bleeds Into Glass Interior) */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 rounded-[24px] p-[1.25px]"
          style={{
            background:
              'linear-gradient(142deg, rgba(236,204,132,0.76) 0%, rgba(215,175,55,0.44) 38%, rgba(52,211,153,0.34) 72%, rgba(236,204,132,0.62) 100%)',
            WebkitMask:
              'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
            WebkitMaskComposite: 'xor',
            maskComposite: 'exclude',
          }}
        />

        {/* Inner Translucent Obsidian Glass Surface */}
        <div
          className="relative flex h-full w-full flex-col overflow-hidden rounded-[24px] backdrop-blur-[16px]"
          style={{
            background: 'rgba(7, 11, 20, 0.4)',
            boxShadow: 'inset 0 0 0 1px rgba(215, 175, 55, 0.15)',
          }}
        >
          {/* Subtle Top & Bottom Golden Specular Glass Glints */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-0 h-[1.5px] w-64 -translate-x-1/2 bg-gradient-to-r from-transparent via-amber-100/80 to-transparent"
          />
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-1/2 h-[1.5px] w-72 -translate-x-1/2 bg-gradient-to-r from-transparent via-amber-200/75 to-transparent"
          />

          {viewMode === 'reading' ? (
            /* ===================================================================
               VIEW A — FULLY EMPTY READING INTERFACE (EXACT MATCH TO REFERENCE)
               ZERO TEXT CONTENT, ZERO PLACEHOLDERS, ZERO HADITH COUNTERS
            =================================================================== */
            <>
              {/* Inner Reading Header */}
              <header className="relative z-10 grid shrink-0 grid-cols-[1fr_auto_1fr] items-start gap-2 px-5 pb-3 pt-5 sm:px-7 sm:pt-6">
                {/* Inner-Left: "< Retour" Link (Opens Empty Table des Matières) */}
                <div className="flex items-center justify-start pt-1">
                  <button
                    type="button"
                    data-testid="hadith-inner-back-btn"
                    onClick={() => setViewMode('toc')}
                    aria-label="Ouvrir la table des matières"
                    className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-normal text-slate-200/85 transition-colors hover:text-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:text-[13.5px]"
                  >
                    <ChevronLeft className="h-3.5 w-3.5 text-slate-300/80" />
                    <span>Retour</span>
                  </button>
                </div>

                {/* Center: Title ("Sahih Muslim") + Chapter Metadata ("Chapitre : Le Livre de la Foi") */}
                <div className="flex flex-col items-center text-center">
                  <h1
                    data-testid="hadith-reader-title"
                    className="font-serif text-[21px] font-normal tracking-[0.015em] text-[#FBF7EC] sm:text-[27px] sm:leading-tight"
                  >
                    {headerMeta.title}
                  </h1>
                  {headerMeta.chapterLine ? (
                    <p
                      data-testid="hadith-reader-chapter"
                      className="mt-1 text-xs font-normal tracking-[0.01em] text-[#DFBE74] sm:text-[15px]"
                    >
                      {headerMeta.chapterLine}
                    </p>
                  ) : null}
                </div>

                {/* Far Right: Small Font Size 'A-/A+' + 'Focus Mode' Toggle Switch */}
                <div className="flex items-center justify-end gap-2 pt-1 sm:gap-3">
                  <button
                    type="button"
                    data-testid="hadith-font-size-btn"
                    onClick={() => setFontStep((prev) => cycleHadithFontStep(prev))}
                    aria-label="Ajuster la taille de police"
                    className="rounded-md px-1.5 py-0.5 text-xs font-normal tracking-[0.02em] text-slate-200/85 transition-colors hover:bg-white/[0.06] hover:text-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:text-[13px]"
                  >
                    A-/A+
                  </button>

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
                          : 'border-white/[0.2] bg-[rgba(15,24,42,0.72)]'
                      }`}
                    >
                      <span
                        className={`inline-block h-[14px] w-[14px] rounded-full transition-transform duration-300 ${
                          focusMode
                            ? 'translate-x-[18px] bg-amber-100 shadow-[0_0_8px_rgba(251,191,36,0.6)]'
                            : 'translate-x-[2px] bg-[#6BC5A8]'
                        }`}
                      />
                    </span>
                    <span className="hidden whitespace-nowrap sm:inline">
                      Focus Mode
                    </span>
                  </button>
                </div>
              </header>

              {/* MAIN CONTENT AREA — THE VOID CONTENT (100% EMPTY, NO TEXT, NO PLACEHOLDERS) */}
              <main
                data-testid="hadith-void-content"
                aria-label="Zone de lecture vide"
                className="relative flex-1 overflow-hidden"
              />

              {/* Footer & Bottom Controls */}
              <footer className="relative z-10 shrink-0 px-4 pb-3.5 pt-1 sm:px-6 sm:pb-4">
                {/* Razor-Thin Golden Glass Divider Above Bottom Navigation */}
                <div
                  aria-hidden="true"
                  className="mb-3 h-[1px] w-full bg-gradient-to-r from-transparent via-amber-200/35 to-transparent"
                />

                {/* Bottom Bar: Faded "< Hadith précédent" | Linear Pattern Track (NO COUNTERS) | Faded "Hadith suivant >" */}
                <div className="flex items-center justify-between gap-3 sm:gap-5">
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    data-testid="hadith-prev-btn"
                    className="inline-flex h-10 shrink-0 cursor-default items-center gap-2 rounded-full border border-white/[0.12] bg-[rgba(16,24,40,0.42)] px-3.5 text-xs font-normal text-slate-300/45 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.04)] sm:h-[42px] sm:px-5 sm:text-[13.5px]"
                  >
                    <ArrowLeft className="h-3.5 w-3.5 opacity-70" />
                    <span className="whitespace-nowrap">{headerMeta.prevLabel}</span>
                  </button>

                  {/* Continuous Subtle Linear Tick Pattern Track — ZERO Counters or Text */}
                  <div
                    aria-hidden="true"
                    data-testid="hadith-progress-track"
                    className="hidden flex-1 items-center justify-between gap-[3px] overflow-hidden px-2 sm:flex"
                  >
                    {progressTicks.map((tick) => (
                      <span
                        key={tick}
                        className="h-[8px] w-[1.5px] shrink-0 rounded-full bg-slate-200/24"
                      />
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    data-testid="hadith-next-btn"
                    className="inline-flex h-10 shrink-0 cursor-default items-center gap-2 rounded-full border border-white/[0.12] bg-[rgba(16,24,40,0.42)] px-3.5 text-xs font-normal text-slate-300/45 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.04)] sm:h-[42px] sm:px-5 sm:text-[13.5px]"
                  >
                    <span className="whitespace-nowrap">{headerMeta.nextLabel}</span>
                    <ArrowRight className="h-3.5 w-3.5 opacity-70" />
                  </button>
                </div>

                {/* Subtle Divider Above Minimal 4-Icon Action Row */}
                <div
                  aria-hidden="true"
                  className="my-3 h-[1px] w-full bg-gradient-to-r from-transparent via-white/[0.1] to-transparent"
                />

                {/* Minimal Action Icon Row: Favoris, Copier, Note, Partager */}
                <div
                  data-testid="hadith-action-row"
                  className="flex items-center justify-center gap-7 sm:gap-11"
                >
                  <button
                    type="button"
                    data-testid="hadith-action-favoris"
                    aria-pressed={isFavorited}
                    onClick={() => setIsFavorited((v) => !v)}
                    className={`group flex flex-col items-center gap-1 text-[11px] font-normal transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:text-xs ${
                      isFavorited
                        ? 'text-amber-200'
                        : 'text-slate-300/75 hover:text-amber-100'
                    }`}
                  >
                    <Star
                      className={`h-[17px] w-[17px] stroke-[1.5] transition-transform group-hover:scale-105 ${
                        isFavorited ? 'fill-amber-300/80 text-amber-200' : ''
                      }`}
                    />
                    <span>Favoris</span>
                  </button>

                  <button
                    type="button"
                    data-testid="hadith-action-copier"
                    className="group flex flex-col items-center gap-1 text-[11px] font-normal text-slate-300/75 transition-colors hover:text-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:text-xs"
                  >
                    <Copy className="h-[17px] w-[17px] stroke-[1.5] transition-transform group-hover:scale-105" />
                    <span>Copier</span>
                  </button>

                  <button
                    type="button"
                    data-testid="hadith-action-note"
                    className="group flex flex-col items-center gap-1 text-[11px] font-normal text-slate-300/75 transition-colors hover:text-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:text-xs"
                  >
                    <Pencil className="h-[17px] w-[17px] stroke-[1.5] transition-transform group-hover:scale-105" />
                    <span>Note</span>
                  </button>

                  <button
                    type="button"
                    data-testid="hadith-action-partager"
                    className="group flex flex-col items-center gap-1 text-[11px] font-normal text-slate-300/75 transition-colors hover:text-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:text-xs"
                  >
                    <Share2 className="h-[17px] w-[17px] stroke-[1.5] transition-transform group-hover:scale-105" />
                    <span>Partager</span>
                  </button>
                </div>
              </footer>
            </>
          ) : (
            /* ===================================================================
               VIEW B — EMPTY TABLE DES MATIÈRES SHELL (MATCHES SECOND REFERENCE)
            =================================================================== */
            <>
              <header className="relative z-10 flex shrink-0 flex-col px-5 pt-5 sm:px-7 sm:pt-6">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <div className="flex items-center justify-start">
                    <button
                      type="button"
                      data-testid="hadith-toc-library-btn"
                      onClick={onClose}
                      className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-normal text-slate-200/85 transition-colors hover:text-amber-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300/70 sm:text-[13.5px]"
                    >
                      <ChevronLeft className="h-3.5 w-3.5 text-slate-300/80" />
                      <span>Bibliothèque</span>
                    </button>
                  </div>

                  <h1
                    data-testid="hadith-toc-title"
                    className="text-center font-serif text-lg font-normal tracking-[0.01em] text-[#FBF7EC] sm:text-[23px]"
                  >
                    {headerMeta.tocTitle}
                  </h1>

                  <div className="flex items-center justify-end" />
                </div>

                {/* Translucent Search Input */}
                <div className="mt-3.5">
                  <label htmlFor="hadith-toc-search" className="sr-only">
                    {headerMeta.searchPlaceholder}
                  </label>
                  <div className="flex h-10 items-center gap-2 rounded-full border border-white/[0.14] bg-[rgba(15,22,38,0.52)] px-4 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.04)]">
                    <input
                      id="hadith-toc-search"
                      type="text"
                      value={tocQuery}
                      onChange={(e) => setTocQuery(e.target.value)}
                      placeholder={headerMeta.searchPlaceholder}
                      className="w-full min-w-0 bg-transparent text-xs text-slate-100 placeholder:text-slate-400/80 focus:outline-none sm:text-[13.5px]"
                    />
                    <Search
                      className="h-4 w-4 shrink-0 text-slate-300/75"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                {/* 4 Glass Pill Tabs: Livres, Chapitres, Favoris, Récents */}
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

              {/* Empty TOC Void with Subtle Right Scroll Indicator Rail */}
              <main
                data-testid="hadith-toc-void"
                aria-label="Table des matières vide"
                className="relative flex-1 overflow-hidden"
              >
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute bottom-4 right-3 top-3 w-[4px] rounded-full bg-gradient-to-b from-slate-200/55 via-slate-300/35 to-slate-200/20 sm:right-4"
                />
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
