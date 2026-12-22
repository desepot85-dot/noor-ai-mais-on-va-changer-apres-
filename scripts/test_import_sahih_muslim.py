#!/usr/bin/env python3
"""Unit tests for scripts/import_sahih_muslim.py multi-source integrity pipeline."""

import json
import sqlite3
import tempfile
import unittest
from pathlib import Path

import import_sahih_muslim as importer


def _build_synthetic_payloads(total: int = 7420, corrupt_ar: bool = False):
    chapters = [
        {"id": ch, "bookId": 2, "arabic": f"كتاب {ch}", "english": f"Book {ch}"}
        for ch in range(0, 57)
    ]
    ab_hadiths = []
    fra_hadiths = []
    ara_hadiths = []
    info_hadiths = []

    # 10 intro hadiths (chapter 0), rest in chapter 1
    for n in range(1, total + 1):
        ch = 0 if n <= 10 else 1
        in_book = n if ch == 0 else n - 10
        ar_txt = "حَدَّثَنَا فُلَانٌ بِالتَّشْكِيلِ"
        if corrupt_ar and n == 5:
            ar_txt = "حَدَّثَ\ufffdنَا فُلَانٌ"
        ab_hadiths.append(
            {
                "id": n,
                "idInBook": n,
                "chapterId": ch,
                "bookId": 2,
                "arabic": ar_txt,
                "english": {"narrator": "Narrated:", "text": f"Authentic text #{n}"},
            }
        )
        ref = {"book": ch, "hadith": in_book}
        info_hadiths.append({"hadithnumber": n, "arabicnumber": str(n), "reference": ref})
        ara_hadiths.append(
            {
                "hadithnumber": n,
                "arabicnumber": str(n),
                "text": ar_txt,
                "grades": [],
                "reference": ref,
            }
        )
        # Leave hadith #50 without French to verify zero-AI-generation null handling
        fra_txt = "" if n == 50 else f"Traduction authentique #{n}"
        fra_hadiths.append(
            {
                "hadithnumber": n,
                "arabicnumber": str(n),
                "text": fra_txt,
                "grades": [],
                "reference": ref,
            }
        )

    return (
        {"chapters": chapters, "hadiths": ab_hadiths},
        {"muslim": {"metadata": {"sections": {}}, "hadiths": info_hadiths}},
        {"metadata": {"sections": {}, "section_details": {}}, "hadiths": ara_hadiths},
        {"metadata": {"sections": {}, "section_details": {}}, "hadiths": fra_hadiths},
    )


class TestSahihMuslimImporter(unittest.TestCase):
    def test_whitelist_rejects_untrusted_hosts_and_http(self) -> None:
        importer.assert_whitelisted_url(importer.SOURCE_AHMEDBASET_MUSLIM_URL)
        importer.assert_whitelisted_url(importer.SOURCE_AHMEDBASET_MIRROR_URL)
        importer.assert_whitelisted_url(importer.SOURCE_INFO_URL)
        importer.assert_whitelisted_url(importer.SOURCE_ARA_URL)
        importer.assert_whitelisted_url(importer.SOURCE_FRA_URL)
        importer.assert_whitelisted_url(importer.SOURCE_SUNNAH_INDEX_URL)
        importer.assert_whitelisted_url(importer.SOURCE_SUNNAH_INTRO_URL)

        with self.assertRaises(importer.IngestionIntegrityError):
            importer.assert_whitelisted_url("http://raw.githubusercontent.com/test.json")

        with self.assertRaises(importer.IngestionIntegrityError):
            importer.assert_whitelisted_url("https://example.com/fake-hadith.json")

    def test_tashkil_detection_distinguishes_vocalized_vs_stripped_arabic(self) -> None:
        self.assertTrue(importer.has_arabic_tashkil("إِنَّمَا الأَعْمَالُ بِالنِّيَّاتِ"))
        self.assertFalse(importer.has_arabic_tashkil("انما الاعمال بالنيات"))
        self.assertFalse(importer.has_arabic_tashkil(""))
        self.assertFalse(importer.has_arabic_tashkil(None))

    def test_sunnah_html_parsers_extract_books_and_intro_blocks(self) -> None:
        sample_html = """
        <div class="book_number"></div>
        <div class="english">Introduction</div>
        <div class="arabic">المقدمة</div>
        <div class="book_number">1</div>
        <div class="english">The Book of Faith</div>
        <div class="arabic">كتاب الإيمان</div>
        """
        parsed = importer.parse_sunnah_books_html(sample_html)
        self.assertEqual(len(parsed), 2)
        self.assertEqual(parsed[0].name_ar, "المقدمة")
        self.assertEqual(parsed[1].name_en, "The Book of Faith")
        self.assertEqual(parsed[1].name_ar, "كتاب الإيمان")

        intro_html = '<div class="arabic_hadith_full arabic"><span>حَدَّثَنَا أَبُو بَكْرٍ</span></div>'
        intro_blocks = importer.parse_sunnah_intro_arabic_blocks(intro_html)
        self.assertEqual(intro_blocks, ["حَدَّثَنَا أَبُو بَكْرٍ"])

    def test_rejects_utf8_replacement_character_corruption(self) -> None:
        ab, info, ara, fra = _build_synthetic_payloads(total=7420, corrupt_ar=True)
        with self.assertRaises(importer.IngestionIntegrityError):
            importer.build_verified_sahih_muslim_dataset(
                ahmedbaset_payload=ab,
                info_payload=info,
                ara_payload=ara,
                fra_payload=fra,
                sunnah_books={},
                sunnah_intro_arabic=[],
                raw_hashes=("a" * 64, "b" * 64, "c" * 64, "d" * 64),
            )

    def test_multi_source_builder_validates_counts_digest_and_atomic_outputs(self) -> None:
        ab, info, ara, fra = _build_synthetic_payloads(total=7420, corrupt_ar=False)
        chapters, hadiths, audit = importer.build_verified_sahih_muslim_dataset(
            ahmedbaset_payload=ab,
            info_payload=info,
            ara_payload=ara,
            fra_payload=fra,
            sunnah_books={1: importer.SunnahBookMeta(1, "The Book of Faith", "كتاب الإيمان")},
            sunnah_intro_arabic=["حَدَّثَنَا فُلَانٌ بِالتَّشْكِيلِ"] * 10,
            raw_hashes=("a" * 64, "b" * 64, "c" * 64, "d" * 64),
        )

        self.assertEqual(len(chapters), 57)
        self.assertEqual(len(hadiths), 7420)
        self.assertEqual(audit.hadiths_with_arabic, 7420)
        self.assertEqual(audit.hadiths_with_french, 7419)
        self.assertEqual(audit.hadiths_arabic_only, 1)
        self.assertEqual(audit.untranslated_french_references, ["1:40"])
        self.assertEqual(audit.tashkil_coverage_pct, 100.0)
        self.assertEqual(audit.utf8_replacement_chars, 0)
        self.assertEqual(audit.sunnah_intro_verified_count, 10)
        self.assertEqual(len(audit.dataset_sha256), 64)
        self.assertEqual(chapters[1].name_ar, "كتاب الإيمان")
        self.assertEqual(chapters[1].name_fr, "Le Livre de la Foi")
        # Verifies untranslated entry stays None (never synthesized)
        self.assertIsNone(hadiths[49].text_fr)
        self.assertIsNone(hadiths[49].source_fr)
        self.assertEqual(hadiths[49].source_ar, importer.SOURCE_AR_LABEL)

        with tempfile.TemporaryDirectory() as tmpdir:
            db_path = Path(tmpdir) / "sahih_muslim.db"
            json_path = Path(tmpdir) / "sahih_muslim.json"
            importer.write_sqlite_database(db_path, chapters, hadiths, audit)
            importer.write_json_dataset(json_path, chapters, hadiths, audit)

            conn = sqlite3.connect(str(db_path))
            (book_count,) = conn.execute("SELECT COUNT(*) FROM hadith_books").fetchone()
            (ch_count,) = conn.execute("SELECT COUNT(*) FROM hadith_chapters").fetchone()
            (h_count,) = conn.execute("SELECT COUNT(*) FROM hadiths").fetchone()
            (digest_db,) = conn.execute("SELECT dataset_sha256 FROM ingestion_audits").fetchone()
            conn.close()

            self.assertEqual(book_count, 1)
            self.assertEqual(ch_count, 57)
            self.assertEqual(h_count, 7420)
            self.assertEqual(digest_db, audit.dataset_sha256)

            parsed_json = json.loads(json_path.read_text(encoding="utf-8"))
            self.assertEqual(parsed_json["book"]["name_ar"], "صحيح مسلم")
            self.assertEqual(parsed_json["audit"]["dataset_sha256"], audit.dataset_sha256)
            self.assertEqual(len(parsed_json["hadiths"]), 7420)

    def test_quarantines_misaligned_upstream_french_translations(self) -> None:
        ab, info, ara, fra = _build_synthetic_payloads(total=7420, corrupt_ar=False)
        # Simulate an upstream Arabic mismatch in Book 1 Hadith 5 (sequential #15)
        ara["hadiths"][14]["text"] = "مَتْنٌ مُخْتَلِفٌ تَمَامًا عَنِ الْحَدِيثِ الْأَصْلِيِّ"
        _, hadiths, _ = importer.build_verified_sahih_muslim_dataset(
            ahmedbaset_payload=ab,
            info_payload=info,
            ara_payload=ara,
            fra_payload=fra,
            sunnah_books={},
            sunnah_intro_arabic=[],
            raw_hashes=("a" * 64, "b" * 64, "c" * 64, "d" * 64),
        )
        # Book 1 Hadith 5 (#15) must reject the misaligned French translation while keeping verbatim Arabic
        self.assertIsNone(hadiths[14].text_fr)
        self.assertIsNone(hadiths[14].source_fr)
        self.assertEqual(hadiths[14].text_ar, "حَدَّثَنَا فُلَانٌ بِالتَّشْكِيلِ")
        # Neighboring aligned entry (#16) keeps its verified French translation
        self.assertEqual(hadiths[15].text_fr, "Traduction authentique #16")

    def test_applies_verified_hadeethenc_supplements_only_when_french_missing(self) -> None:
        ab, info, ara, fra = _build_synthetic_payloads(total=7420, corrupt_ar=False)
        # Entry #50 (Book 1, Hadith 40) is untranslated in synthetic fra payload;
        # Entry #16 (Book 1, Hadith 6) already has a verified fawazahmed0 French translation.
        _, hadiths, audit = importer.build_verified_sahih_muslim_dataset(
            ahmedbaset_payload=ab,
            info_payload=info,
            ara_payload=ara,
            fra_payload=fra,
            sunnah_books={},
            sunnah_intro_arabic=[],
            raw_hashes=("a" * 64, "b" * 64, "c" * 64, "d" * 64),
            hadeethenc_supplements={
                (1, 40): ("Traduction humaine HadeethEnc vérifiée.", "HadeethEnc.com (ID #3104)"),
                (1, 6): ("Ne doit pas écraser fawazahmed0", "HadeethEnc.com (ID #9999)"),
            },
        )
        self.assertEqual(hadiths[49].text_fr, "Traduction humaine HadeethEnc vérifiée.")
        self.assertEqual(hadiths[49].source_fr, "HadeethEnc.com (ID #3104)")
        self.assertEqual(hadiths[15].text_fr, "Traduction authentique #16")
        self.assertEqual(hadiths[15].source_fr, importer.SOURCE_FR_LABEL)
        self.assertEqual(audit.hadiths_arabic_only, 0)


if __name__ == "__main__":
    unittest.main()
