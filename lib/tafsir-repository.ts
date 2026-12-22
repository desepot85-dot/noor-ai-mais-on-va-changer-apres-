import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import {
  isValidTafsirVolumeKey,
  searchVerifiedTafsirEntries,
  validateVerifiedShardedPartFile,
  validateVerifiedShardedSurahFile,
  validateVerifiedTafsirVolumeDataset,
  type TafsirAuditSummary,
  type TafsirEntryRecord,
  type TafsirSearchResultItem,
  type TafsirSourcesMeta,
  type TafsirSurahRecord,
  type TafsirVolumeKey,
  type TafsirVolumeMeta,
  type VerifiedShardedPartMeta,
  type VerifiedShardedTafsirManifest,
  type VerifiedShardedTafsirPart,
  type VerifiedShardedTafsirSurah,
  type VerifiedTafsirVolumeDataset,
} from "./tafsir-canonical";
import { parseBoundedPagination } from "./hadith-canonical";

const DATA_DIR = path.resolve(process.cwd(), "data");
const MAX_SHARDED_SURAHS_IN_CACHE = 6;
const MAX_SHARDED_PARTS_IN_CACHE = 2;

type VolumeSpec =
  | { kind: "single"; file: string; expectedEntries: number }
  | { kind: "sharded"; dir: string; expectedEntries: number };

const VOLUME_FILE_MAP: Record<TafsirVolumeKey, VolumeSpec> = {
  "ibn-kathir-tome-1": {
    kind: "single",
    file: "tafsir_ibn_kathir_tome1.json",
    expectedEntries: 293,
  },
  "ibn-kathir-tome-2": {
    kind: "single",
    file: "tafsir_ibn_kathir_tome2.json",
    expectedEntries: 376,
  },
  "ibn-kathir-tome-3": {
    kind: "single",
    file: "tafsir_ibn_kathir_tome3.json",
    expectedEntries: 285,
  },
  "ibn-kathir-tome-4": {
    kind: "single",
    file: "tafsir_ibn_kathir_tome4.json",
    expectedEntries: 410,
  },
  "ibn-kathir-tome-5": {
    kind: "single",
    file: "tafsir_ibn_kathir_tome5.json",
    expectedEntries: 886,
  },
  "ibn-kathir-tome-6": {
    kind: "single",
    file: "tafsir_ibn_kathir_tome6.json",
    expectedEntries: 1159,
  },
  "al-jalalayn": {
    kind: "single",
    file: "tafsir_al_jalalayn.json",
    expectedEntries: 6236,
  },
  "as-sadi": {
    kind: "single",
    file: "tafsir_as_sadi.json",
    expectedEntries: 6236,
  },
  "al-qurtubi": {
    kind: "sharded",
    dir: "tafsir_al_qurtubi",
    expectedEntries: 6236,
  },
  "at-tabari": {
    kind: "single",
    file: "tafsir_at_tabari_anthologie.json",
    expectedEntries: 1163,
  },
};

function assertConfinedDataPath(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error("Path confinement violation");
  }
  return resolved;
}

function readConfinedJsonMaybeGzipped<T>(baseJsonPath: string): T {
  const normalizedBase = baseJsonPath.endsWith(".gz")
    ? baseJsonPath.slice(0, -3)
    : baseJsonPath;
  const gzPath = assertConfinedDataPath(`${normalizedBase}.gz`);
  if (fs.existsSync(gzPath)) {
    const buf = zlib.gunzipSync(fs.readFileSync(gzPath));
    return JSON.parse(buf.toString("utf8")) as T;
  }
  const plainPath = assertConfinedDataPath(normalizedBase);
  if (fs.existsSync(plainPath)) {
    return JSON.parse(fs.readFileSync(plainPath, "utf8")) as T;
  }
  throw new Error(`Verified Tafsir dataset (${path.basename(baseJsonPath)}) not found.`);
}

interface CachedSingleVolumeState {
  kind: "single";
  dataset: VerifiedTafsirVolumeDataset;
  surahsById: Map<number, TafsirSurahRecord>;
  entriesBySurah: Map<number, TafsirEntryRecord[]>;
  entryByIndex: Map<number, TafsirEntryRecord>;
}

interface CachedShardedPartData {
  entries: TafsirEntryRecord[];
  entriesBySurah: Map<number, TafsirEntryRecord[]>;
  entryByIndex: Map<number, TafsirEntryRecord>;
}

interface CachedShardedVolumeState {
  kind: "sharded";
  dirPath: string;
  manifest: VerifiedShardedTafsirManifest;
  surahsById: Map<number, TafsirSurahRecord>;
  surahCache: Map<number, TafsirEntryRecord[]>;
  partCache: Map<number, CachedShardedPartData>;
}

type CachedVolumeState = CachedSingleVolumeState | CachedShardedVolumeState;

const cache = new Map<TafsirVolumeKey, CachedVolumeState>();

function loadVerifiedTafsirVolume(volumeKey: TafsirVolumeKey): CachedVolumeState {
  const existing = cache.get(volumeKey);
  if (existing) return existing;

  const spec = VOLUME_FILE_MAP[volumeKey];

  if (spec.kind === "sharded") {
    const dirPath = assertConfinedDataPath(path.resolve(DATA_DIR, spec.dir));
    const manifest = readConfinedJsonMaybeGzipped<VerifiedShardedTafsirManifest>(
      path.resolve(dirPath, "manifest.json")
    );
    if (
      !manifest.audit?.zero_ai_generation ||
      manifest.volume?.entries_count !== spec.expectedEntries
    ) {
      throw new Error(`Verified sharded Tafsir (${volumeKey}) manifest check failed.`);
    }
    const surahsById = new Map(manifest.surahs.map((s) => [s.surah_id, s]));
    const state: CachedShardedVolumeState = {
      kind: "sharded",
      dirPath,
      manifest,
      surahsById,
      surahCache: new Map(),
      partCache: new Map(),
    };
    cache.set(volumeKey, state);
    return state;
  }

  const parsed = readConfinedJsonMaybeGzipped<VerifiedTafsirVolumeDataset>(
    path.resolve(DATA_DIR, spec.file)
  );
  const check = validateVerifiedTafsirVolumeDataset(parsed, spec.expectedEntries);
  if (!check.valid) {
    throw new Error(`Verified Tafsir (${volumeKey}) integrity check failed: ${check.reason}`);
  }

  const surahsById = new Map(parsed.surahs.map((s) => [s.surah_id, s]));
  const entriesBySurah = new Map<number, TafsirEntryRecord[]>();
  const entryByIndex = new Map<number, TafsirEntryRecord>();

  for (const e of parsed.entries) {
    entryByIndex.set(e.entry_index, e);
    const list = entriesBySurah.get(e.surah_id) ?? [];
    list.push(e);
    entriesBySurah.set(e.surah_id, list);
  }

  const state: CachedSingleVolumeState = {
    kind: "single",
    dataset: parsed,
    surahsById,
    entriesBySurah,
    entryByIndex,
  };
  cache.set(volumeKey, state);
  return state;
}

function loadShardedPartData(
  state: CachedShardedVolumeState,
  partMeta: VerifiedShardedPartMeta,
  cacheResult = true
): CachedShardedPartData {
  const cached = state.partCache.get(partMeta.part_id);
  if (cached) {
    state.partCache.delete(partMeta.part_id);
    state.partCache.set(partMeta.part_id, cached);
    return cached;
  }

  const parsed = readConfinedJsonMaybeGzipped<VerifiedShardedTafsirPart>(
    path.resolve(state.dirPath, partMeta.file)
  );
  const requireEnglish = state.manifest.volume.has_english_edition !== false;
  const check = validateVerifiedShardedPartFile(parsed, partMeta, requireEnglish);
  if (!check.valid) {
    throw new Error(`Sharded part ${partMeta.part_id} integrity check failed: ${check.reason}`);
  }

  const entriesBySurah = new Map<number, TafsirEntryRecord[]>();
  const entryByIndex = new Map<number, TafsirEntryRecord>();
  for (const e of parsed.entries) {
    entryByIndex.set(e.entry_index, e);
    const list = entriesBySurah.get(e.surah_id) ?? [];
    list.push(e);
    entriesBySurah.set(e.surah_id, list);
  }

  const partData: CachedShardedPartData = {
    entries: parsed.entries,
    entriesBySurah,
    entryByIndex,
  };

  if (cacheResult) {
    if (state.partCache.size >= MAX_SHARDED_PARTS_IN_CACHE) {
      const oldestKey = state.partCache.keys().next().value;
      if (oldestKey !== undefined) {
        state.partCache.delete(oldestKey);
      }
    }
    state.partCache.set(partMeta.part_id, partData);
  }
  return partData;
}

function loadShardedSurahEntries(
  state: CachedShardedVolumeState,
  surahId: number,
  cacheResult = true
): TafsirEntryRecord[] | null {
  const surahRec = state.surahsById.get(surahId);
  if (!surahRec) return null;

  if (state.manifest.storage_format === "sharded_by_parts_v1" && state.manifest.parts) {
    const partMeta = state.manifest.parts.find(
      (p) => surahId >= p.start_surah && surahId <= p.end_surah
    );
    if (!partMeta) return null;
    const partData = loadShardedPartData(state, partMeta, cacheResult);
    return partData.entriesBySurah.get(surahId) ?? [];
  }

  const cached = state.surahCache.get(surahId);
  if (cached) {
    state.surahCache.delete(surahId);
    state.surahCache.set(surahId, cached);
    return cached;
  }

  const fileName = `surah_${String(surahId).padStart(3, "0")}.json`;
  const parsed = readConfinedJsonMaybeGzipped<VerifiedShardedTafsirSurah>(
    path.resolve(state.dirPath, fileName)
  );
  const requireEnglish = state.manifest.volume.has_english_edition !== false;
  const check = validateVerifiedShardedSurahFile(parsed, surahRec, requireEnglish);
  if (!check.valid) {
    throw new Error(`Sharded surah ${surahId} integrity check failed: ${check.reason}`);
  }

  if (cacheResult) {
    if (state.surahCache.size >= MAX_SHARDED_SURAHS_IN_CACHE) {
      const oldestKey = state.surahCache.keys().next().value;
      if (oldestKey !== undefined) {
        state.surahCache.delete(oldestKey);
      }
    }
    state.surahCache.set(surahId, parsed.entries);
  }
  return parsed.entries;
}

export function resolveTafsirVolumeParam(raw: string): TafsirVolumeKey | null {
  return isValidTafsirVolumeKey(raw) ? raw : null;
}

export function getTafsirVolumeOverview(volumeKey: TafsirVolumeKey): {
  source: "verified_canonical_store";
  volume: TafsirVolumeMeta;
  sources: TafsirSourcesMeta;
  audit: TafsirAuditSummary;
  surahs: TafsirSurahRecord[];
} {
  const state = loadVerifiedTafsirVolume(volumeKey);
  const meta = state.kind === "sharded" ? state.manifest : state.dataset;
  return {
    source: "verified_canonical_store",
    volume: meta.volume,
    sources: meta.sources,
    audit: meta.audit,
    surahs: meta.surahs,
  };
}

export function getTafsirEntryByIndex(
  volumeKey: TafsirVolumeKey,
  entryIndex: number
): {
  source: "verified_canonical_store";
  entry: TafsirEntryRecord;
  surah: TafsirSurahRecord | null;
  total_entries: number;
  prev_entry_index: number | null;
  next_entry_index: number | null;
} | null {
  const state = loadVerifiedTafsirVolume(volumeKey);
  const totalEntries =
    state.kind === "sharded"
      ? state.manifest.volume.entries_count
      : state.dataset.entries.length;

  if (
    !Number.isInteger(entryIndex) ||
    entryIndex < 1 ||
    entryIndex > totalEntries
  ) {
    return null;
  }

  let entry: TafsirEntryRecord | undefined;
  if (state.kind === "sharded") {
    if (state.manifest.storage_format === "sharded_by_parts_v1" && state.manifest.parts) {
      const partMeta = state.manifest.parts.find(
        (p) => entryIndex >= p.start_entry_index && entryIndex <= p.end_entry_index
      );
      if (!partMeta) return null;
      const partData = loadShardedPartData(state, partMeta, true);
      entry = partData.entryByIndex.get(entryIndex);
    } else {
      const surahRec = state.manifest.surahs.find(
        (s) => entryIndex >= s.start_entry_index && entryIndex <= s.end_entry_index
      );
      if (!surahRec) return null;
      const entries = loadShardedSurahEntries(state, surahRec.surah_id, true);
      entry = entries?.[entryIndex - surahRec.start_entry_index];
    }
  } else {
    entry = state.entryByIndex.get(entryIndex);
  }
  if (!entry) return null;

  return {
    source: "verified_canonical_store",
    entry,
    surah: state.surahsById.get(entry.surah_id) ?? null,
    total_entries: totalEntries,
    prev_entry_index: entryIndex > 1 ? entryIndex - 1 : null,
    next_entry_index: entryIndex < totalEntries ? entryIndex + 1 : null,
  };
}

export function getTafsirSurahEntries(
  volumeKey: TafsirVolumeKey,
  surahId: number,
  options?: { limit?: number; offset?: number }
): {
  source: "verified_canonical_store";
  surah: TafsirSurahRecord;
  total: number;
  offset: number;
  limit: number;
  entries: TafsirEntryRecord[];
} | null {
  const state = loadVerifiedTafsirVolume(volumeKey);
  if (!Number.isInteger(surahId) || surahId < 1) return null;
  const surah = state.surahsById.get(surahId);
  if (!surah) return null;

  const all =
    state.kind === "sharded"
      ? loadShardedSurahEntries(state, surahId, true) ?? []
      : state.entriesBySurah.get(surahId) ?? [];

  const { limit, offset } = parseBoundedPagination(
    options?.limit,
    options?.offset,
    50,
    Math.max(100, all.length)
  );
  return {
    source: "verified_canonical_store",
    surah,
    total: all.length,
    offset,
    limit,
    entries: all.slice(offset, offset + limit),
  };
}

export function searchTafsirVolume(
  volumeKey: TafsirVolumeKey,
  rawQuery: string,
  options?: { surahId?: number; limit?: number; offset?: number }
): {
  source: "verified_canonical_store";
  query: string;
  total: number;
  results: TafsirSearchResultItem[];
} {
  const state = loadVerifiedTafsirVolume(volumeKey);
  const trimmed = rawQuery.trim();

  if (state.kind === "single") {
    const res = searchVerifiedTafsirEntries(
      state.dataset.entries,
      state.surahsById,
      trimmed,
      options
    );
    return {
      source: "verified_canonical_store",
      query: trimmed,
      total: res.total,
      results: res.results,
    };
  }

  const { limit, offset } = parseBoundedPagination(
    options?.limit,
    options?.offset,
    30,
    100
  );

  const verseKeyMatch = /^(\d{1,3})\s*[:./-]\s*(\d{1,3})$/.exec(trimmed);
  const specificSurahId =
    options?.surahId !== undefined
      ? options.surahId
      : verseKeyMatch
      ? Number(verseKeyMatch[1])
      : undefined;

  // Fast path for 3-part sharded archives (only 3 files max!)
  if (state.manifest.storage_format === "sharded_by_parts_v1" && state.manifest.parts) {
    const targetParts =
      specificSurahId !== undefined
        ? state.manifest.parts.filter(
            (p) => specificSurahId >= p.start_surah && specificSurahId <= p.end_surah
          )
        : state.manifest.parts;

    let totalMatched = 0;
    const collected: TafsirSearchResultItem[] = [];

    for (const partMeta of targetParts) {
      const partData = loadShardedPartData(state, partMeta, targetParts.length === 1);
      const pool =
        specificSurahId !== undefined
          ? partData.entriesBySurah.get(specificSurahId) ?? []
          : partData.entries;
      if (pool.length === 0) continue;

      const res = searchVerifiedTafsirEntries(pool, state.surahsById, trimmed, {
        surahId: specificSurahId,
        limit: pool.length,
        offset: 0,
      });
      for (const item of res.results) {
        if (totalMatched >= offset && collected.length < limit) {
          collected.push(item);
        }
        totalMatched += 1;
      }
    }

    return {
      source: "verified_canonical_store",
      query: trimmed,
      total: totalMatched,
      results: collected,
    };
  }

  // Legacy per-surah sharded fallback
  const targetSurahIds: number[] =
    specificSurahId !== undefined
      ? [specificSurahId]
      : state.manifest.surahs.map((s) => s.surah_id);

  let totalMatched = 0;
  const collected: TafsirSearchResultItem[] = [];

  for (const sid of targetSurahIds) {
    const entries = loadShardedSurahEntries(state, sid, targetSurahIds.length === 1);
    if (!entries || entries.length === 0) continue;

    const perSurah = searchVerifiedTafsirEntries(entries, state.surahsById, trimmed, {
      surahId: sid,
      limit: entries.length,
      offset: 0,
    });
    if (perSurah.total === 0) continue;

    for (const item of perSurah.results) {
      if (totalMatched >= offset && collected.length < limit) {
        collected.push(item);
      }
      totalMatched += 1;
    }
  }

  return {
    source: "verified_canonical_store",
    query: trimmed,
    total: totalMatched,
    results: collected,
  };
}

export function getTafsirVolumeAudit(volumeKey: TafsirVolumeKey): {
  source: "verified_canonical_store";
  volume: TafsirVolumeMeta;
  sources: TafsirSourcesMeta;
  audit: TafsirAuditSummary;
} {
  const state = loadVerifiedTafsirVolume(volumeKey);
  const meta = state.kind === "sharded" ? state.manifest : state.dataset;
  return {
    source: "verified_canonical_store",
    volume: meta.volume,
    sources: meta.sources,
    audit: meta.audit,
  };
}
