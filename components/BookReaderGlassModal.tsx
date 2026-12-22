'use client';

import type { IslamicBookEntry } from '@/src/data/islamicBooksCatalog';
import { resolveBookReaderKind } from '@/lib/hadith-empty-reader-logic';
import QuranSpatialReader from '@/components/QuranSpatialReader';
import HadithEmptyGlassReader from '@/components/HadithEmptyGlassReader';
import SahihMuslimGlassReader from '@/components/SahihMuslimGlassReader';
import TafsirGlassReader from '@/components/TafsirGlassReader';
import HisnGlassReader from '@/components/HisnGlassReader';

interface BookReaderGlassModalProps {
  book: IslamicBookEntry;
  onClose: () => void;
}

export default function BookReaderGlassModal({
  book,
  onClose,
}: BookReaderGlassModalProps) {
  const readerKind = resolveBookReaderKind(book);

  // LE SAINT CORAN — VERIFIED 16:9 SPATIAL GLASS READER
  if (readerKind === 'quran') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Le Saint Coran — Lecteur Spatial"
        data-testid="book-reader-glass-modal"
        data-book-id={book.id}
        data-is-quran="true"
        onClick={onClose}
        className="fixed inset-0 z-50 flex items-center justify-center bg-[#020B07]/75 p-2 sm:p-6 backdrop-blur-md"
      >
        <div
          onClick={(e) => e.stopPropagation()}
          className="relative flex w-full max-w-5xl items-center justify-center"
        >
          <QuranSpatialReader
            onBackHome={onClose}
            backLabel="Bibliothèque"
            embeddedInModal
          />
        </div>
      </div>
    );
  }

  // SAHIH AL-BOUKHARI, SAHIH MUSLIM & 40 HADITHS D'AN-NAWAWI — VERIFIED BILINGUAL READERS
  if (
    readerKind === 'bukhari' ||
    readerKind === 'muslim' ||
    readerKind === 'nawawi'
  ) {
    return <SahihMuslimGlassReader collection={readerKind} onClose={onClose} />;
  }

  // VERIFIED INGESTED TAFSIR VOLUMES (BOOKS #05..#14)
  if (readerKind === 'tafsir' && book.tafsirVolumeKey) {
    return (
      <TafsirGlassReader
        volumeKey={book.tafsirVolumeKey}
        book={book}
        onClose={onClose}
      />
    );
  }

  // VERIFIED INGESTED HISN AL-MUSLIM VOLUMES (BOOKS #31..#36)
  if (readerKind === 'hisn' && book.hisnVolumeKey) {
    return (
      <HisnGlassReader
        volumeKey={book.hisnVolumeKey}
        book={book}
        onClose={onClose}
      />
    );
  }

  // ALL 30 REMAINING UN-INGESTED BOOKS — COMPLETELY EMPTY OBSIDIAN GLASS READER (ZERO FABRICATED TEXT)
  return <HadithEmptyGlassReader book={book} onClose={onClose} />;
}
