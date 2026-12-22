import { NextRequest, NextResponse } from "next/server";
import { getSahihMuslimHadithByNumber } from "@/lib/hadith-repository";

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
    const data = getSahihMuslimHadithByNumber(hadithNumber);
    if (!data) {
      return NextResponse.json(
        { error: `Sahih Muslim hadith #${hadithNumber} not found.` },
        { status: 404 }
      );
    }
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("GET /api/hadith/muslim/[hadithNumber] error:", error);
    return NextResponse.json(
      { error: "Unable to load verified Sahih Muslim hadith." },
      { status: 500 }
    );
  }
}
