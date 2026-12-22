#!/usr/bin/env python3
import tempfile
import unittest
from pathlib import Path

from import_tafsir_ibn_kathir_tome1 import (
    EXPECTED_SURAH_COUNTS,
    EXPECTED_TOTAL_ENTRIES,
    build_verified_tome1_dataset,
    compute_tafsir_dataset_sha256,
    extract_ayah_map,
    has_arabic_tashkil,
    write_sqlite_db,
)


def make_synthetic_quran_and_tafsirs():
    surahs = [
        {
            "id": 1,
            "name_arabic": "الفاتحة",
            "name_simple": "Al-Fatihah",
            "name_french": "L'Ouverture",
            "revelation_place": "makkah",
            "verses_count": 7,
        },
        {
            "id": 2,
            "name_arabic": "البقرة",
            "name_simple": "Al-Baqarah",
            "name_french": "La Vache",
            "revelation_place": "madinah",
            "verses_count": 286,
        },
    ]
    ayahs = []
    ar_by_surah = {}
    en_by_surah = {}
    fr_by_surah = {}

    for sid, cnt in EXPECTED_SURAH_COUNTS.items():
        ar_by_surah[sid] = {}
        en_by_surah[sid] = {}
        fr_by_surah[sid] = {}
        for a in range(1, cnt + 1):
            ayahs.append(
                {
                    "surah_id": sid,
                    "ayah_number": a,
                    "verse_key": f"{sid}:{a}",
                    "juz_number": 1,
                    "page_number": 1,
                    "text_uthmani": f"بِسْمِ اللَّهِ {sid}:{a}",
                    "translation_fr": f"Traduction vérifiée {sid}:{a}",
                }
            )
            ar_by_surah[sid][a] = f"تَفْسِيرُ ابْنِ كَثِيرٍ لِلْآيَةِ {sid}:{a}"
            en_by_surah[sid][a] = f"Ibn Kathir commentary for verse {sid}:{a}"
            fr_by_surah[sid][a] = f"Explication abrégée Al-Mukhtasar pour le verset {sid}:{a}"

    return {"surahs": surahs, "ayahs": ayahs}, ar_by_surah, en_by_surah, fr_by_surah


class TestTafsirIbnKathirTome1Importer(unittest.TestCase):
    def test_extract_ayah_map_rejects_replacement_char(self):
        with self.assertRaises(ValueError):
            extract_ayah_map([{"ayah": 1, "text": "Bad \ufffd text"}], "test", 1)

    def test_tashkil_detection(self):
        self.assertTrue(has_arabic_tashkil("بِسْمِ اللَّهِ"))
        self.assertFalse(has_arabic_tashkil("بسم الله"))

    def test_build_dataset_sha_determinism_and_sqlite_export(self):
        q, ar, en, fr = make_synthetic_quran_and_tafsirs()
        ds1 = build_verified_tome1_dataset(q, ar, en, fr, ingested_at="2026-01-01T00:00:00Z")
        ds2 = build_verified_tome1_dataset(q, ar, en, fr, ingested_at="2026-01-01T00:00:00Z")

        self.assertEqual(len(ds1["entries"]), EXPECTED_TOTAL_ENTRIES)
        self.assertEqual(ds1["audit"]["dataset_sha256"], ds2["audit"]["dataset_sha256"])
        self.assertEqual(
            ds1["audit"]["dataset_sha256"],
            compute_tafsir_dataset_sha256(list(reversed(ds1["entries"]))),
        )
        self.assertEqual(ds1["audit"]["arabic_tashkil_coverage_pct"], 100.0)
        self.assertEqual(ds1["surahs"][0]["start_entry_index"], 1)
        self.assertEqual(ds1["surahs"][0]["end_entry_index"], 7)
        self.assertEqual(ds1["surahs"][1]["start_entry_index"], 8)
        self.assertEqual(ds1["surahs"][1]["end_entry_index"], 293)

        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = Path(tmpdir) / "tome1.db"
            write_sqlite_db(ds1, db_path)
            self.assertTrue(db_path.exists())
            self.assertGreater(db_path.stat().st_size, 1024)

    def test_missing_verse_raises_strict_error(self):
        q, ar, en, fr = make_synthetic_quran_and_tafsirs()
        del fr[2][255]
        with self.assertRaises(ValueError):
            build_verified_tome1_dataset(q, ar, en, fr)


if __name__ == "__main__":
    unittest.main()
