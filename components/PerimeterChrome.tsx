'use client';

import Image from 'next/image';
import {
  BookOpen,
  Clapperboard,
  Compass,
  Flame,
  Home,
  Landmark,
  Languages,
  Library,
  MessageSquare,
  MoonStar,
  Orbit,
  Scale,
  Settings,
  Sparkles,
  Trophy,
  User,
} from 'lucide-react';
import type { PillarId } from '@/src/data/featuresCatalog';

export type StagePhase = 'home' | 'response' | 'showcase' | 'constellation' | 'quran';

interface PerimeterChromeProps {
  phase: StagePhase;
  activePillarId: PillarId;
  prayerCountdown: string;
  streak: number;
  xp: number;
  onGoHome: () => void;
  onSelectPillar: (id: PillarId) => void;
  onOpenConstellation: () => void;
  onTriggerDemo: () => void;
  onQuickChat: () => void;
  onOpenUtility: (panel: 'profile' | 'settings') => void;
}

const RAIL_PILLARS: Array<{
  id: PillarId;
  label: string;
  Icon: typeof BookOpen;
}> = [
  { id: 'coran', label: 'Coran & Récitation', Icon: BookOpen },
  { id: 'hadiths', label: 'Bibliothèque & Hadiths', Icon: Library },
  { id: 'arabe', label: "Apprendre l'Arabe", Icon: Languages },
  { id: 'quiz', label: 'Quiz Noor Quest', Icon: Trophy },
  { id: 'douas', label: "Dou'as & Adhkar", Icon: Sparkles },
  { id: 'priere', label: 'Prière & Qibla', Icon: Compass },
  { id: 'ramadan', label: 'Ramadan & Hajj', Icon: MoonStar },
  { id: 'sira', label: 'Histoire & Sîra', Icon: Landmark },
  { id: 'zakat', label: 'Zakat & Famille', Icon: Scale },
  { id: 'studio', label: 'Studio Créateur', Icon: Orbit },
];

export default function PerimeterChrome({
  phase,
  activePillarId,
  prayerCountdown,
  streak,
  xp,
  onGoHome,
  onSelectPillar,
  onOpenConstellation,
  onTriggerDemo,
  onQuickChat,
  onOpenUtility,
}: PerimeterChromeProps) {
  return (
    <>
      {/* TOP BAR: Brand Top-Left + Démo & Telemetry Pills Top-Right */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-center justify-between gap-2 px-3 py-3 sm:px-5 sm:py-3.5">
        {/* Top-Left Logo Lockup */}
        <button
          type="button"
          onClick={onGoHome}
          aria-label="Noor AI — Accueil"
          className="pointer-events-auto group flex items-center gap-2 rounded-full pr-1.5 py-0.5 transition-opacity hover:opacity-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/60 sm:gap-2.5"
        >
          <span className="relative flex h-8 w-8 items-center justify-center sm:h-9 sm:w-9">
            <span
              aria-hidden="true"
              className="absolute inset-0 rounded-full bg-amber-300/20 blur-md transition-transform group-hover:scale-110"
            />
            <Image
              src="/images/noor-mascot.png"
              alt="Logo Noor AI"
              width={32}
              height={32}
              referrerPolicy="no-referrer"
              className="relative h-7 w-7 object-contain sm:h-8 sm:w-8"
            />
          </span>
          <span className="font-serif text-[17px] sm:text-[20px] font-medium tracking-[0.015em] text-white/95 whitespace-nowrap shrink-0">
            Noor AI
          </span>
        </button>

        {/* Top-Right Telemetry Pills + Sleek Démo Button (Exact Video Match) */}
        <div
          className="pointer-events-auto flex items-center gap-1 sm:gap-2"
          aria-label="Statut spirituel et démonstration"
        >
          <button
            type="button"
            onClick={onOpenConstellation}
            aria-label="Ouvrir la constellation des 100 Outils IA"
            data-testid="constellation-trigger-btn"
            className={`hidden items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium backdrop-blur-md transition-all sm:flex whitespace-nowrap shrink-0 ${
              phase === 'constellation'
                ? 'border-emerald-300/55 bg-emerald-400/20 text-emerald-100 shadow-[0_0_18px_rgba(45,212,191,0.28)]'
                : 'border-white/[0.14] bg-[#0B1218]/70 text-white/90 hover:border-emerald-300/40 hover:text-white'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5 text-emerald-300" />
            <span>100 Outils</span>
          </button>

          <button
            type="button"
            onClick={onTriggerDemo}
            aria-label="Rejouer l'animation automatique Noor AI"
            data-testid="demo-trigger-btn"
            className="flex items-center gap-1.5 rounded-full border border-white/[0.14] bg-[#0B1218]/70 px-2.5 py-1 text-[10.5px] font-medium text-white/90 backdrop-blur-md transition-all hover:border-amber-200/40 hover:text-white sm:px-3.5 sm:py-1.5 sm:text-xs whitespace-nowrap shrink-0"
          >
            <Clapperboard className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-amber-300" />
            <span>Démo</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectPillar('priere')}
            className="hidden items-center gap-1.5 rounded-full border border-white/[0.11] bg-[#0B1218]/65 px-3.5 py-1.5 text-xs font-medium text-white/85 backdrop-blur-md transition-colors hover:border-amber-200/30 hover:text-white md:flex whitespace-nowrap shrink-0 tabular-nums"
          >
            <span className="text-white/90">Maghrib</span>
            <span aria-hidden="true" className="text-white/35">
              •
            </span>
            <span className="text-amber-100/90">{prayerCountdown}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenUtility('profile')}
            aria-label={`Série actuelle : ${streak} jours`}
            className="flex items-center gap-1 rounded-full border border-white/[0.11] bg-[#0B1218]/65 px-2 py-1 text-[10.5px] sm:px-3 sm:py-1.5 sm:text-xs font-medium text-white/90 backdrop-blur-md transition-colors hover:border-amber-300/35 whitespace-nowrap shrink-0 tabular-nums"
          >
            <Flame className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-amber-400 fill-amber-400/80" />
            <span>{streak}</span>
          </button>

          <button
            type="button"
            onClick={() => onSelectPillar('quiz')}
            aria-label={`Points d'expérience : ${xp} XP`}
            data-testid="xp-pill"
            className="flex items-center rounded-full border border-white/[0.11] bg-[#0B1218]/65 px-2 py-1 text-[10.5px] sm:px-3.5 sm:py-1.5 sm:text-xs font-medium text-white/90 backdrop-blur-md transition-colors hover:border-emerald-300/35 whitespace-nowrap shrink-0 tabular-nums"
          >
            {xp} XP
          </button>
        </div>
      </header>

      {/* FAR-LEFT VERTICAL ICON RAIL (Desktop & Tablet — 10 Pillars + Home + Utilities) */}
      <aside
        aria-label="Navigation des 10 piliers"
        className="fixed bottom-0 left-0 top-0 z-30 hidden w-[52px] flex-col items-center justify-between border-r border-white/[0.06] bg-[#060C12]/55 pb-3 pt-16 backdrop-blur-md sm:flex"
      >
        <nav className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={onGoHome}
            aria-label="Accueil"
            title="Accueil"
            className={`flex h-9 w-9 items-center justify-center rounded-xl transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300/60 ${
              phase === 'home' || phase === 'response'
                ? 'bg-white/[0.09] text-white shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)]'
                : 'text-white/50 hover:bg-white/[0.05] hover:text-white/90'
            }`}
          >
            <Home className="h-[17px] w-[17px]" strokeWidth={1.6} />
          </button>

          <div className="my-0.5 h-px w-5 bg-white/[0.08]" aria-hidden="true" />

          {RAIL_PILLARS.map(({ id, label, Icon }) => {
            const isActive =
              (phase === 'showcase' && activePillarId === id) ||
              (phase === 'quran' && id === 'coran');
            return (
              <button
                key={id}
                type="button"
                onClick={() => onSelectPillar(id)}
                aria-label={label}
                title={label}
                className={`flex h-8 w-9 items-center justify-center rounded-xl transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300/60 ${
                  isActive
                    ? 'bg-emerald-400/15 text-emerald-200 shadow-[inset_0_0_0_1px_rgba(45,212,191,0.34)]'
                    : 'text-white/48 hover:bg-white/[0.05] hover:text-white/90'
                }`}
              >
                <Icon className="h-[16px] w-[16px]" strokeWidth={1.6} />
              </button>
            );
          })}
        </nav>

        <div className="flex flex-col items-center gap-1">
          <button
            type="button"
            onClick={() => onOpenUtility('profile')}
            aria-label="Profil et favoris"
            title="Profil et favoris"
            className="flex h-8 w-9 items-center justify-center rounded-xl text-white/48 transition-colors hover:bg-white/[0.05] hover:text-white/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/60"
          >
            <User className="h-[16px] w-[16px]" strokeWidth={1.6} />
          </button>
          <button
            type="button"
            onClick={() => onOpenUtility('settings')}
            aria-label="Paramètres"
            title="Paramètres"
            className="flex h-8 w-9 items-center justify-center rounded-xl text-white/48 transition-colors hover:bg-white/[0.05] hover:text-white/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/60"
          >
            <Settings className="h-[16px] w-[16px]" strokeWidth={1.6} />
          </button>
        </div>
      </aside>

      {/* COMPACT MOBILE RAIL (Centered translucent dock) */}
      <nav
        aria-label="Navigation rapide mobile"
        className="fixed bottom-3.5 left-1/2 z-40 flex -translate-x-1/2 items-center gap-0.5 rounded-full border border-white/[0.11] bg-[#081017]/80 p-1 backdrop-blur-xl sm:hidden"
      >
        <button
          type="button"
          onClick={onGoHome}
          aria-label="Accueil"
          className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
            phase === 'home' || phase === 'response'
              ? 'bg-white/12 text-white'
              : 'text-white/55 hover:text-white'
          }`}
        >
          <Home className="h-4 w-4" strokeWidth={1.7} />
        </button>
        {RAIL_PILLARS.slice(0, 3).map(({ id, label, Icon }) => {
          const isActive =
            (phase === 'showcase' && activePillarId === id) ||
            (phase === 'quran' && id === 'coran');
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectPillar(id)}
              aria-label={label}
              className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
                isActive
                  ? 'bg-emerald-400/20 text-emerald-200'
                  : 'text-white/55 hover:text-white'
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={1.7} />
            </button>
          );
        })}
        <button
          type="button"
          onClick={onOpenConstellation}
          aria-label="100 Outils IA"
          className={`flex h-9 w-9 items-center justify-center rounded-full transition-colors ${
            phase === 'constellation'
              ? 'bg-amber-400/22 text-amber-200'
              : 'text-white/55 hover:text-white'
          }`}
        >
          <Sparkles className="h-4 w-4" strokeWidth={1.7} />
        </button>
      </nav>

      {/* BOTTOM-RIGHT EMERALD CIRCULAR CHAT BUTTON WITH TINY NOTIFICATION DOT */}
      <button
        type="button"
        onClick={onQuickChat}
        aria-label="Poser une question à Noor AI"
        className="fixed bottom-4 right-4 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-br from-[#34D399] via-[#10B981] to-[#0D9488] text-white shadow-[0_0_26px_rgba(16,185,129,0.48),inset_0_1px_1px_rgba(255,255,255,0.45)] transition-transform duration-200 hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 sm:bottom-5 sm:right-5"
      >
        <MessageSquare className="h-5 w-5 fill-white/15" strokeWidth={1.9} />
        <span
          aria-hidden="true"
          className="absolute right-0.5 top-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#050A10] bg-rose-500"
        />
      </button>
    </>
  );
}
