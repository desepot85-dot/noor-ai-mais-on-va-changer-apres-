import { NextRequest, NextResponse } from "next/server";
import { getSahihMuslimChapter } from "@/lib/hadith-repository";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ chapterNumber: string }> }
) {
  const { chapterNumber: rawChapter } = await context.params;
  if (!/^\d{1,2}$/.test(rawChapter)) {
    return NextResponse.json(
      { error: "Invalid chapterNumber. Expected an integer between 0 and 56." },
      { status: 400 }
    );
  }
  const chapterNumber = Number.parseInt(rawChapter, 10);

  const { searchParams } = new URL(req.url);
  const rawLimit = searchParams.get("limit");
  const rawOffset = searchParams.get("offset");

  let limit: number | undefined;
  let offset: number | undefined;

  if (rawLimit !== null) {
    if (!/^\d{1,3}$/.test(rawLimit)) {
      return NextResponse.json({ error: "Invalid 'limit' parameter." }, { status: 400 });
    }
    limit = Number.parseInt(rawLimit, 10);
    if (limit < 1 || limit > 700) {
      return NextResponse.json(
        { error: "Parameter 'limit' must be between 1 and 700." },
        { status: 400 }
      );
    }
  }

  if (rawOffset !== null) {
    if (!/^\d{1,5}$/.test(rawOffset)) {
      return NextResponse.json({ error: "Invalid 'offset' parameter." }, { status: 400 });
    }
    offset = Number.parseInt(rawOffset, 10);
  }

  try {
    const data = getSahihMuslimChapter(chapterNumber, { limit, offset });
    if (!data) {
      return NextResponse.json(
        { error: `Sahih Muslim chapter ${chapterNumber} not found.` },
        { status: 404 }
      );
    }
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("GET /api/hadith/muslim/chapter/[chapterNumber] error:", error);
    return NextResponse.json(
      { error: "Unable to load verified Sahih Muslim chapter." },
      { status: 500 }
    );
  }
}
