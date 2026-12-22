#!/usr/bin/env python3
"""
Verified ingestion pipeline for Hisn Al-Muslim (La Citadelle du Musulman)
by Cheikh Sa'id ibn 'Ali ibn Wahf Al-Qahtani (133 canonical chapters, 283 invocations).

Zero AI generation / Zero invented translations:
- Primary bilingual Arabic (vocalized) + Transliteration + French + References:
  Kiwifu/la-citadelle-du-musulman (La_Citadelle_du_Musulman_AR-FR.md — free waqf distribution)
- Secondary canonical Arabic chapter titles, repetition counts & Arabic hadith references:
  asellam/HisnElMuslim (hisn.json — 133 canonical chapters)

Partitions all 133 canonical chapters cleanly without overlap or omission across
the 6 Hisn Al-Muslim catalog volumes (Books #31..#36, catalog IDs 30..35)
and outputs a compact gzipped archive at data/hisn_al_muslim.json.gz (~65 KB).
"""

from __future__ import annotations

import gzip
import hashlib
import json
import os
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
DATA_DIR = ROOT_DIR / "data"
OUTPUT_GZ_PATH = DATA_DIR / "hisn_al_muslim.json.gz"

KIWIFU_MD_URL = (
    "https://raw.githubusercontent.com/Kiwifu/la-citadelle-du-musulman/main/"
    "La_Citadelle_du_Musulman_AR-FR.md"
)
ASELLAM_JSON_URL = (
    "https://raw.githubusercontent.com/asellam/HisnElMuslim/master/hisn.json"
)

ARABIC_CHAR_RE = re.compile(r"[\u0600-\u06FF]")

# Exact disjoint partition of all 133 canonical chapters across Books #31..#36
HISN_VOLUMES: list[dict[str, Any]] = [
    {
        "slug": "hisn-matin-soir",
        "catalog_book_id": 30,
        "volume_number": 1,
        "title_fr": "Hisn Al-Muslim — Invocations du Matin & du Soir",
        "short_title": "Hisn Al-Muslim · I",
        "title_ar": "حصن المسلم · أذكار الصباح والمساء",
        "subtitle_fr": "Mérite du Dhikr, Matin & Soir, Istighfar & Glorification",
        "edition_label": "Édition Émeraude",
        "chapter_ids": [1, 28, 108, 130, 131, 132, 133],
    },
    {
        "slug": "hisn-priere-mosquee",
        "catalog_book_id": 31,
        "volume_number": 2,
        "title_fr": "Hisn Al-Muslim — Prière & Mosquée",
        "short_title": "Hisn Al-Muslim · II",
        "title_ar": "حصن المسلم · الصلاة والمسجد",
        "subtitle_fr": "Ablutions, Adhân, Mosquée & Invocations de la Salât",
        "edition_label": "Édition Céladon",
        "chapter_ids": list(range(7, 11)) + list(range(13, 27)),
    },
    {
        "slug": "hisn-maison-quotidien",
        "catalog_book_id": 32,
        "volume_number": 3,
        "title_fr": "Hisn Al-Muslim — Maison & Vie Quotidienne",
        "short_title": "Hisn Al-Muslim · III",
        "title_ar": "حصن المسلم · البيت واليوم",
        "subtitle_fr": "Réveil, Foyer, Repas, Jeûne, Famille & Bienséances",
        "edition_label": "Édition Ivoire",
        "chapter_ids": (
            list(range(2, 7))
            + [11, 12, 48, 49]
            + list(range(68, 83))
            + [85, 86, 87, 88, 90, 91, 92, 94, 107]
            + list(range(109, 116))
            + [123, 124, 126, 128]
        ),
    },
    {
        "slug": "hisn-voyage-protection",
        "catalog_book_id": 33,
        "volume_number": 4,
        "title_fr": "Hisn Al-Muslim — Voyage & Protection",
        "short_title": "Hisn Al-Muslim · IV",
        "title_ar": "حصن المسلم · السفر والحفظ",
        "subtitle_fr": "Istikhâra, Météo, Voyage, Hajj & Omra, Protection",
        "edition_label": "Édition Parchemin",
        "chapter_ids": (
            [27]
            + list(range(62, 68))
            + [89, 93, 95]
            + list(range(96, 107))
            + list(range(116, 123))
            + [129]
        ),
    },
    {
        "slug": "hisn-epreuves-apaisement",
        "catalog_book_id": 34,
        "volume_number": 5,
        "title_fr": "Hisn Al-Muslim — Épreuves & Apaisement",
        "short_title": "Hisn Al-Muslim · V",
        "title_ar": "حصن المسلم · الكرب والسكينة",
        "subtitle_fr": "Souci, Détresse, Maladie, Patience & Rites Funéraires",
        "edition_label": "Édition Chocolat",
        "chapter_ids": (
            list(range(35, 48))
            + list(range(50, 62))
            + [83, 84, 125, 127]
        ),
    },
    {
        "slug": "hisn-nuit-sommeil",
        "catalog_book_id": 35,
        "volume_number": 6,
        "title_fr": "Hisn Al-Muslim — Nuit, Sommeil & Qiyam",
        "short_title": "Hisn Al-Muslim · VI",
        "title_ar": "حصن المسلم · النوم والقيام",
        "subtitle_fr": "Sommeil, Réveil Nocturne, Rêves & Qounoût du Witr",
        "edition_label": "Édition Bleu Nuit",
        "chapter_ids": list(range(29, 35)),
    },
]


def normalize_text(text: str) -> str:
    cleaned = text.replace("\r\n", "\n").replace("\r", "\n").strip()
    cleaned = re.sub(r"[ \t]+\n", "\n", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned)
    return cleaned


def strip_wrapping_asterisks(text: str) -> str:
    t = text.strip()
    if t.startswith("*") and t.endswith("*") and len(t) >= 2:
        t = t[1:-1].strip()
    return t


def detect_repeat_count(text_ar: str, text_fr: str) -> int:
    combined_fr = text_fr.lower()
    combined_ar = text_ar
    if "cent fois" in combined_fr or "100 fois" in combined_fr or "مِائَةَ مَرَّةٍ" in combined_ar or "مَائَةَ مَرَّةٍ" in combined_ar:
        return 100
    if "trente-quatre fois" in combined_fr or "34 fois" in combined_fr:
        return 34
    if "trente-trois fois" in combined_fr or "33 fois" in combined_fr or "ثَلَاثًا وَثَلَاثِينَ" in combined_ar:
        return 33
    if "dix fois" in combined_fr or "10 fois" in combined_fr or "عَشْرَ مَرَّاتٍ" in combined_ar:
        return 10
    if "sept fois" in combined_fr or "7 fois" in combined_fr or "سَبْعَ مَرَّاتٍ" in combined_ar:
        return 7
    if "quatre fois" in combined_fr or "4 fois" in combined_fr or "أَرْبَعَ مَرَّاتٍ" in combined_ar:
        return 4
    if "trois fois" in combined_fr or "3 fois" in combined_fr or "ثَلَاثَ مَرَّاتٍ" in combined_ar or "ثَلَاثًا" in combined_ar:
        return 3
    if "deux fois" in combined_fr or "2 fois" in combined_fr or "مَرَّتَيْنِ" in combined_ar:
        return 2
    return 1


def map_asellam_chapter(
    chapter_id: int, asellam_keys: list[str], asellam_data: dict[str, Any]
) -> tuple[str, list[dict[str, Any]]]:
    """Maps canonical Hisn chapter_id (1..133) to its Arabic title and adhkar list in asellam/HisnElMuslim."""
    if chapter_id == 1:
        return "فَضْلُ الذِّكْرِ", []
    if 2 <= chapter_id <= 27:
        key = asellam_keys[chapter_id - 2]
        return key, asellam_data[key].get("Adhkar", [])
    if chapter_id == 28:
        morning_key = asellam_keys[26]
        evening_key = asellam_keys[27]
        combined = list(asellam_data[morning_key].get("Adhkar", [])) + list(
            asellam_data[evening_key].get("Adhkar", [])
        )
        return "أَذْكَارُ الصَّبَاحِ وَالمَسَاءِ", combined
    # Chapters 29..133 align 1:1 with asellam_keys[28..132]
    key = asellam_keys[chapter_id - 1]
    return key, asellam_data[key].get("Adhkar", [])


def parse_kiwifu_markdown(
    markdown: str, asellam_data: dict[str, Any]
) -> list[dict[str, Any]]:
    """Parses all 133 canonical chapters & 283 numbered invocations from Kiwifu AR-FR markdown."""
    asellam_keys = list(asellam_data.keys())
    if len(asellam_keys) != 133:
        raise ValueError(f"Expected 133 keys in asellam/HisnElMuslim, got {len(asellam_keys)}")

    raw_chapters = [
        block
        for block in re.split(r"(?=^##\s+\d+\.\s+)", markdown, flags=re.M)
        if re.match(r"^##\s+\d+\.\s+", block)
    ]
    if len(raw_chapters) != 133:
        raise ValueError(f"Expected 133 canonical chapters in Kiwifu MD, got {len(raw_chapters)}")

    chapters_out: list[dict[str, Any]] = []
    seen_ids: set[int] = set()

    for block in raw_chapters:
        m_head = re.match(r"^##\s+(\d+)\.\s+(.+)$", block, re.M)
        if not m_head:
            raise ValueError("Malformed chapter heading in Kiwifu markdown")
        chapter_id = int(m_head.group(1))
        title_fr = normalize_text(m_head.group(2))
        if chapter_id in seen_ids:
            raise ValueError(f"Duplicate chapter_id {chapter_id}")
        seen_ids.add(chapter_id)

        title_ar, asellam_adhkar = map_asellam_chapter(chapter_id, asellam_keys, asellam_data)

        item_blocks = [
            it
            for it in re.split(r"(?=^\*\*\d+\.\*\*)", block, flags=re.M)
            if re.match(r"^\*\*\d+\.\*\*", it)
        ]
        if not item_blocks:
            raise ValueError(f"Chapter {chapter_id} ({title_fr}) has 0 invocations")

        entries: list[dict[str, Any]] = []
        for idx_in_ch, raw_item in enumerate(item_blocks):
            m_item = re.match(r"^\*\*(\d+)\.\*\*(.*)", raw_item, re.S)
            if not m_item:
                raise ValueError(f"Malformed invocation block in chapter {chapter_id}")
            canonical_num = int(m_item.group(1))
            body = m_item.group(2).strip()
            lines = [
                ln.strip()
                for ln in body.splitlines()
                if ln.strip() and ln.strip() != "---"
            ]

            ar_lines = [ln.lstrip(">").strip() for ln in lines if ln.startswith(">")]
            non_ar = [ln for ln in lines if not ln.startswith(">")]
            ref_lines = [
                ln for ln in non_ar if ln.startswith("—") or ln.startswith("- *")
            ]
            rest = [ln for ln in non_ar if ln not in ref_lines]
            tr_lines = [
                ln for ln in rest if ln.startswith("*") and ln.endswith("*") and len(ln) > 2
            ]
            fr_lines = [ln for ln in rest if ln not in tr_lines]

            text_ar = normalize_text("\n".join(ar_lines))
            transliteration = normalize_text(
                " ".join(strip_wrapping_asterisks(t) for t in tr_lines)
            )
            text_fr = normalize_text("\n".join(fr_lines))
            reference_fr = normalize_text(
                " · ".join(
                    strip_wrapping_asterisks(re.sub(r"^[—\-]\s*", "", r).strip())
                    for r in ref_lines
                )
            )

            # Fallback reference & count from aligned asellam chapter if exact index exists
            reference_ar = ""
            asellam_count = 0
            if idx_in_ch < len(asellam_adhkar):
                as_item = asellam_adhkar[idx_in_ch]
                reference_ar = normalize_text(str(as_item.get("Reference", "")))
                try:
                    asellam_count = int(as_item.get("Count") or 0)
                except (ValueError, TypeError):
                    asellam_count = 0

            if "\ufffd" in text_ar or "\ufffd" in text_fr or "\ufffd" in transliteration:
                raise ValueError(f"U+FFFD replacement char in invocation #{canonical_num}")
            if not text_ar or not ARABIC_CHAR_RE.search(text_ar):
                raise ValueError(f"Missing Arabic text in invocation #{canonical_num}")
            if not text_fr:
                raise ValueError(f"Missing French text in invocation #{canonical_num}")
            if not transliteration:
                raise ValueError(f"Missing transliteration in invocation #{canonical_num}")

            repeat_count = detect_repeat_count(text_ar, text_fr)
            if repeat_count == 1 and asellam_count > 1:
                repeat_count = asellam_count

            entries.append(
                {
                    "canonical_number": canonical_num,
                    "chapter_id": chapter_id,
                    "chapter_title_fr": title_fr,
                    "chapter_title_ar": title_ar,
                    "text_ar": text_ar,
                    "transliteration": transliteration,
                    "text_fr": text_fr,
                    "reference_fr": reference_fr,
                    "reference_ar": reference_ar,
                    "repeat_count": repeat_count,
                }
            )

        chapters_out.append(
            {
                "chapter_id": chapter_id,
                "title_fr": title_fr,
                "title_ar": title_ar,
                "entries": entries,
            }
        )

    if seen_ids != set(range(1, 134)):
        raise ValueError("Chapter IDs must cover exactly 1..133")
    return chapters_out


def compute_hisn_dataset_sha256(entries: list[dict[str, Any]]) -> str:
    """Deterministic SHA-256 digest replicated in lib/hisn-canonical.ts."""
    h = hashlib.sha256()
    ordered = sorted(entries, key=lambda e: (e["volume_slug"], e["entry_index"]))
    for e in ordered:
        line = (
            f"{e['volume_slug']}|{e['entry_index']}|{e['canonical_number']}|"
            f"{e['chapter_id']}|{e['text_ar']}|{e['text_fr']}|{e['transliteration']}\n"
        )
        h.update(line.encode("utf-8"))
    return h.hexdigest()


def build_verified_hisn_dataset(
    chapters: list[dict[str, Any]],
    ingested_at: str | None = None,
) -> dict[str, Any]:
    chapter_by_id = {c["chapter_id"]: c for c in chapters}

    # Verify volume partition is an exact disjoint cover of 1..133
    partition_ids: list[int] = []
    for vol in HISN_VOLUMES:
        partition_ids.extend(vol["chapter_ids"])
    if len(partition_ids) != 133 or set(partition_ids) != set(range(1, 134)):
        missing = sorted(set(range(1, 134)) - set(partition_ids))
        dupes = sorted({x for x in partition_ids if partition_ids.count(x) > 1})
        raise ValueError(
            f"Invalid Hisn volume partition: total={len(partition_ids)}, missing={missing}, dupes={dupes}"
        )

    volumes_out: list[dict[str, Any]] = []
    all_entries: list[dict[str, Any]] = []

    for vol in HISN_VOLUMES:
        vol_slug = vol["slug"]
        vol_chapters_meta: list[dict[str, Any]] = []
        vol_entries: list[dict[str, Any]] = []
        running_index = 0

        for cid in vol["chapter_ids"]:
            ch = chapter_by_id[cid]
            start_idx = running_index + 1
            for item in ch["entries"]:
                running_index += 1
                entry = {
                    "volume_slug": vol_slug,
                    "entry_index": running_index,
                    "canonical_number": item["canonical_number"],
                    "chapter_id": cid,
                    "chapter_title_fr": ch["title_fr"],
                    "chapter_title_ar": ch["title_ar"],
                    "text_ar": item["text_ar"],
                    "transliteration": item["transliteration"],
                    "text_fr": item["text_fr"],
                    "reference_fr": item["reference_fr"],
                    "reference_ar": item["reference_ar"],
                    "repeat_count": item["repeat_count"],
                }
                vol_entries.append(entry)
                all_entries.append(entry)
            end_idx = running_index
            vol_chapters_meta.append(
                {
                    "chapter_id": cid,
                    "title_fr": ch["title_fr"],
                    "title_ar": ch["title_ar"],
                    "entries_count": end_idx - start_idx + 1,
                    "start_entry_index": start_idx,
                    "end_entry_index": end_idx,
                }
            )

        volumes_out.append(
            {
                "slug": vol_slug,
                "catalog_book_id": vol["catalog_book_id"],
                "volume_number": vol["volume_number"],
                "title_fr": vol["title_fr"],
                "short_title": vol["short_title"],
                "title_ar": vol["title_ar"],
                "subtitle_fr": vol["subtitle_fr"],
                "edition_label": vol["edition_label"],
                "author_fr": "Cheikh Sa'îd ibn 'Alî ibn Wahf Al-Qahtânî",
                "author_ar": "الشيخ سعيد بن علي بن وهف القحطاني",
                "chapters_count": len(vol_chapters_meta),
                "entries_count": len(vol_entries),
                "attribution_line": (
                    "Œuvre originale : Hisn Al-Muslim (Cheikh Sa'îd Al-Qahtânî) · "
                    "Texte Arabe, Phonétique & Français : La Citadelle du Musulman (édition libre Waqf, Kiwifu) · "
                    "Titres & références AR : asellam/HisnElMuslim"
                ),
                "chapters": vol_chapters_meta,
            }
        )

    dataset_sha256 = compute_hisn_dataset_sha256(all_entries)
    refs_present = sum(
        1 for e in all_entries if e["reference_fr"] or e["reference_ar"]
    )

    return {
        "work": {
            "title_fr": "Hisn Al-Muslim — La Citadelle du Musulman",
            "title_ar": "حصن المسلم من أذكار الكتاب والسنة",
            "author_fr": "Cheikh Sa'îd ibn 'Alî ibn Wahf Al-Qahtânî",
            "author_ar": "الشيخ سعيد بن علي بن وهف القحطاني",
            "volumes_count": len(volumes_out),
            "chapters_count": 133,
            "entries_count": len(all_entries),
        },
        "sources": {
            "primary_bilingual_ar_fr": {
                "name": "La Citadelle du Musulman (AR-FR + Phonétique + Références — édition libre Waqf)",
                "upstream": "Kiwifu/la-citadelle-du-musulman",
                "url": KIWIFU_MD_URL,
            },
            "arabic_titles_and_references": {
                "name": "Hisn Al-Muslim — Canonical 133 Arabic Chapters & References",
                "upstream": "asellam/HisnElMuslim",
                "url": ASELLAM_JSON_URL,
            },
        },
        "audit": {
            "ingested_at": ingested_at or datetime.now(timezone.utc).isoformat(),
            "zero_ai_generation": True,
            "volumes_count": len(volumes_out),
            "chapters_count": 133,
            "entries_count": len(all_entries),
            "arabic_coverage_pct": 100.0,
            "french_coverage_pct": 100.0,
            "transliteration_coverage_pct": 100.0,
            "references_present_count": refs_present,
            "dataset_sha256": dataset_sha256,
        },
        "volumes": volumes_out,
        "entries": all_entries,
    }


def fetch_text(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": "noor-ai-hisn-ingest/1.0"})
    with urllib.request.urlopen(req, timeout=20) as resp:
        return resp.read().decode("utf-8").lstrip("\ufeff")


def write_gzip_json(payload: dict[str, Any], target_path: Path) -> None:
    target_path.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = target_path.with_suffix(target_path.suffix + ".tmp")
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    with gzip.open(tmp_path, "wb", compresslevel=6) as f:
        f.write(raw)
    os.replace(tmp_path, target_path)


def main() -> int:
    print("[Hisn Al-Muslim] Fetching verified primary sources...")
    md = fetch_text(KIWIFU_MD_URL)
    asellam_data = json.loads(fetch_text(ASELLAM_JSON_URL))
    chapters = parse_kiwifu_markdown(md, asellam_data)
    dataset = build_verified_hisn_dataset(chapters)
    write_gzip_json(dataset, OUTPUT_GZ_PATH)

    a = dataset["audit"]
    size_kb = OUTPUT_GZ_PATH.stat().st_size / 1024
    print(
        f"[OK] data/hisn_al_muslim.json.gz ({size_kb:.1f} KB): "
        f"{a['volumes_count']} volumes, {a['chapters_count']} chapters, "
        f"{a['entries_count']} invocations, refs={a['references_present_count']}/{a['entries_count']}, "
        f"SHA-256={a['dataset_sha256']}"
    )
    for v in dataset["volumes"]:
        print(
            f"  - Book #{v['catalog_book_id'] + 1} ({v['slug']}): "
            f"{v['chapters_count']} chapters, {v['entries_count']} invocations"
        )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
