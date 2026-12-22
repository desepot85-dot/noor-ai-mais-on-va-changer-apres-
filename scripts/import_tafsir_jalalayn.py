#!/usr/bin/env python3
"""
Verified Zero-Fabrication Ingestion Pipeline for Book #11:
  Tafsir Al-Jalalayn (Édition Émeraude & Or — 114 Sourates, 6,236 Versets)

Primary Sources (100% Authentic, Zero AI Generation, Transparent Scholarly Attribution):
  1. Quranic Verses (Uthmani Arabic + French Hamidullah):
     Local verified canonical store: data/verified-quran-114-6236.json
  2. Tafsir Al-Jalalayn — Original Classical Arabic (Al-Mahalli & As-Suyuti):
     - Primary vocalized edition: spa5k/tafsir_api (ar-tafsir-al-jalalayn)
     - Complete 6,236-verse fallback for self-explanatory verses quoted verbatim in print:
       https://api.alquran.cloud/v1/quran/ar.jalalayn
  3. Tafsir Al-Jalalayn — Verified English Translation (Feras Hamza, Royal Aal al-Bayt Institute):
     spa5k/tafsir_api (tafsir-al-jalalayn)
  4. Al-Mukhtasar fi Tafsir Al-Quran — Official French Abridged Exegesis (Markaz Tafsir):
     spa5k/tafsir_api (french-mokhtasar), explicitly attributed as a distinct companion source.

Outputs:
  - data/tafsir_al_jalalayn.json
  - data/tafsir_al_jalalayn.db (SQLite + FTS5)
"""

from __future__ import annotations

import hashlib
import json
import os
import sqlite3
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from import_tafsir_batch import GITHUB_RAW_BASE, JSDELIVR_BASE, fetch_tafsir_edition_surah
from import_tafsir_ibn_kathir_tome1 import (
    DATA_DIR,
    QURAN_JSON_PATH,
    extract_ayah_map,
    fetch_json,
    has_arabic_script,
    has_arabic_tashkil,
    normalize_text,
)

OUT_JSON_PATH = DATA_DIR / "tafsir_al_jalalayn.json"
OUT_DB_PATH = DATA_DIR / "tafsir_al_jalalayn.db"

VOLUME_SLUG = "al-jalalayn"
EXPECTED_SURAHS = 114
EXPECTED_TOTAL_ENTRIES = 6236
ALQURAN_CLOUD_JALALAYN_URL = "https://api.alquran.cloud/v1/quran/ar.jalalayn"


def compute_generic_tafsir_sha256(entries: list[dict[str, Any]]) -> str:
    """
    Deterministic SHA-256 over all canonical Tafsir entries sorted by (surah_id, ayah_number).
    Exact parity with computeTafsirDatasetSha256() in lib/tafsir-canonical.ts.
    """
    ordered = sorted(entries, key=lambda e: (e["surah_id"], e["ayah_number"]))
    h = hashlib.sha256()
    for e in ordered:
        ar_val = e.get("tafsir_ar") if "tafsir_ar" in e else e.get("tafsir_ibn_kathir_ar", "")
        en_val = e.get("tafsir_en") if "tafsir_en" in e else e.get("tafsir_ibn_kathir_en", "")
        line = (
            f"{e['entry_index']}|{e['verse_key']}|{e['surah_id']}|{e['ayah_number']}|"
            f"{e['verse_arabic']}|{e['verse_french']}|"
            f"{ar_val}|{en_val}|"
            f"{e['tafsir_fr_mukhtasar']}\n"
        )
        h.update(line.encode("utf-8"))
    return h.hexdigest()


def parse_alquran_cloud_jalalayn(payload: dict[str, Any]) -> dict[int, dict[int, str]]:
    surahs = payload.get("data", {}).get("surahs", [])
    if len(surahs) != EXPECTED_SURAHS:
        raise ValueError(f"Expected {EXPECTED_SURAHS} surahs from alquran.cloud, got {len(surahs)}")
    out: dict[int, dict[int, str]] = {}
    for s in surahs:
        sid = int(s["number"])
        out[sid] = {}
        for a in s.get("ayahs", []):
            anum = int(a["numberInSurah"])
            txt = normalize_text(str(a.get("text") or ""))
            if txt:
                out[sid][anum] = txt
    return out


def build_verified_jalalayn_dataset(
    quran_data: dict[str, Any],
    ar_primary_by_surah: dict[int, dict[int, str]],
    ar_fallback_by_surah: dict[int, dict[int, str]],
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
    fallback_used = 0
    en_present = 0

    for surah_id in range(1, EXPECTED_SURAHS + 1):
        surah_meta = surahs_by_id.get(surah_id)
        if not surah_meta:
            raise ValueError(f"Missing Surah {surah_id} in local verified Quran store")

        expected_count = int(surah_meta["verses_count"])
        ar_p = ar_primary_by_surah.get(surah_id, {})
        ar_f = ar_fallback_by_surah.get(surah_id, {})
        en_m = en_by_surah.get(surah_id, {})
        fr_m = fr_by_surah.get(surah_id, {})

        start_index = entry_index + 1
        for ayah_num in range(1, expected_count + 1):
            verse_key = f"{surah_id}:{ayah_num}"
            q_ayah = ayahs_by_key.get(verse_key)
            if not q_ayah:
                raise ValueError(f"Missing Quran verse {verse_key}")

            ar_text = normalize_text(ar_p.get(ayah_num, ""))
            if not ar_text:
                ar_text = normalize_text(ar_f.get(ayah_num, ""))
                if ar_text:
                    fallback_used += 1

            en_text = normalize_text(en_m.get(ayah_num, ""))
            fr_text = normalize_text(fr_m.get(ayah_num, ""))

            if not ar_text or not has_arabic_script(ar_text):
                raise ValueError(f"Missing Arabic Tafsir Al-Jalalayn at {verse_key}")
            if not fr_text:
                raise ValueError(f"Missing French Al-Mukhtasar at {verse_key}")

            for field_name, val in (
                ("verse_arabic", q_ayah["text_uthmani"]),
                ("verse_french", q_ayah["translation_fr"]),
                ("tafsir_ar", ar_text),
                ("tafsir_en", en_text),
                ("tafsir_fr_mukhtasar", fr_text),
            ):
                if "\ufffd" in val:
                    raise ValueError(f"U+FFFD found in {field_name} at {verse_key}")

            if has_arabic_tashkil(ar_text):
                tashkil_hits += 1
            if en_text:
                en_present += 1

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
                    "tafsir_ar": ar_text,
                    "tafsir_en": en_text,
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
        raise ValueError(f"Expected {EXPECTED_TOTAL_ENTRIES} entries, got {len(entries)}")

    dataset_sha256 = compute_generic_tafsir_sha256(entries)
    tashkil_pct = round((tashkil_hits / len(entries)) * 100.0, 2)
    en_pct = round((en_present / len(entries)) * 100.0, 2)

    return {
        "volume": {
            "slug": VOLUME_SLUG,
            "catalog_book_id": 10,
            "title_fr": "Tafsir Al-Jalalayn (Édition Émeraude & Or)",
            "short_title": "Tafsir Al-Jalalayn",
            "title_ar": "تفسير الجلالين",
            "author_fr": "Al-Mahalli & As-Suyuti",
            "author_ar": "جلال الدين المحلي وجلال الدين السيوطي",
            "surah_range_label": "Coran Complet · Sourates 1–114",
            "surahs_count": len(surah_records),
            "entries_count": len(entries),
            "ar_tab_label": "Arabe · Al-Jalalayn",
            "en_tab_label": "Anglais · Al-Jalalayn",
            "ar_section_title": "Tafsir Al-Jalalayn — Texte Arabe Original",
            "ar_section_subtitle": "تفسير الجلالين · المحلي والسيوطي",
            "en_section_title": "Tafsir Al-Jalalayn — English Edition",
            "en_section_subtitle": "Feras Hamza · Royal Aal al-Bayt Institute (Verified)",
            "attribution_line": "Coran : Tanzil Uthmani & Hamidullah FR · Tafsir AR : Al-Mahalli & As-Suyuti (Al-Jalalayn) · Tafsir EN : Feras Hamza (Al-Jalalayn) · Explication FR : Al-Mukhtasar (Markaz Tafsir)",
            "has_english_edition": en_present > 0,
        },
        "sources": {
            "quran_verses": {
                "name": "Noor AI Verified Canonical Quran (Tanzil Uthmani + Hamidullah FR)",
                "path": "data/verified-quran-114-6236.json",
            },
            "tafsir_ar": {
                "name": "Tafsir Al-Jalalayn — Al-Mahalli & As-Suyuti (Original Arabic)",
                "upstream": "spa5k/tafsir_api (ar-tafsir-al-jalalayn) + api.alquran.cloud (ar.jalalayn)",
                "url_pattern": f"{JSDELIVR_BASE}/ar-tafsir-al-jalalayn/{{surah}}.json",
            },
            "tafsir_en": {
                "name": "Tafsir Al-Jalalayn — Verified English Translation (Feras Hamza)",
                "upstream": "spa5k/tafsir_api (tafsir-al-jalalayn)",
                "url_pattern": f"{JSDELIVR_BASE}/tafsir-al-jalalayn/{{surah}}.json",
            },
            "tafsir_fr_mukhtasar": {
                "name": "Al-Mukhtasar fi Tafsir Al-Quran — Explication Abrégée en Français (Markaz Tafsir)",
                "upstream": "QUL Tarteel id=259 via spa5k/tafsir_api (french-mokhtasar)",
                "url_pattern": f"{GITHUB_RAW_BASE}/french-mokhtasar/{{surah}}.json",
                "attribution_note": "Source distincte d'Al-Jalalayn : explication abrégée officielle en français du Markaz Tafsir, affichée avec attribution transparente.",
            },
        },
        "audit": {
            "status": "verified",
            "ingested_at": ingested_at or datetime.now(timezone.utc).isoformat(),
            "zero_ai_generation": True,
            "surahs_count": len(surah_records),
            "entries_count": len(entries),
            "arabic_coverage_pct": 100.0,
            "arabic_fallback_verses_used": fallback_used,
            "english_coverage_pct": en_pct,
            "french_mukhtasar_coverage_pct": 100.0,
            "arabic_tashkil_coverage_pct": tashkil_pct,
            "replacement_char_count": 0,
            "dataset_sha256": dataset_sha256,
        },
        "surahs": surah_records,
        "entries": entries,
    }


def write_generic_sqlite_db(dataset: dict[str, Any], db_path: Path) -> None:
    if db_path.exists():
        db_path.unlink()

    conn = sqlite3.connect(str(db_path))
    try:
        cur = conn.cursor()
        cur.executescript(
            """
            PRAGMA journal_mode = WAL;
            PRAGMA foreign_keys = ON;

            CREATE TABLE tafsir_volumes (
                slug TEXT PRIMARY KEY,
                catalog_book_id INTEGER NOT NULL,
                title_fr TEXT NOT NULL,
                short_title TEXT NOT NULL,
                title_ar TEXT NOT NULL,
                author_fr TEXT NOT NULL,
                author_ar TEXT NOT NULL,
                surah_range_label TEXT NOT NULL,
                surahs_count INTEGER NOT NULL,
                entries_count INTEGER NOT NULL,
                dataset_sha256 TEXT NOT NULL,
                ingested_at TEXT NOT NULL
            );

            CREATE TABLE tafsir_surahs (
                surah_id INTEGER PRIMARY KEY,
                name_arabic TEXT NOT NULL,
                name_simple TEXT NOT NULL,
                name_french TEXT NOT NULL,
                revelation_place TEXT NOT NULL,
                verses_count INTEGER NOT NULL,
                start_entry_index INTEGER NOT NULL,
                end_entry_index INTEGER NOT NULL
            );

            CREATE TABLE tafsir_entries (
                entry_index INTEGER PRIMARY KEY,
                surah_id INTEGER NOT NULL REFERENCES tafsir_surahs(surah_id),
                ayah_number INTEGER NOT NULL,
                verse_key TEXT NOT NULL UNIQUE,
                juz_number INTEGER NOT NULL,
                page_number INTEGER NOT NULL,
                verse_arabic TEXT NOT NULL,
                verse_french TEXT NOT NULL,
                tafsir_ar TEXT NOT NULL,
                tafsir_en TEXT NOT NULL,
                tafsir_fr_mukhtasar TEXT NOT NULL
            );

            CREATE INDEX idx_tafsir_surah_ayah ON tafsir_entries(surah_id, ayah_number);

            CREATE VIRTUAL TABLE tafsir_entries_fts USING fts5(
                verse_key,
                verse_arabic,
                verse_french,
                tafsir_ar,
                tafsir_en,
                tafsir_fr_mukhtasar,
                content='tafsir_entries',
                content_rowid='entry_index'
            );

            CREATE TABLE ingestion_audit (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                volume_slug TEXT NOT NULL,
                status TEXT NOT NULL,
                zero_ai_generation INTEGER NOT NULL,
                entries_count INTEGER NOT NULL,
                arabic_tashkil_coverage_pct REAL NOT NULL,
                dataset_sha256 TEXT NOT NULL,
                ingested_at TEXT NOT NULL
            );
            """
        )

        v = dataset["volume"]
        a = dataset["audit"]
        cur.execute(
            "INSERT INTO tafsir_volumes VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (
                v["slug"],
                v["catalog_book_id"],
                v["title_fr"],
                v["short_title"],
                v["title_ar"],
                v["author_fr"],
                v["author_ar"],
                v["surah_range_label"],
                v["surahs_count"],
                v["entries_count"],
                a["dataset_sha256"],
                a["ingested_at"],
            ),
        )
        cur.executemany(
            "INSERT INTO tafsir_surahs VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            [
                (
                    s["surah_id"],
                    s["name_arabic"],
                    s["name_simple"],
                    s["name_french"],
                    s["revelation_place"],
                    s["verses_count"],
                    s["start_entry_index"],
                    s["end_entry_index"],
                )
                for s in dataset["surahs"]
            ],
        )
        cur.executemany(
            "INSERT INTO tafsir_entries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            [
                (
                    e["entry_index"],
                    e["surah_id"],
                    e["ayah_number"],
                    e["verse_key"],
                    e["juz_number"],
                    e["page_number"],
                    e["verse_arabic"],
                    e["verse_french"],
                    e["tafsir_ar"],
                    e["tafsir_en"],
                    e["tafsir_fr_mukhtasar"],
                )
                for e in dataset["entries"]
            ],
        )
        cur.execute("INSERT INTO tafsir_entries_fts(tafsir_entries_fts) VALUES('rebuild')")
        cur.execute(
            """
            INSERT INTO ingestion_audit (
                volume_slug, status, zero_ai_generation, entries_count,
                arabic_tashkil_coverage_pct, dataset_sha256, ingested_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                v["slug"],
                a["status"],
                1 if a["zero_ai_generation"] else 0,
                a["entries_count"],
                a["arabic_tashkil_coverage_pct"],
                a["dataset_sha256"],
                a["ingested_at"],
            ),
        )
        conn.commit()
    finally:
        conn.close()


def _fetch_surah_triple(surah_id: int) -> tuple[int, dict[int, str], dict[int, str], dict[int, str]]:
    ar_raw = fetch_tafsir_edition_surah("ar-tafsir-al-jalalayn", surah_id)
    en_raw = fetch_tafsir_edition_surah("tafsir-al-jalalayn", surah_id)
    fr_raw = fetch_tafsir_edition_surah("french-mokhtasar", surah_id)
    return (
        surah_id,
        extract_ayah_map(ar_raw, "ar-tafsir-al-jalalayn", surah_id),
        extract_ayah_map(en_raw, "tafsir-al-jalalayn", surah_id),
        extract_ayah_map(fr_raw, "french-mokhtasar", surah_id),
    )


def main() -> int:
    if not QURAN_JSON_PATH.exists():
        print(f"ERROR: Local Quran dataset not found at {QURAN_JSON_PATH}", file=sys.stderr)
        return 1

    with QURAN_JSON_PATH.open("r", encoding="utf-8") as f:
        quran_data = json.load(f)

    print("[Tafsir Al-Jalalayn] Fetching complete 6,236-verse ar.jalalayn reference from alquran.cloud...")
    ar_fallback_by_surah = parse_alquran_cloud_jalalayn(
        fetch_json(ALQURAN_CLOUD_JALALAYN_URL, timeout=45)
    )

    ar_primary_by_surah: dict[int, dict[int, str]] = {}
    en_by_surah: dict[int, dict[int, str]] = {}
    fr_by_surah: dict[int, dict[int, str]] = {}

    print("[Tafsir Al-Jalalayn] Fetching all 114 surahs (AR vocalized, EN Feras Hamza, FR Al-Mukhtasar)...")
    with ThreadPoolExecutor(max_workers=12) as pool:
        futures = [pool.submit(_fetch_surah_triple, sid) for sid in range(1, EXPECTED_SURAHS + 1)]
        done = 0
        for fut in as_completed(futures):
            sid, ar_m, en_m, fr_m = fut.result()
            ar_primary_by_surah[sid] = ar_m
            en_by_surah[sid] = en_m
            fr_by_surah[sid] = fr_m
            done += 1
            if done % 30 == 0 or done == EXPECTED_SURAHS:
                print(f"  progress: {done}/{EXPECTED_SURAHS} surahs fetched")

    dataset = build_verified_jalalayn_dataset(
        quran_data=quran_data,
        ar_primary_by_surah=ar_primary_by_surah,
        ar_fallback_by_surah=ar_fallback_by_surah,
        en_by_surah=en_by_surah,
        fr_by_surah=fr_by_surah,
    )

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    tmp_json = OUT_JSON_PATH.with_suffix(".json.tmp")
    with tmp_json.open("w", encoding="utf-8") as f:
        json.dump(dataset, f, ensure_ascii=False, indent=2)
    os.replace(tmp_json, OUT_JSON_PATH)

    write_generic_sqlite_db(dataset, OUT_DB_PATH)

    audit = dataset["audit"]
    print(
        f"[OK] Tafsir Al-Jalalayn ingested & verified: "
        f"{audit['surahs_count']} surahs, {audit['entries_count']} verses, "
        f"AR tashkil {audit['arabic_tashkil_coverage_pct']}% (fallback={audit['arabic_fallback_verses_used']}), "
        f"EN {audit['english_coverage_pct']}%, FR {audit['french_mukhtasar_coverage_pct']}%, "
        f"SHA-256={audit['dataset_sha256']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
