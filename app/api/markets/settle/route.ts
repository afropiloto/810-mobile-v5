import {withLive} from '@/lib/live/route';
import {NextRequest, NextResponse} from 'next/server';
import type {BidSide} from '@/lib/parimutuel';
import {SESSION_COOKIE_NAME, settleServerMarket} from '@/lib/server-store';

// Manual settlement is an operator action: markets settle automatically at close.
function isAuthorized(req: NextRequest): boolean {
  const key = process.env.ADMIN_API_KEY;
  return Boolean(key) && req.headers.get('x-admin-key') === key;
}

async function POSTHandler(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ok: false, error: 'Unauthorized'}, {status: 401});
  }
  try {
    const body = await req.json();
    const playerId =
      req.cookies.get(SESSION_COOKIE_NAME)?.value ||
      (typeof body.playerId === 'string' ? body.playerId : undefined);
    const marketId = String(body.marketId || '');
    const winningSide = body.winningSide as BidSide;

    if (!marketId || (winningSide !== 'YES' && winningSide !== 'NO')) {
      return NextResponse.json(
        {ok: false, error: 'Invalid settlement payload.'},
        {status: 400}
      );
    }

    const result = settleServerMarket(marketId, winningSide, playerId);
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
