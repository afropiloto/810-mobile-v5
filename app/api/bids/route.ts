import {NextRequest, NextResponse} from 'next/server';
import type {BidSide, CoinType} from '@/lib/parimutuel';
import {placeServerBid} from '@/lib/server-store';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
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
        {ok: false, error: 'Invalid bid payload.'},
        {status: 400}
      );
    }

    const result = placeServerBid({marketId, side, amount, coin, handle});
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
