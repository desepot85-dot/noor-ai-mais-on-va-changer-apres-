import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedHisnVolumeOverview } from '@/lib/hisn-repository';

export const runtime = 'nodejs';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ volume: string }> }
) {
  const { volume } = await context.params;
  try {
    const overview = getVerifiedHisnVolumeOverview(volume);
    if (!overview) {
      return NextResponse.json(
        { error: `Unknown Hisn Al-Muslim volume slug: ${volume}` },
        { status: 404 }
      );
    }
    return NextResponse.json(overview, {
      headers: { 'Cache-Control': 'public, max-age=3600' },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to load Hisn Al-Muslim volume';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
