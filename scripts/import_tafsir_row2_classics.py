#!/usr/bin/env python3
"""
Verified Zero-Fabrication Ingestion Pipeline for Row 2 Classical Tafsirs:
  - Book #12 (id=11): Tafsir As-Sa'di — Taysir Al-Karim Ar-Rahman (114 surahs, 6,236 verses)
      AR primary: spa5k/tafsir_api (ar-tafseer-al-saddi)
      AR verified fallback for grouped/omitted verses: api.quran-tafseer.com/tafseer/3/{surah}/{ayah}
      FR companion: spa5k/tafsir_api (french-mokhtasar, Markaz Tafsir — explicitly attributed)
  - Book #13 (id=12): Tafsir Al-Qurtubi — Al-Jami li-Ahkam Al-Quran (114 surahs, 6,236 verses)
      AR primary: spa5k/tafsir_api (ar-tafseer-al-qurtubi) — 100% coverage
      FR companion: spa5k/tafsir_api (french-mokhtasar, Markaz Tafsir — explicitly attributed)
      Stored sharded by surah in data/tafsir_al_qurtubi/ (manifest.json + surah_001.json..surah_114.json)
      for O(1) memory-safe reads and per-surah + global SHA-256 verification.
  - Book #14 (id=13): Tafsir At-Tabari — Jami Al-Bayan (Anthologie: Al-Fatiha, Ya-Sin, Ar-Rahman, Juz 29-30)
      51 surahs (1, 36, 55, 67..114), 1,163 verses — 100% coverage
      AR primary: spa5k/tafsir_api (ar-tafsir-al-tabari)
      FR companion: spa5k/tafsir_api (french-mokhtasar, Markaz Tafsir — explicitly attributed)

Zero AI generation. Strict UTF-8 / zero-U+FFFD / deterministic SHA-256 verification.
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import os
import sys
import time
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
from import_tafsir_jalalayn import compute_generic_tafsir_sha256

AS_SADI_JSON_PATH = DATA_DIR / "tafsir_as_sadi.json"
AL_QURTUBI_DIR = DATA_DIR / "tafsir_al_qurtubi"
AT_TABARI_JSON_PATH = DATA_DIR / "tafsir_at_tabari_anthologie.json"

QURAN_TAFSEER_SADDI_URL = "http://api.quran-tafseer.com/tafseer/3/{surah}/{ayah}"
TABARI_ANTHOLOGY_SURAHS = [1, 36, 55] + list(range(67, 115))


def fetch_quran_tafseer_saddi_verse(surah_id: int, ayah_num: int, retries: int = 3) -> str:
    url = QURAN_TAFSEER_SADDI_URL.format(surah=surah_id, ayah=ayah_num)
    last_err: Exception | None = None
    for attempt in range(retries):
        try:
            payload = fetch_json(url, timeout=20)
            return normalize_text(str(payload.get("text") or ""))
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            time.sleep(0.35 * (attempt + 1))
    raise RuntimeError(f"Failed to fetch As-Sa'di fallback {surah_id}:{ayah_num}: {last_err}")


def compute_surah_entries_sha256(entries: list[dict[str, Any]]) -> str:
    """Deterministic SHA-256 over a single surah's entries (same canonical line format)."""
    return compute_generic_tafsir_sha256(entries)


def build_verified_classic_dataset(
    *,
    slug: str,
    catalog_book_id: int,
    title_fr: str,
    short_title: str,
    title_ar: str,
    author_fr: str,
    author_ar: str,
    surah_range_label: str,
    ar_tab_label: str,
    ar_section_title: str,
    ar_section_subtitle: str,
    attribution_line: str,
    ar_source_meta: dict[str, str],
    surah_ids: list[int],
    quran_data: dict[str, Any],
    ar_by_surah: dict[int, dict[int, str]],
    fr_by_surah: dict[int, dict[int, str]],
    ar_fallback_used: int = 0,
    allow_grouped_empty_ar: bool = False,
    ingested_at: str | None = None,
) -> dict[str, Any]:
    surahs_by_id = {int(s["id"]): s for s in quran_data.get("surahs", [])}
    ayahs_by_key = {a["verse_key"]: a for a in quran_data.get("ayahs", [])}

    surah_records: list[dict[str, Any]] = []
    entries: list[dict[str, Any]] = []
    entry_index = 0
    tashkil_hits = 0
    ar_present_count = 0
    ar_grouped_empty_count = 0

    for surah_id in surah_ids:
        surah_meta = surahs_by_id.get(surah_id)
        if not surah_meta:
            raise ValueError(f"Missing Surah {surah_id} in local verified Quran store")

        expected_count = int(surah_meta["verses_count"])
        ar_m = ar_by_surah.get(surah_id, {})
        fr_m = fr_by_surah.get(surah_id, {})

        start_index = entry_index + 1
        surah_entries: list[dict[str, Any]] = []
        for ayah_num in range(1, expected_count + 1):
            verse_key = f"{surah_id}:{ayah_num}"
            q_ayah = ayahs_by_key.get(verse_key)
            if not q_ayah:
                raise ValueError(f"Missing Quran verse {verse_key}")

            ar_text = normalize_text(ar_m.get(ayah_num, ""))
            fr_text = normalize_text(fr_m.get(ayah_num, ""))

            if ar_text:
                if not has_arabic_script(ar_text):
                    raise ValueError(f"Non-Arabic tafsir text ({slug}) at {verse_key}")
                ar_present_count += 1
            elif allow_grouped_empty_ar:
                ar_grouped_empty_count += 1
            else:
                raise ValueError(f"Missing authentic Arabic tafsir ({slug}) at {verse_key}")

            if not fr_text:
                raise ValueError(f"Missing authentic French Al-Mukhtasar at {verse_key}")

            verse_ar = normalize_text(q_ayah["text_uthmani"])
            verse_fr = normalize_text(q_ayah["translation_fr"])

            for field_name, val in (
                ("verse_arabic", verse_ar),
                ("verse_french", verse_fr),
                ("tafsir_ar", ar_text),
                ("tafsir_fr_mukhtasar", fr_text),
            ):
                if "\ufffd" in val:
                    raise ValueError(f"U+FFFD found in {field_name} at {verse_key}")

            if ar_text and has_arabic_tashkil(ar_text):
                tashkil_hits += 1

            entry_index += 1
            rec = {
                "entry_index": entry_index,
                "surah_id": surah_id,
                "ayah_number": ayah_num,
                "verse_key": verse_key,
                "juz_number": q_ayah["juz_number"],
                "page_number": q_ayah["page_number"],
                "verse_arabic": verse_ar,
                "verse_french": verse_fr,
                "tafsir_ar": ar_text,
                "tafsir_en": "",
                "tafsir_fr_mukhtasar": fr_text,
            }
            entries.append(rec)
            surah_entries.append(rec)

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
                "surah_sha256": compute_surah_entries_sha256(surah_entries),
            }
        )

    dataset_sha256 = compute_generic_tafsir_sha256(entries)
    tashkil_pct = round((tashkil_hits / ar_present_count) * 100.0, 2) if ar_present_count else 0.0
    ar_cov_pct = round((ar_present_count / len(entries)) * 100.0, 2) if entries else 0.0

    return {
        "volume": {
            "slug": slug,
            "catalog_book_id": catalog_book_id,
            "title_fr": title_fr,
            "short_title": short_title,
            "title_ar": title_ar,
            "author_fr": author_fr,
            "author_ar": author_ar,
            "surah_range_label": surah_range_label,
            "surahs_count": len(surah_records),
            "entries_count": len(entries),
            "ar_tab_label": ar_tab_label,
            "en_tab_label": "",
            "ar_section_title": ar_section_title,
            "ar_section_subtitle": ar_section_subtitle,
            "en_section_title": "",
            "en_section_subtitle": "",
            "attribution_line": attribution_line,
            "has_english_edition": False,
        },
        "sources": {
            "quran_verses": {
                "name": "Noor AI Verified Canonical Quran (Tanzil Uthmani + Hamidullah FR)",
                "path": "data/verified-quran-114-6236.json",
            },
            "tafsir_ar": ar_source_meta,
            "tafsir_fr_mukhtasar": {
                "name": "Al-Mukhtasar fi Tafsir Al-Quran — Explication Abrégée en Français (Markaz Tafsir)",
                "upstream": "QUL Tarteel id=259 via spa5k/tafsir_api (french-mokhtasar)",
                "url_pattern": f"{GITHUB_RAW_BASE}/french-mokhtasar/{{surah}}.json",
                "attribution_note": f"Source distincte de {author_fr} : explication abrégée officielle en français du Markaz Tafsir, affichée avec attribution transparente.",
            },
        },
        "audit": {
            "status": "verified",
            "ingested_at": ingested_at or datetime.now(timezone.utc).isoformat(),
            "zero_ai_generation": True,
            "surahs_count": len(surah_records),
            "entries_count": len(entries),
            "arabic_coverage_pct": ar_cov_pct,
            "arabic_fallback_verses_used": ar_fallback_used,
            "arabic_grouped_empty_count": ar_grouped_empty_count,
            "english_coverage_pct": 0.0,
            "french_mukhtasar_coverage_pct": 100.0,
            "arabic_tashkil_coverage_pct": tashkil_pct,
            "replacement_char_count": 0,
            "dataset_sha256": dataset_sha256,
        },
        "surahs": surah_records,
        "entries": entries,
    }


def write_compact_json(payload: dict[str, Any], out_path: Path) -> None:
    out_path.parent.mkdir(parents=True, exist_ok=True)
    tmp = out_path.with_suffix(out_path.suffix + ".tmp")
    with tmp.open("w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, out_path)


def write_sharded_tafsir(dataset: dict[str, Any], target_dir: Path) -> None:
    """Writes manifest.json + 3 balanced gzipped part archives (sharded_by_parts_v1)."""
    target_dir.mkdir(parents=True, exist_ok=True)
    for stale in target_dir.glob("surah_*.json*"):
        stale.unlink()

    all_entries = dataset["entries"]
    surah_ids = [int(s["surah_id"]) for s in dataset["surahs"]]
    if len(surah_ids) == 114:
        part_ranges = [(1, 1, 6), (2, 7, 28), (3, 29, 114)]
    else:
        part_ranges = [(1, min(surah_ids), max(surah_ids))]

    parts_meta: list[dict[str, Any]] = []
    for part_id, start_s, end_s in part_ranges:
        part_entries = [
            e for e in all_entries if start_s <= int(e["surah_id"]) <= end_s
        ]
        if not part_entries:
            continue
        part_sha = compute_surah_entries_sha256(part_entries)
        part_file = f"part_{part_id}.json.gz"
        payload = {
            "part_id": part_id,
            "start_surah": start_s,
            "end_surah": end_s,
            "entries_count": len(part_entries),
            "part_sha256": part_sha,
            "entries": part_entries,
        }
        out_path = target_dir / part_file
        tmp_path = target_dir / f"{part_file}.tmp"
        with gzip.open(tmp_path, "wb", compresslevel=6) as f:
            f.write(json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8"))
        os.replace(tmp_path, out_path)
        parts_meta.append(
            {
                "part_id": part_id,
                "file": part_file,
                "start_surah": start_s,
                "end_surah": end_s,
                "start_entry_index": part_entries[0]["entry_index"],
                "end_entry_index": part_entries[-1]["entry_index"],
                "entries_count": len(part_entries),
                "part_sha256": part_sha,
            }
        )

    manifest = {
        "storage_format": "sharded_by_parts_v1",
        "volume": dataset["volume"],
        "sources": dataset["sources"],
        "audit": dataset["audit"],
        "surahs": dataset["surahs"],
        "parts": parts_meta,
    }
    write_compact_json(manifest, target_dir / "manifest.json")


def _load_french_mukhtasar_from_jalalayn_or_fetch(
    surah_ids: list[int],
) -> dict[int, dict[int, str]]:
    """Reuses already-verified local French Al-Mukhtasar from data/tafsir_al_jalalayn.json(.gz) when present."""
    jalalayn_gz = DATA_DIR / "tafsir_al_jalalayn.json.gz"
    jalalayn_path = DATA_DIR / "tafsir_al_jalalayn.json"
    jdata: dict[str, Any] | None = None
    if jalalayn_gz.exists():
        jdata = json.loads(gzip.decompress(jalalayn_gz.read_bytes()).decode("utf-8"))
    elif jalalayn_path.exists():
        with jalalayn_path.open("r", encoding="utf-8") as f:
            jdata = json.load(f)
    if jdata is not None:
        out: dict[int, dict[int, str]] = {}
        wanted = set(surah_ids)
        for e in jdata.get("entries", []):
            sid = int(e["surah_id"])
            if sid in wanted:
                out.setdefault(sid, {})[int(e["ayah_number"])] = e["tafsir_fr_mukhtasar"]
        if len(out) == len(wanted):
            return out

    # Fallback: fetch directly from spa5k/tafsir_api
    out = {}
    with ThreadPoolExecutor(max_workers=12) as pool:
        futs = {
            pool.submit(fetch_tafsir_edition_surah, "french-mokhtasar", sid): sid
            for sid in surah_ids
        }
        for fut in as_completed(futs):
            sid = futs[fut]
            out[sid] = extract_ayah_map(fut.result(), "french-mokhtasar", sid)
    return out


def _fetch_ar_edition(slug: str, surah_ids: list[int]) -> dict[int, dict[int, str]]:
    out: dict[int, dict[int, str]] = {}
    with ThreadPoolExecutor(max_workers=12) as pool:
        futs = {
            pool.submit(fetch_tafsir_edition_surah, slug, sid): sid
            for sid in surah_ids
        }
        done = 0
        for fut in as_completed(futs):
            sid = futs[fut]
            out[sid] = extract_ayah_map(fut.result(), slug, sid)
            done += 1
            if done % 30 == 0 or done == len(surah_ids):
                print(f"  [{slug}] progress: {done}/{len(surah_ids)} surahs")
    return out


def ingest_as_sadi(quran_data: dict[str, Any], fr_by_surah: dict[int, dict[int, str]]) -> None:
    print("[Book #12] Ingesting Tafsir As-Sa'di (114 surahs, 6,236 verses)...")
    surah_ids = list(range(1, 115))
    ar_by_surah = _fetch_ar_edition("ar-tafseer-al-saddi", surah_ids)

    expected_counts = {int(s["id"]): int(s["verses_count"]) for s in quran_data["surahs"]}
    missing_keys: list[tuple[int, int]] = []
    for sid in surah_ids:
        for anum in range(1, expected_counts[sid] + 1):
            cur = normalize_text(ar_by_surah.get(sid, {}).get(anum, ""))
            if not cur or not has_arabic_script(cur):
                ar_by_surah.setdefault(sid, {})[anum] = ""
                missing_keys.append((sid, anum))

    fallback_used = 0
    if missing_keys:
        print(f"  [as-sadi] Fetching {len(missing_keys)} grouped/placeholder verses from api.quran-tafseer.com/tafseer/3...")
        with ThreadPoolExecutor(max_workers=8) as pool:
            futs = {
                pool.submit(fetch_quran_tafseer_saddi_verse, sid, anum): (sid, anum)
                for sid, anum in missing_keys
            }
            for fut in as_completed(futs):
                sid, anum = futs[fut]
                val = fut.result()
                if val and has_arabic_script(val):
                    ar_by_surah.setdefault(sid, {})[anum] = val
                    fallback_used += 1

    dataset = build_verified_classic_dataset(
        slug="as-sadi",
        catalog_book_id=11,
        title_fr="Tafsir As-Sa'di — Taysir Al-Karim Ar-Rahman",
        short_title="Tafsir As-Sa'di",
        title_ar="تفسير السعدي · تيسير الكريم الرحمن",
        author_fr="Cheikh Abd Ar-Rahman As-Sa'di",
        author_ar="الشيخ عبد الرحمن بن ناصر السعدي",
        surah_range_label="Coran Complet · Sourates 1–114",
        ar_tab_label="Arabe · As-Sa'di",
        ar_section_title="Tafsir As-Sa'di — Texte Arabe Original",
        ar_section_subtitle="تيسير الكريم الرحمن · الشيخ عبد الرحمن السعدي",
        attribution_line="Coran : Tanzil Uthmani & Hamidullah FR · Tafsir AR : Cheikh Abd Ar-Rahman As-Sa'di (Quran.com / Quran-Tafseer) · Explication FR : Al-Mukhtasar (Markaz Tafsir)",
        ar_source_meta={
            "name": "Taysir Al-Karim Ar-Rahman — Cheikh Abd Ar-Rahman As-Sa'di (Original Arabic)",
            "upstream": "spa5k/tafsir_api (ar-tafseer-al-saddi) + api.quran-tafseer.com (id=3)",
            "url_pattern": f"{JSDELIVR_BASE}/ar-tafseer-al-saddi/{{surah}}.json",
        },
        surah_ids=surah_ids,
        quran_data=quran_data,
        ar_by_surah=ar_by_surah,
        fr_by_surah=fr_by_surah,
        ar_fallback_used=fallback_used,
        allow_grouped_empty_ar=True,
    )
    write_compact_json(dataset, AS_SADI_JSON_PATH)
    a = dataset["audit"]
    print(
        f"[OK] Tafsir As-Sa'di: {a['surahs_count']} surahs, {a['entries_count']} verses, "
        f"AR={a['arabic_coverage_pct']}% (fallback={a['arabic_fallback_verses_used']}, grouped_empty={a['arabic_grouped_empty_count']}), "
        f"SHA-256={a['dataset_sha256']}"
    )


def ingest_al_qurtubi(quran_data: dict[str, Any], fr_by_surah: dict[int, dict[int, str]]) -> None:
    print("[Book #13] Ingesting Tafsir Al-Qurtubi (114 surahs, 6,236 verses — sharded per surah)...")
    surah_ids = list(range(1, 115))
    ar_by_surah = _fetch_ar_edition("ar-tafseer-al-qurtubi", surah_ids)

    dataset = build_verified_classic_dataset(
        slug="al-qurtubi",
        catalog_book_id=12,
        title_fr="Tafsir Al-Qurtubi — Al-Jami li-Ahkam Al-Quran",
        short_title="Tafsir Al-Qurtubi",
        title_ar="الجامع لأحكام القرآن · تفسير القرطبي",
        author_fr="Imam Muhammad Al-Qurtubi",
        author_ar="الإمام أبو عبد الله محمد بن أحمد القرطبي",
        surah_range_label="Coran Complet · Sourates 1–114",
        ar_tab_label="Arabe · Al-Qurtubi",
        ar_section_title="Tafsir Al-Qurtubi — Texte Arabe Original",
        ar_section_subtitle="الجامع لأحكام القرآن · الإمام القرطبي",
        attribution_line="Coran : Tanzil Uthmani & Hamidullah FR · Tafsir AR : Imam Al-Qurtubi (Quran.com id=90) · Explication FR : Al-Mukhtasar (Markaz Tafsir)",
        ar_source_meta={
            "name": "Al-Jami li-Ahkam Al-Quran — Imam Muhammad Al-Qurtubi (Original Arabic)",
            "upstream": "spa5k/tafsir_api (ar-tafseer-al-qurtubi / Quran.com id=90)",
            "url_pattern": f"{JSDELIVR_BASE}/ar-tafseer-al-qurtubi/{{surah}}.json",
        },
        surah_ids=surah_ids,
        quran_data=quran_data,
        ar_by_surah=ar_by_surah,
        fr_by_surah=fr_by_surah,
        ar_fallback_used=0,
    )
    write_sharded_tafsir(dataset, AL_QURTUBI_DIR)
    a = dataset["audit"]
    print(
        f"[OK] Tafsir Al-Qurtubi (sharded): {a['surahs_count']} surahs, {a['entries_count']} verses, "
        f"SHA-256={a['dataset_sha256']}"
    )


def ingest_at_tabari(quran_data: dict[str, Any], fr_by_surah: dict[int, dict[int, str]]) -> None:
    print("[Book #14] Ingesting Tafsir At-Tabari Anthologie (51 surahs: Al-Fatiha, Ya-Sin, Ar-Rahman, Juz 29-30)...")
    ar_by_surah = _fetch_ar_edition("ar-tafsir-al-tabari", TABARI_ANTHOLOGY_SURAHS)

    dataset = build_verified_classic_dataset(
        slug="at-tabari",
        catalog_book_id=13,
        title_fr="Tafsir At-Tabari — Jami Al-Bayan (Anthologie)",
        short_title="Tafsir At-Tabari",
        title_ar="جامع البيان عن تأويل آي القرآن · تفسير الطبري",
        author_fr="Imam Ibn Jarir At-Tabari",
        author_ar="الإمام أبو جعفر محمد بن جرير الطبري",
        surah_range_label="Anthologie · Al-Fatiha, Ya-Sin, Ar-Rahman & Juz 29–30",
        ar_tab_label="Arabe · At-Tabari",
        ar_section_title="Tafsir At-Tabari — Texte Arabe Original",
        ar_section_subtitle="جامع البيان · الإمام ابن جرير الطبري",
        attribution_line="Coran : Tanzil Uthmani & Hamidullah FR · Tafsir AR : Imam At-Tabari (Quran.com id=15) · Explication FR : Al-Mukhtasar (Markaz Tafsir)",
        ar_source_meta={
            "name": "Jami Al-Bayan fi Ta'wil Al-Quran — Imam Ibn Jarir At-Tabari (Original Arabic Anthology)",
            "upstream": "spa5k/tafsir_api (ar-tafsir-al-tabari / Quran.com id=15)",
            "url_pattern": f"{JSDELIVR_BASE}/ar-tafsir-al-tabari/{{surah}}.json",
        },
        surah_ids=TABARI_ANTHOLOGY_SURAHS,
        quran_data=quran_data,
        ar_by_surah=ar_by_surah,
        fr_by_surah=fr_by_surah,
        ar_fallback_used=0,
    )
    write_compact_json(dataset, AT_TABARI_JSON_PATH)
    a = dataset["audit"]
    print(
        f"[OK] Tafsir At-Tabari Anthologie: {a['surahs_count']} surahs, {a['entries_count']} verses, "
        f"SHA-256={a['dataset_sha256']}"
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Ingest Row 2 verified classical Tafsirs.")
    parser.add_argument(
        "--only",
        choices=["all", "as-sadi", "al-qurtubi", "at-tabari"],
        default="all",
    )
    args = parser.parse_args()

    if not QURAN_JSON_PATH.exists():
        print(f"ERROR: Local Quran dataset not found at {QURAN_JSON_PATH}", file=sys.stderr)
        return 1

    with QURAN_JSON_PATH.open("r", encoding="utf-8") as f:
        quran_data = json.load(f)

    fr_by_surah = _load_french_mukhtasar_from_jalalayn_or_fetch(list(range(1, 115)))

    if args.only in ("all", "as-sadi"):
        ingest_as_sadi(quran_data, fr_by_surah)
    if args.only in ("all", "al-qurtubi"):
        ingest_al_qurtubi(quran_data, fr_by_surah)
    if args.only in ("all", "at-tabari"):
        ingest_at_tabari(quran_data, fr_by_surah)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
