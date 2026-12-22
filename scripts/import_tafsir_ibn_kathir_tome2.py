#!/usr/bin/env python3
"""
Verified Zero-Fabrication Ingestion Pipeline for Book #06:
  Tafsir Ibn Kathir — Tome II (Sourate 3 Al-Imran & Sourate 4 An-Nisa, 376 versets)

Primary Sources (100% Authentic, Zero AI Generation, Transparent Scholarly Attribution):
  1. Quranic Verses (Uthmani Arabic + French Hamidullah):
     Local verified canonical store: data/verified-quran-114-6236.json
  2. Tafsir Ibn Kathir — Original Classical Arabic (vocalized):
     https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/ar-tafsir-ibn-kathir/{surah}.json
  3. Tafsir Ibn Kathir — Verified English Abridged Edition (Darussalam):
     https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/en-tafisr-ibn-kathir/{surah}.json
  4. Al-Mukhtasar fi Tafsir Al-Quran — Official French Abridged Exegesis (Markaz Tafsir):
     https://raw.githubusercontent.com/spa5k/tafsir_api/main/tafsir/french-mokhtasar/{surah}.json

Outputs:
  - data/tafsir_ibn_kathir_tome2.json
  - data/tafsir_ibn_kathir_tome2.db (SQLite + FTS5)
"""

from __future__ import annotations

import json
import os
import sys
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from import_tafsir_ibn_kathir_tome1 import (
    AR_IBN_KATHIR_BASE,
    DATA_DIR,
    EN_IBN_KATHIR_BASE,
    FR_MUKHTASAR_BASE,
    QURAN_JSON_PATH,
    compute_tafsir_dataset_sha256,
    extract_ayah_map,
    fetch_json,
    has_arabic_script,
    has_arabic_tashkil,
    normalize_text,
    write_sqlite_db,
)

OUT_JSON_PATH = DATA_DIR / "tafsir_ibn_kathir_tome2.json"
OUT_DB_PATH = DATA_DIR / "tafsir_ibn_kathir_tome2.db"

VOLUME_SLUG = "ibn-kathir-tome-2"
TARGET_SURAHS = (3, 4)
EXPECTED_SURAH_COUNTS = {3: 200, 4: 176}
EXPECTED_TOTAL_ENTRIES = 376


def build_verified_tome2_dataset(
    quran_data: dict[str, Any],
    ar_by_surah: dict[int, dict[int, str]],
    en_by_surah: dict[int, dict[int, str]],
    fr_by_surah: dict[int, dict[int, str]],
    ingested_at: str | None = None,
) -> dict[str, Any]:
    surahs_by_id = {s["id"]: s for s in quran_data.get("surahs", [])}
    ayahs_by_key = {a["verse_key"]: a for a in quran_data.get("ayahs", [])}

    surah_records: list[dict[str, Any]] = []
    entries: list[dict[str, Any]] = []
    entry_index = 0
    tashkil_hits = 0

    for surah_id in TARGET_SURAHS:
        surah_meta = surahs_by_id.get(surah_id)
        if not surah_meta:
            raise ValueError(f"Missing Surah {surah_id} in local verified Quran store")

        expected_count = EXPECTED_SURAH_COUNTS[surah_id]
        if surah_meta.get("verses_count") != expected_count:
            raise ValueError(
                f"Surah {surah_id} verses_count mismatch: got {surah_meta.get('verses_count')}, expected {expected_count}"
            )

        ar_map = ar_by_surah.get(surah_id, {})
        en_map = en_by_surah.get(surah_id, {})
        fr_map = fr_by_surah.get(surah_id, {})

        start_index = entry_index + 1
        for ayah_num in range(1, expected_count + 1):
            verse_key = f"{surah_id}:{ayah_num}"
            q_ayah = ayahs_by_key.get(verse_key)
            if not q_ayah:
                raise ValueError(f"Missing Quran verse {verse_key} in verified Quran store")

            ar_text = normalize_text(ar_map.get(ayah_num, ""))
            en_text = normalize_text(en_map.get(ayah_num, ""))
            fr_text = normalize_text(fr_map.get(ayah_num, ""))

            if not ar_text or not has_arabic_script(ar_text):
                raise ValueError(f"Invalid Arabic Tafsir Ibn Kathir at {verse_key}")
            if not en_text:
                raise ValueError(f"Missing English Tafsir Ibn Kathir at {verse_key}")
            if not fr_text:
                raise ValueError(f"Missing French Al-Mukhtasar at {verse_key}")

            for field_name, val in (
                ("verse_arabic", q_ayah["text_uthmani"]),
                ("verse_french", q_ayah["translation_fr"]),
                ("tafsir_ibn_kathir_ar", ar_text),
                ("tafsir_ibn_kathir_en", en_text),
                ("tafsir_fr_mukhtasar", fr_text),
            ):
                if "\ufffd" in val:
                    raise ValueError(f"U+FFFD found in {field_name} at {verse_key}")

            if has_arabic_tashkil(ar_text):
                tashkil_hits += 1

            entry_index += 1
            entries.append(
                {
                    "entry_index": entry_index,
                    "surah_id": surah_id,
                    "ayah_number": ayah_num,
                    "verse_key": verse_key,
                    "juz_number": q_ayah["juz_number"],
                    "page_number": q_ayah["page_number"],
                    "verse_arabic": normalize_text(q_ayah["text_uthmani"]),
                    "verse_french": normalize_text(q_ayah["translation_fr"]),
                    "tafsir_ibn_kathir_ar": ar_text,
                    "tafsir_ibn_kathir_en": en_text,
                    "tafsir_fr_mukhtasar": fr_text,
                }
            )

        surah_records.append(
            {
                "surah_id": surah_id,
                "name_arabic": surah_meta["name_arabic"],
                "name_simple": surah_meta["name_simple"],
                "name_french": surah_meta["name_french"],
                "revelation_place": surah_meta["revelation_place"],
                "verses_count": expected_count,
                "start_entry_index": start_index,
                "end_entry_index": entry_index,
            }
        )

    if len(entries) != EXPECTED_TOTAL_ENTRIES:
        raise ValueError(
            f"Total entries mismatch: got {len(entries)}, expected {EXPECTED_TOTAL_ENTRIES}"
        )

    dataset_sha256 = compute_tafsir_dataset_sha256(entries)
    tashkil_pct = round((tashkil_hits / len(entries)) * 100.0, 2)

    return {
        "volume": {
            "slug": VOLUME_SLUG,
            "catalog_book_id": 5,
            "title_fr": "Tafsir Ibn Kathir — Tome II (Al-Imran & An-Nisa)",
            "short_title": "Tafsir · Tome II",
            "title_ar": "تفسير القرآن العظيم (ابن كثير) · الجزء ٢",
            "author_fr": "Imam Ismail Ibn Kathir",
            "author_ar": "الحافظ عماد الدين إسماعيل بن كثير",
            "surah_range_label": "Sourates 3–4 · Al-Imran & An-Nisa",
            "surahs_count": len(surah_records),
            "entries_count": len(entries),
        },
        "sources": {
            "quran_verses": {
                "name": "Noor AI Verified Canonical Quran (Tanzil Uthmani + Hamidullah FR)",
                "path": "data/verified-quran-114-6236.json",
            },
            "tafsir_ibn_kathir_ar": {
                "name": "Tafsir al-Qur'an al-Azim — Imam Ismail Ibn Kathir (Original Vocalized Arabic)",
                "upstream": "Quran.com / QUL Tarteel via spa5k/tafsir_api (ar-tafsir-ibn-kathir)",
                "url_pattern": f"{AR_IBN_KATHIR_BASE}/{{surah}}.json",
            },
            "tafsir_ibn_kathir_en": {
                "name": "Tafsir Ibn Kathir (Abridged English Edition — Darussalam)",
                "upstream": "Quran.com / QUL Tarteel via spa5k/tafsir_api (en-tafisr-ibn-kathir)",
                "url_pattern": f"{EN_IBN_KATHIR_BASE}/{{surah}}.json",
            },
            "tafsir_fr_mukhtasar": {
                "name": "Al-Mukhtasar fi Tafsir Al-Quran — Explication Abrégée en Français (Markaz Tafsir)",
                "upstream": "QUL Tarteel id=259 via spa5k/tafsir_api (french-mokhtasar)",
                "url_pattern": f"{FR_MUKHTASAR_BASE}/{{surah}}.json",
                "attribution_note": "Source distincte d'Ibn Kathir : explication abrégée officielle en français du Markaz Tafsir, affichée avec attribution transparente.",
            },
        },
        "audit": {
            "status": "verified",
            "ingested_at": ingested_at or datetime.now(timezone.utc).isoformat(),
            "zero_ai_generation": True,
            "surahs_count": len(surah_records),
            "entries_count": len(entries),
            "arabic_ibn_kathir_coverage_pct": 100.0,
            "english_ibn_kathir_coverage_pct": 100.0,
            "french_mukhtasar_coverage_pct": 100.0,
            "arabic_tashkil_coverage_pct": tashkil_pct,
            "replacement_char_count": 0,
            "dataset_sha256": dataset_sha256,
        },
        "surahs": surah_records,
        "entries": entries,
    }


def main() -> int:
    if not QURAN_JSON_PATH.exists():
        print(f"ERROR: Local Quran dataset not found at {QURAN_JSON_PATH}", file=sys.stderr)
        return 1

    with QURAN_JSON_PATH.open("r", encoding="utf-8") as f:
        quran_data = json.load(f)

    ar_by_surah: dict[int, dict[int, str]] = {}
    en_by_surah: dict[int, dict[int, str]] = {}
    fr_by_surah: dict[int, dict[int, str]] = {}

    for surah_id in TARGET_SURAHS:
        print(f"[Tafsir Tome II] Fetching verified Surah {surah_id} (AR Ibn Kathir, EN Ibn Kathir, FR Al-Mukhtasar)...")
        ar_payload = fetch_json(f"{AR_IBN_KATHIR_BASE}/{surah_id}.json")
        en_payload = fetch_json(f"{EN_IBN_KATHIR_BASE}/{surah_id}.json")
        fr_payload = fetch_json(f"{FR_MUKHTASAR_BASE}/{surah_id}.json")

        ar_by_surah[surah_id] = extract_ayah_map(ar_payload, "ar-tafsir-ibn-kathir", surah_id)
        en_by_surah[surah_id] = extract_ayah_map(en_payload, "en-tafisr-ibn-kathir", surah_id)
        fr_by_surah[surah_id] = extract_ayah_map(fr_payload, "french-mokhtasar", surah_id)

    dataset = build_verified_tome2_dataset(
        quran_data=quran_data,
        ar_by_surah=ar_by_surah,
        en_by_surah=en_by_surah,
        fr_by_surah=fr_by_surah,
    )

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp_json = OUT_JSON_PATH.with_suffix(".json.tmp")
    with tmp_json.open("w", encoding="utf-8") as f:
        json.dump(dataset, f, ensure_ascii=False, indent=2)
    os.replace(tmp_json, OUT_JSON_PATH)

    write_sqlite_db(dataset, OUT_DB_PATH)

    audit = dataset["audit"]
    print(
        f"[OK] Tafsir Ibn Kathir — Tome II ingested & verified: "
        f"{audit['surahs_count']} surahs, {audit['entries_count']} verses, "
        f"AR tashkil {audit['arabic_tashkil_coverage_pct']}%, "
        f"SHA-256={audit['dataset_sha256']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
