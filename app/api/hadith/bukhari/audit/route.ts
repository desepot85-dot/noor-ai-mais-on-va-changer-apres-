import { NextResponse } from "next/server";
import { getSahihBukhariAudit } from "@/lib/bukhari-repository";

export async function GET() {
  try {
    const data = getSahihBukhariAudit();
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("GET /api/hadith/bukhari/audit error:", error);
    return NextResponse.json(
      { error: "Unable to load verified Sahih Al-Bukhari audit report." },
      { status: 500 }
    );
  }
}
