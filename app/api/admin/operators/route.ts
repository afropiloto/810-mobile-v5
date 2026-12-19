import {NextRequest, NextResponse} from 'next/server';
import {
  addAdminOperator,
  deleteAdminOperatorAccount,
  ensureStoreHydrated,
  listAdminOperators,
  updateAdminOperatorAccount,
  updateSelfAdminOperator,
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
  const currentOperator = getAdminSessionOperator(req);
  if (!currentOperator) {
    return NextResponse.json({ok: false, error: 'Unauthorized'}, {status: 401});
  }
  await ensureStoreHydrated();
  return NextResponse.json({
    ok: true,
    currentOperator,
    operators: listAdminOperators(),
  });
}

export async function POST(req: NextRequest) {
  if (!isSameOriginPost(req)) {
    return NextResponse.json(
      {ok: false, error: 'Invalid request origin.'},
      {status: 403}
    );
  }
  const currentOperator = getAdminSessionOperator(req);
  if (!currentOperator) {
    return NextResponse.json({ok: false, error: 'Unauthorized'}, {status: 401});
  }

  const clientIp = getClientIp(req);
  if (!checkRateLimit(`admin-ops:${clientIp}`, 30, 60_000)) {
    return NextResponse.json(
      {ok: false, error: 'Too many operator updates. Slow down a moment.'},
      {status: 429}
    );
  }

  await ensureStoreHydrated();

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const action = String(body.action || '');

    if (action === 'update_self') {
      const result = updateSelfAdminOperator({
        currentOperator,
        newUsername: String(body.username || ''),
        newPassword:
          typeof body.password === 'string' ? body.password : undefined,
      });
      if (!result.ok) {
        return NextResponse.json(
          {ok: false, error: result.error},
          {status: result.status}
        );
      }
      const nextCookie = signAdminSessionCookie(result.operator);
      const res = NextResponse.json({
        ok: true,
        currentOperator: result.operator,
        operators: listAdminOperators(),
      });
      res.cookies.set(
        ADMIN_SESSION_COOKIE_NAME,
        nextCookie,
        buildCookieOptions(req, 12 * 60 * 60)
      );
      return res;
    }

    if (currentOperator.role !== 'owner') {
      return NextResponse.json(
        {ok: false, error: 'Only an owner account can manage other operator logins.'},
        {status: 403}
      );
    }

    if (action === 'add_operator') {
      const result = addAdminOperator({
        actorUsername: currentOperator.username,
        username: String(body.username || ''),
        password: String(body.password || ''),
        role: body.role === 'owner' ? 'owner' : 'operator',
      });
      if (!result.ok) {
        return NextResponse.json(
          {ok: false, error: result.error},
          {status: result.status}
        );
      }
      return NextResponse.json({
        ok: true,
        operator: result.operator,
        operators: listAdminOperators(),
      });
    }

    if (action === 'update_operator') {
      const result = updateAdminOperatorAccount({
        actorUsername: currentOperator.username,
        targetId: String(body.targetId || ''),
        username:
          typeof body.username === 'string' ? body.username : undefined,
        password:
          typeof body.password === 'string' ? body.password : undefined,
        role:
          body.role === 'owner' || body.role === 'operator'
            ? body.role
            : undefined,
      });
      if (!result.ok) {
        return NextResponse.json(
          {ok: false, error: result.error},
          {status: result.status}
        );
      }
      return NextResponse.json({
        ok: true,
        operator: result.operator,
        operators: listAdminOperators(),
      });
    }

    if (action === 'delete_operator') {
      const result = deleteAdminOperatorAccount({
        actorOperatorId: currentOperator.operatorId,
        actorUsername: currentOperator.username,
        targetId: String(body.targetId || ''),
      });
      if (!result.ok) {
        return NextResponse.json(
          {ok: false, error: result.error},
          {status: result.status}
        );
      }
      return NextResponse.json({
        ok: true,
        operators: listAdminOperators(),
      });
    }

    return NextResponse.json(
      {ok: false, error: 'Unsupported operator action.'},
      {status: 400}
    );
  } catch {
    return NextResponse.json(
      {ok: false, error: 'Invalid JSON request.'},
      {status: 400}
    );
  }
}
