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
    const controller = await syncControllerMarkets({marketId, provider});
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
      const marketId =
        typeof body.marketId === 'string' && body.marketId.trim()
          ? body.marketId.trim()
          : undefined;
      const controller = await syncControllerMarkets({marketId});
      return NextResponse.json(controller);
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
    const likesDelta =
      typeof body.likesDelta === 'number' ? body.likesDelta : undefined;
    const metricDelta =
      typeof body.metricDelta === 'number' ? body.metricDelta : undefined;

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

    if (action === 'ingest') {
      if (!isControllerAuthorized(req)) {
        return NextResponse.json(
          {ok: false, error: 'Controller authorization required.'},
          {status: 401}
        );
      }
      const result = ingestControllerTelemetry({
        marketId,
        currentMetricValue:
          typeof body.currentMetricValue === 'number'
            ? body.currentMetricValue
            : undefined,
        metricDelta,
        likesCount:
          typeof body.likesCount === 'number' ? body.likesCount : undefined,
        likesDelta,
        sourceMode: 'webhook',
      });
      if (!result.ok) {
        return NextResponse.json(result, {status: 404});
      }
      return NextResponse.json(result);
    }

    const result = syncServerSocialMetric({
      playerId,
      marketId,
      action,
      likesDelta,
      metricDelta,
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
