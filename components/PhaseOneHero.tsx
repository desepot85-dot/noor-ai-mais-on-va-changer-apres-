'use client';

import { useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  Compass,
  Mic,
  MicOff,
  Moon,
  Paperclip,
  Plus,
  Sparkles,
} from 'lucide-react';
import {
  HERO_SUGGESTIONS,
  type SearchCategory,
  type SuggestionItem,
} from '@/lib/noor-data';
import type { PillarId } from '@/src/data/featuresCatalog';
import FloatingPillarRibbon from '@/components/FloatingPillarRibbon';

interface PhaseOneHeroProps {
  query: string;
  category: SearchCategory;
  instant: boolean;
  inputRef: React.RefObject<HTMLInputElement | null>;
  onQueryChange: (val: string) => void;
  onCycleCategory: () => void;
  onSubmitQuery: (text: string, overrideCategory?: SearchCategory) => void;
  onSelectPillar: (pillarId: PillarId) => void;
}

const CATEGORIES: SearchCategory[] = ['Coran', 'Hadiths', 'Sîra'];

export default function PhaseOneHero({
  query,
  category,
  instant,
  inputRef,
  onQueryChange,
  onCycleCategory,
  onSubmitQuery,
  onSelectPillar,
}: PhaseOneHeroProps) {
  const [isListening, setIsListening] = useState(false);
  const [validationHint, setValidationHint] = useState<string | null>(null);
  const voiceTimerRef = useRef<number | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = query.trim();
    if (!cleaned) {
      setValidationHint('Écris une question ou choisis une piste ci-dessous.');
      inputRef.current?.focus();
      return;
    }
    setValidationHint(null);
    onSubmitQuery(cleaned, category);
  };

  const handleVoiceToggle = () => {
    if (isListening) {
      setIsListening(false);
      if (voiceTimerRef.current) window.clearTimeout(voiceTimerRef.current);
      return;
    }

    const speechWindow = window as unknown as {
      SpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
      webkitSpeechRecognition?: new () => {
        lang: string;
        interimResults: boolean;
        onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
        onerror: (() => void) | null;
        onend: (() => void) | null;
        start: () => void;
      };
    };

    const SpeechCtor =
      speechWindow.SpeechRecognition || speechWindow.webkitSpeechRecognition;

    if (SpeechCtor) {
      try {
        const rec = new SpeechCtor();
        rec.lang = 'fr-FR';
        rec.interimResults = false;
        setIsListening(true);
        rec.onresult = (event) => {
          const transcript = event.results?.[0]?.[0]?.transcript;
          if (transcript) {
            onQueryChange(transcript);
            setValidationHint(null);
          }
          setIsListening(false);
        };
        rec.onerror = () => setIsListening(false);
        rec.onend = () => setIsListening(false);
        rec.start();
        return;
      } catch {
        setIsListening(false);
      }
    }

    // Graceful browser fallback when Web Speech is unavailable
    setIsListening(true);
    voiceTimerRef.current = window.setTimeout(() => {
      setIsListening(false);
      onQueryChange('Explique le verset de la Lumière');
      inputRef.current?.focus();
    }, 900);
  };

  const handleAttachContext = () => {
    const contextPrompts: Record<SearchCategory, string> = {
      Coran: 'Explique le verset de la Lumière (Sourate An-Nur, 35)',
      Hadiths: 'Hadith authentique sur la patience',
      Sîra: "Résumé captivant de l'Hégire",
    };
    onQueryChange(contextPrompts[category]);
    setValidationHint(null);
    inputRef.current?.focus();
  };

  const renderSuggestionIcon = (icon: SuggestionItem['icon']) => {
    switch (icon) {
      case 'sparkle':
        return <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0" />;
      case 'book':
        return <BookOpen className="h-3.5 w-3.5 text-emerald-300 shrink-0" />;
      case 'mosque':
        return <Compass className="h-3.5 w-3.5 text-amber-200/90 shrink-0" />;
      case 'moon':
        return <Moon className="h-3.5 w-3.5 text-amber-300/90 shrink-0" />;
    }
  };

  return (
    <motion.section
      key="phase-1-home"
      initial={instant ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 14, filter: 'blur(6px)' }}
      transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
      className="flex w-full flex-col items-center px-3 text-center"
    >
      {/* Greeting Headline & Subtitle */}
      <motion.div
        initial={instant ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{
          delay: instant ? 0 : 0.06,
          duration: instant ? 0 : 0.42,
          ease: [0.16, 1, 0.3, 1],
        }}
        className="mb-3.5 sm:mb-4"
      >
        <h1 className="text-[28px] sm:text-[38px] font-medium tracking-[-0.015em] text-white leading-[1.12] [text-wrap:balance] drop-shadow-[0_2px_20px_rgba(0,0,0,0.55)]">
          Assalamu Alaykum
        </h1>
        <p className="mt-1 text-[13.5px] sm:text-[15.5px] font-normal text-white/75 tracking-[0.01em]">
          Par où commençons-nous aujourd&apos;hui ?
        </p>
      </motion.div>

      {/* Sleek Wide Frosted-Glass Pill Command Bar */}
      <motion.form
        onSubmit={handleSubmit}
        initial={
          instant ? { opacity: 1, scale: 1, y: 0 } : { opacity: 0, scale: 0.96, y: 10 }
        }
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{
          delay: instant ? 0 : 0.14,
          duration: instant ? 0 : 0.45,
          ease: [0.16, 1, 0.3, 1],
        }}
        className="relative w-full max-w-[660px]"
      >
        {/* Subtle champagne-gold to emerald luminous outer border wrapper */}
        <div
          className="rounded-full p-[1.2px] shadow-[0_12px_42px_rgba(0,0,0,0.45),0_0_28px_rgba(251,191,36,0.12)]"
          style={{
            background:
              'linear-gradient(95deg, rgba(251,191,36,0.55) 0%, rgba(255,255,255,0.22) 38%, rgba(45,212,191,0.48) 100%)',
          }}
        >
          <div className="flex items-center gap-2 rounded-full bg-[#0C181C]/72 px-2.5 py-2 backdrop-blur-2xl sm:gap-3 sm:px-3.5 sm:py-2.5">
            {/* Left '+' button */}
            <button
              type="button"
              onClick={onCycleCategory}
              aria-label={`Changer le filtre (${category})`}
              title="Changer la source : Coran / Hadiths / Sîra"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-white/[0.1] bg-white/[0.05] text-white/80 transition-colors hover:bg-white/[0.12] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/70 sm:h-9 sm:w-9"
            >
              <Plus className="h-4 w-4" strokeWidth={1.8} />
            </button>

            {/* Exact subtle vertical filter tag (Coran / Hadiths / Sîra) from video */}
            <button
              type="button"
              onClick={onCycleCategory}
              aria-label={`Catégorie active : ${category}. Cliquer pour changer`}
              data-testid="category-filter-btn"
              className="hidden shrink-0 flex-col items-start justify-center border-r border-white/[0.1] pr-3 text-left leading-[1.15] transition-opacity hover:opacity-100 sm:flex"
            >
              {CATEGORIES.map((item) => (
                <span
                  key={item}
                  className={`text-[10px] tracking-[0.02em] transition-colors ${
                    item === category
                      ? 'font-semibold text-amber-200'
                      : 'font-normal text-white/38'
                  }`}
                >
                  {item}
                </span>
              ))}
            </button>

            {/* Primary Question Input */}
            <label htmlFor="noor-command-input" className="sr-only">
              Pose une question sur le Coran, un hadith ou la Sîra
            </label>
            <input
              ref={inputRef}
              id="noor-command-input"
              type="text"
              value={query}
              onChange={(e) => {
                onQueryChange(e.target.value);
                if (validationHint) setValidationHint(null);
              }}
              placeholder="Pose une question sur le Coran, un hadith ou la Sîra..."
              className="min-w-0 flex-1 bg-transparent text-[13.5px] sm:text-[15px] text-white placeholder:text-white/48 focus:outline-none"
            />

            {/* Mic Icon */}
            <button
              type="button"
              onClick={handleVoiceToggle}
              aria-label={
                isListening
                  ? 'Arrêter la dictée vocale'
                  : 'Dictée vocale'
              }
              title="Dictée vocale"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300/70 ${
                isListening
                  ? 'bg-emerald-400/25 text-emerald-200'
                  : 'text-white/60 hover:bg-white/[0.07] hover:text-white'
              }`}
            >
              {isListening ? (
                <MicOff className="h-4 w-4" strokeWidth={1.7} />
              ) : (
                <Mic className="h-4 w-4" strokeWidth={1.7} />
              )}
            </button>

            {/* Attachment / Prompt Context Icon */}
            <button
              type="button"
              onClick={handleAttachContext}
              aria-label="Insérer un thème suggéré"
              title="Insérer un thème suggéré"
              className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/55 transition-colors hover:bg-white/[0.07] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300/70 sm:flex"
            >
              <Paperclip className="h-4 w-4" strokeWidth={1.7} />
            </button>

            {/* Glowing Emerald Circular Send Button */}
            <button
              type="submit"
              aria-label="Envoyer la question"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#34D399] to-[#0D9488] text-white shadow-[0_0_20px_rgba(16,185,129,0.52)] transition-transform duration-150 hover:scale-105 active:scale-95 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-200 sm:h-10 sm:w-10"
            >
              <ArrowRight className="h-[18px] w-[18px]" strokeWidth={2.1} />
            </button>
          </div>
        </div>

        {validationHint && (
          <p
            role="alert"
            className="mt-2 text-xs text-amber-200/90"
          >
            {validationHint}
          </p>
        )}
      </motion.form>

      {/* 4 Clean Borderless Suggestion Lines (2x2 Grid, NO Boxes!) */}
      <div className="mt-3 grid w-full max-w-[610px] grid-cols-1 gap-x-8 gap-y-1.5 px-2 sm:mt-3.5 sm:grid-cols-2 sm:gap-y-2">
        {HERO_SUGGESTIONS.map((item, idx) => (
          <motion.button
            key={item.id}
            type="button"
            initial={instant ? { opacity: 1, y: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
              delay: instant ? 0 : 0.22 + idx * 0.06,
              duration: instant ? 0 : 0.35,
              ease: [0.16, 1, 0.3, 1],
            }}
            onClick={() => onSubmitQuery(item.query, item.category)}
            className="group flex items-center justify-center gap-2 py-0.5 text-[12.5px] sm:text-[13.5px] font-normal text-white/74 transition-colors duration-150 hover:text-white focus:outline-none focus-visible:underline sm:justify-start"
          >
            {renderSuggestionIcon(item.icon)}
            <span className="truncate group-hover:text-amber-50">
              {item.label}
            </span>
          </motion.button>
        ))}
      </div>

      {/* Continuously Auto-Gliding Floating 3D Pillar Ribbon Directly Below the Chat Bar */}
      <FloatingPillarRibbon
        instant={instant}
        onSelectPillar={onSelectPillar}
      />
    </motion.section>
  );
}
