import { NextRequest, NextResponse } from "next/server";
import { getAyahsByJuz } from "@/lib/quran-repository";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ juzNumber: string }> }
) {
  const { juzNumber } = await context.params;
  if (!/^\d{1,2}$/.test(juzNumber)) {
    return NextResponse.json(
      { error: "Invalid juzNumber. Expected integer 1..30." },
      { status: 400 }
    );
  }

  const juzNum = Number(juzNumber);
  if (!Number.isInteger(juzNum) || juzNum < 1 || juzNum > 30) {
    return NextResponse.json(
      { error: "juzNumber out of range. Expected integer 1..30." },
      { status: 400 }
    );
  }

  try {
    const result = await getAyahsByJuz(juzNum);
    if (!result) {
      return NextResponse.json({ error: "Juz not found." }, { status: 404 });
    }
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error(`GET /api/quran/juz/${juzNum} error:`, error);
    return NextResponse.json(
      { error: "Unable to load verified Juz." },
      { status: 500 }
    );
  }
}
