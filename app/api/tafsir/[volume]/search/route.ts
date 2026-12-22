import { NextRequest, NextResponse } from "next/server";
import {
  resolveTafsirVolumeParam,
  searchTafsirVolume,
} from "@/lib/tafsir-repository";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ volume: string }> }
) {
  try {
    const { volume } = await context.params;
    const volumeKey = resolveTafsirVolumeParam(volume);
    if (!volumeKey) {
      return NextResponse.json(
        { error: "Unknown or un-ingested Tafsir volume." },
        { status: 404 }
      );
    }

    const q = (req.nextUrl.searchParams.get("q") ?? "").slice(0, 140);
    const surahParam = req.nextUrl.searchParams.get("surah");
    const limitParam = req.nextUrl.searchParams.get("limit");
    const offsetParam = req.nextUrl.searchParams.get("offset");

    const surahId =
      surahParam && /^\d+$/.test(surahParam) ? Number(surahParam) : undefined;

    const data = searchTafsirVolume(volumeKey, q, {
      surahId,
      limit: limitParam ? Number(limitParam) : undefined,
      offset: offsetParam ? Number(offsetParam) : undefined,
    });
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("GET /api/tafsir/[volume]/search error:", error);
    return NextResponse.json(
      { error: "Unable to search verified Tafsir volume." },
      { status: 500 }
    );
  }
}
