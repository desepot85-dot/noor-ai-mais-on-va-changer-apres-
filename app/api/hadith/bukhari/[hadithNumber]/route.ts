import { NextRequest, NextResponse } from "next/server";
import { getSahihBukhariHadithByNumber } from "@/lib/bukhari-repository";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ hadithNumber: string }> }
) {
  const { hadithNumber: rawNumber } = await context.params;
  if (!/^\d{1,5}$/.test(rawNumber)) {
    return NextResponse.json(
      { error: "Invalid hadithNumber. Expected a positive integer." },
      { status: 400 }
    );
  }

  const hadithNumber = Number.parseInt(rawNumber, 10);
  try {
    const data = getSahihBukhariHadithByNumber(hadithNumber);
    if (!data) {
      return NextResponse.json(
        { error: `Sahih Al-Bukhari hadith #${hadithNumber} not found.` },
        { status: 404 }
      );
    }
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("GET /api/hadith/bukhari/[hadithNumber] error:", error);
    return NextResponse.json(
      { error: "Unable to load verified Sahih Al-Bukhari hadith." },
      { status: 500 }
    );
  }
}
