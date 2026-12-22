import { NextResponse } from "next/server";
import { getQuranAuditLog } from "@/lib/quran-repository";

export async function GET() {
  try {
    const audit = await getQuranAuditLog();
    return NextResponse.json(audit, { status: 200 });
  } catch (error) {
    console.error("GET /api/quran/audit error:", error);
    return NextResponse.json(
      { error: "Unable to load Quran data audit log." },
      { status: 500 }
    );
  }
}
