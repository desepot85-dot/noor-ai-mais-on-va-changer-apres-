import { createHash } from 'node:crypto';

export type HisnVolumeSlug =
  | 'hisn-matin-soir'
  | 'hisn-priere-mosquee'
  | 'hisn-maison-quotidien'
  | 'hisn-voyage-protection'
  | 'hisn-epreuves-apaisement'
  | 'hisn-nuit-sommeil';

export const HISN_VOLUME_SLUGS: ReadonlyArray<HisnVolumeSlug> = [
  'hisn-matin-soir',
  'hisn-priere-mosquee',
  'hisn-maison-quotidien',
  'hisn-voyage-protection',
  'hisn-epreuves-apaisement',
  'hisn-nuit-sommeil',
];

export interface HisnChapterMeta {
  chapter_id: number;
  title_fr: string;
  title_ar: string;
  entries_count: number;
  start_entry_index: number;
  end_entry_index: number;
}

export interface HisnVolumeMeta {
  slug: HisnVolumeSlug;
  catalog_book_id: number;
  volume_number: number;
  title_fr: string;
  short_title: string;
  title_ar: string;
  subtitle_fr: string;
  edition_label: string;
  author_fr: string;
  author_ar: string;
  chapters_count: number;
  entries_count: number;
  attribution_line: string;
  chapters: HisnChapterMeta[];
}

export interface HisnEntry {
  volume_slug: HisnVolumeSlug;
  entry_index: number;
  canonical_number: number;
  chapter_id: number;
  chapter_title_fr: string;
  chapter_title_ar: string;
  text_ar: string;
  transliteration: string;
  text_fr: string;
  reference_fr: string;
  reference_ar: string;
  repeat_count: number;
}

export interface HisnSourceMeta {
  name: string;
  upstream: string;
  url: string;
}

export interface HisnDatasetAudit {
  ingested_at: string;
  zero_ai_generation: boolean;
  volumes_count: number;
  chapters_count: number;
  entries_count: number;
  arabic_coverage_pct: number;
  french_coverage_pct: number;
  transliteration_coverage_pct: number;
  references_present_count: number;
  dataset_sha256: string;
}

export interface VerifiedHisnDataset {
  work: {
    title_fr: string;
    title_ar: string;
    author_fr: string;
    author_ar: string;
    volumes_count: number;
    chapters_count: number;
    entries_count: number;
  };
  sources: {
    primary_bilingual_ar_fr: HisnSourceMeta;
    arabic_titles_and_references: HisnSourceMeta;
  };
  audit: HisnDatasetAudit;
  volumes: HisnVolumeMeta[];
  entries: HisnEntry[];
}

export interface HisnValidationReport {
  ok: boolean;
  errors: string[];
  volumesCount: number;
  chaptersCount: number;
  entriesCount: number;
  datasetSha256: string;
}

const ARABIC_DIACRITICS_RE =
  /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g;
const ARABIC_SCRIPT_RE = /[\u0600-\u06FF]/;

export function isValidHisnVolumeSlug(slug: string): slug is HisnVolumeSlug {
  return (HISN_VOLUME_SLUGS as ReadonlyArray<string>).includes(slug);
}

export function normalizeHisnSearchText(input: string): string {
  return input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(ARABIC_DIACRITICS_RE, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Deterministic SHA-256 digest matching scripts/import_hisn_al_muslim.py.
 */
export function computeHisnDatasetSha256(
  entries: ReadonlyArray<HisnEntry>
): string {
  const hash = createHash('sha256');
  const ordered = [...entries].sort((a, b) => {
    if (a.volume_slug !== b.volume_slug) {
      return a.volume_slug < b.volume_slug ? -1 : 1;
    }
    return a.entry_index - b.entry_index;
  });
  for (const e of ordered) {
    hash.update(
      `${e.volume_slug}|${e.entry_index}|${e.canonical_number}|${e.chapter_id}|${e.text_ar}|${e.text_fr}|${e.transliteration}\n`,
      'utf8'
    );
  }
  return hash.digest('hex');
}

export function validateVerifiedHisnDataset(
  dataset: VerifiedHisnDataset
): HisnValidationReport {
  const errors: string[] = [];

  if (!dataset.audit?.zero_ai_generation) {
    errors.push('audit.zero_ai_generation must be strictly true');
  }
  if (!Array.isArray(dataset.volumes) || dataset.volumes.length !== 6) {
    errors.push(`Expected 6 Hisn Al-Muslim volumes, got ${dataset.volumes?.length ?? 0}`);
  }
  if (!Array.isArray(dataset.entries) || dataset.entries.length === 0) {
    errors.push('Dataset entries array must be non-empty');
  }

  const seenChapters = new Set<number>();
  const volumeBySlug = new Map<string, HisnVolumeMeta>();
  for (const v of dataset.volumes ?? []) {
    if (!isValidHisnVolumeSlug(v.slug)) {
      errors.push(`Unknown Hisn volume slug: ${v.slug}`);
    }
    volumeBySlug.set(v.slug, v);
    for (const ch of v.chapters) {
      if (seenChapters.has(ch.chapter_id)) {
        errors.push(`Duplicate chapter_id ${ch.chapter_id} across volumes`);
      }
      seenChapters.add(ch.chapter_id);
    }
  }
  if (seenChapters.size !== 133) {
    errors.push(`Expected exactly 133 unique chapters, got ${seenChapters.size}`);
  }

  const entriesPerVolume = new Map<string, number>();
  for (const e of dataset.entries ?? []) {
    entriesPerVolume.set(e.volume_slug, (entriesPerVolume.get(e.volume_slug) ?? 0) + 1);
    if (!e.text_ar || !ARABIC_SCRIPT_RE.test(e.text_ar)) {
      errors.push(`Missing Arabic text in ${e.volume_slug}#${e.entry_index}`);
    }
    if (!e.text_fr || e.text_fr.trim().length === 0) {
      errors.push(`Missing French text in ${e.volume_slug}#${e.entry_index}`);
    }
    if (!e.transliteration || e.transliteration.trim().length === 0) {
      errors.push(`Missing transliteration in ${e.volume_slug}#${e.entry_index}`);
    }
    if (
      e.text_ar.includes('\ufffd') ||
      e.text_fr.includes('\ufffd') ||
      e.transliteration.includes('\ufffd')
    ) {
      errors.push(`Corrupted U+FFFD character in ${e.volume_slug}#${e.entry_index}`);
    }
  }

  for (const [slug, vol] of volumeBySlug) {
    const actual = entriesPerVolume.get(slug) ?? 0;
    if (actual !== vol.entries_count) {
      errors.push(`Volume ${slug} entries_count mismatch: meta=${vol.entries_count}, actual=${actual}`);
    }
  }

  const computedSha = computeHisnDatasetSha256(dataset.entries ?? []);
  if (dataset.audit?.dataset_sha256 !== computedSha) {
    errors.push(
      `SHA-256 mismatch: expected ${dataset.audit?.dataset_sha256}, computed ${computedSha}`
    );
  }

  return {
    ok: errors.length === 0,
    errors,
    volumesCount: dataset.volumes?.length ?? 0,
    chaptersCount: seenChapters.size,
    entriesCount: dataset.entries?.length ?? 0,
    datasetSha256: computedSha,
  };
}

export interface HisnSearchHit {
  entry_index: number;
  canonical_number: number;
  chapter_id: number;
  chapter_title_fr: string;
  chapter_title_ar: string;
  snippet_fr: string;
  snippet_ar: string;
  repeat_count: number;
  matched_field: 'number' | 'chapter' | 'french' | 'arabic' | 'transliteration';
}

export function searchVerifiedHisnEntries(
  entries: ReadonlyArray<HisnEntry>,
  rawQuery: string,
  limit = 20
): HisnSearchHit[] {
  const q = normalizeHisnSearchText(rawQuery);
  if (!q) return [];

  const maxHits = Math.max(1, Math.min(50, Math.floor(limit)));
  const hits: HisnSearchHit[] = [];

  for (const e of entries) {
    let matchedField: HisnSearchHit['matched_field'] | null = null;

    if (String(e.canonical_number) === q || String(e.entry_index) === q || `#${e.canonical_number}` === q) {
      matchedField = 'number';
    } else if (
      normalizeHisnSearchText(e.chapter_title_fr).includes(q) ||
      normalizeHisnSearchText(e.chapter_title_ar).includes(q)
    ) {
      matchedField = 'chapter';
    } else if (normalizeHisnSearchText(e.text_fr).includes(q)) {
      matchedField = 'french';
    } else if (normalizeHisnSearchText(e.text_ar).includes(q)) {
      matchedField = 'arabic';
    } else if (normalizeHisnSearchText(e.transliteration).includes(q)) {
      matchedField = 'transliteration';
    }

    if (matchedField) {
      hits.push({
        entry_index: e.entry_index,
        canonical_number: e.canonical_number,
        chapter_id: e.chapter_id,
        chapter_title_fr: e.chapter_title_fr,
        chapter_title_ar: e.chapter_title_ar,
        snippet_fr: e.text_fr.slice(0, 140),
        snippet_ar: e.text_ar.slice(0, 120),
        repeat_count: e.repeat_count,
        matched_field: matchedField,
      });
      if (hits.length >= maxHits) break;
    }
  }

  return hits;
}
