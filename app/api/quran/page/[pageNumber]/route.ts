import { NextRequest, NextResponse } from "next/server";
import { getAyahsByPage } from "@/lib/quran-repository";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ pageNumber: string }> }
) {
  const { pageNumber } = await context.params;
  if (!/^\d{1,3}$/.test(pageNumber)) {
    return NextResponse.json(
      { error: "Invalid pageNumber. Expected integer 1..604." },
      { status: 400 }
    );
  }

  const pageNum = Number(pageNumber);
  if (!Number.isInteger(pageNum) || pageNum < 1 || pageNum > 604) {
    return NextResponse.json(
      { error: "pageNumber out of range. Expected integer 1..604." },
      { status: 400 }
    );
  }

  try {
    const result = await getAyahsByPage(pageNum);
    if (!result) {
      return NextResponse.json({ error: "Page not found." }, { status: 404 });
    }
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error(`GET /api/quran/page/${pageNum} error:`, error);
    return NextResponse.json(
      { error: "Unable to load Medina Mushaf page." },
      { status: 500 }
    );
  }
}
