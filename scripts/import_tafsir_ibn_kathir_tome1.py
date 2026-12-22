#!/usr/bin/env python3
"""
Verified Zero-Fabrication Ingestion Pipeline for Book #05:
  Tafsir Ibn Kathir — Tome I (Sourate 1 Al-Fatiha & Sourate 2 Al-Baqarah, 293 versets)

Primary Sources (100% Authentic, Zero AI Generation, Transparent Scholarly Attribution):
  1. Quranic Verses (Uthmani Arabic + French Hamidullah):
     Local verified canonical store: data/verified-quran-114-6236.json
  2. Tafsir Ibn Kathir — Original Classical Arabic (vocalized):
     https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/ar-tafsir-ibn-kathir/{surah}.json
     (Upstream: Quran.com / QUL Tarteel — Imam Ismail Ibn Kathir)
  3. Tafsir Ibn Kathir — Verified English Abridged Edition (Darussalam):
     https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/en-tafisr-ibn-kathir/{surah}.json
     (Upstream: Quran.com / QUL Tarteel — Darussalam Abridged Ibn Kathir)
  4. Al-Mukhtasar fi Tafsir Al-Quran — Official French Abridged Exegesis (distinct source, explicitly attributed):
     https://raw.githubusercontent.com/spa5k/tafsir_api/main/tafsir/french-mokhtasar/{surah}.json
     (Upstream: Markaz Tafsir / QUL Tarteel id=259)

Outputs:
  - data/tafsir_ibn_kathir_tome1.json
  - data/tafsir_ibn_kathir_tome1.db (SQLite + FTS5)
"""

from __future__ import annotations

import hashlib
import json
import os
import re
import sqlite3
import sys
import unicodedata
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
QURAN_JSON_PATH = DATA_DIR / "verified-quran-114-6236.json"
OUT_JSON_PATH = DATA_DIR / "tafsir_ibn_kathir_tome1.json"
OUT_DB_PATH = DATA_DIR / "tafsir_ibn_kathir_tome1.db"

VOLUME_SLUG = "ibn-kathir-tome-1"
TARGET_SURAHS = (1, 2)
EXPECTED_SURAH_COUNTS = {1: 7, 2: 286}
EXPECTED_TOTAL_ENTRIES = 293

AR_IBN_KATHIR_BASE = "https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/ar-tafsir-ibn-kathir"
EN_IBN_KATHIR_BASE = "https://cdn.jsdelivr.net/gh/spa5k/tafsir_api@main/tafsir/en-tafisr-ibn-kathir"
FR_MUKHTASAR_BASE = "https://raw.githubusercontent.com/spa5k/tafsir_api/main/tafsir/french-mokhtasar"

ARABIC_TASHKIL_RE = re.compile(r"[\u064B-\u0652\u0670]")
ARABIC_CHAR_RE = re.compile(r"[\u0600-\u06FF]")


def normalize_text(text: str) -> str:
    """Normalize UTF-8 text to NFC without altering scholarly words or diacritics."""
    cleaned = unicodedata.normalize("NFC", text or "")
    cleaned = cleaned.replace("\r\n", "\n").replace("\r", "\n")
    return cleaned.strip()


def has_arabic_tashkil(text: str) -> bool:
    return bool(ARABIC_TASHKIL_RE.search(text or ""))


def has_arabic_script(text: str) -> bool:
    return bool(ARABIC_CHAR_RE.search(text or ""))


def fetch_json(url: str, timeout: int = 30) -> Any:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "NoorAI-VerifiedTafsirImporter/1.0",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw = resp.read().decode("utf-8")
    return json.loads(raw)


def extract_ayah_map(payload: Any, source_label: str, surah_id: int) -> dict[int, str]:
    items = payload.get("ayahs", payload) if isinstance(payload, dict) else payload
    if not isinstance(items, list):
        raise ValueError(f"{source_label} surah {surah_id}: expected list of ayah items")
    result: dict[int, str] = {}
    for item in items:
        if not isinstance(item, dict):
            continue
        ayah_num = item.get("ayah")
        text = normalize_text(str(item.get("text") or ""))
        if not isinstance(ayah_num, int) or ayah_num < 1:
            raise ValueError(f"{source_label} surah {surah_id}: invalid ayah number {ayah_num!r}")
        if "\ufffd" in text:
            raise ValueError(f"{source_label} {surah_id}:{ayah_num} contains U+FFFD replacement char")
        if not text:
            raise ValueError(f"{source_label} {surah_id}:{ayah_num} has empty text")
        result[ayah_num] = text
    return result


def compute_tafsir_dataset_sha256(entries: list[dict[str, Any]]) -> str:
    """
    Deterministic SHA-256 over all canonical Tafsir entries sorted by (surah_id, ayah_number).
    Must stay 100% identical to computeTafsirDatasetSha256() in lib/tafsir-canonical.ts.
    """
    ordered = sorted(entries, key=lambda e: (e["surah_id"], e["ayah_number"]))
    h = hashlib.sha256()
    for e in ordered:
        line = (
            f"{e['entry_index']}|{e['verse_key']}|{e['surah_id']}|{e['ayah_number']}|"
            f"{e['verse_arabic']}|{e['verse_french']}|"
            f"{e['tafsir_ibn_kathir_ar']}|{e['tafsir_ibn_kathir_en']}|"
            f"{e['tafsir_fr_mukhtasar']}\n"
        )
        h.update(line.encode("utf-8"))
    return h.hexdigest()


def build_verified_tome1_dataset(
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
            "catalog_book_id": 4,
            "title_fr": "Tafsir Ibn Kathir — Tome I (Al-Fatiha & Al-Baqarah)",
            "short_title": "Tafsir · Tome I",
            "title_ar": "تفسير القرآن العظيم (ابن كثير) · الجزء ١",
            "author_fr": "Imam Ismail Ibn Kathir",
            "author_ar": "الحافظ عماد الدين إسماعيل بن كثير",
            "surah_range_label": "Sourates 1–2 · Al-Fatiha & Al-Baqarah",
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


def write_sqlite_db(dataset: dict[str, Any], db_path: Path) -> None:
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
                tafsir_ibn_kathir_ar TEXT NOT NULL,
                tafsir_ibn_kathir_en TEXT NOT NULL,
                tafsir_fr_mukhtasar TEXT NOT NULL
            );

            CREATE INDEX idx_tafsir_surah_ayah ON tafsir_entries(surah_id, ayah_number);

            CREATE VIRTUAL TABLE tafsir_entries_fts USING fts5(
                verse_key,
                verse_arabic,
                verse_french,
                tafsir_ibn_kathir_ar,
                tafsir_ibn_kathir_en,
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
            """
            INSERT INTO tafsir_volumes VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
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
            """
            INSERT INTO tafsir_surahs VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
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
            """
            INSERT INTO tafsir_entries VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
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
                    e["tafsir_ibn_kathir_ar"],
                    e["tafsir_ibn_kathir_en"],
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
        print(f"[Tafsir Tome I] Fetching verified Surah {surah_id} (AR Ibn Kathir, EN Ibn Kathir, FR Al-Mukhtasar)...")
        ar_payload = fetch_json(f"{AR_IBN_KATHIR_BASE}/{surah_id}.json")
        en_payload = fetch_json(f"{EN_IBN_KATHIR_BASE}/{surah_id}.json")
        fr_payload = fetch_json(f"{FR_MUKHTASAR_BASE}/{surah_id}.json")

        ar_by_surah[surah_id] = extract_ayah_map(ar_payload, "ar-tafsir-ibn-kathir", surah_id)
        en_by_surah[surah_id] = extract_ayah_map(en_payload, "en-tafisr-ibn-kathir", surah_id)
        fr_by_surah[surah_id] = extract_ayah_map(fr_payload, "french-mokhtasar", surah_id)

    dataset = build_verified_tome1_dataset(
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
        f"[OK] Tafsir Ibn Kathir — Tome I ingested & verified: "
        f"{audit['surahs_count']} surahs, {audit['entries_count']} verses, "
        f"AR tashkil {audit['arabic_tashkil_coverage_pct']}%, "
        f"SHA-256={audit['dataset_sha256']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
