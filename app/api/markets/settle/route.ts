import {NextRequest, NextResponse} from 'next/server';
import type {BidSide} from '@/lib/parimutuel';
import {settleServerMarket} from '@/lib/server-store';

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const marketId = String(body.marketId || '');
    const winningSide = body.winningSide as BidSide;

    if (!marketId || (winningSide !== 'YES' && winningSide !== 'NO')) {
      return NextResponse.json(
        {ok: false, error: 'Invalid settlement payload.'},
        {status: 400}
      );
    }

    const result = settleServerMarket(marketId, winningSide);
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
