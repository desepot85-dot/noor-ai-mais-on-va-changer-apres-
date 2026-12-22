import { NextRequest, NextResponse } from 'next/server';
import { getVerifiedHisnAudit } from '@/lib/hisn-repository';

export const runtime = 'nodejs';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ volume: string }> }
) {
  const { volume } = await context.params;
  try {
    const audit = getVerifiedHisnAudit(volume);
    if (!audit) {
      return NextResponse.json(
        { error: `Unknown Hisn Al-Muslim volume slug: ${volume}` },
        { status: 404 }
      );
    }
    return NextResponse.json(audit);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to audit Hisn Al-Muslim volume';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
