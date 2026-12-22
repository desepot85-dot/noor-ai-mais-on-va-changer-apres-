import { NextRequest, NextResponse } from "next/server";
import {
  getTafsirSurahEntries,
  resolveTafsirVolumeParam,
} from "@/lib/tafsir-repository";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ volume: string; surahId: string }> }
) {
  try {
    const { volume, surahId } = await context.params;
    const volumeKey = resolveTafsirVolumeParam(volume);
    if (!volumeKey) {
      return NextResponse.json(
        { error: "Unknown or un-ingested Tafsir volume." },
        { status: 404 }
      );
    }

    const parsedSurahId = Number(surahId);
    if (!Number.isInteger(parsedSurahId) || parsedSurahId < 1 || parsedSurahId > 114) {
      return NextResponse.json({ error: "Invalid surah ID." }, { status: 400 });
    }

    const limitParam = req.nextUrl.searchParams.get("limit");
    const offsetParam = req.nextUrl.searchParams.get("offset");
    const data = getTafsirSurahEntries(volumeKey, parsedSurahId, {
      limit: limitParam ? Number(limitParam) : undefined,
      offset: offsetParam ? Number(offsetParam) : undefined,
    });
    if (!data) {
      return NextResponse.json(
        { error: "Surah not present in this Tafsir volume." },
        { status: 404 }
      );
    }
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("GET /api/tafsir/[volume]/surah/[surahId] error:", error);
    return NextResponse.json(
      { error: "Unable to load Tafsir surah entries." },
      { status: 500 }
    );
  }
}
