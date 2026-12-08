import {NextRequest, NextResponse} from 'next/server';
import type {BidSide, CoinType} from '@/lib/parimutuel';
import {ensureStoreHydrated, placeServerBid} from '@/lib/server-store';
import {
  checkRateLimit,
  getVerifiedPlayerId,
  isSameOriginPost,
} from '@/lib/session-auth';

export async function POST(req: NextRequest) {
  if (!isSameOriginPost(req)) {
    return NextResponse.json(
      {ok: false, error: 'Invalid request origin.'},
      {status: 403}
    );
  }
  await ensureStoreHydrated();

  const playerId = getVerifiedPlayerId(req);
  if (!playerId) {
    return NextResponse.json(
      {ok: false, error: 'Sign in with a social account to lockIn.'},
      {status: 401}
    );
  }

  if (!checkRateLimit(`bid:${playerId}`, 30, 60_000)) {
    return NextResponse.json(
      {ok: false, error: 'Too many lockIns. Slow down a second.'},
      {status: 429}
    );
  }

  try {
    const body = await req.json();
    const marketId = String(body.marketId || '');
    const side = body.side as BidSide;
    const coin: CoinType = 'CC';
    const amount = Number(body.amount);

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
      handle: '',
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
