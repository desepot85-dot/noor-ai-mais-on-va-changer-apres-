#!/usr/bin/env python3
import unittest

from import_tafsir_jalalayn import (
    compute_generic_tafsir_sha256,
    parse_alquran_cloud_jalalayn,
)


class TestTafsirJalalaynImporter(unittest.TestCase):
    def test_sha256_order_independence(self):
        entries = [
            {
                "entry_index": 2,
                "surah_id": 1,
                "ayah_number": 2,
                "verse_key": "1:2",
                "verse_arabic": "الْحَمْدُ لِلَّهِ",
                "verse_french": "Louange à Allah",
                "tafsir_ar": "تَفْسِيرُ الجلالين ٢",
                "tafsir_en": "Jalalayn EN 2",
                "tafsir_fr_mukhtasar": "Mukhtasar FR 2",
            },
            {
                "entry_index": 1,
                "surah_id": 1,
                "ayah_number": 1,
                "verse_key": "1:1",
                "verse_arabic": "بِسْمِ اللَّهِ",
                "verse_french": "Au nom d'Allah",
                "tafsir_ar": "تَفْسِيرُ الجلالين ١",
                "tafsir_en": "Jalalayn EN 1",
                "tafsir_fr_mukhtasar": "Mukhtasar FR 1",
            },
        ]
        self.assertEqual(
            compute_generic_tafsir_sha256(entries),
            compute_generic_tafsir_sha256(list(reversed(entries))),
        )

    def test_parse_alquran_cloud_rejects_partial_surah_count(self):
        with self.assertRaises(ValueError):
            parse_alquran_cloud_jalalayn({"data": {"surahs": [{"number": 1, "ayahs": []}]}})


if __name__ == "__main__":
    unittest.main()
