import {withLive} from '@/lib/live/route';
import {NextRequest, NextResponse} from 'next/server';
import type {BidSide} from '@/lib/parimutuel';
import {addServerComment} from '@/lib/server-store';

async function POSTHandler(req: NextRequest) {
  try {
    const body = await req.json();
    const marketId = String(body.marketId || '');
    const handle = String(body.handle || '@guest.810');
    const text = String(body.text || '');
    const stance =
      body.stance === 'YES' || body.stance === 'NO'
        ? (body.stance as BidSide)
        : undefined;

    const result = addServerComment({marketId, handle, text, stance});
    if (!result.ok) {
      return NextResponse.json(result, {status: 400});
    }
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      {ok: false, error: 'Invalid JSON request.'},
      {status: 400}
    );
  }
}

export const POST = withLive(POSTHandler);
