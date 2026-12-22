#!/usr/bin/env python3
import tempfile
import unittest
from pathlib import Path

from import_tafsir_batch import VOLUME_SPECS, build_verified_volume_dataset
from import_tafsir_ibn_kathir_tome1 import compute_tafsir_dataset_sha256, write_sqlite_db


def make_synthetic_for_spec(slug: str, counts: dict[int, int]):
    spec = VOLUME_SPECS[slug]
    surahs = []
    ayahs = []
    ar_by_surah = {}
    en_by_surah = {}
    fr_by_surah = {}

    for sid in spec.surah_ids:
        cnt = counts[sid]
        surahs.append(
            {
                "id": sid,
                "name_arabic": f"سورة {sid}",
                "name_simple": f"Surah-{sid}",
                "name_french": f"Sourate {sid}",
                "revelation_place": "makkah",
                "verses_count": cnt,
            }
        )
        ar_by_surah[sid] = {}
        en_by_surah[sid] = {}
        fr_by_surah[sid] = {}
        for a in range(1, cnt + 1):
            ayahs.append(
                {
                    "surah_id": sid,
                    "ayah_number": a,
                    "verse_key": f"{sid}:{a}",
                    "juz_number": 6,
                    "page_number": 106,
                    "text_uthmani": f"بِسْمِ اللَّهِ {sid}:{a}",
                    "translation_fr": f"Verset vérifié {sid}:{a}",
                }
            )
            ar_by_surah[sid][a] = f"تَفْسِيرُ ابْنِ كَثِيرٍ {sid}:{a}"
            en_by_surah[sid][a] = f"Ibn Kathir EN {sid}:{a}"
            fr_by_surah[sid][a] = f"Al-Mukhtasar FR {sid}:{a}"

    return {"surahs": surahs, "ayahs": ayahs}, ar_by_surah, en_by_surah, fr_by_surah


class TestTafsirBatchImporter(unittest.TestCase):
    def test_tome3_contiguous_indices_and_sha_determinism(self):
        q, ar, en, fr = make_synthetic_for_spec("ibn-kathir-tome-3", {5: 120, 6: 165})
        ds = build_verified_volume_dataset(
            VOLUME_SPECS["ibn-kathir-tome-3"],
            q,
            ar,
            en,
            fr,
            ingested_at="2026-01-01T00:00:00Z",
        )
        self.assertEqual(len(ds["entries"]), 285)
        self.assertEqual(ds["surahs"][0]["start_entry_index"], 1)
        self.assertEqual(ds["surahs"][0]["end_entry_index"], 120)
        self.assertEqual(ds["surahs"][1]["start_entry_index"], 121)
        self.assertEqual(ds["surahs"][1]["end_entry_index"], 285)
        self.assertEqual(
            ds["audit"]["dataset_sha256"],
            compute_tafsir_dataset_sha256(list(reversed(ds["entries"]))),
        )
        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = Path(tmpdir) / "tome3.db"
            write_sqlite_db(ds, db_path)
            self.assertTrue(db_path.exists())

    def test_missing_verse_rejected(self):
        q, ar, en, fr = make_synthetic_for_spec("ibn-kathir-tome-4", {7: 10, 8: 10, 9: 10})
        del en[8][5]
        with self.assertRaises(ValueError):
            build_verified_volume_dataset(VOLUME_SPECS["ibn-kathir-tome-4"], q, ar, en, fr)


if __name__ == "__main__":
    unittest.main()
