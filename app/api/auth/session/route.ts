import {NextRequest, NextResponse} from 'next/server';
import type {PrivySession, SocialProvider} from '@/lib/parimutuel';
import {
  authenticateEmailPlayer,
  deletePlayerAccount,
  ensureStoreHydrated,
  getPlayerSessionState,
  registerEmailPlayer,
  SESSION_COOKIE_NAME,
  updatePlayerProfile,
  upsertPrivyPlayerSession,
} from '@/lib/server-store';
import {
  buildCookieOptions,
  checkRateLimit,
  createPlayerSessionToken,
  getClientIp,
  getVerifiedPlayerId,
  isSameOriginPost,
  revokePlayerSessionToken,
  verifyEmailOtpChallenge,
  verifyPrivyAccessToken,
} from '@/lib/session-auth';

export const dynamic = 'force-dynamic';

const VALID_PROVIDERS: SocialProvider[] = [
  'Apple',
  'Google',
  'TikTok',
  'Instagram',
  'Snapchat',
  'Whop',
  'Email',
];

export async function GET(req: NextRequest) {
  await ensureStoreHydrated();
  const playerId = getVerifiedPlayerId(req);
  const state = getPlayerSessionState(playerId);
  return NextResponse.json({
    ok: true,
    privyConfigured: Boolean(process.env.NEXT_PUBLIC_PRIVY_APP_ID),
    requireVerifiedAuth: process.env.REQUIRE_VERIFIED_AUTH === 'true',
    ...state,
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

  const clientIp = getClientIp(req);
  if (!checkRateLimit(`auth:${clientIp}`, 25, 60_000)) {
    return NextResponse.json(
      {ok: false, error: 'Too many sign-in attempts. Wait a moment.'},
      {status: 429}
    );
  }

  try {
    const body = await req.json();
    const mode = (body.mode as string) || 'email_signin';
    const provider = (body.provider as SocialProvider) || 'Email';
    const handleInput = String(body.handle || '').trim();
    const displayName =
      typeof body.displayName === 'string' ? body.displayName : undefined;
    const emailInput =
      typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    const passwordInput =
      typeof body.password === 'string' ? body.password : '';

    if (mode === 'email_signup') {
      const result = await registerEmailPlayer({
        email: emailInput,
        password: passwordInput,
        handle: handleInput || undefined,
      });
      if (!result.ok) {
        return NextResponse.json(
          {ok: false, error: result.error},
          {status: result.status}
        );
      }

      const sessionToken = createPlayerSessionToken(result.player.playerId);
      const response = NextResponse.json({
        ok: true,
        sessionToken,
        session: result.player.session,
        account: result.player.account,
        bids: result.player.bids,
        likedMarketIds: result.player.likedMarketIds ?? [],
        followedHandles: result.player.followedHandles ?? [],
      });
      response.cookies.set(
        SESSION_COOKIE_NAME,
        sessionToken,
        buildCookieOptions(req, 60 * 60 * 24 * 30)
      );
      return response;
    }

    if (mode === 'email_signin') {
      const result = await authenticateEmailPlayer({
        email: emailInput,
        password: passwordInput,
      });
      if (!result.ok) {
        return NextResponse.json(
          {ok: false, error: result.error},
          {status: result.status}
        );
      }

      const sessionToken = createPlayerSessionToken(result.player.playerId);
      const response = NextResponse.json({
        ok: true,
        sessionToken,
        session: result.player.session,
        account: result.player.account,
        bids: result.player.bids,
        likedMarketIds: result.player.likedMarketIds ?? [],
        followedHandles: result.player.followedHandles ?? [],
      });
      response.cookies.set(
        SESSION_COOKIE_NAME,
        sessionToken,
        buildCookieOptions(req, 60 * 60 * 24 * 30)
      );
      return response;
    }

    if (!VALID_PROVIDERS.includes(provider)) {
      return NextResponse.json(
        {ok: false, error: 'Unsupported login provider.'},
        {status: 400}
      );
    }

    let authMethod: PrivySession['authMethod'] = 'social';
    let externalUserId: string | undefined;
    let resolvedHandle = handleInput;

    if (mode === 'privy_token') {
      const token = String(body.privyToken || '').trim();
      const verified = await verifyPrivyAccessToken(token);
      if (!verified) {
        return NextResponse.json(
          {
            ok: false,
            error:
              'Privy token could not be verified. Check NEXT_PUBLIC_PRIVY_APP_ID and PRIVY_VERIFICATION_KEY / PRIVY_APP_SECRET.',
          },
          {status: 401}
        );
      }
      externalUserId = verified.userId;
      authMethod = 'privy_jwt';
    } else if (mode === 'email_otp') {
      const code = String(body.code || '').trim();
      if (!emailInput) {
        return NextResponse.json(
          {ok: false, error: 'Email is required.'},
          {status: 400}
        );
      }
      const otpCheck = verifyEmailOtpChallenge(emailInput, code);
      if (!otpCheck.ok) {
        return NextResponse.json(
          {ok: false, error: otpCheck.error},
          {status: 401}
        );
      }
      authMethod = 'email_otp';
      const localPart = emailInput.split('@')[0].replace(/[^a-z0-9._]/gi, '');
      if (!resolvedHandle) {
        resolvedHandle = otpCheck.handleHint || `@${localPart || 'player'}`;
      }
    } else {
      return NextResponse.json(
        {
          ok: false,
          error:
            'OAuth provider keys are not configured. Sign in or create an account with Email.',
        },
        {status: 403}
      );
    }

    const player = upsertPrivyPlayerSession({
      handle: resolvedHandle,
      provider,
      displayName,
      email: emailInput || undefined,
      authMethod,
      externalUserId,
    });

    const sessionToken = createPlayerSessionToken(player.playerId);
    const response = NextResponse.json({
      ok: true,
      sessionToken,
      session: player.session,
      account: player.account,
      bids: player.bids,
      likedMarketIds: player.likedMarketIds ?? [],
      followedHandles: player.followedHandles ?? [],
    });

    response.cookies.set(
      SESSION_COOKIE_NAME,
      sessionToken,
      buildCookieOptions(req, 60 * 60 * 24 * 30)
    );

    return response;
  } catch {
    return NextResponse.json(
      {ok: false, error: 'Invalid JSON request.'},
      {status: 400}
    );
  }
}

export async function PATCH(req: NextRequest) {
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
      {ok: false, error: 'Sign in required to update your profile.'},
      {status: 401}
    );
  }

  try {
    const body = await req.json();
    const result = updatePlayerProfile({
      playerId,
      handle: typeof body.handle === 'string' ? body.handle : undefined,
      displayName:
        typeof body.displayName === 'string' ? body.displayName : undefined,
    });
    if (!result.ok) {
      return NextResponse.json(
        {ok: false, error: result.error},
        {status: result.status}
      );
    }

    return NextResponse.json({
      ok: true,
      session: result.player.session,
      account: result.player.account,
      bids: result.player.bids,
      likedMarketIds: result.player.likedMarketIds ?? [],
      followedHandles: result.player.followedHandles ?? [],
    });
  } catch {
    return NextResponse.json(
      {ok: false, error: 'Invalid JSON request.'},
      {status: 400}
    );
  }
}

export async function DELETE(req: NextRequest) {
  if (!isSameOriginPost(req)) {
    return NextResponse.json(
      {ok: false, error: 'Invalid request origin.'},
      {status: 403}
    );
  }
  await ensureStoreHydrated();

  const deleteAccount = req.nextUrl.searchParams.get('deleteAccount') === '1';
  const playerId = getVerifiedPlayerId(req);
  revokePlayerSessionToken(req);

  if (deleteAccount) {
    deletePlayerAccount(playerId);
  }

  const response = NextResponse.json({
    ok: true,
    deleted: deleteAccount,
    ...getPlayerSessionState(undefined),
  });
  response.cookies.set(SESSION_COOKIE_NAME, '', buildCookieOptions(req, 0));
  return response;
}
