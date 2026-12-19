import {NextRequest, NextResponse} from 'next/server';
import type {BidSide} from '@/lib/parimutuel';
import {ensureStoreHydrated, settleServerMarket} from '@/lib/server-store';
import {
  getAdminSessionOperator,
  getVerifiedPlayerId,
  isAdminAuthorized,
  isSameOriginPost,
} from '@/lib/session-auth';

export async function POST(req: NextRequest) {
  if (!isSameOriginPost(req)) {
    return NextResponse.json(
      {ok: false, error: 'Invalid request origin.'},
      {status: 403}
    );
  }
  if (!isAdminAuthorized(req)) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Market settlement requires a valid x-admin-key.',
      },
      {status: 401}
    );
  }
  await ensureStoreHydrated();

  try {
    const body = await req.json();
    const playerId = getVerifiedPlayerId(req);
    const marketId = String(body.marketId || '');
    const winningSide = body.winningSide as BidSide;

    if (!marketId || (winningSide !== 'YES' && winningSide !== 'NO')) {
      return NextResponse.json(
        {ok: false, error: 'Invalid settlement payload.'},
        {status: 400}
      );
    }

    const actorUsername = getAdminSessionOperator(req)?.username || 'admin';
    const result = settleServerMarket(marketId, winningSide, playerId, actorUsername);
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
