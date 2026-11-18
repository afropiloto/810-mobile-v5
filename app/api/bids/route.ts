import {withLive} from '@/lib/live/route';
import {NextRequest, NextResponse} from 'next/server';
import type {BidSide, CoinType} from '@/lib/parimutuel';
import {placeServerBid, SESSION_COOKIE_NAME} from '@/lib/server-store';

async function POSTHandler(req: NextRequest) {
  try {
    const body = await req.json();
    const playerId =
      req.cookies.get(SESSION_COOKIE_NAME)?.value ||
      (typeof body.playerId === 'string' ? body.playerId : undefined);
    const marketId = String(body.marketId || '');
    const side = body.side as BidSide;
    const coin = body.coin as CoinType;
    const amount = Number(body.amount);
    const handle = String(body.handle || '@player.810');

    if (
      !marketId ||
      (side !== 'YES' && side !== 'NO') ||
      (coin !== 'SC' && coin !== 'CC') ||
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
