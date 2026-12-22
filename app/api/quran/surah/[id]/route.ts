import { NextRequest, NextResponse } from "next/server";
import { getSurahById } from "@/lib/quran-repository";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!/^\d{1,3}$/.test(id)) {
    return NextResponse.json(
      { error: "Invalid surah id. Expected integer 1..114." },
      { status: 400 }
    );
  }

  const surahId = Number(id);
  if (!Number.isInteger(surahId) || surahId < 1 || surahId > 114) {
    return NextResponse.json(
      { error: "Surah id out of range. Expected integer 1..114." },
      { status: 400 }
    );
  }

  try {
    const result = await getSurahById(surahId);
    if (!result) {
      return NextResponse.json({ error: "Surah not found." }, { status: 404 });
    }
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error(`GET /api/quran/surah/${surahId} error:`, error);
    return NextResponse.json(
      { error: "Unable to load verified Surah." },
      { status: 500 }
    );
  }
}
