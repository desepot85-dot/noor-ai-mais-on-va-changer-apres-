#!/usr/bin/env python3
"""Unit tests for Row 2 classical Tafsir ingestion (As-Sa'di, Al-Qurtubi sharded, At-Tabari)."""

from __future__ import annotations

import gzip
import json
import tempfile
import unittest
from pathlib import Path

from import_tafsir_row2_classics import (
    TABARI_ANTHOLOGY_SURAHS,
    build_verified_classic_dataset,
    compute_surah_entries_sha256,
    write_sharded_tafsir,
)


def _mini_quran() -> dict:
    return {
        "surahs": [
            {
                "id": 1,
                "name_arabic": "الفاتحة",
                "name_simple": "Al-Fatihah",
                "name_french": "L'Ouverture",
                "revelation_place": "makkah",
                "verses_count": 2,
            },
            {
                "id": 114,
                "name_arabic": "الناس",
                "name_simple": "An-Nas",
                "name_french": "Les Hommes",
                "revelation_place": "makkah",
                "verses_count": 1,
            },
        ],
        "ayahs": [
            {
                "verse_key": "1:1",
                "juz_number": 1,
                "page_number": 1,
                "text_uthmani": "بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ",
                "translation_fr": "Au nom d'Allah, le Tout Miséricordieux, le Très Miséricordieux.",
            },
            {
                "verse_key": "1:2",
                "juz_number": 1,
                "page_number": 1,
                "text_uthmani": "ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ",
                "translation_fr": "Louange à Allah, Seigneur de l'univers.",
            },
            {
                "verse_key": "114:1",
                "juz_number": 30,
                "page_number": 604,
                "text_uthmani": "قُلْ أَعُوذُ بِرَبِّ ٱلنَّاسِ",
                "translation_fr": "Dis : Je cherche protection auprès du Seigneur des hommes.",
            },
        ],
    }


class Row2ClassicsImporterTests(unittest.TestCase):
    def test_tabari_anthology_surah_list(self) -> None:
        self.assertEqual(len(TABARI_ANTHOLOGY_SURAHS), 51)
        self.assertEqual(TABARI_ANTHOLOGY_SURAHS[:4], [1, 36, 55, 67])
        self.assertEqual(TABARI_ANTHOLOGY_SURAHS[-1], 114)

    def test_build_and_shard_preserves_sha256_and_zero_ai_flag(self) -> None:
        ds = build_verified_classic_dataset(
            slug="al-qurtubi",
            catalog_book_id=12,
            title_fr="Tafsir Al-Qurtubi",
            short_title="Tafsir Al-Qurtubi",
            title_ar="تفسير القرطبي",
            author_fr="Imam Al-Qurtubi",
            author_ar="الإمام القرطبي",
            surah_range_label="Test",
            ar_tab_label="Arabe · Al-Qurtubi",
            ar_section_title="Al-Qurtubi",
            ar_section_subtitle="القرطبي",
            attribution_line="Verified test",
            ar_source_meta={"name": "Qurtubi", "upstream": "test", "url_pattern": "test"},
            surah_ids=[1, 114],
            quran_data=_mini_quran(),
            ar_by_surah={
                1: {1: "تفسير البسملة", 2: "تفسير الحمد لله"},
                114: {1: "تفسير سورة الناس"},
            },
            fr_by_surah={
                1: {1: "Explication 1:1", 2: "Explication 1:2"},
                114: {1: "Explication 114:1"},
            },
            ingested_at="2026-01-01T00:00:00+00:00",
        )
        self.assertTrue(ds["audit"]["zero_ai_generation"])
        self.assertFalse(ds["volume"]["has_english_edition"])
        self.assertEqual(len(ds["entries"]), 3)
        self.assertEqual(ds["surahs"][0]["start_entry_index"], 1)
        self.assertEqual(ds["surahs"][0]["end_entry_index"], 2)
        self.assertEqual(ds["surahs"][1]["start_entry_index"], 3)
        self.assertEqual(ds["surahs"][1]["end_entry_index"], 3)

        with tempfile.TemporaryDirectory() as tmp:
            out_dir = Path(tmp) / "tafsir_al_qurtubi"
            write_sharded_tafsir(ds, out_dir)
            manifest = json.loads((out_dir / "manifest.json").read_text(encoding="utf-8"))
            self.assertEqual(manifest["storage_format"], "sharded_by_parts_v1")
            self.assertEqual(len(manifest["parts"]), 1)
            p1 = json.loads(gzip.decompress((out_dir / "part_1.json.gz").read_bytes()).decode("utf-8"))
            self.assertEqual(len(p1["entries"]), 3)
            self.assertEqual(
                compute_surah_entries_sha256(p1["entries"]),
                p1["part_sha256"],
            )

    def test_rejects_replacement_character(self) -> None:
        with self.assertRaises(ValueError):
            build_verified_classic_dataset(
                slug="as-sadi",
                catalog_book_id=11,
                title_fr="As-Sa'di",
                short_title="As-Sa'di",
                title_ar="السعدي",
                author_fr="As-Sa'di",
                author_ar="السعدي",
                surah_range_label="Test",
                ar_tab_label="Arabe",
                ar_section_title="AR",
                ar_section_subtitle="AR",
                attribution_line="Test",
                ar_source_meta={"name": "Saddi", "upstream": "test", "url_pattern": "test"},
                surah_ids=[1],
                quran_data=_mini_quran(),
                ar_by_surah={1: {1: "تفسير \ufffd", 2: "تفسير"}},
                fr_by_surah={1: {1: "FR 1", 2: "FR 2"}},
            )


if __name__ == "__main__":
    unittest.main()
