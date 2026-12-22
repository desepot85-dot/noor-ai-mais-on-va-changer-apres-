import test from "node:test";
import assert from "node:assert/strict";
import {
  CANONICAL_SURAH_COUNT,
  CANONICAL_TOTAL_AYAHS,
  CANONICAL_VERSES_PER_SURAH,
  computeQuranDatasetSha256,
  isValidAudioStatus,
  isValidVerseKey,
  searchVerifiedAyahs,
  stripArabicDiacritics,
  stripTranslationFootnotes,
  validateProprietaryAudioUrl,
  type QuranAyahRecord,
  type QuranSurahRecord,
} from "./quran-canonical";

test("Canonical Hafs 'an 'Asim counts equal strictly 114 surahs and 6,236 ayahs", () => {
  assert.equal(CANONICAL_VERSES_PER_SURAH.length, CANONICAL_SURAH_COUNT);
  assert.equal(CANONICAL_VERSES_PER_SURAH[0], 7);
  assert.equal(CANONICAL_VERSES_PER_SURAH[1], 286);
  assert.equal(CANONICAL_VERSES_PER_SURAH[2], 200);
  assert.equal(CANONICAL_VERSES_PER_SURAH[113], 6);

  const sum = CANONICAL_VERSES_PER_SURAH.reduce((acc, n) => acc + n, 0);
  assert.equal(sum, CANONICAL_TOTAL_AYAHS);
});

test("stripArabicDiacritics removes Tashkil and normalizes Alef for exact search", () => {
  const sample = "أَإِآٱلْحَمْدُ";
  assert.equal(stripArabicDiacritics(sample), "اااالحمد");
});

test("stripTranslationFootnotes removes sup tags without altering French words", () => {
  const html = 'Louange à Allah<sup foot_note="123">1</sup>, Seigneur de l&#39;univers.';
  assert.equal(stripTranslationFootnotes(html), "Louange à Allah, Seigneur de l'univers.");
});

test("validateProprietaryAudioUrl enforces GCS-only URLs and blocks external audio providers", () => {
  assert.equal(validateProprietaryAudioUrl(null).valid, true);
  assert.equal(
    validateProprietaryAudioUrl("gs://noor-ai-quran/quran-audio/custom/001.mp3").valid,
    true
  );
  assert.equal(
    validateProprietaryAudioUrl(
      "https://storage.googleapis.com/noor-ai-quran/quran-audio/custom/001001.mp3"
    ).valid,
    true
  );

  for (const blocked of [
    "https://verses.quran.com/Alafasy/mp3/001001.mp3",
    "https://everyayah.com/data/Alafasy_128kbps/001001.mp3",
    "https://cdn.islamic.network/quran/audio/128/ar.alafasy/1.mp3",
    "https://api.alquran.cloud/v1/audio/1",
    "http://127.0.0.1:8080/audio.mp3",
    "gs://bucket/../../etc/passwd",
  ]) {
    assert.equal(validateProprietaryAudioUrl(blocked).valid, false, `Should reject ${blocked}`);
  }
});

test("isValidVerseKey checks canonical per-surah boundaries", () => {
  assert.equal(isValidVerseKey("1:1"), true);
  assert.equal(isValidVerseKey("1:7"), true);
  assert.equal(isValidVerseKey("1:8"), false);
  assert.equal(isValidVerseKey("2:286"), true);
  assert.equal(isValidVerseKey("2:287"), false);
  assert.equal(isValidVerseKey("114:6"), true);
  assert.equal(isValidVerseKey("114:7"), false);
  assert.equal(isValidVerseKey("115:1"), false);
});

test("isValidAudioStatus accepts only pending, uploaded, published", () => {
  assert.equal(isValidAudioStatus("pending"), true);
  assert.equal(isValidAudioStatus("uploaded"), true);
  assert.equal(isValidAudioStatus("published"), true);
  assert.equal(isValidAudioStatus("external"), false);
});

test("computeQuranDatasetSha256 is deterministic regardless of input ordering", () => {
  const sampleAyahs: QuranAyahRecord[] = [
    {
      id: 2,
      surah_id: 1,
      ayah_number: 2,
      verse_key: "1:2",
      text_uthmani: "sample_u_2",
      text_imlaei_clean: "sample_i_2",
      translation_fr: "sample_fr_2",
      juz_number: 1,
      hizb_number: 1,
      page_number: 1,
      sajdah_type: null,
      custom_audio_url: null,
      audio_status: "pending",
    },
    {
      id: 1,
      surah_id: 1,
      ayah_number: 1,
      verse_key: "1:1",
      text_uthmani: "sample_u_1",
      text_imlaei_clean: "sample_i_1",
      translation_fr: "sample_fr_1",
      juz_number: 1,
      hizb_number: 1,
      page_number: 1,
      sajdah_type: null,
      custom_audio_url: null,
      audio_status: "pending",
    },
  ];
  const hash1 = computeQuranDatasetSha256(sampleAyahs);
  const hash2 = computeQuranDatasetSha256([...sampleAyahs].reverse());
  assert.equal(hash1, hash2);
  assert.match(hash1, /^[a-f0-9]{64}$/);
});

test("searchVerifiedAyahs matches verse_key and French/Arabic text deterministically", () => {
  const surahs = new Map<number, QuranSurahRecord>([
    [
      1,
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
    ],
  ]);
  const ayahs: QuranAyahRecord[] = [
    {
      id: 1,
      surah_id: 1,
      ayah_number: 1,
      verse_key: "1:1",
      text_uthmani: "بِسْمِ",
      text_imlaei_clean: "بسم",
      translation_fr: "Au nom d'Allah",
      juz_number: 1,
      hizb_number: 1,
      page_number: 1,
      sajdah_type: null,
      custom_audio_url: null,
      audio_status: "pending",
    },
  ];

  const byKey = searchVerifiedAyahs(ayahs, surahs, "1:1");
  assert.equal(byKey.total, 1);
  assert.equal(byKey.results[0]?.match_field, "verse_key");

  const byFr = searchVerifiedAyahs(ayahs, surahs, "nom d'Allah");
  assert.equal(byFr.total, 1);
  assert.equal(byFr.results[0]?.match_field, "translation_fr");

  const byAr = searchVerifiedAyahs(ayahs, surahs, "بِسْمِ");
  assert.equal(byAr.total, 1);
  assert.equal(byAr.results[0]?.match_field, "text_imlaei_clean");
});
