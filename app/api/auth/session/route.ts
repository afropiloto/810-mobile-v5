import {withLive} from '@/lib/live/route';
import {NextRequest, NextResponse} from 'next/server';
import type {SocialProvider} from '@/lib/parimutuel';
import {
  getPlayerSessionState,
  SESSION_COOKIE_NAME,
  upsertPrivyPlayerSession,
} from '@/lib/server-store';

export const dynamic = 'force-dynamic';

const VALID_PROVIDERS: SocialProvider[] = [
  'Snapchat',
  'Instagram',
  'Google',
  'Whop',
  'TikTok',
];

async function GETHandler(req: NextRequest) {
  const playerId = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const state = getPlayerSessionState(playerId);
  return NextResponse.json({ok: true, ...state});
}

async function POSTHandler(req: NextRequest) {
  try {
    const body = await req.json();
    const provider = body.provider as SocialProvider;
    const handle = String(body.handle || '').trim();
    const displayName =
      typeof body.displayName === 'string' ? body.displayName : undefined;

    if (!VALID_PROVIDERS.includes(provider)) {
      return NextResponse.json(
        {ok: false, error: 'Unsupported social login provider.'},
        {status: 400}
      );
    }

    const player = upsertPrivyPlayerSession({
      handle: handle || `@alex.${provider.toLowerCase()}`,
      provider,
      displayName,
    });

    const response = NextResponse.json({
      ok: true,
      session: player.session,
      account: player.account,
      bids: player.bids,
    });

    response.cookies.set(SESSION_COOKIE_NAME, player.playerId, {
      httpOnly: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 60 * 60 * 24 * 30,
    });

    return response;
  } catch {
    return NextResponse.json(
      {ok: false, error: 'Invalid JSON request.'},
      {status: 400}
    );
  }
}

async function DELETEHandler() {
  const response = NextResponse.json({
    ok: true,
    ...getPlayerSessionState(undefined),
  });
  response.cookies.set(SESSION_COOKIE_NAME, '', {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 0,
  });
  return response;
}

export const GET = withLive(GETHandler);
export const POST = withLive(POSTHandler);
export const DELETE = withLive(DELETEHandler);
