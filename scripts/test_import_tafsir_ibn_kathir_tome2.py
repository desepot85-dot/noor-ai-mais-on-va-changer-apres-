#!/usr/bin/env python3
import tempfile
import unittest
from pathlib import Path

from import_tafsir_ibn_kathir_tome1 import compute_tafsir_dataset_sha256, write_sqlite_db
from import_tafsir_ibn_kathir_tome2 import (
    EXPECTED_SURAH_COUNTS,
    EXPECTED_TOTAL_ENTRIES,
    build_verified_tome2_dataset,
)


def make_synthetic_tome2():
    surahs = [
        {
            "id": 3,
            "name_arabic": "آل عمران",
            "name_simple": "Ali 'Imran",
            "name_french": "La famille d'Imran",
            "revelation_place": "madinah",
            "verses_count": 200,
        },
        {
            "id": 4,
            "name_arabic": "النساء",
            "name_simple": "An-Nisa",
            "name_french": "Les femmes",
            "revelation_place": "madinah",
            "verses_count": 176,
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
                    "juz_number": 3 if sid == 3 else 5,
                    "page_number": 50 if sid == 3 else 77,
                    "text_uthmani": f"بِسْمِ اللَّهِ {sid}:{a}",
                    "translation_fr": f"Traduction vérifiée {sid}:{a}",
                }
            )
            ar_by_surah[sid][a] = f"تَفْسِيرُ ابْنِ كَثِيرٍ لِلْآيَةِ {sid}:{a}"
            en_by_surah[sid][a] = f"Ibn Kathir commentary for verse {sid}:{a}"
            fr_by_surah[sid][a] = f"Explication abrégée Al-Mukhtasar pour le verset {sid}:{a}"

    return {"surahs": surahs, "ayahs": ayahs}, ar_by_surah, en_by_surah, fr_by_surah


class TestTafsirIbnKathirTome2Importer(unittest.TestCase):
    def test_build_tome2_sha_determinism_and_sqlite_export(self):
        q, ar, en, fr = make_synthetic_tome2()
        ds1 = build_verified_tome2_dataset(q, ar, en, fr, ingested_at="2026-01-01T00:00:00Z")
        ds2 = build_verified_tome2_dataset(q, ar, en, fr, ingested_at="2026-01-01T00:00:00Z")

        self.assertEqual(len(ds1["entries"]), EXPECTED_TOTAL_ENTRIES)
        self.assertEqual(ds1["audit"]["dataset_sha256"], ds2["audit"]["dataset_sha256"])
        self.assertEqual(
            ds1["audit"]["dataset_sha256"],
            compute_tafsir_dataset_sha256(list(reversed(ds1["entries"]))),
        )
        self.assertEqual(ds1["surahs"][0]["start_entry_index"], 1)
        self.assertEqual(ds1["surahs"][0]["end_entry_index"], 200)
        self.assertEqual(ds1["surahs"][1]["start_entry_index"], 201)
        self.assertEqual(ds1["surahs"][1]["end_entry_index"], 376)

        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = Path(tmpdir) / "tome2.db"
            write_sqlite_db(ds1, db_path)
            self.assertTrue(db_path.exists())
            self.assertGreater(db_path.stat().st_size, 1024)

    def test_missing_verse_raises_strict_error(self):
        q, ar, en, fr = make_synthetic_tome2()
        del ar[4][176]
        with self.assertRaises(ValueError):
            build_verified_tome2_dataset(q, ar, en, fr)


if __name__ == "__main__":
    unittest.main()
