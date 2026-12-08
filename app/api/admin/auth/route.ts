import {NextRequest, NextResponse} from 'next/server';
import {
  bootstrapAdminCredential,
  ensureStoreHydrated,
  getAdminAuthMode,
  verifyAdminPasscode,
} from '@/lib/server-store';
import {
  ADMIN_SESSION_COOKIE_NAME,
  buildCookieOptions,
  checkRateLimit,
  getClientIp,
  isAdminAuthorized,
  isSameOriginPost,
  signAdminSessionCookie,
} from '@/lib/session-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  await ensureStoreHydrated();
  const mode = getAdminAuthMode();
  const authenticated = isAdminAuthorized(req);
  return NextResponse.json({ok: true, authenticated, mode});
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
      passcode?: string;
    };
    const passcode = typeof body.passcode === 'string' ? body.passcode : '';
    const mode = getAdminAuthMode();

    if (mode === 'unclaimed') {
      if (body.action !== 'bootstrap') {
        return NextResponse.json(
          {ok: false, error: 'Claim initial admin passcode first.'},
          {status: 400}
        );
      }
      const created = bootstrapAdminCredential(passcode);
      if (!created.ok) {
        return NextResponse.json(created, {status: 400});
      }
    } else {
      if (!verifyAdminPasscode(passcode)) {
        return NextResponse.json(
          {ok: false, error: 'Invalid admin passcode.'},
          {status: 401}
        );
      }
    }

    const token = signAdminSessionCookie();
    const res = NextResponse.json({
      ok: true,
      authenticated: true,
      mode: getAdminAuthMode(),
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
  const res = NextResponse.json({ok: true, authenticated: false});
  res.cookies.set(ADMIN_SESSION_COOKIE_NAME, '', buildCookieOptions(req, 0));
  return res;
}
