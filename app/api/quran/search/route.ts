import { NextRequest, NextResponse } from "next/server";
import { searchQuran } from "@/lib/quran-repository";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") ?? "").trim();
  if (!q || q.length > 160) {
    return NextResponse.json(
      { error: "Query parameter 'q' is required (1 to 160 characters)." },
      { status: 400 }
    );
  }

  const rawLimit = searchParams.get("limit");
  const rawOffset = searchParams.get("offset");
  const limit = rawLimit ? Number.parseInt(rawLimit, 10) : 25;
  const offset = rawOffset ? Number.parseInt(rawOffset, 10) : 0;

  if (!Number.isFinite(limit) || !Number.isFinite(offset) || limit < 1 || offset < 0) {
    return NextResponse.json(
      { error: "Invalid pagination parameters." },
      { status: 400 }
    );
  }

  try {
    const data = await searchQuran(q, { limit, offset });
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("GET /api/quran/search error:", error);
    return NextResponse.json(
      { error: "Unable to search verified Quran dataset." },
      { status: 500 }
    );
  }
}
