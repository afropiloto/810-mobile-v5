import {NextRequest, NextResponse} from 'next/server';
import {
  ensureStoreHydrated,
  findMarketByIdOrToken,
  processCreatorClaimAction,
} from '@/lib/server-store';
import {getVerifiedPlayerId, isSameOriginPost} from '@/lib/session-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  await ensureStoreHydrated();
  const idOrToken = req.nextUrl.searchParams.get('id') || '';
  if (!idOrToken) {
    return NextResponse.json(
      {ok: false, error: 'Missing creator market id or claim token.'},
      {status: 400}
    );
  }

  const market = findMarketByIdOrToken(idOrToken);
  if (!market) {
    return NextResponse.json(
      {ok: false, error: 'Creator pool not found.'},
      {status: 404}
    );
  }

  return NextResponse.json({ok: true, market});
}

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
      {ok: false, error: 'Sign in with a social account to update creator pools.'},
      {status: 401}
    );
  }

  try {
    const body = await req.json();
    const marketId = String(body.marketId || '');
    const action = body.action as 'notify' | 'claim' | 'donate';

    if (
      !marketId ||
      (action !== 'notify' && action !== 'claim' && action !== 'donate')
    ) {
      return NextResponse.json(
        {ok: false, error: 'Invalid creator claim payload.'},
        {status: 400}
      );
    }

    const result = processCreatorClaimAction({
      marketId,
      action,
      recipientHandle:
        typeof body.recipientHandle === 'string'
          ? body.recipientHandle
          : undefined,
      donatedCause:
        typeof body.donatedCause === 'string' ? body.donatedCause : undefined,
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
