import {NextResponse} from 'next/server';
import {db, listMarketViews} from '@/lib/db';

export const dynamic = 'force-dynamic';

/** Public list of published markets, in the screen contract shape (lib/view/types.ts). */
export async function GET() {
  try {
    const markets = await listMarketViews(db());
    return NextResponse.json({markets});
  } catch (e) {
    console.error('GET /api/markets failed', e);
    return NextResponse.json(
      {error: {code: 'UNAVAILABLE', message: 'Markets are unavailable right now.'}},
      {status: 503}
    );
  }
}
