import { NextRequest, NextResponse } from "next/server";
import { searchSahihBukhari } from "@/lib/bukhari-repository";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim();

  if (!q || q.length > 160) {
    return NextResponse.json(
      { error: "Query parameter 'q' is required (1 to 160 characters)." },
      { status: 400 }
    );
  }

  const rawChapter = searchParams.get("chapter");
  let chapterNumber: number | undefined;
  if (rawChapter !== null && rawChapter !== "") {
    if (!/^\d{1,2}$/.test(rawChapter)) {
      return NextResponse.json(
        { error: "Invalid 'chapter' filter parameter." },
        { status: 400 }
      );
    }
    chapterNumber = Number.parseInt(rawChapter, 10);
  }

  const rawLimit = searchParams.get("limit");
  const rawOffset = searchParams.get("offset");
  const limit = rawLimit ? Number.parseInt(rawLimit, 10) : 25;
  const offset = rawOffset ? Number.parseInt(rawOffset, 10) : 0;

  if (
    !Number.isInteger(limit) ||
    !Number.isInteger(offset) ||
    limit < 1 ||
    limit > 100 ||
    offset < 0
  ) {
    return NextResponse.json(
      { error: "Invalid pagination parameters (limit: 1..100, offset >= 0)." },
      { status: 400 }
    );
  }

  try {
    const data = searchSahihBukhari(q, { chapterNumber, limit, offset });
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("GET /api/hadith/bukhari/search error:", error);
    return NextResponse.json(
      { error: "Unable to search verified Sahih Al-Bukhari dataset." },
      { status: 500 }
    );
  }
}
