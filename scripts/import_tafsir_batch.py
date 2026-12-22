#!/usr/bin/env python3
"""
Verified Zero-Fabrication Batch Ingestion Pipeline for Tafsir Ibn Kathir Volumes:
  - Tome III (Book #07, id=6): Sourates 5–6  (Al-Ma'idah & Al-An'am, 285 versets)
  - Tome IV  (Book #08, id=7): Sourates 7–9  (Al-A'raf à At-Tawbah, 410 versets)
  - Tome V   (Book #09, id=8): Sourates 10–18 (Yunus à Al-Kahf, 886 versets)
  - Tome VI  (Book #10, id=9): Sourates 19–29 (Maryam à Al-Ankabut, 1,109 versets)

Primary Sources (100% Authentic, Zero AI Generation, Transparent Scholarly Attribution):
  1. Quranic Verses (Uthmani Arabic + French Hamidullah): data/verified-quran-114-6236.json
  2. Tafsir Ibn Kathir — Original Classical Arabic: spa5k/tafsir_api (ar-tafsir-ibn-kathir)
  3. Tafsir Ibn Kathir — English Abridged (Darussalam): spa5k/tafsir_api (en-tafisr-ibn-kathir)
  4. Al-Mukhtasar fi Tafsir Al-Quran — Official French Exegesis: spa5k/tafsir_api (french-mokhtasar)
"""

from __future__ import annotations

import json
import os
import sys
import time
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from import_tafsir_ibn_kathir_tome1 import (
    DATA_DIR,
    QURAN_JSON_PATH,
    compute_tafsir_dataset_sha256,
    extract_ayah_map,
    fetch_json,
    has_arabic_script,
    has_arabic_tashkil,
    normalize_text,
    write_sqlite_db,
)

JSDELIVR_BASE = "https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir"
GITHUB_RAW_BASE = "https://raw.githubusercontent.com/spa5k/tafsir_api/main/tafsir"


@dataclass(frozen=True)
class TafsirVolumeSpec:
    slug: str
    catalog_book_id: int
    file_stem: str
    title_fr: str
    short_title: str
    title_ar: str
    surah_range_label: str
    surah_ids: tuple[int, ...]


VOLUME_SPECS: dict[str, TafsirVolumeSpec] = {
    "ibn-kathir-tome-3": TafsirVolumeSpec(
        slug="ibn-kathir-tome-3",
        catalog_book_id=6,
        file_stem="tafsir_ibn_kathir_tome3",
        title_fr="Tafsir Ibn Kathir — Tome III (Al-Ma’idah & Al-An’am)",
        short_title="Tafsir · Tome III",
        title_ar="تفسير القرآن العظيم (ابن كثير) · الجزء ٣",
        surah_range_label="Sourates 5–6 · Al-Ma’idah & Al-An’am",
        surah_ids=(5, 6),
    ),
    "ibn-kathir-tome-4": TafsirVolumeSpec(
        slug="ibn-kathir-tome-4",
        catalog_book_id=7,
        file_stem="tafsir_ibn_kathir_tome4",
        title_fr="Tafsir Ibn Kathir — Tome IV (Al-A’raf à At-Tawbah)",
        short_title="Tafsir · Tome IV",
        title_ar="تفسير القرآن العظيم (ابن كثير) · الجزء ٤",
        surah_range_label="Sourates 7–9 · Al-A’raf à At-Tawbah",
        surah_ids=(7, 8, 9),
    ),
    "ibn-kathir-tome-5": TafsirVolumeSpec(
        slug="ibn-kathir-tome-5",
        catalog_book_id=8,
        file_stem="tafsir_ibn_kathir_tome5",
        title_fr="Tafsir Ibn Kathir — Tome V (Yunus à Al-Kahf)",
        short_title="Tafsir · Tome V",
        title_ar="تفسير القرآن العظيم (ابن كثير) · الجزء ٥",
        surah_range_label="Sourates 10–18 · Yunus à Al-Kahf",
        surah_ids=(10, 11, 12, 13, 14, 15, 16, 17, 18),
    ),
    "ibn-kathir-tome-6": TafsirVolumeSpec(
        slug="ibn-kathir-tome-6",
        catalog_book_id=9,
        file_stem="tafsir_ibn_kathir_tome6",
        title_fr="Tafsir Ibn Kathir — Tome VI (Maryam à Al-Ankabut)",
        short_title="Tafsir · Tome VI",
        title_ar="تفسير القرآن العظيم (ابن كثير) · الجزء ٦",
        surah_range_label="Sourates 19–29 · Maryam à Al-Ankabut",
        surah_ids=(19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29),
    ),
}


def fetch_tafsir_edition_surah(edition_slug: str, surah_id: int) -> Any:
    """Fetch verified tafsir surah JSON from jsDelivr with automatic GitHub raw fallback."""
    urls = [
        f"{JSDELIVR_BASE}/{edition_slug}/{surah_id}.json",
        f"{GITHUB_RAW_BASE}/{edition_slug}/{surah_id}.json",
    ]
    last_err: Exception | None = None
    for url in urls:
        for attempt in range(2):
            try:
                return fetch_json(url, timeout=30)
            except Exception as exc:
                last_err = exc
                time.sleep(0.4 * (attempt + 1))
    raise RuntimeError(
        f"Failed to fetch verified edition {edition_slug} surah {surah_id}: {last_err}"
    )


def build_verified_volume_dataset(
    spec: TafsirVolumeSpec,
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

    for surah_id in spec.surah_ids:
        surah_meta = surahs_by_id.get(surah_id)
        if not surah_meta:
            raise ValueError(f"Missing Surah {surah_id} in local verified Quran store")

        expected_count = int(surah_meta["verses_count"])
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

    dataset_sha256 = compute_tafsir_dataset_sha256(entries)
    tashkil_pct = round((tashkil_hits / len(entries)) * 100.0, 2)

    return {
        "volume": {
            "slug": spec.slug,
            "catalog_book_id": spec.catalog_book_id,
            "title_fr": spec.title_fr,
            "short_title": spec.short_title,
            "title_ar": spec.title_ar,
            "author_fr": "Imam Ismail Ibn Kathir",
            "author_ar": "الحافظ عماد الدين إسماعيل بن كثير",
            "surah_range_label": spec.surah_range_label,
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
                "url_pattern": f"{JSDELIVR_BASE}/ar-tafsir-ibn-kathir/{{surah}}.json",
            },
            "tafsir_ibn_kathir_en": {
                "name": "Tafsir Ibn Kathir (Abridged English Edition — Darussalam)",
                "upstream": "Quran.com / QUL Tarteel via spa5k/tafsir_api (en-tafisr-ibn-kathir)",
                "url_pattern": f"{JSDELIVR_BASE}/en-tafisr-ibn-kathir/{{surah}}.json",
            },
            "tafsir_fr_mukhtasar": {
                "name": "Al-Mukhtasar fi Tafsir Al-Quran — Explication Abrégée en Français (Markaz Tafsir)",
                "upstream": "QUL Tarteel id=259 via spa5k/tafsir_api (french-mokhtasar)",
                "url_pattern": f"{GITHUB_RAW_BASE}/french-mokhtasar/{{surah}}.json",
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


def ingest_volume(slug: str, quran_data: dict[str, Any]) -> dict[str, Any]:
    spec = VOLUME_SPECS[slug]
    ar_by_surah: dict[int, dict[int, str]] = {}
    en_by_surah: dict[int, dict[int, str]] = {}
    fr_by_surah: dict[int, dict[int, str]] = {}

    for surah_id in spec.surah_ids:
        print(f"[{spec.short_title}] Fetching verified Surah {surah_id}...")
        ar_payload = fetch_tafsir_edition_surah("ar-tafsir-ibn-kathir", surah_id)
        en_payload = fetch_tafsir_edition_surah("en-tafisr-ibn-kathir", surah_id)
        fr_payload = fetch_tafsir_edition_surah("french-mokhtasar", surah_id)

        ar_by_surah[surah_id] = extract_ayah_map(ar_payload, "ar-tafsir-ibn-kathir", surah_id)
        en_by_surah[surah_id] = extract_ayah_map(en_payload, "en-tafisr-ibn-kathir", surah_id)
        fr_by_surah[surah_id] = extract_ayah_map(fr_payload, "french-mokhtasar", surah_id)

    dataset = build_verified_volume_dataset(
        spec=spec,
        quran_data=quran_data,
        ar_by_surah=ar_by_surah,
        en_by_surah=en_by_surah,
        fr_by_surah=fr_by_surah,
    )

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    out_json = DATA_DIR / f"{spec.file_stem}.json"
    out_db = DATA_DIR / f"{spec.file_stem}.db"

    tmp_json = out_json.with_suffix(".json.tmp")
    with tmp_json.open("w", encoding="utf-8") as f:
        json.dump(dataset, f, ensure_ascii=False, indent=2)
    os.replace(tmp_json, out_json)

    write_sqlite_db(dataset, out_db)

    audit = dataset["audit"]
    print(
        f"[OK] {spec.title_fr}: {audit['surahs_count']} surahs, "
        f"{audit['entries_count']} verses, AR tashkil {audit['arabic_tashkil_coverage_pct']}%, "
        f"SHA-256={audit['dataset_sha256']}"
    )
    return dataset


def main(argv: list[str]) -> int:
    targets = argv[1:] if len(argv) > 1 else [
        "ibn-kathir-tome-3",
        "ibn-kathir-tome-4",
        "ibn-kathir-tome-5",
    ]
    for slug in targets:
        if slug not in VOLUME_SPECS:
            print(f"ERROR: Unknown Tafsir volume slug: {slug}", file=sys.stderr)
            return 1

    if not QURAN_JSON_PATH.exists():
        print(f"ERROR: Local Quran dataset not found at {QURAN_JSON_PATH}", file=sys.stderr)
        return 1

    with QURAN_JSON_PATH.open("r", encoding="utf-8") as f:
        quran_data = json.load(f)

    for slug in targets:
        ingest_volume(slug, quran_data)

    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
