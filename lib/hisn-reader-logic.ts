import type { HisnEntry, HisnVolumeMeta, HisnVolumeSlug } from '@/lib/hisn-canonical';

export const HISN_VOLUME_SLUGS: ReadonlyArray<HisnVolumeSlug> = [
  'hisn-matin-soir',
  'hisn-priere-mosquee',
  'hisn-maison-quotidien',
  'hisn-voyage-protection',
  'hisn-epreuves-apaisement',
  'hisn-nuit-sommeil',
];

export type HisnDisplayMode = 'bilingual' | 'arabic' | 'transliteration' | 'french';

export type HisnTocTab = 'chapitres' | 'favoris' | 'recents';

export interface HisnStorageKeys {
  lastIndex: string;
  bookmarks: string;
  recents: string;
  notes: string;
}

export function getHisnStorageKeys(slug: HisnVolumeSlug): HisnStorageKeys {
  const prefix = `noor.hisn.${slug}`;
  return {
    lastIndex: `${prefix}.lastIndex`,
    bookmarks: `${prefix}.bookmarks`,
    recents: `${prefix}.recents`,
    notes: `${prefix}.notes`,
  };
}

export function isHisnSlug(value: string): value is HisnVolumeSlug {
  return (HISN_VOLUME_SLUGS as ReadonlyArray<string>).includes(value);
}

export function clampHisnEntryIndex(index: number, total: number): number {
  if (!Number.isFinite(index) || total <= 0) return 1;
  return Math.max(1, Math.min(total, Math.floor(index)));
}

export function computeHisnTickCount(total: number, maxTicks = 56): number {
  if (total <= 0) return 1;
  return Math.min(total, Math.max(1, maxTicks));
}

export function hisnTickToEntryIndex(
  tickZeroBased: number,
  tickCount: number,
  total: number
): number {
  if (total <= 1 || tickCount <= 1) return 1;
  const ratio = Math.max(0, Math.min(1, tickZeroBased / (tickCount - 1)));
  return clampHisnEntryIndex(Math.round(1 + ratio * (total - 1)), total);
}

export function hisnEntryToActiveTick(
  entryIndex: number,
  tickCount: number,
  total: number
): number {
  if (total <= 1 || tickCount <= 1) return 0;
  const clamped = clampHisnEntryIndex(entryIndex, total);
  const ratio = (clamped - 1) / (total - 1);
  return Math.round(ratio * (tickCount - 1));
}

export function formatHisnReference(entry: Pick<HisnEntry, 'reference_fr' | 'reference_ar'>): string {
  if (entry.reference_fr && entry.reference_ar) {
    return `${entry.reference_fr} (${entry.reference_ar})`;
  }
  return entry.reference_fr || entry.reference_ar || 'Hisn Al-Muslim — Cheikh Sa’îd Al-Qahtânî';
}

export function formatHisnClipboardText(
  entry: HisnEntry,
  volume: Pick<HisnVolumeMeta, 'title_fr' | 'attribution_line'>
): string {
  const ref = formatHisnReference(entry);
  const repeatLine =
    entry.repeat_count > 1 ? `\nRépétition recommandée : ${entry.repeat_count} fois` : '';
  return [
    `${volume.title_fr} — Chapitre ${entry.chapter_id} : ${entry.chapter_title_fr} (#${entry.canonical_number})`,
    '',
    entry.text_ar,
    '',
    entry.transliteration,
    '',
    entry.text_fr,
    repeatLine,
    `Source : ${ref}`,
    volume.attribution_line,
  ]
    .filter((line) => line !== undefined)
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function parseStoredHisnNumberList(raw: string | null, maxLen = 200): number[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<number>();
    const out: number[] = [];
    for (const item of parsed) {
      const n = Number(item);
      if (Number.isInteger(n) && n > 0 && !seen.has(n)) {
        seen.add(n);
        out.push(n);
        if (out.length >= maxLen) break;
      }
    }
    return out;
  } catch {
    return [];
  }
}

export function parseStoredHisnNotes(raw: string | null): Record<number, string> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const out: Record<number, string> = {};
    for (const [k, v] of Object.entries(parsed)) {
      const num = Number(k);
      if (Number.isInteger(num) && num > 0 && typeof v === 'string' && v.trim().length > 0) {
        out[num] = v.slice(0, 1500);
      }
    }
    return out;
  } catch {
    return {};
  }
}
