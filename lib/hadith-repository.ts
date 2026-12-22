import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import {
  parseBoundedPagination,
  searchVerifiedHadiths,
  validateVerifiedSahihMuslimDataset,
  type HadithSearchResultItem,
  type SahihMuslimAuditSummary,
  type SahihMuslimBookMeta,
  type SahihMuslimChapterRecord,
  type SahihMuslimHadithRecord,
  type SahihMuslimSources,
  type VerifiedSahihMuslimDataset,
} from "./hadith-canonical";

const DATA_DIR = path.resolve(process.cwd(), "data");
const SAHIH_MUSLIM_JSON_PATH = path.resolve(DATA_DIR, "sahih_muslim.json");

function assertConfinedDataPath(targetPath: string): string {
  const resolved = path.resolve(targetPath);
  if (!resolved.startsWith(DATA_DIR + path.sep)) {
    throw new Error("Path confinement violation");
  }
  return resolved;
}

let cachedDataset: VerifiedSahihMuslimDataset | null = null;
let cachedChaptersByNumber: Map<number, SahihMuslimChapterRecord> | null = null;
let cachedHadithsByChapter: Map<number, SahihMuslimHadithRecord[]> | null = null;
let cachedHadithByNumber: Map<number, SahihMuslimHadithRecord> | null = null;
let cachedHadithByRef: Map<string, SahihMuslimHadithRecord> | null = null;

function loadVerifiedSahihMuslimDataset(): VerifiedSahihMuslimDataset {
  if (cachedDataset) return cachedDataset;

  const gzPath = assertConfinedDataPath(`${SAHIH_MUSLIM_JSON_PATH}.gz`);
  const safePath = assertConfinedDataPath(SAHIH_MUSLIM_JSON_PATH);
  let raw: string;
  if (fs.existsSync(gzPath)) {
    raw = zlib.gunzipSync(fs.readFileSync(gzPath)).toString("utf8");
  } else if (fs.existsSync(safePath)) {
    raw = fs.readFileSync(safePath, "utf8");
  } else {
    throw new Error(
      "Verified Sahih Muslim dataset (data/sahih_muslim.json.gz) not found. Run scripts/import_sahih_muslim.py first."
    );
  }
  const parsed = JSON.parse(raw) as VerifiedSahihMuslimDataset;
  const check = validateVerifiedSahihMuslimDataset(parsed);
  if (!check.valid) {
    throw new Error(`Verified Sahih Muslim integrity check failed: ${check.reason}`);
  }

  cachedDataset = parsed;
  cachedChaptersByNumber = new Map(parsed.chapters.map((c) => [c.chapter_number, c]));
  cachedHadithsByChapter = new Map();
  cachedHadithByNumber = new Map();
  cachedHadithByRef = new Map();

  for (const h of parsed.hadiths) {
    cachedHadithByNumber.set(h.hadith_number, h);
    cachedHadithByRef.set(`${h.reference_book}:${h.reference_hadith}`, h);
    const list = cachedHadithsByChapter.get(h.chapter_number) ?? [];
    list.push(h);
    cachedHadithsByChapter.set(h.chapter_number, list);
  }

  return parsed;
}

export function getSahihMuslimOverview(): {
  source: "verified_canonical_store";
  book: SahihMuslimBookMeta;
  sources: SahihMuslimSources;
  audit: SahihMuslimAuditSummary;
  chapters: SahihMuslimChapterRecord[];
} {
  const dataset = loadVerifiedSahihMuslimDataset();
  return {
    source: "verified_canonical_store",
    book: dataset.book,
    sources: dataset.sources,
    audit: dataset.audit,
    chapters: dataset.chapters,
  };
}

export function getSahihMuslimChapter(
  chapterNumber: number,
  options?: { limit?: number; offset?: number }
): {
  source: "verified_canonical_store";
  chapter: SahihMuslimChapterRecord;
  total: number;
  offset: number;
  limit: number;
  hadiths: SahihMuslimHadithRecord[];
} | null {
  const dataset = loadVerifiedSahihMuslimDataset();
  if (!Number.isInteger(chapterNumber) || chapterNumber < 0) {
    return null;
  }
  const chapter = cachedChaptersByNumber?.get(chapterNumber);
  if (!chapter) return null;

  const all = cachedHadithsByChapter?.get(chapterNumber) ?? [];
  const { limit, offset } = parseBoundedPagination(
    options?.limit,
    options?.offset,
    700,
    all.length || 50
  );

  return {
    source: "verified_canonical_store",
    chapter,
    total: all.length,
    offset,
    limit,
    hadiths: all.slice(offset, offset + limit),
  };
}

export function getSahihMuslimHadithByNumber(hadithNumber: number): {
  source: "verified_canonical_store";
  hadith: SahihMuslimHadithRecord;
  chapter: SahihMuslimChapterRecord | null;
  prev_hadith_number: number | null;
  next_hadith_number: number | null;
} | null {
  const dataset = loadVerifiedSahihMuslimDataset();
  if (
    !Number.isInteger(hadithNumber) ||
    hadithNumber < 1 ||
    hadithNumber > dataset.hadiths.length
  ) {
    return null;
  }
  const hadith = cachedHadithByNumber?.get(hadithNumber);
  if (!hadith) return null;

  return {
    source: "verified_canonical_store",
    hadith,
    chapter: cachedChaptersByNumber?.get(hadith.chapter_number) ?? null,
    prev_hadith_number: hadithNumber > 1 ? hadithNumber - 1 : null,
    next_hadith_number: hadithNumber < dataset.hadiths.length ? hadithNumber + 1 : null,
  };
}

export function getSahihMuslimHadithByReference(
  bookNumber: number,
  hadithInBook: number
): SahihMuslimHadithRecord | null {
  loadVerifiedSahihMuslimDataset();
  if (!Number.isInteger(bookNumber) || !Number.isInteger(hadithInBook)) {
    return null;
  }
  return cachedHadithByRef?.get(`${bookNumber}:${hadithInBook}`) ?? null;
}

export function searchSahihMuslim(
  rawQuery: string,
  options?: { chapterNumber?: number; limit?: number; offset?: number }
): {
  source: "verified_canonical_store";
  query: string;
  total: number;
  results: HadithSearchResultItem[];
} {
  const dataset = loadVerifiedSahihMuslimDataset();
  const res = searchVerifiedHadiths(
    dataset.hadiths,
    cachedChaptersByNumber!,
    rawQuery,
    options
  );
  return {
    source: "verified_canonical_store",
    query: rawQuery.trim(),
    total: res.total,
    results: res.results,
  };
}

export function getSahihMuslimAudit(): {
  source: "verified_canonical_store";
  book: SahihMuslimBookMeta;
  sources: SahihMuslimSources;
  audit: SahihMuslimAuditSummary;
} {
  const dataset = loadVerifiedSahihMuslimDataset();
  return {
    source: "verified_canonical_store",
    book: dataset.book,
    sources: dataset.sources,
    audit: dataset.audit,
  };
}
