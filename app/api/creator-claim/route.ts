import {NextRequest, NextResponse} from 'next/server';
import {
  ensureStoreHydrated,
  findMarketByIdOrToken,
  processCreatorClaimAction,
  sanitizeMarketForPublic,
} from '@/lib/server-store';
import {
  checkRateLimit,
  getAdminSessionOperator,
  getClientIp,
  getVerifiedPlayerId,
  isAdminAuthorized,
  isSameOriginPost,
  timingSafeMatch,
} from '@/lib/session-auth';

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

  const isAdmin = isAdminAuthorized(req);
  const matchedSecretToken = timingSafeMatch(
    market.creatorPool.claimToken,
    idOrToken
  );

  return NextResponse.json({
    ok: true,
    market: isAdmin || matchedSecretToken ? market : sanitizeMarketForPublic(market),
    canClaim: isAdmin || matchedSecretToken,
  });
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
  const adminOperator = getAdminSessionOperator(req);
  const isAdmin = adminOperator !== null;

  if (!playerId && !isAdmin) {
    return NextResponse.json(
      {ok: false, error: 'Sign in with a social account to update creator pools.'},
      {status: 401}
    );
  }

  const rateKey = `claim:${playerId || adminOperator?.username || getClientIp(req)}`;
  if (!checkRateLimit(rateKey, 20, 60_000)) {
    return NextResponse.json(
      {ok: false, error: 'Too many creator pool requests. Please wait a moment.'},
      {status: 429}
    );
  }

  try {
    const body = await req.json();
    const marketId = String(body.marketId || '').trim();
    const action = body.action as 'notify' | 'claim' | 'donate';
    const providedClaimToken =
      typeof body.claimToken === 'string' ? body.claimToken.trim() : '';

    if (
      !marketId ||
      (action !== 'notify' && action !== 'claim' && action !== 'donate')
    ) {
      return NextResponse.json(
        {ok: false, error: 'Invalid creator claim payload.'},
        {status: 400}
      );
    }

    const market = findMarketByIdOrToken(marketId);
    if (!market) {
      return NextResponse.json(
        {ok: false, error: 'Creator pool not found.'},
        {status: 404}
      );
    }

    const hasValidClaimToken = Boolean(
      providedClaimToken &&
        timingSafeMatch(market.creatorPool.claimToken, providedClaimToken)
    );

    if ((action === 'claim' || action === 'donate') && !isAdmin && !hasValidClaimToken) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'A verified creator claim link or admin authorization is required to claim or donate this pool.',
        },
        {status: 403}
      );
    }

    const result = processCreatorClaimAction({
      marketId: market.id,
      action,
      recipientHandle:
        typeof body.recipientHandle === 'string'
          ? body.recipientHandle
          : undefined,
      donatedCause:
        typeof body.donatedCause === 'string' ? body.donatedCause : undefined,
      actorPlayerId: playerId,
      actorLabel: isAdmin
        ? `admin:${adminOperator.username}`
        : playerId || 'creator',
      creditClaimerBalance: action === 'claim' && Boolean(playerId && hasValidClaimToken),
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
