'use client';

import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { ScholarlyResponse } from '@/lib/noor-data';

interface PhaseTwoResponseProps {
  response: ScholarlyResponse | null;
  isLoading: boolean;
  isBookmarked: boolean;
  onToggleBookmark: (item: ScholarlyResponse) => void;
  onSelectFollowUp: (query: string) => void;
  onBackHome: () => void;
}

export default function PhaseTwoResponse({
  response,
  isLoading,
  isBookmarked,
  onToggleBookmark,
  onSelectFollowUp,
  onBackHome,
}: PhaseTwoResponseProps) {
  const [isSpeaking, setIsSpeaking] = useState(false);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, [response?.id]);

  const handleToggleAudio = () => {
    if (!response) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setIsSpeaking((prev) => !prev);
      return;
    }

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      return;
    }

    try {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(
        `${response.title}. ${response.explanation}`
      );
      utter.lang = 'fr-FR';
      utter.rate = 0.94;
      utter.onend = () => setIsSpeaking(false);
      utter.onerror = () => setIsSpeaking(false);
      setIsSpeaking(true);
      window.speechSynthesis.speak(utter);
    } catch {
      setIsSpeaking(false);
    }
  };

  return (
    <motion.section
      key="phase-2-response"
      initial={{ opacity: 0, y: 26, scale: 0.96 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 18, scale: 0.96 }}
      transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
      className="flex w-full max-w-[660px] flex-col items-center px-4"
      aria-live="polite"
    >
      {/* Warm Frosted-Glass Floating Response Card (Exact Match to Video 00:07-00:09) */}
      <div
        className="w-full rounded-3xl p-[1px] shadow-[0_24px_64px_rgba(0,0,0,0.52),0_0_36px_rgba(251,191,36,0.1)]"
        style={{
          background:
            'linear-gradient(135deg, rgba(254,243,199,0.42) 0%, rgba(255,255,255,0.14) 45%, rgba(45,212,191,0.34) 100%)',
        }}
      >
        <div className="rounded-[23px] bg-[rgba(20,32,34,0.62)] px-5 py-5 backdrop-blur-2xl sm:px-7 sm:py-6">
          {isLoading || !response ? (
            <div
              className="flex flex-col items-center justify-center py-10 text-center"
              data-testid="response-loading"
            >
              <div className="mb-3 flex items-center gap-2 text-amber-200">
                <Sparkles className="h-4 w-4 animate-spin" />
                <span className="text-sm font-medium tracking-[0.02em]">
                  Noor AI éclaire ta question...
                </span>
              </div>
              <div className="mt-2 h-2.5 w-48 rounded-full bg-white/10" />
              <div className="mt-2.5 h-2.5 w-64 rounded-full bg-white/8" />
            </div>
          ) : (
            <div>
              {/* Card Header: Title + Audio & Bookmark icons */}
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-[17px] sm:text-[19px] font-medium tracking-[-0.01em] text-white leading-snug">
                    {response.title}
                  </h2>
                  <p className="mt-0.5 text-[12px] text-amber-100/65">
                    {response.reference}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleToggleAudio}
                    aria-label={
                      isSpeaking
                        ? "Arrêter l'écoute"
                        : 'Écouter la réponse'
                    }
                    title={isSpeaking ? "Arrêter l'écoute" : 'Écouter'}
                    className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-300/60 ${
                      isSpeaking
                        ? 'border-emerald-300/45 bg-emerald-400/20 text-emerald-100'
                        : 'border-white/12 bg-white/[0.06] text-white/75 hover:bg-white/[0.12] hover:text-white'
                    }`}
                  >
                    {isSpeaking ? (
                      <VolumeX className="h-4 w-4" strokeWidth={1.7} />
                    ) : (
                      <Volume2 className="h-4 w-4" strokeWidth={1.7} />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onToggleBookmark(response)}
                    aria-label={
                      isBookmarked
                        ? 'Retirer des favoris'
                        : 'Enregistrer en favori'
                    }
                    title={isBookmarked ? 'Enregistré' : 'Favori'}
                    className={`flex h-9 w-9 items-center justify-center rounded-full border transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/60 ${
                      isBookmarked
                        ? 'border-amber-300/45 bg-amber-300/20 text-amber-100'
                        : 'border-white/12 bg-white/[0.06] text-white/75 hover:bg-white/[0.12] hover:text-white'
                    }`}
                  >
                    {isBookmarked ? (
                      <BookmarkCheck className="h-4 w-4" strokeWidth={1.8} />
                    ) : (
                      <Bookmark className="h-4 w-4" strokeWidth={1.7} />
                    )}
                  </button>
                </div>
              </div>

              {/* Crisp RTL Arabic Calligraphy (Amiri font) */}
              <p
                dir="rtl"
                lang="ar"
                className="font-arabic my-3.5 text-center text-[22px] sm:text-[26px] leading-[1.78] text-amber-50/95 drop-shadow-[0_2px_12px_rgba(251,191,36,0.2)]"
              >
                {response.arabic}
              </p>

              {/* Clean French Translation / Scholarly Explanation */}
              <p className="text-[13.5px] sm:text-[14.5px] leading-[1.6] text-white/84">
                {response.explanation}
              </p>

              {/* Two Translucent Follow-up Action Cards Inside Bottom */}
              <div className="mt-4 grid grid-cols-1 gap-2.5 sm:mt-5 sm:grid-cols-2">
                {response.followUps.slice(0, 2).map((followUp) => (
                  <button
                    key={followUp.title}
                    type="button"
                    onClick={() => onSelectFollowUp(followUp.query)}
                    className="group rounded-2xl border border-white/[0.11] bg-white/[0.05] px-3.5 py-2.5 text-left transition-all duration-200 hover:border-amber-200/32 hover:bg-white/[0.1] focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/60"
                  >
                    <p className="text-[12.5px] font-medium text-white/92 group-hover:text-amber-50 line-clamp-1">
                      {followUp.title}
                    </p>
                    <p className="mt-0.5 text-[11.5px] text-white/58 line-clamp-1">
                      {followUp.subtitle}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Clean Back Button to Return to Phase 1 */}
      <div className="mt-4 flex items-center justify-center">
        <button
          type="button"
          onClick={onBackHome}
          className="inline-flex items-center gap-2 rounded-full border border-white/[0.14] bg-white/[0.06] px-4 py-1.5 text-[12.5px] font-medium text-white/85 backdrop-blur-xl transition-all duration-200 hover:border-amber-200/35 hover:bg-white/[0.12] hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/60"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Retour</span>
        </button>
      </div>
    </motion.section>
  );
}
