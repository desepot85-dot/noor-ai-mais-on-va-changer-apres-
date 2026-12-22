import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  type HisnDatasetAudit,
  type HisnEntry,
  type HisnSearchHit,
  type HisnVolumeMeta,
  type HisnVolumeSlug,
  type VerifiedHisnDataset,
  isValidHisnVolumeSlug,
  searchVerifiedHisnEntries,
  validateVerifiedHisnDataset,
} from '@/lib/hisn-canonical';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const HISN_GZ_PATH = path.resolve(DATA_DIR, 'hisn_al_muslim.json.gz');
const HISN_JSON_PATH = path.resolve(DATA_DIR, 'hisn_al_muslim.json');

interface CachedHisnStore {
  dataset: VerifiedHisnDataset;
  volumeBySlug: Map<HisnVolumeSlug, HisnVolumeMeta>;
  entriesByVolume: Map<HisnVolumeSlug, HisnEntry[]>;
  entryByVolumeAndIndex: Map<HisnVolumeSlug, Map<number, HisnEntry>>;
}

let cachedStore: CachedHisnStore | null = null;

function loadRawDatasetFromDisk(): VerifiedHisnDataset {
  if (fs.existsSync(HISN_GZ_PATH)) {
    const raw = zlib.gunzipSync(fs.readFileSync(HISN_GZ_PATH)).toString('utf8');
    return JSON.parse(raw) as VerifiedHisnDataset;
  }
  if (fs.existsSync(HISN_JSON_PATH)) {
    return JSON.parse(fs.readFileSync(HISN_JSON_PATH, 'utf8')) as VerifiedHisnDataset;
  }
  throw new Error(
    'Verified Hisn Al-Muslim dataset (data/hisn_al_muslim.json.gz) not found. Run scripts/import_hisn_al_muslim.py first.'
  );
}

function getStore(): CachedHisnStore {
  if (cachedStore) return cachedStore;

  const dataset = loadRawDatasetFromDisk();
  const report = validateVerifiedHisnDataset(dataset);
  if (!report.ok) {
    throw new Error(
      `Verified Hisn Al-Muslim dataset failed integrity check: ${report.errors.slice(0, 5).join('; ')}`
    );
  }

  const volumeBySlug = new Map<HisnVolumeSlug, HisnVolumeMeta>();
  const entriesByVolume = new Map<HisnVolumeSlug, HisnEntry[]>();
  const entryByVolumeAndIndex = new Map<HisnVolumeSlug, Map<number, HisnEntry>>();

  for (const v of dataset.volumes) {
    volumeBySlug.set(v.slug, v);
    entriesByVolume.set(v.slug, []);
    entryByVolumeAndIndex.set(v.slug, new Map());
  }

  for (const e of dataset.entries) {
    entriesByVolume.get(e.volume_slug)?.push(e);
    entryByVolumeAndIndex.get(e.volume_slug)?.set(e.entry_index, e);
  }

  cachedStore = {
    dataset,
    volumeBySlug,
    entriesByVolume,
    entryByVolumeAndIndex,
  };
  return cachedStore;
}

export function getVerifiedHisnVolumeOverview(slug: string): {
  volume: HisnVolumeMeta;
  sources: VerifiedHisnDataset['sources'];
  audit: HisnDatasetAudit;
} | null {
  if (!isValidHisnVolumeSlug(slug)) return null;
  const store = getStore();
  const volume = store.volumeBySlug.get(slug);
  if (!volume) return null;
  return {
    volume,
    sources: store.dataset.sources,
    audit: store.dataset.audit,
  };
}

export function getVerifiedHisnEntry(
  slug: string,
  index: number
): {
  volume: HisnVolumeMeta;
  entry: HisnEntry;
  totalEntries: number;
  prevIndex: number | null;
  nextIndex: number | null;
} | null {
  if (!isValidHisnVolumeSlug(slug)) return null;
  if (!Number.isInteger(index) || index < 1) return null;
  const store = getStore();
  const volume = store.volumeBySlug.get(slug);
  const entry = store.entryByVolumeAndIndex.get(slug)?.get(index);
  if (!volume || !entry) return null;

  return {
    volume,
    entry,
    totalEntries: volume.entries_count,
    prevIndex: index > 1 ? index - 1 : null,
    nextIndex: index < volume.entries_count ? index + 1 : null,
  };
}

export function searchVerifiedHisnVolume(
  slug: string,
  query: string,
  limit = 20
): {
  volumeSlug: HisnVolumeSlug;
  query: string;
  totalHits: number;
  hits: HisnSearchHit[];
} | null {
  if (!isValidHisnVolumeSlug(slug)) return null;
  const store = getStore();
  const entries = store.entriesByVolume.get(slug);
  if (!entries) return null;
  const hits = searchVerifiedHisnEntries(entries, query, limit);
  return {
    volumeSlug: slug,
    query,
    totalHits: hits.length,
    hits,
  };
}

export function getVerifiedHisnAudit(slug: string): {
  volume: HisnVolumeMeta;
  sources: VerifiedHisnDataset['sources'];
  audit: HisnDatasetAudit;
  integrityVerified: boolean;
} | null {
  if (!isValidHisnVolumeSlug(slug)) return null;
  const store = getStore();
  const volume = store.volumeBySlug.get(slug);
  if (!volume) return null;
  return {
    volume,
    sources: store.dataset.sources,
    audit: store.dataset.audit,
    integrityVerified: true,
  };
}
