import {NextRequest, NextResponse} from 'next/server';
import {verifyMarketOutcomeWithAi} from '@/lib/resolution-agent';
import {adminManageMarkets, ensureStoreHydrated} from '@/lib/server-store';
import {
  checkRateLimit,
  getAdminSessionOperator,
  getClientIp,
  isAdminAuthorized,
  isSameOriginPost,
} from '@/lib/session-auth';

export const dynamic = 'force-dynamic';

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
  if (!checkRateLimit(`admin-resolve-agent:${clientIp}`, 15, 60_000)) {
    return NextResponse.json(
      {
        ok: false,
        error: 'AI verification rate limit reached. Wait 1 minute and retry.',
      },
      {status: 429}
    );
  }

  await ensureStoreHydrated();
  const actorUsername = getAdminSessionOperator(req)?.username || 'admin';

  try {
    const body = (await req.json()) as Record<string, unknown>;
    const marketId = String(body.marketId || '').trim();
    const applyObservedMetric = Boolean(body.applyObservedMetric);

    if (!marketId) {
      return NextResponse.json(
        {ok: false, error: 'marketId is required.'},
        {status: 400}
      );
    }

    const audit = adminManageMarkets({action: 'list_audit'});
    const targetMarket = audit.markets?.find((m) => m.id === marketId);
    if (!targetMarket) {
      return NextResponse.json(
        {ok: false, error: 'Market not found.'},
        {status: 404}
      );
    }

    const agentRes = await verifyMarketOutcomeWithAi({market: targetMarket});
    if (!agentRes.ok) {
      return NextResponse.json(
        {ok: false, error: agentRes.error},
        {status: agentRes.status}
      );
    }

    let updatedMarket = targetMarket;
    if (
      applyObservedMetric &&
      agentRes.verification.observedMetricValue !== null &&
      agentRes.verification.dataReliability !== 'UNVERIFIABLE_LIVE_COUNTER' &&
      targetMarket.status !== 'SETTLED'
    ) {
      const patched = adminManageMarkets({
        action: 'update_metric',
        actorUsername,
        marketId: targetMarket.id,
        currentMetricValue: agentRes.verification.observedMetricValue,
      });
      if (patched.ok && patched.market) {
        updatedMarket = patched.market;
      }
    }

    return NextResponse.json({
      ok: true,
      verification: agentRes.verification,
      market: updatedMarket,
    });
  } catch {
    return NextResponse.json(
      {ok: false, error: 'Invalid JSON request.'},
      {status: 400}
    );
  }
}
