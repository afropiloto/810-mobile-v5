import crypto from 'node:crypto';
import {NextRequest, NextResponse} from 'next/server';
import {
  type OAuthSocialProvider,
  verifyOAuthState,
} from '@/lib/oauth-providers';
import {
  ensureStoreHydrated,
  SESSION_COOKIE_NAME,
  upsertPrivyPlayerSession,
} from '@/lib/server-store';
import {
  buildCookieOptions,
  createPlayerSessionToken,
  isSameOriginPost,
} from '@/lib/session-auth';

export const dynamic = 'force-dynamic';

function safeInlineJson(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function renderPopupResultHtml(params: {
  ok: boolean;
  payload?: unknown;
  error?: string;
  supabaseFallback?: {
    provider: OAuthSocialProvider;
    handleHint?: string;
  };
}): string {
  const safePayload = safeInlineJson(
    params.ok
      ? {type: 'OAUTH_AUTH_SUCCESS', payload: params.payload}
      : {type: 'OAUTH_AUTH_ERROR', error: params.error || 'OAuth failed'}
  );
  const safeSupabaseMeta = safeInlineJson(params.supabaseFallback ?? null);

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>810 Authentication</title>
  <style>
    body { margin: 0; background: #000; color: #FAF4EA; font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    .card { text-align: center; padding: 24px 28px; border: 1px solid rgba(247,219,176,0.2); border-radius: 16px; background: #100F12; max-width: 340px; }
    .dot { display: inline-block; width: 10px; height: 10px; border-radius: 999px; background: #FEC70A; margin-right: 8px; }
    p { margin: 8px 0 0; font-size: 13px; color: #a1a1aa; }
  </style>
</head>
<body>
  <div class="card">
    <div><span class="dot"></span><strong>810 Social Auth</strong></div>
    <p id="status-msg">${params.ok ? 'Connected! Returning to 810...' : 'Completing verification...'}</p>
  </div>
  <script>
    (function() {
      var fallbackMeta = ${safeSupabaseMeta};
      var hash = window.location.hash ? window.location.hash.slice(1) : '';
      if (fallbackMeta && hash) {
        var hp = new URLSearchParams(hash);
        var accessToken = hp.get('access_token');
        if (accessToken) {
          fetch('/api/auth/oauth/callback', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({
              mode: 'supabase_token',
              provider: fallbackMeta.provider,
              handleHint: fallbackMeta.handleHint,
              accessToken: accessToken
            })
          })
          .then(function(r) { return r.json(); })
          .then(function(data) {
            if (window.opener) {
              window.opener.postMessage(
                data.ok ? {type: 'OAUTH_AUTH_SUCCESS', payload: data} : {type: 'OAUTH_AUTH_ERROR', error: data.error || 'OAuth failed'},
                window.location.origin
              );
            }
            window.close();
          })
          .catch(function() {
            if (window.opener) {
              window.opener.postMessage({type: 'OAUTH_AUTH_ERROR', error: 'Supabase verification failed'}, window.location.origin);
            }
            window.close();
          });
          return;
        }
      }

      var msg = ${safePayload};
      if (window.opener) {
        window.opener.postMessage(msg, window.location.origin);
        setTimeout(function() { window.close(); }, 250);
      } else if (msg && msg.type === 'OAUTH_AUTH_SUCCESS') {
        var el = document.getElementById('status-msg');
        if (el) el.textContent = 'Signed in! Redirecting to 810...';
        setTimeout(function() { window.location.replace('/'); }, 450);
      } else {
        var errEl = document.getElementById('status-msg');
        if (errEl && msg && msg.error) errEl.textContent = msg.error;
      }
    })();
  </script>
</body>
</html>`;
}

async function exchangeDirectProviderCode(params: {
  provider: OAuthSocialProvider;
  code: string;
  callbackUrl: string;
  appleUserJson?: string | null;
}): Promise<{
  externalUserId: string;
  handle: string;
  displayName: string;
  email?: string;
} | null> {
  const {provider, code, callbackUrl, appleUserJson} = params;

  if (provider === 'Google') {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded'},
      body: new URLSearchParams({
        code,
        client_id: process.env.GOOGLE_CLIENT_ID || '',
        client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
        redirect_uri: callbackUrl,
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenRes.ok) return null;
    const tokenData = (await tokenRes.json()) as {access_token?: string};
    if (!tokenData.access_token) return null;

    const userRes = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: {Authorization: `Bearer ${tokenData.access_token}`},
    });
    if (!userRes.ok) return null;
    const user = (await userRes.json()) as {
      id?: string;
      email?: string;
      name?: string;
    };
    const baseHandle =
      user.email?.split('@')[0] ||
      user.name?.replace(/[^a-z0-9._]/gi, '').toLowerCase() ||
      'google.player';
    return {
      externalUserId: `google:${user.id || baseHandle}`,
      handle: `@${baseHandle}`,
      displayName: user.name || `@${baseHandle}`,
      email: user.email,
    };
  }

  if (provider === 'Apple') {
    const tokenRes = await fetch('https://appleid.apple.com/auth/token', {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded'},
      body: new URLSearchParams({
        code,
        client_id: process.env.APPLE_CLIENT_ID || '',
        client_secret: process.env.APPLE_CLIENT_SECRET || '',
        redirect_uri: callbackUrl,
        grant_type: 'authorization_code',
      }),
    });
    if (!tokenRes.ok) return null;
    const tokenData = (await tokenRes.json()) as {id_token?: string};
    let sub = crypto.randomBytes(6).toString('hex');
    let email: string | undefined;
    if (tokenData.id_token) {
      try {
        const payload = JSON.parse(
          Buffer.from(tokenData.id_token.split('.')[1] || '', 'base64url').toString('utf8')
        ) as {sub?: string; email?: string};
        if (payload.sub) sub = payload.sub;
        if (payload.email) email = payload.email;
      } catch {
        // ignore decode fallback
      }
    }
    let displayName = 'Apple Player';
    if (appleUserJson) {
      try {
        const parsed = JSON.parse(appleUserJson) as {
          name?: {firstName?: string; lastName?: string};
          email?: string;
        };
        const fullName = [parsed.name?.firstName, parsed.name?.lastName]
          .filter(Boolean)
          .join(' ')
          .trim();
        if (fullName) displayName = fullName;
        if (parsed.email && !email) email = parsed.email;
      } catch {
        // ignore
      }
    }
    const base =
      email?.split('@')[0] ||
      displayName.replace(/[^a-z0-9._]/gi, '').toLowerCase() ||
      'apple.player';
    return {
      externalUserId: `apple:${sub}`,
      handle: `@${base}`,
      displayName,
      email,
    };
  }

  if (provider === 'TikTok') {
    const tokenRes = await fetch('https://open.tiktokapis.com/v2/oauth/token/', {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded'},
      body: new URLSearchParams({
        client_key: process.env.TIKTOK_CLIENT_KEY || '',
        client_secret: process.env.TIKTOK_CLIENT_SECRET || '',
        code,
        grant_type: 'authorization_code',
        redirect_uri: callbackUrl,
      }),
    });
    if (!tokenRes.ok) return null;
    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      open_id?: string;
    };
    if (!tokenData.access_token) return null;

    const userRes = await fetch(
      'https://open.tiktokapis.com/v2/user/info/?fields=open_id,display_name,username',
      {
        headers: {Authorization: `Bearer ${tokenData.access_token}`},
      }
    );
    const userJson = userRes.ok
      ? ((await userRes.json()) as {
          data?: {user?: {open_id?: string; username?: string; display_name?: string}};
        })
      : null;
    const u = userJson?.data?.user;
    const rawHandle = u?.username || u?.display_name || 'tiktok.player';
    const clean = rawHandle.replace(/[^a-z0-9._]/gi, '').toLowerCase();
    return {
      externalUserId: `tiktok:${u?.open_id || tokenData.open_id || clean}`,
      handle: `@${clean || 'tiktok.player'}`,
      displayName: u?.display_name || `@${clean || 'tiktok.player'}`,
    };
  }

  if (provider === 'Instagram') {
    const tokenRes = await fetch('https://api.instagram.com/oauth/access_token', {
      method: 'POST',
      headers: {'Content-Type': 'application/x-www-form-urlencoded'},
      body: new URLSearchParams({
        client_id: process.env.INSTAGRAM_APP_ID || '',
        client_secret: process.env.INSTAGRAM_APP_SECRET || '',
        grant_type: 'authorization_code',
        redirect_uri: callbackUrl,
        code,
      }),
    });
    if (!tokenRes.ok) return null;
    const tokenData = (await tokenRes.json()) as {
      access_token?: string;
      user_id?: string | number;
    };
    if (!tokenData.access_token) return null;

    const meRes = await fetch(
      `https://graph.instagram.com/me?fields=id,username&access_token=${encodeURIComponent(tokenData.access_token)}`
    );
    const me = meRes.ok
      ? ((await meRes.json()) as {id?: string; username?: string})
      : null;
    const username = (me?.username || 'ig.player')
      .replace(/[^a-z0-9._]/gi, '')
      .toLowerCase();
    return {
      externalUserId: `instagram:${me?.id || tokenData.user_id || username}`,
      handle: `@${username}`,
      displayName: `@${username} · Instagram`,
    };
  }

  if (provider === 'Snapchat') {
    const basic = Buffer.from(
      `${process.env.SNAPCHAT_CLIENT_ID || ''}:${process.env.SNAPCHAT_CLIENT_SECRET || ''}`
    ).toString('base64');
    const tokenRes = await fetch(
      'https://accounts.snapchat.com/accounts/oauth2/token',
      {
        method: 'POST',
        headers: {
          Authorization: `Basic ${basic}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          grant_type: 'authorization_code',
          code,
          redirect_uri: callbackUrl,
        }),
      }
    );
    if (!tokenRes.ok) return null;
    const tokenData = (await tokenRes.json()) as {access_token?: string};
    if (!tokenData.access_token) return null;

    const meRes = await fetch('https://kit.snapchat.com/v1/me', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({query: '{me{externalId displayName}}'}),
    });
    const meJson = meRes.ok
      ? ((await meRes.json()) as {
          data?: {me?: {externalId?: string; displayName?: string}};
        })
      : null;
    const me = meJson?.data?.me;
    const clean = (me?.displayName || 'snap.player')
      .replace(/[^a-z0-9._]/gi, '')
      .toLowerCase();
    return {
      externalUserId: `snapchat:${me?.externalId || clean}`,
      handle: `@${clean || 'snap.player'}`,
      displayName: me?.displayName || `@${clean || 'snap.player'}`,
    };
  }

  if (provider === 'Whop') {
    const tokenRes = await fetch('https://api.whop.com/api/v5/oauth/token', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        grant_type: 'authorization_code',
        code,
        client_id: process.env.WHOP_CLIENT_ID || '',
        client_secret: process.env.WHOP_CLIENT_SECRET || '',
        redirect_uri: callbackUrl,
      }),
    });
    if (!tokenRes.ok) return null;
    const tokenData = (await tokenRes.json()) as {access_token?: string};
    if (!tokenData.access_token) return null;

    const meRes = await fetch('https://api.whop.com/api/v5/me', {
      headers: {Authorization: `Bearer ${tokenData.access_token}`},
    });
    const me = meRes.ok
      ? ((await meRes.json()) as {
          id?: string;
          username?: string;
          email?: string;
        })
      : null;
    const username = (me?.username || me?.email?.split('@')[0] || 'whop.player')
      .replace(/[^a-z0-9._]/gi, '')
      .toLowerCase();
    return {
      externalUserId: `whop:${me?.id || username}`,
      handle: `@${username}`,
      displayName: `@${username} · Whop`,
      email: me?.email,
    };
  }

  return null;
}

async function verifySupabaseAccessToken(accessToken: string): Promise<{
  id: string;
  email?: string;
  fullName?: string;
  username?: string;
} | null> {
  const supabaseUrl = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const supabaseKey = process.env.SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !supabaseKey || !accessToken) return null;

  try {
    const res = await fetch(`${supabaseUrl}/auth/v1/user`, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${accessToken}`,
      },
    });
    if (!res.ok) return null;
    const user = (await res.json()) as {
      id?: string;
      email?: string;
      user_metadata?: {
        full_name?: string;
        name?: string;
        preferred_username?: string;
        user_name?: string;
      };
    };
    if (!user.id) return null;
    return {
      id: user.id,
      email: user.email,
      fullName: user.user_metadata?.full_name || user.user_metadata?.name,
      username:
        user.user_metadata?.preferred_username || user.user_metadata?.user_name,
    };
  } catch {
    return null;
  }
}

export async function GET(req: NextRequest) {
  await ensureStoreHydrated();
  const errorParam = req.nextUrl.searchParams.get('error');
  const code = req.nextUrl.searchParams.get('code');
  const stateParam = req.nextUrl.searchParams.get('state');
  const providerHint = req.nextUrl.searchParams.get('provider') as
    | OAuthSocialProvider
    | null;
  const handleHint = req.nextUrl.searchParams.get('handleHint') || undefined;

  if (errorParam) {
    return new NextResponse(
      renderPopupResultHtml({ok: false, error: errorParam}),
      {headers: {'Content-Type': 'text/html; charset=utf-8'}}
    );
  }

  // Supabase implicit / fragment redirect: no code or state query param, hash contains #access_token
  if (!code && providerHint) {
    return new NextResponse(
      renderPopupResultHtml({
        ok: false,
        supabaseFallback: {provider: providerHint, handleHint},
      }),
      {headers: {'Content-Type': 'text/html; charset=utf-8'}}
    );
  }

  if (!code || !stateParam) {
    return new NextResponse(
      renderPopupResultHtml({ok: false, error: 'Missing OAuth authorization code.'}),
      {headers: {'Content-Type': 'text/html; charset=utf-8'}}
    );
  }

  const state = verifyOAuthState(stateParam);
  if (!state) {
    return new NextResponse(
      renderPopupResultHtml({ok: false, error: 'OAuth state expired or invalid.'}),
      {headers: {'Content-Type': 'text/html; charset=utf-8'}}
    );
  }

  const callbackUrl = `${state.origin}/api/auth/oauth/callback`;
  const profile = await exchangeDirectProviderCode({
    provider: state.provider,
    code,
    callbackUrl,
  });

  if (!profile) {
    return new NextResponse(
      renderPopupResultHtml({
        ok: false,
        error: `Could not complete ${state.provider} authentication.`,
      }),
      {headers: {'Content-Type': 'text/html; charset=utf-8'}}
    );
  }

  const finalHandle = state.handleHint?.trim() || profile.handle;
  const player = upsertPrivyPlayerSession({
    handle: finalHandle,
    provider: state.provider,
    displayName: profile.displayName,
    email: profile.email,
    authMethod: 'social',
    externalUserId: profile.externalUserId,
  });

  const sessionToken = createPlayerSessionToken(player.playerId);
  const payload = {
    ok: true,
    sessionToken,
    session: player.session,
    account: player.account,
    bids: player.bids,
    likedMarketIds: player.likedMarketIds ?? [],
    followedHandles: player.followedHandles ?? [],
  };

  const response = new NextResponse(
    renderPopupResultHtml({ok: true, payload}),
    {headers: {'Content-Type': 'text/html; charset=utf-8'}}
  );
  response.cookies.set(
    SESSION_COOKIE_NAME,
    sessionToken,
    buildCookieOptions(req, 60 * 60 * 24 * 30)
  );
  return response;
}

export async function POST(req: NextRequest) {
  await ensureStoreHydrated();
  const contentType = req.headers.get('content-type') || '';

  // Handle Apple response_mode=form_post callback
  if (contentType.includes('application/x-www-form-urlencoded')) {
    const form = await req.formData();
    const code = String(form.get('code') || '');
    const stateParam = String(form.get('state') || '');
    const userJson = form.get('user') ? String(form.get('user')) : null;
    const state = verifyOAuthState(stateParam);

    if (!code || !state) {
      return new NextResponse(
        renderPopupResultHtml({ok: false, error: 'Apple OAuth verification failed.'}),
        {headers: {'Content-Type': 'text/html; charset=utf-8'}}
      );
    }

    const profile = await exchangeDirectProviderCode({
      provider: 'Apple',
      code,
      callbackUrl: `${state.origin}/api/auth/oauth/callback`,
      appleUserJson: userJson,
    });

    if (!profile) {
      return new NextResponse(
        renderPopupResultHtml({ok: false, error: 'Apple token exchange failed.'}),
        {headers: {'Content-Type': 'text/html; charset=utf-8'}}
      );
    }

    const player = upsertPrivyPlayerSession({
      handle: state.handleHint?.trim() || profile.handle,
      provider: 'Apple',
      displayName: profile.displayName,
      email: profile.email,
      authMethod: 'social',
      externalUserId: profile.externalUserId,
    });

    const sessionToken = createPlayerSessionToken(player.playerId);
    const payload = {
      ok: true,
      sessionToken,
      session: player.session,
      account: player.account,
      bids: player.bids,
      likedMarketIds: player.likedMarketIds ?? [],
      followedHandles: player.followedHandles ?? [],
    };

    const response = new NextResponse(
      renderPopupResultHtml({ok: true, payload}),
      {headers: {'Content-Type': 'text/html; charset=utf-8'}}
    );
    response.cookies.set(
      SESSION_COOKIE_NAME,
      sessionToken,
      buildCookieOptions(req, 60 * 60 * 24 * 30)
    );
    return response;
  }

  // Handle JSON POST from Supabase hash-fragment verification in popup
  if (!isSameOriginPost(req)) {
    return NextResponse.json(
      {ok: false, error: 'Invalid request origin.'},
      {status: 403}
    );
  }

  try {
    const body = await req.json();
    if (body.mode !== 'supabase_token') {
      return NextResponse.json(
        {ok: false, error: 'Unsupported OAuth callback mode.'},
        {status: 400}
      );
    }

    const provider = (body.provider || 'Google') as OAuthSocialProvider;
    const accessToken = String(body.accessToken || '').trim();
    const handleHint =
      typeof body.handleHint === 'string' ? body.handleHint.trim() : undefined;

    const verified = await verifySupabaseAccessToken(accessToken);
    if (!verified) {
      return NextResponse.json(
        {ok: false, error: 'Could not verify Supabase OAuth session.'},
        {status: 401}
      );
    }

    const derivedHandle =
      handleHint ||
      verified.username ||
      verified.email?.split('@')[0] ||
      verified.fullName?.replace(/[^a-z0-9._]/gi, '').toLowerCase() ||
      `player.${provider.toLowerCase()}`;

    const player = upsertPrivyPlayerSession({
      handle: derivedHandle,
      provider,
      displayName: verified.fullName || `${derivedHandle} · ${provider}`,
      email: verified.email,
      authMethod: 'social',
      externalUserId: `supabase:${verified.id}`,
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
      {ok: false, error: 'Invalid callback JSON.'},
      {status: 400}
    );
  }
}
