import { NextResponse } from "next/server";
import { getNawawi40Audit } from "@/lib/nawawi-repository";

export async function GET() {
  try {
    const data = getNawawi40Audit();
    return NextResponse.json(data, { status: 200 });
  } catch (error) {
    console.error("GET /api/hadith/nawawi/audit error:", error);
    return NextResponse.json(
      { error: "Unable to load verified Nawawi 40 audit report." },
      { status: 500 }
    );
  }
}
