'use client';

import { useEffect, useMemo, useState } from 'react';
import Image from 'next/image';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  BookOpen,
  ChevronRight,
  Flame,
  Search,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import {
  FEATURES_CATALOG,
  PILLARS,
  getFeaturesByPillar,
  getPillarById,
  type FeatureCatalogItem,
  type PillarId,
} from '@/src/data/featuresCatalog';
import { filterFeaturesCatalog } from '@/lib/noor-logic';
import type { ScholarlyResponse } from '@/lib/noor-data';

export type OverlayState =
  | { kind: 'pillar'; pillarId: PillarId }
  | { kind: 'explorer'; initialPillar?: PillarId | 'all' }
  | {
      kind: 'feature';
      feature: FeatureCatalogItem;
      returnTo?:
        | { kind: 'pillar'; pillarId: PillarId }
        | { kind: 'explorer'; initialPillar?: PillarId | 'all' }
        | null;
    }
  | { kind: 'profile' }
  | { kind: 'settings' };

interface CatalogAndWorkspaceOverlayProps {
  overlay: OverlayState;
  xp: number;
  streak: number;
  bookmarks: ScholarlyResponse[];
  onNavigateOverlay: (next: OverlayState | null) => void;
  onOpenBookmark: (item: ScholarlyResponse) => void;
  onOpenFloatingLibrary?: () => void;
}

export default function CatalogAndWorkspaceOverlay({
  overlay,
  xp,
  streak,
  bookmarks,
  onNavigateOverlay,
  onOpenBookmark,
  onOpenFloatingLibrary,
}: CatalogAndWorkspaceOverlayProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPillarFilter, setSelectedPillarFilter] = useState<
    PillarId | 'all'
  >(
    overlay.kind === 'explorer' && overlay.initialPillar
      ? overlay.initialPillar
      : 'all'
  );
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [dailyReminder, setDailyReminder] = useState(true);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onNavigateOverlay(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onNavigateOverlay]);

  const filteredExplorerFeatures = useMemo(
    () =>
      filterFeaturesCatalog(
        FEATURES_CATALOG,
        searchQuery,
        selectedPillarFilter
      ).filter((item) => item.pillarId !== 'coran'),
    [searchQuery, selectedPillarFilter]
  );

  // =========================================================================
  // STRICT EMPTY INTERIOR WORKSPACE FOR ANY OF THE 100 INDIVIDUAL FEATURES
  // =========================================================================
  if (overlay.kind === 'feature') {
    const { feature, returnTo } = overlay;
    if (feature.pillarId === 'coran') {
      return (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/62 p-4 backdrop-blur-md"
          onClick={() => onNavigateOverlay(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Coran & Récitation"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.94, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[720px] rounded-3xl p-[1px] shadow-[0_28px_80px_rgba(0,0,0,0.68)]"
            style={{
              background:
                'linear-gradient(135deg, rgba(254,243,199,0.45) 0%, rgba(255,255,255,0.14) 48%, rgba(45,212,191,0.4) 100%)',
            }}
          >
            <div className="noor-scrollbar max-h-[82dvh] overflow-y-auto rounded-[23px] bg-[rgba(11,22,26,0.88)] p-5 backdrop-blur-2xl sm:p-6">
              <div className="relative">
                <button
                  type="button"
                  onClick={() => onNavigateOverlay(null)}
                  aria-label="Fermer la section Coran"
                  className="absolute right-0 top-0 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white/75 transition-colors hover:bg-white/[0.14] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/60"
                >
                  <X className="h-4 w-4" />
                </button>
                <div
                  data-testid="empty-coran-interior"
                  className="h-[460px] w-full rounded-2xl border border-white/[0.06] bg-[#050A10]/55 shadow-[inset_0_2px_24px_rgba(0,0,0,0.45)] sm:h-[520px]"
                />
              </div>
            </div>
          </motion.div>
        </motion.div>
      );
    }
    const pillar = getPillarById(feature.pillarId);

    const handleBack = () => {
      if (returnTo) onNavigateOverlay(returnTo);
      else onNavigateOverlay(null);
    };

    return (
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        transition={{ duration: 0.22 }}
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-md"
        onClick={() => onNavigateOverlay(null)}
        role="dialog"
        aria-modal="true"
        aria-label={`${feature.badge} ${feature.title}`}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          onClick={(e) => e.stopPropagation()}
          className="w-full max-w-[760px] rounded-3xl p-[1px] shadow-[0_28px_84px_rgba(0,0,0,0.7)]"
          style={{
            background:
              'linear-gradient(135deg, rgba(254,243,199,0.46) 0%, rgba(255,255,255,0.14) 48%, rgba(45,212,191,0.42) 100%)',
          }}
        >
          <div className="flex flex-col rounded-[23px] bg-[rgba(10,20,24,0.88)] p-5 backdrop-blur-2xl sm:p-6">
            {/* Top Header ONLY: Feature Badge (#XX), Title, 1-line Description, Retour / Close */}
            <div className="flex items-start justify-between gap-4 border-b border-white/[0.09] pb-4">
              <div className="min-w-0">
                <div className="flex items-center gap-2 text-xs text-amber-200/85">
                  <span className="font-semibold tabular-nums">
                    {feature.badge}
                  </span>
                  <span aria-hidden="true" className="text-white/30">
                    ·
                  </span>
                  <span className="text-white/60">{pillar.title}</span>
                </div>
                <h2 className="mt-1 text-[20px] sm:text-[23px] font-medium tracking-[-0.01em] text-white">
                  {feature.title}
                </h2>
                <p className="mt-1 text-[13px] text-white/65 leading-relaxed">
                  {feature.description}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleBack}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-white/85 transition-colors hover:bg-white/[0.13] hover:text-white whitespace-nowrap"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Retour</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigateOverlay(null)}
                  aria-label="Fermer l'espace"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white/80 transition-colors hover:bg-white/[0.14] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* STRICTLY EMPTY RECESSED DARK FROSTED-GLASS WORKSPACE CANVAS */}
            <div
              data-testid="empty-feature-workspace"
              className="mt-5 h-[360px] w-full rounded-2xl border border-white/[0.07] bg-[#050A10]/55 shadow-[inset_0_2px_24px_rgba(0,0,0,0.45)] sm:h-[420px]"
            />
          </div>
        </motion.div>
      </motion.div>
    );
  }

  // =========================================================================
  // PILLAR 10-FEATURE LIST / 100-TOOLS EXPLORER / PROFILE / SETTINGS
  // =========================================================================
  const dialogLabel =
    overlay.kind === 'pillar'
      ? getPillarById(overlay.pillarId).title
      : overlay.kind === 'explorer'
      ? 'Explorer les 100 outils'
      : overlay.kind === 'profile'
      ? 'Mon Profil Spirituel'
      : 'Préférences Noor AI';

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.22 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/62 p-4 backdrop-blur-md"
      onClick={() => onNavigateOverlay(null)}
      role="dialog"
      aria-modal="true"
      aria-label={dialogLabel}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 12 }}
        transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[720px] rounded-3xl p-[1px] shadow-[0_28px_80px_rgba(0,0,0,0.68)]"
        style={{
          background:
            'linear-gradient(135deg, rgba(254,243,199,0.45) 0%, rgba(255,255,255,0.14) 48%, rgba(45,212,191,0.4) 100%)',
        }}
      >
        <div className="noor-scrollbar max-h-[82dvh] overflow-y-auto rounded-[23px] bg-[rgba(11,22,26,0.88)] p-5 backdrop-blur-2xl sm:p-6">
          {/* STRICTLY EMPTY INTERIOR FOR CORAN & RÉCITATION */}
          {overlay.kind === 'pillar' && overlay.pillarId === 'coran' && (
            <div className="relative">
              <button
                type="button"
                onClick={() => onNavigateOverlay(null)}
                aria-label="Fermer la section Coran"
                className="absolute right-0 top-0 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white/75 transition-colors hover:bg-white/[0.14] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/60"
              >
                <X className="h-4 w-4" />
              </button>
              <div
                data-testid="empty-coran-interior"
                className="h-[460px] w-full rounded-2xl border border-white/[0.06] bg-[#050A10]/55 shadow-[inset_0_2px_24px_rgba(0,0,0,0.45)] sm:h-[520px]"
              />
            </div>
          )}

          {/* STRICTLY EMPTY INTERIOR FOR BIBLIOTHÈQUE & HADITHS */}
          {overlay.kind === 'pillar' && overlay.pillarId === 'hadiths' && (
            <div className="relative">
              <button
                type="button"
                onClick={() => onNavigateOverlay(null)}
                aria-label="Fermer la bibliothèque"
                className="absolute right-0 top-0 z-10 flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white/75 transition-colors hover:bg-white/[0.14] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/60"
              >
                <X className="h-4 w-4" />
              </button>
              <div
                data-testid="empty-bibliotheque-interior"
                className="h-[460px] w-full rounded-2xl border border-white/[0.06] bg-[#050A10]/55 shadow-[inset_0_2px_24px_rgba(0,0,0,0.45)] sm:h-[520px]"
              />
            </div>
          )}

          {/* PILLAR 10-FEATURE LIST VIEW (Other 8 Pillars) */}
          {overlay.kind === 'pillar' &&
            overlay.pillarId !== 'hadiths' &&
            overlay.pillarId !== 'coran' &&
            (() => {
              const pillar = getPillarById(overlay.pillarId);
              const items = getFeaturesByPillar(overlay.pillarId);
              return (
                <div>
                  <div className="mb-4 flex items-center justify-between gap-3 border-b border-white/[0.09] pb-3.5">
                    <div className="flex items-center gap-3.5">
                      <div className="relative h-12 w-12 shrink-0">
                        <Image
                          src={pillar.image}
                          alt={pillar.imageAlt}
                          fill
                          sizes="48px"
                          referrerPolicy="no-referrer"
                          className="object-contain"
                        />
                      </div>
                      <div>
                        <p className="text-[11px] font-medium text-amber-200/80 tabular-nums">
                          Pilier {pillar.order} · {pillar.rangeLabel}
                        </p>
                        <h2 className="text-[20px] font-medium text-white">
                          {pillar.title}
                        </h2>
                        <p className="text-xs text-white/60">
                          {pillar.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          onNavigateOverlay({
                            kind: 'explorer',
                            initialPillar: 'all',
                          })
                        }
                        className="hidden items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.06] px-3 py-1.5 text-xs font-medium text-white/80 hover:bg-white/[0.12] hover:text-white sm:inline-flex whitespace-nowrap"
                      >
                        <Search className="h-3.5 w-3.5 text-emerald-300" />
                        <span>100 Outils</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onNavigateOverlay(null)}
                        aria-label="Fermer le pilier"
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white/80 transition-colors hover:bg-white/[0.14] hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {items.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`feature-row-${item.id}`}
                        onClick={() =>
                          onNavigateOverlay({
                            kind: 'feature',
                            feature: item,
                            returnTo: {
                              kind: 'pillar',
                              pillarId: pillar.id,
                            },
                          })
                        }
                        className="group flex items-start justify-between gap-2.5 rounded-2xl border border-white/[0.09] bg-white/[0.04] p-3.5 text-left transition-all duration-150 hover:border-amber-200/35 hover:bg-white/[0.09] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/60"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-semibold text-emerald-300 tabular-nums">
                              {item.badge}
                            </span>
                            <span className="truncate text-[13.5px] font-medium text-white group-hover:text-amber-50">
                              {item.title}
                            </span>
                          </div>
                          <p className="mt-1 text-[11.5px] leading-relaxed text-white/60 line-clamp-2">
                            {item.description}
                          </p>
                        </div>
                        <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-white/35 transition-transform group-hover:translate-x-0.5 group-hover:text-amber-200" />
                      </button>
                    ))}
                  </div>
                </div>
              );
            })()}

          {/* EXPLORER LES 100 OUTILS (SEARCHABLE + PILLAR FILTERABLE) */}
          {overlay.kind === 'explorer' && (
            <div>
              <div className="mb-4 flex items-center justify-between gap-3 border-b border-white/[0.09] pb-3.5">
                <div>
                  <h2 className="text-[20px] font-medium text-white">
                    Noor AI · 100 Fonctionnalités Pro
                  </h2>
                  <p className="text-xs text-white/60 tabular-nums">
                    {filteredExplorerFeatures.length} outil
                    {filteredExplorerFeatures.length > 1 ? 's' : ''} affiché
                    {filteredExplorerFeatures.length > 1 ? 's' : ''} sur 100
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigateOverlay(null)}
                  aria-label="Fermer le catalogue"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white/80 transition-colors hover:bg-white/[0.14] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Search Input */}
              <div className="relative mb-3.5">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-white/45" />
                <label htmlFor="noor-100-search" className="sr-only">
                  Rechercher parmi les 100 fonctionnalités
                </label>
                <input
                  id="noor-100-search"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Rechercher par nom, numéro (#04) ou mot-clé (Tajwid, Qibla, Sîra...)"
                  className="w-full rounded-2xl border border-white/12 bg-white/[0.05] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-white/45 focus:border-emerald-300/45 focus:outline-none"
                />
              </div>

              {/* 10 Pillar Filter Tabs */}
              <div className="noor-scrollbar mb-4 flex items-center gap-1.5 overflow-x-auto pb-1">
                <button
                  type="button"
                  onClick={() => setSelectedPillarFilter('all')}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selectedPillarFilter === 'all'
                      ? 'bg-emerald-400/22 text-emerald-100 border border-emerald-300/40'
                      : 'bg-white/[0.05] text-white/65 border border-white/10 hover:text-white'
                  }`}
                >
                  Tous (100)
                </button>
                {PILLARS.map((pillar) => (
                  <button
                    key={pillar.id}
                    type="button"
                    onClick={() => {
                      if (pillar.id === 'hadiths' && onOpenFloatingLibrary) {
                        onOpenFloatingLibrary();
                        return;
                      }
                      setSelectedPillarFilter(pillar.id);
                    }}
                    className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      selectedPillarFilter === pillar.id
                        ? 'bg-amber-300/22 text-amber-100 border border-amber-300/40'
                        : 'bg-white/[0.05] text-white/65 border border-white/10 hover:text-white'
                    }`}
                  >
                    {pillar.shortTitle}
                  </button>
                ))}
              </div>

              {/* Matching Features List (Coran & Bibliothèque tabs strictly empty) */}
              {selectedPillarFilter === 'coran' ? (
                <div
                  data-testid="empty-coran-explorer"
                  className="h-[260px] w-full rounded-2xl border border-white/[0.06] bg-[#050A10]/50 shadow-[inset_0_2px_24px_rgba(0,0,0,0.4)]"
                />
              ) : selectedPillarFilter === 'hadiths' ? (
                <div
                  data-testid="empty-bibliotheque-explorer"
                  className="h-[260px] w-full rounded-2xl border border-white/[0.06] bg-[#050A10]/50 shadow-[inset_0_2px_24px_rgba(0,0,0,0.4)]"
                />
              ) : filteredExplorerFeatures.length === 0 ? (
                <div className="rounded-2xl border border-white/10 bg-white/[0.03] py-10 text-center text-sm text-white/60">
                  Aucune fonctionnalité ne correspond à « {searchQuery} ».
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {filteredExplorerFeatures.map((item) => {
                    const pillar = getPillarById(item.pillarId);
                    return (
                      <button
                        key={item.id}
                        type="button"
                        data-testid={`explorer-feature-${item.id}`}
                        onClick={() =>
                          onNavigateOverlay({
                            kind: 'feature',
                            feature: item,
                            returnTo: {
                              kind: 'explorer',
                              initialPillar: selectedPillarFilter,
                            },
                          })
                        }
                        className="group flex items-start justify-between gap-2.5 rounded-2xl border border-white/[0.08] bg-white/[0.035] p-3 text-left transition-all duration-150 hover:border-amber-200/35 hover:bg-white/[0.08] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/60"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[11px] text-white/50">
                            <span className="font-semibold text-emerald-300 tabular-nums">
                              {item.badge}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="truncate">{pillar.title}</span>
                          </div>
                          <p className="mt-0.5 truncate text-[13.5px] font-medium text-white group-hover:text-amber-50">
                            {item.title}
                          </p>
                          <p className="mt-0.5 text-[11.5px] text-white/58 line-clamp-1">
                            {item.description}
                          </p>
                        </div>
                        <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-white/35 transition-transform group-hover:translate-x-0.5 group-hover:text-amber-200" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* PROFILE UTILITY PANEL */}
          {overlay.kind === 'profile' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/[0.09] pb-3.5">
                <h2 className="text-[19px] font-medium text-white">
                  Mon Profil Spirituel
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateOverlay(null)}
                  aria-label="Fermer le profil"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white/80 hover:bg-white/[0.14] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                  <div className="flex items-center gap-2 text-amber-300">
                    <Flame className="h-4 w-4" />
                    <span className="text-xs text-white/65">Série active</span>
                  </div>
                  <p className="mt-1 text-2xl font-semibold text-white tabular-nums">
                    {streak} jours
                  </p>
                </div>
                <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                  <div className="flex items-center gap-2 text-emerald-300">
                    <Sparkles className="h-4 w-4" />
                    <span className="text-xs text-white/65">Expérience</span>
                  </div>
                  <p className="mt-1 text-2xl font-semibold text-white tabular-nums">
                    {xp} XP
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <div className="mb-2.5 flex items-center gap-2 text-sm font-medium text-white">
                  <BookOpen className="h-4 w-4 text-amber-200" />
                  <span>Réponses enregistrées ({bookmarks.length})</span>
                </div>
                {bookmarks.length === 0 ? (
                  <p className="text-xs text-white/55">
                    Clique sur l&apos;icône favori d&apos;une réponse Noor AI pour
                    la retrouver ici.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {bookmarks.map((bm) => (
                      <button
                        key={bm.id}
                        type="button"
                        onClick={() => onOpenBookmark(bm)}
                        className="flex w-full items-center justify-between rounded-xl border border-white/8 bg-white/[0.04] px-3.5 py-2.5 text-left text-xs text-white/90 hover:bg-white/[0.09]"
                      >
                        <span className="truncate font-medium">{bm.title}</span>
                        <span className="ml-2 shrink-0 text-amber-200/80">
                          Ouvrir →
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* SETTINGS UTILITY PANEL */}
          {overlay.kind === 'settings' && (
            <div className="space-y-3">
              <div className="mb-4 flex items-center justify-between border-b border-white/[0.09] pb-3.5">
                <h2 className="text-[19px] font-medium text-white">
                  Préférences Noor AI
                </h2>
                <button
                  type="button"
                  onClick={() => onNavigateOverlay(null)}
                  aria-label="Fermer les paramètres"
                  className="flex h-9 w-9 items-center justify-center rounded-full border border-white/12 bg-white/[0.06] text-white/80 hover:bg-white/[0.14] hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => setSoundEnabled((v) => !v)}
                className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3.5 text-left"
              >
                <div className="flex items-center gap-3">
                  <Volume2 className="h-4 w-4 text-emerald-300" />
                  <div>
                    <p className="text-sm font-medium text-white">
                      Lecture vocale des réponses
                    </p>
                    <p className="text-xs text-white/55">
                      Synthèse audio française et récitation apaisante
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    soundEnabled
                      ? 'bg-emerald-400/20 text-emerald-200'
                      : 'bg-white/10 text-white/50'
                  }`}
                >
                  {soundEnabled ? 'Activée' : 'Désactivée'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDailyReminder((v) => !v)}
                className="flex w-full items-center justify-between rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3.5 text-left"
              >
                <div className="flex items-center gap-3">
                  <Sparkles className="h-4 w-4 text-amber-300" />
                  <div>
                    <p className="text-sm font-medium text-white">
                      Rappel des prières &amp; Maghrib
                    </p>
                    <p className="text-xs text-white/55">
                      Compte à rebours discret en haut de la scène
                    </p>
                  </div>
                </div>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-medium ${
                    dailyReminder
                      ? 'bg-amber-300/20 text-amber-100'
                      : 'bg-white/10 text-white/50'
                  }`}
                >
                  {dailyReminder ? 'Activé' : 'Désactivé'}
                </span>
              </button>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
