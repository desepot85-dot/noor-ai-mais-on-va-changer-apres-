import test from "node:test";
import assert from "node:assert/strict";
import {
  clampArabicFontStep,
  computeReadingProgressPercent,
  filterSurahsLocally,
  formatRevelationPlaceFr,
  formatSurahNumber,
  getArabicFontSizePx,
  parseStoredBookmarks,
  resolveProprietaryAudioTrack,
  shouldShowOrnamentalBismillah,
  toArabicIndicNumber,
  toggleQuranBookmark,
  type QuranBookmarkItem,
} from "./quran-reader-logic";
import type { QuranSurahRecord } from "./quran-canonical";

test("toArabicIndicNumber and formatSurahNumber format digits accurately", () => {
  assert.equal(toArabicIndicNumber(35), "٣٥");
  assert.equal(toArabicIndicNumber(286), "٢٨٦");
  assert.equal(formatSurahNumber(1), "01");
  assert.equal(formatSurahNumber(24), "24");
  assert.equal(formatSurahNumber(114), "114");
});

test("formatRevelationPlaceFr maps makkah and madinah cleanly", () => {
  assert.equal(formatRevelationPlaceFr("makkah"), "Mecquoise");
  assert.equal(formatRevelationPlaceFr("madinah"), "Médinoise");
});

test("shouldShowOrnamentalBismillah obeys strict Surah 1 and Surah 9 exclusions", () => {
  assert.equal(shouldShowOrnamentalBismillah({ id: 1, bismillah_pre: false }, "focus", 0), false);
  assert.equal(shouldShowOrnamentalBismillah({ id: 9, bismillah_pre: false }, "list", 0), false);
  assert.equal(shouldShowOrnamentalBismillah({ id: 9, bismillah_pre: true }, "list", 0), false);
  assert.equal(shouldShowOrnamentalBismillah({ id: 24, bismillah_pre: true }, "focus", 0), true);
  assert.equal(shouldShowOrnamentalBismillah({ id: 24, bismillah_pre: true }, "focus", 34), false);
  assert.equal(shouldShowOrnamentalBismillah({ id: 24, bismillah_pre: true }, "list", 34), true);
  assert.equal(shouldShowOrnamentalBismillah({ id: 24, bismillah_pre: true }, "page", 0), false);
});

test("filterSurahsLocally matches number, Latin transliteration, French name, and Arabic name", () => {
  const sample: QuranSurahRecord[] = [
    {
      id: 1,
      name_arabic: "الفاتحة",
      name_simple: "Al-Fatihah",
      name_french: "L'Ouverture",
      revelation_place: "makkah",
      revelation_order: 5,
      verses_count: 7,
      bismillah_pre: false,
      pages_range: [1, 1],
      custom_surah_audio_url: null,
      audio_status: "pending",
    },
    {
      id: 24,
      name_arabic: "النور",
      name_simple: "An-Nur",
      name_french: "La Lumière",
      revelation_place: "madinah",
      revelation_order: 102,
      verses_count: 64,
      bismillah_pre: true,
      pages_range: [350, 359],
      custom_surah_audio_url: null,
      audio_status: "pending",
    },
  ];

  assert.equal(filterSurahsLocally(sample, "24")[0]?.id, 24);
  assert.equal(filterSurahsLocally(sample, "lumiere")[0]?.id, 24);
  assert.equal(filterSurahsLocally(sample, "النور")[0]?.id, 24);
  assert.equal(filterSurahsLocally(sample, "fatihah")[0]?.id, 1);
});

test("font scale clamping and reading progress percentage stay bounded", () => {
  assert.equal(clampArabicFontStep(-5), 0);
  assert.equal(clampArabicFontStep(99), 4);
  assert.equal(getArabicFontSizePx(2), 32);
  assert.equal(computeReadingProgressPercent(0, 7), 14.3);
  assert.equal(computeReadingProgressPercent(6, 7), 100);
});

test("toggleQuranBookmark and parseStoredBookmarks persist cleanly", () => {
  const item: QuranBookmarkItem = {
    verse_key: "24:35",
    surah_id: 24,
    ayah_number: 35,
    surah_name_simple: "An-Nur",
    surah_name_french: "La Lumière",
    surah_name_arabic: "النور",
    page_number: 354,
    saved_at: "2026-11-28T00:00:00.000Z",
  };
  const added = toggleQuranBookmark([], item);
  assert.equal(added.added, true);
  assert.equal(added.next.length, 1);

  const parsed = parseStoredBookmarks(JSON.stringify(added.next));
  assert.equal(parsed.length, 1);
  assert.equal(parsed[0]?.verse_key, "24:35");

  const removed = toggleQuranBookmark(added.next, item);
  assert.equal(removed.added, false);
  assert.equal(removed.next.length, 0);
});

test("resolveProprietaryAudioTrack only exposes published proprietary GCS audio", () => {
  assert.deepEqual(
    resolveProprietaryAudioTrack(
      { custom_audio_url: null, audio_status: "pending" },
      { custom_surah_audio_url: null, audio_status: "pending" }
    ),
    { playableUrl: null, status: "pending" }
  );

  // Must reject external third-party hosts even if marked published
  assert.deepEqual(
    resolveProprietaryAudioTrack(
      { custom_audio_url: "https://verses.quran.com/001001.mp3", audio_status: "published" },
      null
    ),
    { playableUrl: null, status: "pending" }
  );

  // Accepts published proprietary GCS URL
  assert.deepEqual(
    resolveProprietaryAudioTrack(
      {
        custom_audio_url: "https://storage.googleapis.com/noor-quran/custom/024035.mp3",
        audio_status: "published",
      },
      null
    ),
    {
      playableUrl: "https://storage.googleapis.com/noor-quran/custom/024035.mp3",
      status: "published",
    }
  );
});
