'use client';

import Image from 'next/image';
import { motion } from 'motion/react';
import { PILLARS, type PillarId } from '@/src/data/featuresCatalog';

interface FloatingPillarRibbonProps {
  instant?: boolean;
  onSelectPillar: (pillarId: PillarId) => void;
}

export default function FloatingPillarRibbon({
  instant = false,
  onSelectPillar,
}: FloatingPillarRibbonProps) {
  // Duplicate array once for a seamless infinite 60 FPS GPU marquee loop
  const trackItems = [...PILLARS, ...PILLARS];

  return (
    <motion.div
      initial={instant ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: instant ? 0 : 0.18, ease: [0.16, 1, 0.3, 1] }}
      data-testid="floating-pillar-ribbon"
      aria-label="Défilement automatique des 10 Piliers Noor AI"
      className="relative mt-4 w-[calc(100vw-20px)] max-w-[1120px] overflow-hidden py-0.5 sm:mt-5 sm:w-[calc(100vw-92px)]"
      style={{
        WebkitMaskImage:
          'linear-gradient(90deg, transparent 0%, black 10%, black 90%, transparent 100%)',
        maskImage:
          'linear-gradient(90deg, transparent 0%, black 10%, black 90%, transparent 100%)',
      }}
    >
      <div className="animate-pillar-marquee flex w-max items-start gap-3 px-4 sm:gap-3.5">
        {trackItems.map((pillar, idx) => {
          const isDuplicate = idx >= PILLARS.length;
          return (
            <div
              key={`${pillar.id}-${idx}`}
              aria-hidden={isDuplicate || undefined}
              className="w-[132px] shrink-0 sm:w-[154px]"
            >
              {/* Main Floating 3D Frosted-Glass Pillar Card */}
              <button
                type="button"
                tabIndex={isDuplicate ? -1 : 0}
                onClick={() => onSelectPillar(pillar.id)}
                aria-label={`Ouvrir ${pillar.title}`}
                className="group block w-full cursor-pointer rounded-[18px] p-[1px] text-center transition-transform duration-200 hover:-translate-y-1 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200/75"
                style={{
                  background:
                    'linear-gradient(145deg, rgba(254,243,199,0.44) 0%, rgba(255,255,255,0.12) 48%, rgba(45,212,191,0.38) 100%)',
                }}
              >
                <div
                  className="flex h-[108px] w-full flex-col items-center justify-between rounded-[17px] px-2.5 py-2 backdrop-blur-xl sm:h-[126px] sm:py-2.5"
                  style={{
                    background:
                      'linear-gradient(160deg, rgba(16, 28, 30, 0.72) 0%, rgba(28, 34, 30, 0.56) 54%, rgba(12, 22, 24, 0.76) 100%)',
                    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.16)',
                  }}
                >
                  <div className="relative h-[58px] w-[66px] sm:h-[72px] sm:w-[80px]">
                    <Image
                      src={pillar.image}
                      alt={pillar.imageAlt}
                      fill
                      sizes="80px"
                      referrerPolicy="no-referrer"
                      className="object-contain drop-shadow-[0_8px_16px_rgba(0,0,0,0.45)] transition-transform duration-300 group-hover:scale-105"
                    />
                  </div>
                  <span className="w-full truncate text-[11.5px] sm:text-[12px] font-medium text-white/92 group-hover:text-amber-50">
                    {pillar.title}
                  </span>
                </div>
              </button>

              {/* Soft Glossy Mirror Reflection Underneath on Dark Floor */}
              <div
                aria-hidden="true"
                className="pointer-events-none mt-1 h-[18px] w-full overflow-hidden rounded-[16px] opacity-[0.26] blur-[1.4px] sm:h-[22px]"
                style={{
                  transform: 'scaleY(-1)',
                  WebkitMaskImage:
                    'linear-gradient(to top, rgba(0,0,0,0.78) 0%, transparent 92%)',
                  maskImage:
                    'linear-gradient(to top, rgba(0,0,0,0.78) 0%, transparent 92%)',
                }}
              >
                <div
                  className="flex h-[108px] w-full flex-col items-center justify-between rounded-[17px] border border-white/10 px-2.5 py-2 sm:h-[126px]"
                  style={{
                    background:
                      'linear-gradient(160deg, rgba(16, 28, 30, 0.65) 0%, rgba(12, 22, 24, 0.7) 100%)',
                  }}
                >
                  <div className="relative h-[58px] w-[66px] sm:h-[72px] sm:w-[80px]">
                    <Image
                      src={pillar.image}
                      alt=""
                      fill
                      sizes="80px"
                      referrerPolicy="no-referrer"
                      className="object-contain"
                    />
                  </div>
                  <span className="w-full truncate text-[11.5px] font-medium text-white/80">
                    {pillar.title}
                  </span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </motion.div>
  );
}
