import { NextResponse } from "next/server";
import { getSahihMuslimAudit } from "@/lib/hadith-repository";

export async function GET() {
  try {
    const data = getSahihMuslimAudit();
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("GET /api/hadith/muslim/audit error:", error);
    return NextResponse.json(
      { error: "Unable to load verified Sahih Muslim audit report." },
      { status: 500 }
    );
  }
}
