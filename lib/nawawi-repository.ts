import fs from "node:fs";
import path from "node:path";
import {
  parseBoundedPagination,
  searchVerifiedHadiths,
  validateVerifiedNawawi40Dataset,
  type HadithSearchResultItem,
  type SahihMuslimAuditSummary,
  type SahihMuslimBookMeta,
  type SahihMuslimChapterRecord,
  type SahihMuslimHadithRecord,
  type SahihMuslimSources,
  type VerifiedSahihMuslimDataset,
} from "./hadith-canonical";

const DATA_DIR = path.resolve(process.cwd(), "data");
const NAWAWI_40_JSON_PATH = path.resolve(DATA_DIR, "nawawi40.json");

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

function loadVerifiedNawawi40Dataset(): VerifiedSahihMuslimDataset {
  if (cachedDataset) return cachedDataset;

  const safePath = assertConfinedDataPath(NAWAWI_40_JSON_PATH);
  if (!fs.existsSync(safePath)) {
    throw new Error(
      "Verified 40 Hadith of An-Nawawi dataset (data/nawawi40.json) not found. Run scripts/import_nawawi40.py first."
    );
  }

  const raw = fs.readFileSync(safePath, "utf8");
  const parsed = JSON.parse(raw) as VerifiedSahihMuslimDataset;
  const check = validateVerifiedNawawi40Dataset(parsed);
  if (!check.valid) {
    throw new Error(`Verified Nawawi 40 integrity check failed: ${check.reason}`);
  }

  cachedDataset = parsed;
  cachedChaptersByNumber = new Map(parsed.chapters.map((c) => [c.chapter_number, c]));
  cachedHadithsByChapter = new Map();
  cachedHadithByNumber = new Map();

  for (const h of parsed.hadiths) {
    cachedHadithByNumber.set(h.hadith_number, h);
    const list = cachedHadithsByChapter.get(h.chapter_number) ?? [];
    list.push(h);
    cachedHadithsByChapter.set(h.chapter_number, list);
  }

  return parsed;
}

export function getNawawi40Overview(): {
  source: "verified_canonical_store";
  book: SahihMuslimBookMeta;
  sources: SahihMuslimSources;
  audit: SahihMuslimAuditSummary;
  chapters: SahihMuslimChapterRecord[];
} {
  const dataset = loadVerifiedNawawi40Dataset();
  return {
    source: "verified_canonical_store",
    book: dataset.book,
    sources: dataset.sources,
    audit: dataset.audit,
    chapters: dataset.chapters,
  };
}

export function getNawawi40Chapter(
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
  loadVerifiedNawawi40Dataset();
  if (!Number.isInteger(chapterNumber) || chapterNumber < 1) {
    return null;
  }
  const chapter = cachedChaptersByNumber?.get(chapterNumber);
  if (!chapter) return null;

  const all = cachedHadithsByChapter?.get(chapterNumber) ?? [];
  const { limit, offset } = parseBoundedPagination(
    options?.limit,
    options?.offset,
    100,
    all.length || 42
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

export function getNawawi40HadithByNumber(hadithNumber: number): {
  source: "verified_canonical_store";
  hadith: SahihMuslimHadithRecord;
  chapter: SahihMuslimChapterRecord | null;
  prev_hadith_number: number | null;
  next_hadith_number: number | null;
} | null {
  const dataset = loadVerifiedNawawi40Dataset();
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

export function searchNawawi40(
  rawQuery: string,
  options?: { chapterNumber?: number; limit?: number; offset?: number }
): {
  source: "verified_canonical_store";
  query: string;
  total: number;
  results: HadithSearchResultItem[];
} {
  const dataset = loadVerifiedNawawi40Dataset();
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

export function getNawawi40Audit(): {
  source: "verified_canonical_store";
  book: SahihMuslimBookMeta;
  sources: SahihMuslimSources;
  audit: SahihMuslimAuditSummary;
} {
  const dataset = loadVerifiedNawawi40Dataset();
  return {
    source: "verified_canonical_store",
    book: dataset.book,
    sources: dataset.sources,
    audit: dataset.audit,
  };
}
