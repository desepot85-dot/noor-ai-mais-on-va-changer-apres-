#!/usr/bin/env python3
"""Unit tests for Hisn Al-Muslim verified ingestion pipeline."""

from __future__ import annotations

import unittest

from import_hisn_al_muslim import (
    HISN_VOLUMES,
    build_verified_hisn_dataset,
    compute_hisn_dataset_sha256,
    detect_repeat_count,
    parse_kiwifu_markdown,
)


class HisnImporterTests(unittest.TestCase):
    def test_volume_partition_covers_exact_133_chapters_without_overlap(self) -> None:
        all_ids = [cid for v in HISN_VOLUMES for cid in v["chapter_ids"]]
        self.assertEqual(len(HISN_VOLUMES), 6)
        self.assertEqual(len(all_ids), 133)
        self.assertEqual(set(all_ids), set(range(1, 134)))

    def test_detect_repeat_count(self) -> None:
        self.assertEqual(detect_repeat_count("سُبْحَانَ اللهِ (ثَلَاثَ مَرَّاتٍ)", "Gloire à Allah (trois fois)."), 3)
        self.assertEqual(detect_repeat_count("أَسْتَغْفِرُ اللهَ", "Je demande pardon à Allah (100 fois)."), 100)
        self.assertEqual(detect_repeat_count("الحَمْدُ لِلَّهِ", "Louange à Allah."), 1)

    def test_parse_and_build_mini_133_chapters(self) -> None:
        md_parts = ["# Hisn\n"]
        asellam = {}
        num = 1
        for cid in range(1, 134):
            md_parts.append(
                f"## {cid}. Chapitre {cid}\n\n"
                f"**{num}.**\n\n"
                f"> «سُبْحَانَ اللهِ وَبِحَمْدِهِ».\n\n"
                f"*Subḥāna Llāhi wa bi-ḥamdihi.*\n\n"
                f"Gloire et louange à Allah.\n\n"
                f"— *Al-Bukhârî {cid}*\n"
            )
            num += 1
            asellam[f"باب {cid}"] = {
                "Adhkar": [{"Text": "سُبْحَانَ اللهِ", "Count": 1, "Reference": f"البخاري {cid}"}]
            }
        chapters = parse_kiwifu_markdown("\n".join(md_parts), asellam)
        ds = build_verified_hisn_dataset(chapters, ingested_at="2026-01-01T00:00:00+00:00")
        self.assertTrue(ds["audit"]["zero_ai_generation"])
        self.assertEqual(ds["audit"]["chapters_count"], 133)
        self.assertEqual(ds["audit"]["entries_count"], 133)
        self.assertEqual(
            ds["audit"]["dataset_sha256"],
            compute_hisn_dataset_sha256(ds["entries"]),
        )


if __name__ == "__main__":
    unittest.main()
