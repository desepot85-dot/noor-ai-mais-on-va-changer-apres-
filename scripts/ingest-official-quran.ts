import fs from "node:fs";
import path from "node:path";
import firebaseConfig from "../firebase-applet-config.json";
import {
  CANONICAL_SURAH_COUNT,
  CANONICAL_VERSES_PER_SURAH,
  stripArabicDiacritics,
  stripTranslationFootnotes,
  validateCompleteQuranDataset,
  type QuranAyahRecord,
  type QuranDataAuditLog,
  type QuranSurahRecord,
  type RevelationPlace,
  type SajdahType,
  type VerifiedQuranDataset,
} from "../lib/quran-canonical";

const QURAN_COM_BASE = "https://api.quran.com/api/v4";
const ALQURAN_CLOUD_BASE = "https://api.alquran.cloud/v1";
const POLITE_DELAY_MS = 150;
const MAX_RETRIES = 4;

interface QuranComChapter {
  id: number;
  revelation_place: string;
  revelation_order: number;
  bismillah_pre: boolean;
  name_simple: string;
  name_arabic: string;
  verses_count: number;
  pages: [number, number];
  translated_name?: { name?: string };
}

interface QuranComScriptVerse {
  id: number;
  verse_key: string;
  text_uthmani?: string;
  text_imlaei?: string;
}

interface QuranComVerseMeta {
  id: number;
  verse_number: number;
  verse_key: string;
  hizb_number: number;
  juz_number: number;
  page_number: number;
  sajdah_type?: string | null;
}

interface QuranComTranslationItem {
  resource_id: number;
  text: string;
  verse_key?: string;
}

interface AlQuranCloudSurahResponse {
  code: number;
  status: string;
  data: {
    number: number;
    numberOfAyahs: number;
    ayahs: Array<{
      number: number;
      numberInSurah: number;
      text: string;
      juz?: number;
      page?: number;
    }>;
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonWithRetry<T>(url: string, label: string): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt += 1) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 20000);
      const res = await fetch(url, {
        headers: {
          Accept: "application/json",
          "User-Agent": "NoorAI-OfficialQuranIngest/1.0",
        },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText} for ${label}`);
      }
      return (await res.json()) as T;
    } catch (err) {
      lastError = err;
      if (attempt < MAX_RETRIES) {
        const backoffMs = 400 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 150);
        console.warn(`  [Retry ${attempt}/${MAX_RETRIES - 1}] ${label} after ${backoffMs}ms...`);
        await sleep(backoffMs);
      }
    }
  }
  throw new Error(`Failed to fetch ${label} (${url}) after ${MAX_RETRIES} attempts: ${String(lastError)}`);
}

function normalizeSajdahType(raw: string | null | undefined): SajdahType {
  if (!raw) return null;
  const lower = raw.toLowerCase();
  if (lower.includes("obligatory") || lower.includes("wajib")) return "obligatory";
  if (lower.includes("recommended") || lower.includes("mustahab")) return "recommended";
  return null;
}

function toFirestoreValue(value: unknown): Record<string, unknown> {
  if (value === null || value === undefined) {
    return { nullValue: null };
  }
  if (typeof value === "boolean") {
    return { booleanValue: value };
  }
  if (typeof value === "number") {
    return { integerValue: String(Math.trunc(value)) };
  }
  if (typeof value === "string") {
    return { stringValue: value };
  }
  if (Array.isArray(value)) {
    return {
      arrayValue: {
        values: value.map((item) => toFirestoreValue(item)),
      },
    };
  }
  throw new Error(`Unsupported Firestore value type: ${typeof value}`);
}

function toFirestoreDocument(
  collectionPath: string,
  docId: string,
  record: object
): Record<string, unknown> {
  const fields: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(record)) {
    fields[k] = toFirestoreValue(v);
  }
  return {
    update: {
      name: `projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents/${collectionPath}/${docId}`,
      fields,
    },
  };
}

async function batchUpsertToFirestore(dataset: VerifiedQuranDataset, idToken: string): Promise<void> {
  const endpoint = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/${firebaseConfig.firestoreDatabaseId}/documents:commit`;
  const BATCH_SIZE = 400;

  // 1. Upsert Surahs first (so parent surahs exist for Ayah rules' exists() check)
  const surahWrites = dataset.surahs.map((s) => toFirestoreDocument("surahs", String(s.id), s));
  for (let i = 0; i < surahWrites.length; i += BATCH_SIZE) {
    const writes = surahWrites.slice(i, i + BATCH_SIZE);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ writes }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Firestore surahs batch commit failed (${res.status}): ${body}`);
    }
  }

  // 2. Upsert all 6,236 Ayahs in chunks of 400
  const ayahWrites = dataset.ayahs.map((a) => toFirestoreDocument("ayahs", String(a.id), a));
  for (let i = 0; i < ayahWrites.length; i += BATCH_SIZE) {
    const writes = ayahWrites.slice(i, i + BATCH_SIZE);
    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ writes }),
    });
    if (!res.ok) {
      const body = await res.text();
      throw new Error(`Firestore ayahs batch commit failed at offset ${i} (${res.status}): ${body}`);
    }
  }

  // 3. Upsert Audit Log
  const auditWrite = toFirestoreDocument("data_audit_logs", dataset.audit_log.id, dataset.audit_log);
  const res = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ writes: [auditWrite] }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Firestore data_audit_logs commit failed (${res.status}): ${body}`);
  }
}

async function runOfficialQuranIngestion(): Promise<void> {
  console.log("=== INGESTION OFFICIELLE DU SAINT CORAN (HAFS 'AN 'ASIM — MUSHAF DE MÉDINE) ===");
  console.log("Sources autorisées : api.quran.com/api/v4 (primaire) + api.alquran.cloud/v1 (miroir Tanzil)");
  console.log("Politique audio    : AUCUN AUDIO EXTERNE IMPORTÉ (custom_*_audio_url = null, audio_status = 'pending')");
  console.log("Politique IA       : 0 génération IA — 100 % téléchargement API officiel vérifié\n");

  // Step 1: Fetch all 114 chapters metadata from Quran.com v4
  const chaptersRes = await fetchJsonWithRetry<{ chapters: QuranComChapter[] }>(
    `${QURAN_COM_BASE}/chapters?language=fr`,
    "Quran.com chapters (1..114)"
  );

  if (!Array.isArray(chaptersRes.chapters) || chaptersRes.chapters.length !== CANONICAL_SURAH_COUNT) {
    throw new Error(
      `BLOCKING_INTEGRITY_ERROR: Quran.com returned ${chaptersRes.chapters?.length ?? 0} chapters, expected ${CANONICAL_SURAH_COUNT}`
    );
  }

  const sortedChapters = [...chaptersRes.chapters].sort((a, b) => a.id - b.id);
  const surahs: QuranSurahRecord[] = [];
  const ayahs: QuranAyahRecord[] = [];
  let globalAyahId = 0;
  let hamidullahFallbackUsedCount = 0;

  // Step 2: Sequentially fetch, cross-check, and assemble each Surah (1..114)
  for (let chapterNum = 1; chapterNum <= CANONICAL_SURAH_COUNT; chapterNum += 1) {
    const ch = sortedChapters[chapterNum - 1];
    const canonicalCount = CANONICAL_VERSES_PER_SURAH[chapterNum - 1];

    if (!ch || ch.id !== chapterNum) {
      throw new Error(`BLOCKING_INTEGRITY_ERROR: Missing chapter metadata for Surah ${chapterNum}`);
    }
    if (ch.verses_count !== canonicalCount) {
      throw new Error(
        `BLOCKING_INTEGRITY_ERROR: Quran.com chapter ${chapterNum} verses_count=${ch.verses_count} != canonical ${canonicalCount}`
      );
    }

    const [uthmaniRes, imlaeiRes, metaRes, mirrorRes] = await Promise.all([
      fetchJsonWithRetry<{ verses: QuranComScriptVerse[] }>(
        `${QURAN_COM_BASE}/quran/verses/uthmani?chapter_number=${chapterNum}`,
        `Uthmani Surah ${chapterNum}`
      ),
      fetchJsonWithRetry<{ verses: QuranComScriptVerse[] }>(
        `${QURAN_COM_BASE}/quran/verses/imlaei?chapter_number=${chapterNum}`,
        `Imlaei Surah ${chapterNum}`
      ),
      fetchJsonWithRetry<{ verses: QuranComVerseMeta[] }>(
        `${QURAN_COM_BASE}/verses/by_chapter/${chapterNum}?language=fr&words=false&per_page=300`,
        `Metadata Surah ${chapterNum}`
      ),
      fetchJsonWithRetry<AlQuranCloudSurahResponse>(
        `${ALQURAN_CLOUD_BASE}/surah/${chapterNum}/quran-uthmani`,
        `AlQuran.cloud Mirror Surah ${chapterNum}`
      ),
    ]);

    // Fetch Hamidullah French translation (ID 136 primary, AlQuran.cloud fallback)
    let translationTexts: string[] = [];
    try {
      const trRes = await fetchJsonWithRetry<{ translations: QuranComTranslationItem[] }>(
        `${QURAN_COM_BASE}/quran/translations/136?chapter_number=${chapterNum}`,
        `Hamidullah FR (136) Surah ${chapterNum}`
      );
      if (Array.isArray(trRes.translations) && trRes.translations.length === canonicalCount) {
        translationTexts = trRes.translations.map((t) => stripTranslationFootnotes(t.text ?? ""));
      }
    } catch {
      // Fallback to official AlQuran.cloud fr.hamidullah mirror
    }

    if (
      translationTexts.length !== canonicalCount ||
      translationTexts.some((t) => t.length === 0)
    ) {
      hamidullahFallbackUsedCount += 1;
      const mirrorTr = await fetchJsonWithRetry<AlQuranCloudSurahResponse>(
        `${ALQURAN_CLOUD_BASE}/surah/${chapterNum}/fr.hamidullah`,
        `AlQuran.cloud Hamidullah Fallback Surah ${chapterNum}`
      );
      if (!mirrorTr.data?.ayahs || mirrorTr.data.ayahs.length !== canonicalCount) {
        throw new Error(
          `BLOCKING_INTEGRITY_ERROR: Translation count mismatch on Surah ${chapterNum} (got ${mirrorTr.data?.ayahs?.length ?? 0}, expected ${canonicalCount})`
        );
      }
      translationTexts = mirrorTr.data.ayahs.map((a) => stripTranslationFootnotes(a.text ?? ""));
    }

    // Strict cross-verification against canonical count AND AlQuran.cloud/Tanzil mirror
    if (uthmaniRes.verses?.length !== canonicalCount) {
      throw new Error(
        `BLOCKING_INTEGRITY_ERROR: Uthmani Surah ${chapterNum} has ${uthmaniRes.verses?.length ?? 0} verses, expected ${canonicalCount}`
      );
    }
    if (imlaeiRes.verses?.length !== canonicalCount) {
      throw new Error(
        `BLOCKING_INTEGRITY_ERROR: Imlaei Surah ${chapterNum} has ${imlaeiRes.verses?.length ?? 0} verses, expected ${canonicalCount}`
      );
    }
    if (metaRes.verses?.length !== canonicalCount) {
      throw new Error(
        `BLOCKING_INTEGRITY_ERROR: Metadata Surah ${chapterNum} has ${metaRes.verses?.length ?? 0} verses, expected ${canonicalCount}`
      );
    }
    if (
      mirrorRes.code !== 200 ||
      mirrorRes.data?.number !== chapterNum ||
      mirrorRes.data?.numberOfAyahs !== canonicalCount ||
      mirrorRes.data?.ayahs?.length !== canonicalCount
    ) {
      throw new Error(
        `BLOCKING_MIRROR_MISMATCH: AlQuran.cloud mirror failed verification on Surah ${chapterNum} (got ${mirrorRes.data?.ayahs?.length ?? 0}, expected ${canonicalCount})`
      );
    }

    // Build maps by verse_key to guarantee exact alignment
    const uthmaniByKey = new Map<string, string>();
    for (const v of uthmaniRes.verses) {
      uthmaniByKey.set(v.verse_key, (v.text_uthmani ?? "").trim());
    }
    const imlaeiByKey = new Map<string, string>();
    for (const v of imlaeiRes.verses) {
      imlaeiByKey.set(v.verse_key, stripArabicDiacritics(v.text_imlaei ?? ""));
    }
    const metaByKey = new Map<string, QuranComVerseMeta>();
    for (const v of metaRes.verses) {
      metaByKey.set(v.verse_key, v);
    }
    const mirrorAyahNums = new Set<number>(mirrorRes.data.ayahs.map((a) => a.numberInSurah));

    const revelationPlace: RevelationPlace =
      ch.revelation_place?.toLowerCase() === "madinah" ? "madinah" : "makkah";
    const pagesRange: [number, number] = [
      Number(ch.pages?.[0] ?? metaRes.verses[0]?.page_number ?? 1),
      Number(ch.pages?.[1] ?? metaRes.verses[metaRes.verses.length - 1]?.page_number ?? 604),
    ];

    surahs.push({
      id: chapterNum,
      name_arabic: ch.name_arabic.trim(),
      name_simple: ch.name_simple.trim(),
      name_french: (ch.translated_name?.name ?? ch.name_simple).trim(),
      revelation_place: revelationPlace,
      revelation_order: ch.revelation_order,
      verses_count: canonicalCount,
      bismillah_pre: chapterNum !== 1 && chapterNum !== 9,
      pages_range: pagesRange,
      custom_surah_audio_url: null,
      audio_status: "pending",
    });

    for (let ayahNum = 1; ayahNum <= canonicalCount; ayahNum += 1) {
      const verseKey = `${chapterNum}:${ayahNum}`;
      if (!mirrorAyahNums.has(ayahNum)) {
        throw new Error(`BLOCKING_MIRROR_MISMATCH: Mirror missing verse ${verseKey}`);
      }

      const textUthmani = uthmaniByKey.get(verseKey);
      const textImlaeiClean = imlaeiByKey.get(verseKey);
      const meta = metaByKey.get(verseKey);
      const translationFr = translationTexts[ayahNum - 1];

      if (!textUthmani || !textImlaeiClean || !meta || !translationFr) {
        throw new Error(`BLOCKING_INTEGRITY_ERROR: Incomplete verse data at ${verseKey}`);
      }

      globalAyahId += 1;
      ayahs.push({
        id: globalAyahId,
        surah_id: chapterNum,
        ayah_number: ayahNum,
        verse_key: verseKey,
        text_uthmani: textUthmani,
        text_imlaei_clean: textImlaeiClean,
        translation_fr: translationFr,
        juz_number: meta.juz_number,
        hizb_number: meta.hizb_number,
        page_number: meta.page_number,
        sajdah_type: normalizeSajdahType(meta.sajdah_type),
        custom_audio_url: null,
        audio_status: "pending",
      });
    }

    if (chapterNum % 19 === 0 || chapterNum === CANONICAL_SURAH_COUNT) {
      console.log(
        `  [OK] Sourate ${String(chapterNum).padStart(3, "0")}/114 (${ch.name_simple}) — cumul vérifié : ${ayahs.length} versets`
      );
    }

    if (chapterNum < CANONICAL_SURAH_COUNT) {
      await sleep(POLITE_DELAY_MS);
    }
  }

  // Step 3: Execute blocking dataset validation & SHA-256 computation
  const verified = validateCompleteQuranDataset(surahs, ayahs);
  const importedAt = new Date().toISOString();
  const auditLog: QuranDataAuditLog = {
    id: `quran_audit_${importedAt.replace(/[^0-9]/g, "").slice(0, 14)}`,
    imported_at: importedAt,
    primary_source: "Quran Foundation API v4 (api.quran.com/api/v4 — King Fahd Complex Medina Mushaf)",
    mirror_source: "AlQuran.cloud / Tanzil.net (api.alquran.cloud/v1/surah/{1..114}/quran-uthmani)",
    translation_source:
      hamidullahFallbackUsedCount > 0
        ? "Quran.com v4 translation #136 + AlQuran.cloud fr.hamidullah fallback"
        : "Quran.com v4 translation #136 (Muhammad Hamidullah — King Fahd Complex revision)",
    translator_attribution: "Muhammad Hamidullah",
    surahs_count: verified.surahsCount,
    ayahs_count: verified.ayahsCount,
    sha256_hash: verified.sha256,
    audio_compliance_flag: "NO_EXTERNAL_AUDIO_COPYRIGHT_CLEAN",
    status: "VERIFIED_6236_COMPLETE",
  };

  const dataset: VerifiedQuranDataset = {
    audit_log: auditLog,
    surahs,
    ayahs,
  };

  // Step 4: Write verified local backup JSON atomically
  const dataDir = path.resolve(process.cwd(), "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const outputPath = path.join(dataDir, "verified-quran-114-6236.json");
  const tempPath = `${outputPath}.tmp`;
  fs.writeFileSync(tempPath, JSON.stringify(dataset), "utf8");
  fs.renameSync(tempPath, outputPath);

  // Step 5: Optional authenticated Firestore batch upsert when FIREBASE_ID_TOKEN is provided
  const firebaseIdToken = process.env.FIREBASE_ID_TOKEN?.trim();
  let firestoreSyncStatus =
    "Prêt pour synchronisation authentifiée (Firestore configuré + règles déployées ; définir FIREBASE_ID_TOKEN admin pour push direct CLI)";
  if (firebaseIdToken) {
    console.log("\nSynchronisation par lots idempotents vers Cloud Firestore...");
    await batchUpsertToFirestore(dataset, firebaseIdToken);
    firestoreSyncStatus = `SYNCHRONISÉ DANS FIRESTORE (${firebaseConfig.projectId} / ${firebaseConfig.firestoreDatabaseId})`;
  }

  // Step 6: Print full verification audit report
  console.log("\n======================================================================");
  console.log("RAPPORT D'AUDIT OFFICIEL — BASE DE DONNÉES DU SAINT CORAN");
  console.log("======================================================================");
  console.log(
    `${auditLog.surahs_count} Sourates | ${auditLog.ayahs_count.toLocaleString("fr-FR")} Versets | 0 génération IA | Audio en attente d'enregistrement propriétaire | Hash SHA-256 validé`
  );
  console.log(`- Statut              : ${auditLog.status}`);
  console.log(`- Conformité Audio    : ${auditLog.audio_compliance_flag}`);
  console.log(`- Hash SHA-256        : ${auditLog.sha256_hash}`);
  console.log(`- Traducteur          : ${auditLog.translator_attribution}`);
  console.log(`- Source Primaire     : ${auditLog.primary_source}`);
  console.log(`- Contrôle Croisé     : ${auditLog.mirror_source}`);
  console.log(`- Backup Vérifié      : data/verified-quran-114-6236.json`);
  console.log(`- Cloud Firestore     : ${firestoreSyncStatus}`);
  console.log("======================================================================\n");
}

runOfficialQuranIngestion().catch((err) => {
  console.error("\n[ÉCHEC BLOQUANT — TRANSACTION ANNULÉE]", err);
  process.exit(1);
});
