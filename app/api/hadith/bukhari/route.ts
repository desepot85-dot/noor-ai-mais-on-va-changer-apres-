import { NextResponse } from "next/server";
import { getSahihBukhariOverview } from "@/lib/bukhari-repository";

export async function GET() {
  try {
    const data = getSahihBukhariOverview();
    return NextResponse.json(
      {
        source: data.source,
        book: data.book,
        sources: data.sources,
        status: data.audit.status,
        dataset_sha256: data.audit.dataset_sha256,
        zero_ai_generation: data.audit.zero_ai_generation,
        tashkil_coverage_pct: data.audit.tashkil_coverage_pct,
        french_coverage_pct: data.audit.french_coverage_pct,
        chapters_count: data.chapters.length,
        chapters: data.chapters,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /api/hadith/bukhari error:", error);
    return NextResponse.json(
      { error: "Unable to load verified Sahih Al-Bukhari index." },
      { status: 500 }
    );
  }
}
