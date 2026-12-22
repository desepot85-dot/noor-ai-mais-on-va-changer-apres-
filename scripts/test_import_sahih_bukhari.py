#!/usr/bin/env python3
"""Unit tests for the official Sahih Al-Bukhari verified ingestion pipeline."""

from __future__ import annotations

import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

import import_sahih_bukhari as importer


def _build_synthetic_bukhari_payloads(
    total: int = 7277,
    corrupt_ar: bool = False,
) -> tuple[dict, dict, dict, dict]:
    ab_chapters = [
        {"id": ch, "bookId": 1, "arabic": f"كتاب {ch}", "english": f"Book {ch}"}
        for ch in range(1, 98)
    ]
    ab_hadiths = []
    info_hadiths = []
    ara_hadiths = []
    fra_hadiths = []

    seq = 0
    for ch in range(1, 98):
        count = 75 if ch < 97 else (total - seq)
        for in_book in range(1, count + 1):
            seq += 1
            ar_text = f"حَدَّثَنَا الْبُخَارِيُّ رَقْمُ {seq} بِالتَّشْكِيلِ"
            if corrupt_ar and seq == 20:
                ar_text = "حَدَّثَنَا \ufffd فُلَانٌ"
            ab_hadiths.append(
                {
                    "id": seq,
                    "idInBook": seq,
                    "chapterId": ch,
                    "bookId": 1,
                    "arabic": ar_text,
                    "english": {
                        "narrator": f"Narrated Companion {seq}:",
                        "text": f"Canonical English narration #{seq}.",
                    },
                }
            )
            ref = {"book": ch, "hadith": in_book}
            info_hadiths.append(
                {"hadithnumber": seq, "arabicnumber": str(seq), "grades": [], "reference": ref}
            )
            ara_hadiths.append(
                {
                    "hadithnumber": seq,
                    "arabicnumber": str(seq),
                    "text": ar_text,
                    "grades": [],
                    "reference": ref,
                }
            )
            fra_hadiths.append(
                {
                    "hadithnumber": seq,
                    "arabicnumber": str(seq),
                    "text": f"Traduction authentique Boukhari #{seq}",
                    "grades": [],
                    "reference": ref,
                }
            )

    return (
        {"chapters": ab_chapters, "hadiths": ab_hadiths},
        {"bukhari": {"hadiths": info_hadiths}},
        {"metadata": {"section_details": {}}, "hadiths": ara_hadiths},
        {"metadata": {"section_details": {}}, "hadiths": fra_hadiths},
    )


class TestSahihBukhariImporter(unittest.TestCase):
    def test_whitelist_rejects_untrusted_hosts_and_http(self) -> None:
        importer.assert_whitelisted_url(importer.SOURCE_AHMEDBASET_BUKHARI_URL)
        importer.assert_whitelisted_url(importer.SOURCE_FRA_URL)
        importer.assert_whitelisted_url(importer.SOURCE_SUNNAH_INDEX_URL)
        with self.assertRaises(importer.IngestionIntegrityError):
            importer.assert_whitelisted_url("http://cdn.jsdelivr.net/insecure.json")
        with self.assertRaises(importer.IngestionIntegrityError):
            importer.assert_whitelisted_url("https://untrusted.example/bukhari.json")

    def test_rejects_utf8_replacement_corruption(self) -> None:
        ab, info, ara, fra = _build_synthetic_bukhari_payloads(total=7277, corrupt_ar=True)
        with self.assertRaises(importer.IngestionIntegrityError):
            importer.build_verified_sahih_bukhari_dataset(
                ahmedbaset_payload=ab,
                info_payload=info,
                ara_payload=ara,
                fra_payload=fra,
                sunnah_books={},
                raw_hashes=("a" * 64, "b" * 64, "c" * 64, "d" * 64),
            )

    def test_resolves_adjacent_upstream_swap_strictly_by_arabic_alignment(self) -> None:
        ab, info, ara, fra = _build_synthetic_bukhari_payloads(total=7277)
        # Give two adjacent entries distinct Arabic texts & swap fawaz ara+fra slots (Book 1: 10 <-> 11)
        ab["hadiths"][9]["arabic"] = "حَدَّثَنِي عَبْدُ الرَّحْمَنِ رَأَيْتُ النَّاسَ اجْتَمَعُوا فِي صَعِيدٍ"
        ab["hadiths"][10]["arabic"] = "حَدَّثَنِي عَبَّاسٌ أُنْبِئْتُ أَنَّ جِبْرِيلَ أَتَى النَّبِيَّ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ"

        ara["hadiths"][9]["text"] = ab["hadiths"][10]["arabic"]
        fra["hadiths"][9]["text"] = "Traduction de Gabriel (#11)"
        ara["hadiths"][10]["text"] = ab["hadiths"][9]["arabic"]
        fra["hadiths"][10]["text"] = "Traduction du rêve d'Abou Bakr (#10)"

        _, hadiths, audit = importer.build_verified_sahih_bukhari_dataset(
            ahmedbaset_payload=ab,
            info_payload=info,
            ara_payload=ara,
            fra_payload=fra,
            sunnah_books={},
            raw_hashes=("a" * 64, "b" * 64, "c" * 64, "d" * 64),
        )
        self.assertEqual(audit.adjacent_swaps_resolved, 2)
        self.assertEqual(hadiths[9].text_fr, "Traduction du rêve d'Abou Bakr (#10)")
        self.assertEqual(hadiths[10].text_fr, "Traduction de Gabriel (#11)")

    def test_quarantines_unresolvable_misaligned_french(self) -> None:
        ab, info, ara, fra = _build_synthetic_bukhari_payloads(total=7277)
        ara["hadiths"][5]["text"] = "نَصٌّ مُخْتَلِفٌ تَمَامًا لَا يُطَابِقُ شَيْئًا"
        _, hadiths, audit = importer.build_verified_sahih_bukhari_dataset(
            ahmedbaset_payload=ab,
            info_payload=info,
            ara_payload=ara,
            fra_payload=fra,
            sunnah_books={},
            raw_hashes=("a" * 64, "b" * 64, "c" * 64, "d" * 64),
        )
        self.assertIsNone(hadiths[5].text_fr)
        self.assertIsNone(hadiths[5].source_fr)
        self.assertEqual(audit.hadiths_arabic_only, 1)

    def test_multi_source_builder_and_atomic_outputs(self) -> None:
        ab, info, ara, fra = _build_synthetic_bukhari_payloads(total=7277)
        sunnah_books = {
            1: importer.SunnahBookMeta(1, "Revelation", "كتاب بدء الوحى"),
            97: importer.SunnahBookMeta(97, "Oneness, Uniqueness of Allah (Tawheed)", "كتاب التوحيد"),
        }
        chapters, hadiths, audit = importer.build_verified_sahih_bukhari_dataset(
            ahmedbaset_payload=ab,
            info_payload=info,
            ara_payload=ara,
            fra_payload=fra,
            sunnah_books=sunnah_books,
            raw_hashes=("a" * 64, "b" * 64, "c" * 64, "d" * 64),
        )
        self.assertEqual(len(chapters), 97)
        self.assertEqual(len(hadiths), 7277)
        self.assertEqual(audit.hadiths_with_french, 7277)
        self.assertEqual(audit.tashkil_coverage_pct, 100.0)
        self.assertEqual(chapters[0].name_fr, "Le Livre de la Révélation")
        self.assertEqual(chapters[96].name_fr, "Le Livre de l'Unicité d'Allah (Tawhîd)")

        with tempfile.TemporaryDirectory() as tmpdir:
            json_path = Path(tmpdir) / "sahih_bukhari.json"
            db_path = Path(tmpdir) / "sahih_bukhari.db"
            importer.write_json_dataset(json_path, chapters, hadiths, audit)
            importer.write_sqlite_database(db_path, chapters, hadiths, audit)

            conn = sqlite3.connect(str(db_path))
            (h_count,) = conn.execute("SELECT COUNT(*) FROM hadiths").fetchone()
            (digest_db,) = conn.execute("SELECT dataset_sha256 FROM ingestion_audits").fetchone()
            conn.close()

            self.assertEqual(h_count, 7277)
            self.assertEqual(digest_db, audit.dataset_sha256)
            parsed = json.loads(json_path.read_text(encoding="utf-8"))
            self.assertEqual(parsed["book"]["name_ar"], "صحيح البخاري")
            self.assertEqual(len(parsed["hadiths"]), 7277)


if __name__ == "__main__":
    unittest.main()
