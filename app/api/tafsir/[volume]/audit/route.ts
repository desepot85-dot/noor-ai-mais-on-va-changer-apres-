import { NextResponse } from "next/server";
import {
  getTafsirVolumeAudit,
  resolveTafsirVolumeParam,
} from "@/lib/tafsir-repository";

export async function GET(
  _req: Request,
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

    const data = getTafsirVolumeAudit(volumeKey);
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("GET /api/tafsir/[volume]/audit error:", error);
    return NextResponse.json(
      { error: "Unable to load verified Tafsir audit." },
      { status: 500 }
    );
  }
}
