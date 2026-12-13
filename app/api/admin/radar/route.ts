import {NextRequest, NextResponse} from 'next/server';
import {
  computeLiveRadarSignals,
  runGeminiDiscoverySweep,
} from '@/lib/discovery-radar';
import {adminManageMarkets, ensureStoreHydrated} from '@/lib/server-store';
import {
  checkRateLimit,
  getClientIp,
  isAdminAuthorized,
  isSameOriginPost,
} from '@/lib/session-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ok: false, error: 'Unauthorized'}, {status: 401});
  }
  await ensureStoreHydrated();
  const markets = adminManageMarkets({action: 'list_audit'}).markets ?? [];
  const signals = computeLiveRadarSignals(markets);
  return NextResponse.json({ok: true, signals});
}

export async function POST(req: NextRequest) {
  if (!isSameOriginPost(req)) {
    return NextResponse.json(
      {ok: false, error: 'Invalid request origin.'},
      {status: 403}
    );
  }
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ok: false, error: 'Unauthorized'}, {status: 401});
  }

  const clientIp = getClientIp(req);
  if (!checkRateLimit(`admin-radar:${clientIp}`, 10, 60_000)) {
    return NextResponse.json(
      {
        ok: false,
        error: 'Discovery sweep rate limit reached. Wait 1 minute and retry.',
      },
      {status: 429}
    );
  }

  await ensureStoreHydrated();
  const markets = adminManageMarkets({action: 'list_audit'}).markets ?? [];

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const focus = String(body.focus || '').trim();
    const categoryHint =
      typeof body.categoryHint === 'string' && body.categoryHint !== 'ALL'
        ? body.categoryHint.trim()
        : undefined;
    const platformHint =
      typeof body.platformHint === 'string' && body.platformHint !== 'ALL'
        ? body.platformHint.trim()
        : undefined;
    const count =
      typeof body.count === 'number' ? body.count : Number(body.count) || 3;

    const sweep = await runGeminiDiscoverySweep({
      focus,
      categoryHint,
      platformHint,
      count,
      existingMarkets: markets,
    });

    if (!sweep.ok) {
      return NextResponse.json(
        {ok: false, error: sweep.error},
        {status: sweep.status}
      );
    }

    return NextResponse.json({ok: true, sweep: sweep.result});
  } catch {
    return NextResponse.json(
      {ok: false, error: 'Invalid JSON request.'},
      {status: 400}
    );
  }
}
