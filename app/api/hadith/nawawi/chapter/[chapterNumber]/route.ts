import { NextRequest, NextResponse } from "next/server";
import { getNawawi40Chapter } from "@/lib/nawawi-repository";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ chapterNumber: string }> }
) {
  const { chapterNumber: rawChapter } = await context.params;
  if (!/^\d{1,2}$/.test(rawChapter)) {
    return NextResponse.json(
      { error: "Invalid chapterNumber. Expected 1." },
      { status: 400 }
    );
  }

  const chapterNumber = Number.parseInt(rawChapter, 10);
  const { searchParams } = new URL(req.url);
  const rawLimit = searchParams.get("limit");
  const rawOffset = searchParams.get("offset");
  const limit = rawLimit ? Number.parseInt(rawLimit, 10) : undefined;
  const offset = rawOffset ? Number.parseInt(rawOffset, 10) : undefined;

  try {
    const data = getNawawi40Chapter(chapterNumber, { limit, offset });
    if (!data) {
      return NextResponse.json(
        { error: `Nawawi 40 chapter #${chapterNumber} not found.` },
        { status: 404 }
      );
    }
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("GET /api/hadith/nawawi/chapter/[chapterNumber] error:", error);
    return NextResponse.json(
      { error: "Unable to load verified Nawawi 40 chapter." },
      { status: 500 }
    );
  }
}
