import { NextRequest, NextResponse } from "next/server";
import { verifyQuranAdminRequest } from "@/lib/firebase-admin-auth";
import { updateProprietaryAudioMetadata } from "@/lib/quran-repository";
import { isValidAudioStatus } from "@/lib/quran-canonical";

export async function PATCH(req: NextRequest) {
  const authResult = await verifyQuranAdminRequest(req.headers);
  if (!authResult.authorized) {
    return NextResponse.json(
      { error: "Unauthorized: Admin authentication required." },
      { status: 401 }
    );
  }

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON payload." }, { status: 400 });
  }

  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Request body must be a JSON object." }, { status: 400 });
  }

  const allowedKeys = new Set(["surah_id", "verse_key", "custom_audio_url", "audio_status"]);
  for (const key of Object.keys(body)) {
    if (!allowedKeys.has(key)) {
      return NextResponse.json(
        { error: `Unexpected field '${key}'. Only audio metadata fields are permitted.` },
        { status: 400 }
      );
    }
  }

  const audioStatus = body.audio_status;
  if (!isValidAudioStatus(audioStatus)) {
    return NextResponse.json(
      { error: "Invalid audio_status. Allowed values: 'pending', 'uploaded', 'published'." },
      { status: 400 }
    );
  }

  const customAudioUrl = body.custom_audio_url;
  if (customAudioUrl !== null && typeof customAudioUrl !== "string") {
    return NextResponse.json(
      { error: "custom_audio_url must be a proprietary GCS string URL or null." },
      { status: 400 }
    );
  }

  try {
    const result = await updateProprietaryAudioMetadata(
      {
        surah_id: typeof body.surah_id === "number" ? body.surah_id : undefined,
        verse_key: typeof body.verse_key === "string" ? body.verse_key : undefined,
        custom_audio_url: customAudioUrl,
        audio_status: audioStatus,
      },
      {
        email: authResult.email ?? "admin",
        idToken: authResult.idToken,
      }
    );
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid audio update payload.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
