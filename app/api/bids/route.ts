import {withLive} from '@/lib/live/route';
import {NextRequest, NextResponse} from 'next/server';
import type {BidSide, CoinType} from '@/lib/parimutuel';
import {placeServerBid} from '@/lib/server-store';
import {getVerifiedPlayerId, isSameOriginPost} from '@/lib/session-auth';

async function POSTHandler(req: NextRequest) {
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
    const side = body.side as BidSide;
    const coin: CoinType = 'CC';
    const amount = Number(body.amount);
    const handle = String(body.handle || '@player.810');

    if (
      !marketId ||
      (side !== 'YES' && side !== 'NO') ||
      !Number.isFinite(amount)
    ) {
      return NextResponse.json(
        {ok: false, error: 'Invalid lockIn payload.'},
        {status: 400}
      );
    }

    const result = placeServerBid({
      playerId,
      marketId,
      side,
      amount,
      coin,
      handle,
    });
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
