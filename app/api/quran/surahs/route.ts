import { NextResponse } from "next/server";
import { getAllSurahs } from "@/lib/quran-repository";

export async function GET() {
  try {
    const data = await getAllSurahs();
    return NextResponse.json(
      {
        count: data.surahs.length,
        source: data.source,
        translator_attribution: data.audit.translator_attribution,
        audio_compliance_flag: data.audit.audio_compliance_flag,
        status: data.audit.status,
        sha256_hash: data.audit.sha256_hash,
        surahs: data.surahs,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("GET /api/quran/surahs error:", error);
    return NextResponse.json(
      { error: "Unable to load verified Quran surahs." },
      { status: 500 }
    );
  }
}
