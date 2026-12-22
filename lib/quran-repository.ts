import fs from "node:fs";
import path from "node:path";
import { collection, doc, getDoc, getDocs, query, where } from "firebase/firestore";
import {
  db,
  firebaseProjectConfig,
  handleFirestoreError,
  OperationType,
  testConnection,
} from "./firebase";
import {
  CANONICAL_SURAH_COUNT,
  CANONICAL_TOTAL_AYAHS,
  computeQuranDatasetSha256,
  isValidAudioStatus,
  isValidVerseKey,
  searchVerifiedAyahs,
  validateProprietaryAudioUrl,
  type AudioStatus,
  type QuranAyahRecord,
  type QuranDataAuditLog,
  type QuranSearchResultItem,
  type QuranSurahRecord,
  type VerifiedQuranDataset,
} from "./quran-canonical";

interface CustomAudioOverride {
  custom_audio_url: string | null;
  audio_status: AudioStatus;
  updated_at: string;
  updated_by: string;
}

interface CustomAudioRegistry {
  surahs: Record<string, CustomAudioOverride>;
  ayahs: Record<string, CustomAudioOverride>;
}

const DATA_DIR = path.resolve(process.cwd(), "data");
const VERIFIED_JSON_PATH = path.resolve(DATA_DIR, "verified-quran-114-6236.json");
const AUDIO_OVERRIDES_PATH = path.resolve(DATA_DIR, "custom-audio-overrides.json");

function assertConfinedDataPath(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error("Path confinement violation");
  }
  return resolved;
}

let cachedDataset: VerifiedQuranDataset | null = null;
let cachedSurahsById: Map<number, QuranSurahRecord> | null = null;
let cachedAyahsBySurah: Map<number, QuranAyahRecord[]> | null = null;
let cachedAyahsByPage: Map<number, QuranAyahRecord[]> | null = null;
let cachedAyahsByJuz: Map<number, QuranAyahRecord[]> | null = null;
let cachedAyahByKey: Map<string, QuranAyahRecord> | null = null;

function loadVerifiedLocalDataset(): VerifiedQuranDataset {
  if (cachedDataset) return cachedDataset;

  const safePath = assertConfinedDataPath(VERIFIED_JSON_PATH);
  if (!fs.existsSync(safePath)) {
    throw new Error(
      "Official Quran verified dataset (data/verified-quran-114-6236.json) not found. Run scripts/ingest-official-quran.ts first."
    );
  }

  const raw = fs.readFileSync(safePath, "utf8");
  const parsed = JSON.parse(raw) as VerifiedQuranDataset;

  if (
    parsed.surahs.length !== CANONICAL_SURAH_COUNT ||
    parsed.ayahs.length !== CANONICAL_TOTAL_AYAHS
  ) {
    throw new Error("Verified dataset integrity error: invalid canonical surah/ayah count.");
  }

  const computedHash = computeQuranDatasetSha256(parsed.ayahs);
  if (computedHash !== parsed.audit_log.sha256_hash) {
    throw new Error("Verified dataset integrity error: SHA-256 digest mismatch.");
  }

  cachedDataset = parsed;
  cachedSurahsById = new Map(parsed.surahs.map((s) => [s.id, s]));
  cachedAyahsBySurah = new Map();
  cachedAyahsByPage = new Map();
  cachedAyahsByJuz = new Map();
  cachedAyahByKey = new Map();

  for (const ayah of parsed.ayahs) {
    cachedAyahByKey.set(ayah.verse_key, ayah);

    const bySurah = cachedAyahsBySurah.get(ayah.surah_id) ?? [];
    bySurah.push(ayah);
    cachedAyahsBySurah.set(ayah.surah_id, bySurah);

    const byPage = cachedAyahsByPage.get(ayah.page_number) ?? [];
    byPage.push(ayah);
    cachedAyahsByPage.set(ayah.page_number, byPage);

    const byJuz = cachedAyahsByJuz.get(ayah.juz_number) ?? [];
    byJuz.push(ayah);
    cachedAyahsByJuz.set(ayah.juz_number, byJuz);
  }

  return parsed;
}

function readAudioOverrides(): CustomAudioRegistry {
  const safePath = assertConfinedDataPath(AUDIO_OVERRIDES_PATH);
  if (!fs.existsSync(safePath)) {
    return { surahs: {}, ayahs: {} };
  }
  try {
    const raw = fs.readFileSync(safePath, "utf8");
    const parsed = JSON.parse(raw) as CustomAudioRegistry;
    return {
      surahs: parsed.surahs ?? {},
      ayahs: parsed.ayahs ?? {},
    };
  } catch {
    return { surahs: {}, ayahs: {} };
  }
}

function writeAudioOverrides(registry: CustomAudioRegistry): void {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const safePath = assertConfinedDataPath(AUDIO_OVERRIDES_PATH);
  const tmpPath = `${safePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(registry, null, 2), "utf8");
  fs.renameSync(tmpPath, safePath);
}

function applySurahAudioOverride(
  surah: QuranSurahRecord,
  overrides: CustomAudioRegistry
): QuranSurahRecord {
  const ov = overrides.surahs[String(surah.id)];
  if (!ov) return surah;
  return {
    ...surah,
    custom_surah_audio_url: ov.custom_audio_url,
    audio_status: ov.audio_status,
  };
}

function applyAyahAudioOverride(
  ayah: QuranAyahRecord,
  overrides: CustomAudioRegistry
): QuranAyahRecord {
  const ov = overrides.ayahs[ayah.verse_key];
  if (!ov) return ayah;
  return {
    ...ayah,
    custom_audio_url: ov.custom_audio_url,
    audio_status: ov.audio_status,
  };
}

/**
 * Attempts to read Surahs from live Cloud Firestore when populated;
 * transparently serves the SHA-256 verified canonical backup dataset when
 * Firestore collections are empty prior to admin-authenticated seeding.
 */
async function tryFetchSurahsFromFirestore(): Promise<QuranSurahRecord[] | null> {
  try {
    await testConnection();
    const q = query(collection(db, "surahs"), where("id", ">=", 1));
    const snap = await getDocs(q);
    if (snap.size === CANONICAL_SURAH_COUNT) {
      const items = snap.docs.map((d) => d.data() as QuranSurahRecord);
      items.sort((a, b) => a.id - b.id);
      return items;
    }
    return null;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, "surahs");
    } catch {
      return null;
    }
  }
}

async function tryFetchSurahWithAyahsFromFirestore(
  surahId: number
): Promise<{ surah: QuranSurahRecord; ayahs: QuranAyahRecord[] } | null> {
  try {
    await testConnection();
    const surahSnap = await getDoc(doc(db, "surahs", String(surahId)));
    if (!surahSnap.exists()) return null;
    const surah = surahSnap.data() as QuranSurahRecord;
    const ayahsQuery = query(collection(db, "ayahs"), where("surah_id", "==", surahId));
    const ayahsSnap = await getDocs(ayahsQuery);
    if (ayahsSnap.size !== surah.verses_count) return null;
    const ayahs = ayahsSnap.docs.map((d) => d.data() as QuranAyahRecord);
    ayahs.sort((a, b) => a.ayah_number - b.ayah_number);
    return { surah, ayahs };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.GET, `surahs/${surahId}`);
    } catch {
      return null;
    }
  }
}

async function patchFirestoreAudioDocument(
  collectionName: "surahs" | "ayahs",
  docId: string,
  audioField: "custom_surah_audio_url" | "custom_audio_url",
  audioUrl: string | null,
  audioStatus: AudioStatus,
  idToken: string
): Promise<boolean> {
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${firebaseProjectConfig.projectId}/databases/${firebaseProjectConfig.firestoreDatabaseId}/documents/${collectionName}/${docId}`;
  const url = `${baseUrl}?updateMask.fieldPaths=${audioField}&updateMask.fieldPaths=audio_status`;

  const res = await fetch(url, {
    method: "PATCH",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({
      fields: {
        [audioField]: audioUrl === null ? { nullValue: null } : { stringValue: audioUrl },
        audio_status: { stringValue: audioStatus },
      },
    }),
  });
  return res.ok;
}

export async function getAllSurahs(): Promise<{
  source: "firestore" | "verified_canonical_store";
  surahs: QuranSurahRecord[];
  audit: QuranDataAuditLog;
}> {
  const dataset = loadVerifiedLocalDataset();
  const overrides = readAudioOverrides();
  const fsSurahs = await tryFetchSurahsFromFirestore();

  if (fsSurahs) {
    return {
      source: "firestore",
      surahs: fsSurahs,
      audit: dataset.audit_log,
    };
  }

  return {
    source: "verified_canonical_store",
    surahs: dataset.surahs.map((s) => applySurahAudioOverride(s, overrides)),
    audit: dataset.audit_log,
  };
}

export async function getSurahById(surahId: number): Promise<{
  source: "firestore" | "verified_canonical_store";
  surah: QuranSurahRecord;
  ayahs: QuranAyahRecord[];
  translator_attribution: string;
} | null> {
  if (!Number.isInteger(surahId) || surahId < 1 || surahId > CANONICAL_SURAH_COUNT) {
    return null;
  }

  const dataset = loadVerifiedLocalDataset();
  const fsResult = await tryFetchSurahWithAyahsFromFirestore(surahId);
  if (fsResult) {
    return {
      source: "firestore",
      surah: fsResult.surah,
      ayahs: fsResult.ayahs,
      translator_attribution: dataset.audit_log.translator_attribution,
    };
  }

  const overrides = readAudioOverrides();
  const surah = cachedSurahsById?.get(surahId);
  const ayahs = cachedAyahsBySurah?.get(surahId) ?? [];
  if (!surah) return null;

  return {
    source: "verified_canonical_store",
    surah: applySurahAudioOverride(surah, overrides),
    ayahs: ayahs.map((a) => applyAyahAudioOverride(a, overrides)),
    translator_attribution: dataset.audit_log.translator_attribution,
  };
}

export async function getAyahsByPage(pageNumber: number): Promise<{
  page_number: number;
  count: number;
  ayahs: QuranAyahRecord[];
  translator_attribution: string;
} | null> {
  if (!Number.isInteger(pageNumber) || pageNumber < 1 || pageNumber > 604) {
    return null;
  }
  const dataset = loadVerifiedLocalDataset();
  const overrides = readAudioOverrides();
  const ayahs = (cachedAyahsByPage?.get(pageNumber) ?? []).map((a) =>
    applyAyahAudioOverride(a, overrides)
  );
  return {
    page_number: pageNumber,
    count: ayahs.length,
    ayahs,
    translator_attribution: dataset.audit_log.translator_attribution,
  };
}

export async function getAyahsByJuz(juzNumber: number): Promise<{
  juz_number: number;
  count: number;
  ayahs: QuranAyahRecord[];
  translator_attribution: string;
} | null> {
  if (!Number.isInteger(juzNumber) || juzNumber < 1 || juzNumber > 30) {
    return null;
  }
  const dataset = loadVerifiedLocalDataset();
  const overrides = readAudioOverrides();
  const ayahs = (cachedAyahsByJuz?.get(juzNumber) ?? []).map((a) =>
    applyAyahAudioOverride(a, overrides)
  );
  return {
    juz_number: juzNumber,
    count: ayahs.length,
    ayahs,
    translator_attribution: dataset.audit_log.translator_attribution,
  };
}

export async function searchQuran(
  rawQuery: string,
  options?: { limit?: number; offset?: number }
): Promise<{
  query: string;
  total: number;
  results: QuranSearchResultItem[];
  translator_attribution: string;
}> {
  const dataset = loadVerifiedLocalDataset();
  const overrides = readAudioOverrides();
  const res = searchVerifiedAyahs(dataset.ayahs, cachedSurahsById!, rawQuery, options);
  return {
    query: rawQuery.trim(),
    total: res.total,
    results: res.results.map((item) => ({
      ...item,
      ayah: applyAyahAudioOverride(item.ayah, overrides),
    })),
    translator_attribution: dataset.audit_log.translator_attribution,
  };
}

export async function getQuranAuditLog(): Promise<QuranDataAuditLog> {
  const dataset = loadVerifiedLocalDataset();
  return dataset.audit_log;
}

export interface UpdateAudioPayload {
  surah_id?: number;
  verse_key?: string;
  custom_audio_url: string | null;
  audio_status: AudioStatus;
}

export async function updateProprietaryAudioMetadata(
  payload: UpdateAudioPayload,
  adminActor: { email: string; idToken?: string }
): Promise<{
  ok: true;
  target: "surah" | "ayah";
  key: string;
  custom_audio_url: string | null;
  audio_status: AudioStatus;
  synced_to_firestore: boolean;
}> {
  loadVerifiedLocalDataset();

  const hasSurah = payload.surah_id !== undefined;
  const hasVerse = payload.verse_key !== undefined;
  if (hasSurah === hasVerse) {
    throw new Error("Provide exactly one of 'surah_id' (1..114) or 'verse_key' ('1:1'..'114:6').");
  }

  if (!isValidAudioStatus(payload.audio_status)) {
    throw new Error("Invalid audio_status. Must be 'pending', 'uploaded', or 'published'.");
  }

  const urlCheck = validateProprietaryAudioUrl(payload.custom_audio_url);
  if (!urlCheck.valid) {
    throw new Error(urlCheck.reason ?? "Invalid proprietary audio URL.");
  }
  const normalizedUrl = payload.custom_audio_url === null ? null : payload.custom_audio_url.trim();

  if (payload.audio_status !== "pending" && normalizedUrl === null) {
    throw new Error("custom_audio_url is required when audio_status is 'uploaded' or 'published'.");
  }

  const registry = readAudioOverrides();
  const nowIso = new Date().toISOString();
  let syncedToFirestore = false;

  if (hasSurah) {
    const surahId = Number(payload.surah_id);
    if (!Number.isInteger(surahId) || surahId < 1 || surahId > CANONICAL_SURAH_COUNT) {
      throw new Error("Invalid surah_id. Must be an integer between 1 and 114.");
    }
    registry.surahs[String(surahId)] = {
      custom_audio_url: normalizedUrl,
      audio_status: payload.audio_status,
      updated_at: nowIso,
      updated_by: adminActor.email,
    };
    writeAudioOverrides(registry);

    if (adminActor.idToken) {
      syncedToFirestore = await patchFirestoreAudioDocument(
        "surahs",
        String(surahId),
        "custom_surah_audio_url",
        normalizedUrl,
        payload.audio_status,
        adminActor.idToken
      );
    }

    return {
      ok: true,
      target: "surah",
      key: String(surahId),
      custom_audio_url: normalizedUrl,
      audio_status: payload.audio_status,
      synced_to_firestore: syncedToFirestore,
    };
  }

  const verseKey = String(payload.verse_key).trim();
  if (!isValidVerseKey(verseKey)) {
    throw new Error("Invalid verse_key. Must match canonical range '1:1'..'114:6'.");
  }
  const ayah = cachedAyahByKey?.get(verseKey);
  if (!ayah) {
    throw new Error(`Canonical verse '${verseKey}' not found.`);
  }

  registry.ayahs[verseKey] = {
    custom_audio_url: normalizedUrl,
    audio_status: payload.audio_status,
    updated_at: nowIso,
    updated_by: adminActor.email,
  };
  writeAudioOverrides(registry);

  if (adminActor.idToken) {
    syncedToFirestore = await patchFirestoreAudioDocument(
      "ayahs",
      String(ayah.id),
      "custom_audio_url",
      normalizedUrl,
      payload.audio_status,
      adminActor.idToken
    );
  }

  return {
    ok: true,
    target: "ayah",
    key: verseKey,
    custom_audio_url: normalizedUrl,
    audio_status: payload.audio_status,
    synced_to_firestore: syncedToFirestore,
  };
}
