import json
import tempfile
import unittest
from pathlib import Path

import import_nawawi40 as importer


def _make_sample_payloads(count: int = 42, misalign_index: int | None = None):
    ab_hadiths = []
    ara_hadiths = []
    fra_hadiths = []
    for i in range(1, count + 1):
        ar_text = f"عَنْ عُمَرَ بْنِ الْخَطَّابِ رَضِيَ اللَّهُ عَنْهُ قَالَ سَمِعْتُ رَسُولَ اللَّهِ صَلَّى اللَّهُ عَلَيْهِ وَسَلَّمَ يَقُولُ إِنَّمَا الْأَعْمَالُ بِالنِّيَّاتِ رَقَم {i}"
        ab_hadiths.append(
            {
                "id": i,
                "idInBook": i,
                "chapterId": 0,
                "bookId": 10,
                "arabic": ar_text,
                "english": {
                    "narrator": f"Narrated Companion {i}:",
                    "text": f"Actions are by intentions #{i}.",
                },
            }
        )
        ara_text = (
            "حَدِيثٌ مُخْتَلِفٌ تَمَامًا لَا يُطَابِقُ النَّصَّ الْأَصْلِيَّ أَبَدًا"
            if misalign_index == i
            else ar_text
        )
        ara_hadiths.append({"hadithnumber": i, "text": ara_text, "grades": []})
        fra_hadiths.append(
            {
                "hadithnumber": i,
                "text": f"Selon le Compagnon {i} : Les actes ne valent que par les intentions #{i}.",
                "grades": [],
            }
        )
    return (
        {"hadiths": ab_hadiths},
        {"hadiths": ara_hadiths},
        {"hadiths": fra_hadiths},
    )


class TestNawawi40Importer(unittest.TestCase):
    def test_whitelist_rejects_untrusted_hosts_and_http(self):
        importer.assert_whitelisted_url(importer.SOURCE_AHMEDBASET_NAWAWI_URL)
        importer.assert_whitelisted_url(importer.SOURCE_FRA_URL)
        importer.assert_whitelisted_url(importer.SOURCE_SUNNAH_INDEX_URL)
        with self.assertRaises(importer.IngestionIntegrityError):
            importer.assert_whitelisted_url("http://sunnah.com/nawawi40")
        with self.assertRaises(importer.IngestionIntegrityError):
            importer.assert_whitelisted_url("https://evil.example.com/nawawi.json")

    def test_rejects_utf8_replacement_corruption(self):
        with self.assertRaises(importer.IngestionIntegrityError):
            importer.assert_clean_utf8_text("Texte corrompu \ufffd ici", "test")

    def test_builds_42_hadiths_atomic_json_and_sqlite_with_parity(self):
        ab, ara, fra = _make_sample_payloads(42)
        book_meta, chapters, hadiths, audit = importer.build_verified_nawawi_dataset(
            ab_payload=ab,
            ara_payload=ara,
            fra_payload=fra,
            sunnah_arabic_block_count=42,
            raw_hashes={"ahmedbaset": "a", "info": "", "ara": "b", "fra": "c"},
        )
        self.assertEqual(len(chapters), 1)
        self.assertEqual(len(hadiths), 42)
        self.assertEqual(audit.hadiths_with_french, 42)
        self.assertEqual(audit.tashkil_verified_count, 42)
        self.assertEqual(audit.sunnah_cross_verified_books, 1)
        self.assertTrue(audit.zero_ai_generation)

        with tempfile.TemporaryDirectory() as tmpdir:
            out = Path(tmpdir)
            json_path = out / "nawawi40.json"
            db_path = out / "nawawi40.db"
            importer.write_atomic_json(json_path, book_meta, chapters, hadiths, audit)
            importer.write_atomic_sqlite(db_path, book_meta, chapters, hadiths, audit)
            importer.verify_sqlite_parity(db_path, hadiths, audit.dataset_sha256)

            loaded = json.loads(json_path.read_text(encoding="utf-8"))
            self.assertEqual(loaded["audit"]["dataset_sha256"], audit.dataset_sha256)
            self.assertEqual(len(loaded["hadiths"]), 42)

    def test_quarantines_misaligned_french_entry(self):
        ab, ara, fra = _make_sample_payloads(42, misalign_index=12)
        _, _, hadiths, audit = importer.build_verified_nawawi_dataset(
            ab_payload=ab,
            ara_payload=ara,
            fra_payload=fra,
            sunnah_arabic_block_count=42,
            raw_hashes={"ahmedbaset": "a", "info": "", "ara": "b", "fra": "c"},
        )
        self.assertIsNone(hadiths[11].text_fr)
        self.assertEqual(audit.hadiths_with_french, 41)
        self.assertEqual(audit.untranslated_french_references, ["1:12"])


if __name__ == "__main__":
    unittest.main()
