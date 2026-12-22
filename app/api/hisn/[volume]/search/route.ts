import { NextRequest, NextResponse } from 'next/server';
import { searchVerifiedHisnVolume } from '@/lib/hisn-repository';

export const runtime = 'nodejs';

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ volume: string }> }
) {
  const { volume } = await context.params;
  const q = req.nextUrl.searchParams.get('q') ?? '';
  const rawLimit = Number(req.nextUrl.searchParams.get('limit') ?? '20');
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(50, Math.floor(rawLimit))) : 20;

  try {
    const result = searchVerifiedHisnVolume(volume, q, limit);
    if (!result) {
      return NextResponse.json(
        { error: `Unknown Hisn Al-Muslim volume slug: ${volume}` },
        { status: 404 }
      );
    }
    return NextResponse.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to search Hisn Al-Muslim volume';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
