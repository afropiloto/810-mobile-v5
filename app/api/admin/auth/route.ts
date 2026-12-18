import {NextRequest, NextResponse} from 'next/server';
import {
  authenticateAdminLogin,
  bootstrapAdminCredential,
  ensureStoreHydrated,
  getAdminAuthMode,
} from '@/lib/server-store';
import {
  ADMIN_SESSION_COOKIE_NAME,
  buildCookieOptions,
  checkRateLimit,
  getAdminSessionOperator,
  getClientIp,
  isSameOriginPost,
  signAdminSessionCookie,
} from '@/lib/session-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  await ensureStoreHydrated();
  const mode = getAdminAuthMode();
  const currentOperator = getAdminSessionOperator(req);
  return NextResponse.json({
    ok: true,
    authenticated: currentOperator !== null,
    mode,
    currentOperator,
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

  const ip = getClientIp(req);
  if (!checkRateLimit(`admin-auth:${ip}`, 10, 60_000)) {
    return NextResponse.json(
      {ok: false, error: 'Too many login attempts. Try again shortly.'},
      {status: 429}
    );
  }

  try {
    const body = (await req.json()) as {
      action?: string;
      username?: string;
      passcode?: string;
    };
    const username = typeof body.username === 'string' ? body.username : '';
    const passcode = typeof body.passcode === 'string' ? body.passcode : '';
    const mode = getAdminAuthMode();

    let authenticatedOperator;
    if (mode === 'unclaimed') {
      if (body.action !== 'bootstrap') {
        return NextResponse.json(
          {ok: false, error: 'Create your initial admin username and password first.'},
          {status: 400}
        );
      }
      const created = bootstrapAdminCredential(passcode, username || 'owner');
      if (!created.ok) {
        return NextResponse.json(created, {status: 400});
      }
      authenticatedOperator = created.operator;
    } else {
      const login = authenticateAdminLogin({username, passcode});
      if (!login.ok) {
        return NextResponse.json(
          {ok: false, error: login.error},
          {status: 401}
        );
      }
      authenticatedOperator = login.operator;
    }

    const token = signAdminSessionCookie(authenticatedOperator);
    const res = NextResponse.json({
      ok: true,
      authenticated: true,
      mode: getAdminAuthMode(),
      currentOperator: authenticatedOperator,
    });
    res.cookies.set(
      ADMIN_SESSION_COOKIE_NAME,
      token,
      buildCookieOptions(req, 12 * 60 * 60)
    );
    return res;
  } catch {
    return NextResponse.json(
      {ok: false, error: 'Invalid JSON payload.'},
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
  const res = NextResponse.json({
    ok: true,
    authenticated: false,
    currentOperator: null,
  });
  res.cookies.set(ADMIN_SESSION_COOKIE_NAME, '', buildCookieOptions(req, 0));
  return res;
}
