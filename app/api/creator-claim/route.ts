import {NextRequest, NextResponse} from 'next/server';
import {
  ensureStoreHydrated,
  findMarketByIdOrToken,
  getPlayerSessionState,
  hasPlayerAmplifiedMarket,
  isMarketPostOwner,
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
  const playerId = getVerifiedPlayerId(req);
  const playerState = getPlayerSessionState(playerId);
  const matchedSecretToken = timingSafeMatch(
    market.creatorPool.claimToken,
    idOrToken
  );
  const isPostOwner = isMarketPostOwner(playerState.session, market);
  const isVerifiedSocialSession =
    playerState.session?.authMethod === 'privy_jwt' ||
    playerState.session?.authMethod === 'social';
  const canClaim =
    isAdmin || (isPostOwner && (isVerifiedSocialSession || matchedSecretToken));
  const {amplifierIds, ...restPool} = market.creatorPool;
  const computedAmplifierCount =
    typeof restPool.amplifierCount === 'number'
      ? restPool.amplifierCount
      : Array.isArray(amplifierIds)
        ? amplifierIds.length
        : restPool.notified
          ? 1
          : 0;
  const safeMarket =
    isAdmin || (matchedSecretToken && isPostOwner)
      ? {
          ...market,
          creatorPool: {
            ...restPool,
            amplifierCount: computedAmplifierCount,
          },
        }
      : sanitizeMarketForPublic(market);

  return NextResponse.json({
    ok: true,
    market: safeMarket,
    canClaim,
    isPostOwner,
    hasAmplified: hasPlayerAmplifiedMarket(playerId, market),
    amplifierCount: safeMarket.creatorPool.amplifierCount ?? 0,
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
      {ok: false, error: 'Sign in with a social account or email to continue.'},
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
      isAdmin,
      hasValidClaimToken,
      creditClaimerBalance: action === 'claim' && Boolean(playerId),
    });

    if (!result.ok) {
      return NextResponse.json(result, {status: result.status || 400});
    }
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      {ok: false, error: 'Invalid JSON request.'},
      {status: 400}
    );
  }
}
