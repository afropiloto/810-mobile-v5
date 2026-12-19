import {NextRequest, NextResponse} from 'next/server';
import {
  ensureStoreHydrated,
  getControllerStatsSnapshot,
  getStateSnapshot,
  ingestControllerTelemetry,
  syncControllerMarkets,
  syncServerSocialMetric,
  toggleServerFollow,
} from '@/lib/server-store';
import {
  checkRateLimit,
  getClientIp,
  getVerifiedPlayerId,
  isControllerAuthorized,
  isSameOriginPost,
} from '@/lib/session-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  await ensureStoreHydrated();
  const marketId = req.nextUrl.searchParams.get('marketId') || undefined;
  const provider = req.nextUrl.searchParams.get('provider') || undefined;
  const refresh = req.nextUrl.searchParams.get('refresh') === '1';

  if (refresh) {
    const isAuthorized = isControllerAuthorized(req);
    if (!isAuthorized && !marketId) {
      return NextResponse.json(
        {ok: false, error: 'Controller authorization required for full-fleet refresh.'},
        {status: 401}
      );
    }
    if (!isAuthorized) {
      const ip = getClientIp(req);
      if (!checkRateLimit(`metrics-refresh:${ip}:${marketId}`, 6, 60_000)) {
        return NextResponse.json(
          {ok: false, error: 'Refresh rate limit reached. Try again shortly.'},
          {status: 429}
        );
      }
    }
    const controller = await syncControllerMarkets({
      marketId,
      provider,
      realApiOnly: true,
    });
    if (marketId) {
      const stat = controller.statistics[0];
      if (!stat) {
        return NextResponse.json({ok: false, error: 'Not found'}, {status: 404});
      }
      return NextResponse.json({ok: true, ...stat, controller});
    }
    return NextResponse.json({ok: true, feeds: controller.statistics, controller});
  }

  const {markets} = getStateSnapshot();
  const controller = getControllerStatsSnapshot({marketId, provider});

  if (marketId) {
    const market = markets.find((m) => m.id === marketId);
    if (!market) {
      return NextResponse.json({ok: false, error: 'Not found'}, {status: 404});
    }
    const stat = controller.statistics[0];
    return NextResponse.json({
      ok: true,
      provider: market.socialSource,
      handle: market.handle,
      metricLabel: market.metricLabel,
      currentMetricValue: market.currentMetricValue,
      targetMetricValue: market.targetMetricValue,
      likesCount: market.likesCount,
      sharesCount: stat?.sharesCount ?? market.sharesCount ?? Math.round(market.likesCount * 0.14),
      viewsCount: stat?.viewsCount ?? market.viewsCount ?? Math.round(market.likesCount * 9.5),
      outboundClicks: stat?.outboundClicks ?? market.outboundClicks ?? 0,
      statistics: stat,
      lastSyncAt: controller.lastSyncAt,
    });
  }

  return NextResponse.json({
    ok: true,
    status: controller.status,
    lastSyncAt: controller.lastSyncAt,
    syncCycleCount: controller.syncCycleCount,
    feeds: controller.statistics,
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

  try {
    const body = await req.json();
    const playerId = getVerifiedPlayerId(req);
    const clientIp = getClientIp(req);
    const action =
      body.action === 'sync'
        ? 'sync'
        : body.action === 'ingest'
          ? 'ingest'
          : body.action === 'follow'
            ? 'follow'
            : body.action === 'share'
              ? 'share'
              : body.action === 'post_click'
                ? 'post_click'
                : body.action === 'view'
                  ? 'view'
                  : 'like';

    if (action === 'sync') {
      if (!isControllerAuthorized(req)) {
        return NextResponse.json(
          {ok: false, error: 'Controller authorization required.'},
          {status: 401}
        );
      }
      const marketId =
        typeof body.marketId === 'string' && body.marketId.trim()
          ? body.marketId.trim()
          : undefined;
      const controller = await syncControllerMarkets({
        marketId,
        realApiOnly: true,
      });
      return NextResponse.json(controller);
    }

    if (action === 'ingest') {
      if (!isControllerAuthorized(req)) {
        return NextResponse.json(
          {ok: false, error: 'Controller authorization required.'},
          {status: 401}
        );
      }
      const marketId = String(body.marketId || '');
      if (!marketId) {
        return NextResponse.json(
          {ok: false, error: 'marketId is required.'},
          {status: 400}
        );
      }
      const result = ingestControllerTelemetry({
        marketId,
        currentMetricValue:
          typeof body.currentMetricValue === 'number' &&
          Number.isFinite(body.currentMetricValue)
            ? body.currentMetricValue
            : undefined,
        metricDelta:
          typeof body.metricDelta === 'number' && Number.isFinite(body.metricDelta)
            ? body.metricDelta
            : undefined,
        likesCount:
          typeof body.likesCount === 'number' && Number.isFinite(body.likesCount)
            ? body.likesCount
            : undefined,
        likesDelta:
          typeof body.likesDelta === 'number' && Number.isFinite(body.likesDelta)
            ? body.likesDelta
            : undefined,
        sourceMode: 'webhook',
      });
      if (!result.ok) {
        return NextResponse.json(result, {status: 404});
      }
      return NextResponse.json(result);
    }

    if (!checkRateLimit(`social:${action}:${playerId || clientIp}`, 60, 60_000)) {
      return NextResponse.json(
        {ok: false, error: 'Too many interactions. Slow down a moment.'},
        {status: 429}
      );
    }

    if (action === 'follow') {
      if (!playerId) {
        return NextResponse.json(
          {ok: false, error: 'Sign in with a social account to follow creators.'},
          {status: 401}
        );
      }
      const handle = String(body.handle || '').trim();
      if (!handle) {
        return NextResponse.json(
          {ok: false, error: 'handle is required.'},
          {status: 400}
        );
      }
      const result = toggleServerFollow({
        playerId,
        handle,
        following: Boolean(body.following),
      });
      if (!result.ok) {
        return NextResponse.json(result, {status: 401});
      }
      return NextResponse.json(result);
    }

    const marketId = String(body.marketId || '');
    if (!marketId) {
      return NextResponse.json(
        {ok: false, error: 'marketId is required.'},
        {status: 400}
      );
    }

    if (action === 'like' && !playerId) {
      return NextResponse.json(
        {ok: false, error: 'Sign in with a social account to like posts.'},
        {status: 401}
      );
    }

    const liked =
      typeof body.liked === 'boolean'
        ? body.liked
        : typeof body.likesDelta === 'number'
          ? body.likesDelta > 0
          : undefined;

    const result = syncServerSocialMetric({
      playerId,
      marketId,
      action,
      liked,
    });

    if (!result.ok) {
      return NextResponse.json(result, {status: 404});
    }
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      {ok: false, error: 'Invalid JSON request.'},
      {status: 400}
    );
  }
}
