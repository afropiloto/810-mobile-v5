import {withLive} from '@/lib/live/route';
import {NextRequest, NextResponse} from 'next/server';
import type {BidSide} from '@/lib/parimutuel';
import {settleServerMarket} from '@/lib/server-store';
import {getVerifiedPlayerId, isSameOriginPost} from '@/lib/session-auth';

async function POSTHandler(req: NextRequest) {
  // Manual settlement is an operator action: markets settle automatically at close.
  const adminKey = process.env.ADMIN_API_KEY;
  if (!adminKey || req.headers.get('x-admin-key') !== adminKey) {
    return NextResponse.json({ok: false, error: 'Unauthorized'}, {status: 401});
  }
  if (!isSameOriginPost(req)) {
    return NextResponse.json(
      {ok: false, error: 'Invalid request origin.'},
      {status: 403}
    );
  }
  try {
    const body = await req.json();
    const playerId =
      getVerifiedPlayerId(req) ||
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
