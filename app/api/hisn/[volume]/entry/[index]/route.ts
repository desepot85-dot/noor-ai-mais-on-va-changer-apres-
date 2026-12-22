import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedHisnEntry } from '@/lib/hisn-repository';

export const runtime = 'nodejs';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ volume: string; index: string }> }
) {
  const { volume, index } = await context.params;
  const parsedIndex = Number(index);
  if (!Number.isInteger(parsedIndex) || parsedIndex < 1) {
    return NextResponse.json(
      { error: 'Invalid invocation index; must be a positive integer.' },
      { status: 400 }
    );
  }

  try {
    const payload = getVerifiedHisnEntry(volume, parsedIndex);
    if (!payload) {
      return NextResponse.json(
        { error: `Invocation #${parsedIndex} not found in volume ${volume}` },
        { status: 404 }
      );
    }
    return NextResponse.json(payload, {
      headers: { 'Cache-Control': 'public, max-age=3600' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load Hisn Al-Muslim invocation';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
