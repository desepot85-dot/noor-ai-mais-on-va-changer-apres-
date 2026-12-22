import { NextResponse } from "next/server";
import {
  getTafsirEntryByIndex,
  resolveTafsirVolumeParam,
} from "@/lib/tafsir-repository";

export async function GET(
  _req: Request,
  context: { params: Promise<{ volume: string; index: string }> }
) {
  try {
    const { volume, index } = await context.params;
    const volumeKey = resolveTafsirVolumeParam(volume);
    if (!volumeKey) {
      return NextResponse.json(
        { error: "Unknown or un-ingested Tafsir volume." },
        { status: 404 }
      );
    }

    const parsedIndex = Number(index);
    if (!Number.isInteger(parsedIndex) || parsedIndex < 1) {
      return NextResponse.json(
        { error: "Invalid verse entry index." },
        { status: 400 }
      );
    }

    const data = getTafsirEntryByIndex(volumeKey, parsedIndex);
    if (!data) {
      return NextResponse.json(
        { error: "Tafsir verse entry not found." },
        { status: 404 }
      );
    }
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("GET /api/tafsir/[volume]/entry/[index] error:", error);
    return NextResponse.json(
      { error: "Unable to load verified Tafsir verse entry." },
      { status: 500 }
    );
  }
}
