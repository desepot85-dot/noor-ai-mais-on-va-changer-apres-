import { NextRequest, NextResponse } from "next/server";
import { getNawawi40HadithByNumber } from "@/lib/nawawi-repository";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ hadithNumber: string }> }
) {
  const { hadithNumber: rawNumber } = await context.params;
  if (!/^\d{1,3}$/.test(rawNumber)) {
    return NextResponse.json(
      { error: "Invalid hadithNumber. Expected an integer between 1 and 42." },
      { status: 400 }
    );
  }

  const hadithNumber = Number.parseInt(rawNumber, 10);
  try {
    const data = getNawawi40HadithByNumber(hadithNumber);
    if (!data) {
      return NextResponse.json(
        { error: `Nawawi 40 hadith #${hadithNumber} not found.` },
        { status: 404 }
      );
    }
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("GET /api/hadith/nawawi/[hadithNumber] error:", error);
    return NextResponse.json(
      { error: "Unable to load verified Nawawi 40 hadith." },
      { status: 500 }
    );
  }
}
