import { NextRequest, NextResponse } from "next/server";
import { getSahihBukhariChapter } from "@/lib/bukhari-repository";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ chapterNumber: string }> }
) {
  const { chapterNumber: rawChapter } = await context.params;
  if (!/^\d{1,2}$/.test(rawChapter)) {
    return NextResponse.json(
      { error: "Invalid chapterNumber. Expected an integer between 1 and 97." },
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
    const data = getSahihBukhariChapter(chapterNumber, { limit, offset });
    if (!data) {
      return NextResponse.json(
        { error: `Sahih Al-Bukhari chapter #${chapterNumber} not found.` },
        { status: 404 }
      );
    }
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("GET /api/hadith/bukhari/chapter/[chapterNumber] error:", error);
    return NextResponse.json(
      { error: "Unable to load verified Sahih Al-Bukhari chapter." },
      { status: 500 }
    );
  }
}
