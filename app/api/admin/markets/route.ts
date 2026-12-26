import {NextRequest, NextResponse} from 'next/server';
import type {AttentionMarket, BidSide, MarketStatus, ResolutionMode} from '@/lib/parimutuel';
import {
  adminManageMarkets,
  ensureStoreHydrated,
  settleServerMarket,
  syncControllerMarkets,
} from '@/lib/server-store';
import {
  getAdminSessionOperator,
  isAdminAuthorized,
  isSameOriginPost,
} from '@/lib/session-auth';
import {buildAdminMarketPayload} from '@/lib/market-payload';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ok: false, error: 'Unauthorized'}, {status: 401});
  }
  await ensureStoreHydrated();
  const result = adminManageMarkets({action: 'list_audit'});
  return NextResponse.json(result);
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
  const actorUsername = getAdminSessionOperator(req)?.username || 'admin';
  await ensureStoreHydrated();
  try {
    const body = (await req.json()) as Record<string, unknown>;
    if (body.action === 'settle') {
      const marketId = String(body.marketId || '').trim();
      const autoResolve = Boolean(body.autoResolve);
      let winningSide = body.winningSide as BidSide | undefined;

      if (!marketId) {
        return NextResponse.json(
          {ok: false, error: 'marketId is required.'},
          {status: 400}
        );
      }

      if (autoResolve && winningSide !== 'YES' && winningSide !== 'NO') {
        const audit = adminManageMarkets({action: 'list_audit'});
        const target = audit.markets?.find((m) => m.id === marketId);
        if (!target) {
          return NextResponse.json(
            {ok: false, error: 'Market not found.'},
            {status: 404}
          );
        }
        winningSide =
          target.currentMetricValue >= target.targetMetricValue ? 'YES' : 'NO';
      }

      if (winningSide !== 'YES' && winningSide !== 'NO') {
        return NextResponse.json(
          {ok: false, error: 'winningSide must be YES or NO.'},
          {status: 400}
        );
      }

      const res = settleServerMarket(marketId, winningSide, undefined, actorUsername);
      return NextResponse.json(res, {status: res.ok ? 200 : 400});
    }

    if (body.action === 'create') {
      const sourceObj =
        body.market && typeof body.market === 'object'
          ? (body.market as Record<string, unknown>)
          : body;
      const built = buildAdminMarketPayload(sourceObj);
      if (!built.ok) {
        return NextResponse.json(built, {status: 400});
      }
      const res = adminManageMarkets({
        action: 'create',
        actorUsername,
        market: built.market,
      });
      return NextResponse.json(res, {status: res.ok ? 200 : 400});
    }

    if (body.action === 'update_settings') {
      const currentOp = getAdminSessionOperator(req);
      if (currentOp?.role !== 'owner') {
        return NextResponse.json(
          {ok: false, error: 'Only an owner account can update global platform settings.'},
          {status: 403}
        );
      }
      const res = adminManageMarkets({
        action: 'update_settings',
        actorUsername,
        defaultResolutionMode:
          body.defaultResolutionMode === 'MANUAL' ||
          body.defaultResolutionMode === 'API_AUTO' ||
          body.defaultResolutionMode === 'DEMO_SIM'
            ? (body.defaultResolutionMode as ResolutionMode)
            : undefined,
        demoTelemetryEnabled:
          typeof body.demoTelemetryEnabled === 'boolean'
            ? body.demoTelemetryEnabled
            : undefined,
        showDemoMarkets:
          typeof body.showDemoMarkets === 'boolean'
            ? body.showDemoMarkets
            : undefined,
      });
      return NextResponse.json(res);
    }

    if (body.action === 'revive_expired') {
      const currentOp = getAdminSessionOperator(req);
      if (currentOp?.role !== 'owner') {
        return NextResponse.json(
          {ok: false, error: 'Only an owner account can reopen expired or settled markets.'},
          {status: 403}
        );
      }
      const res = adminManageMarkets({
        action: 'revive_expired',
        actorUsername,
        closesInSeconds:
          typeof body.closesInSeconds === 'number' &&
          Number.isFinite(body.closesInSeconds)
            ? body.closesInSeconds
            : undefined,
      });
      const audit = adminManageMarkets({action: 'list_audit'});
      return NextResponse.json({
        ...audit,
        revivedCount: res.revivedCount,
      });
    }

    if (body.action === 'sync_apis') {
      const marketId =
        typeof body.marketId === 'string' && body.marketId.trim()
          ? body.marketId.trim()
          : undefined;
      const provider =
        typeof body.provider === 'string' && body.provider.trim()
          ? body.provider.trim()
          : undefined;
      const snapshot = await syncControllerMarkets({
        marketId,
        provider,
        realApiOnly: true,
      });
      const audit = adminManageMarkets({action: 'list_audit'});
      return NextResponse.json({
        ...audit,
        controller: snapshot,
      });
    }

    return NextResponse.json(
      {ok: false, error: 'Unsupported admin action.'},
      {status: 400}
    );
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
  if (!isAdminAuthorized(req)) {
    return NextResponse.json({ok: false, error: 'Unauthorized'}, {status: 401});
  }
  const actorUsername = getAdminSessionOperator(req)?.username || 'admin';
  await ensureStoreHydrated();
  try {
    const body = (await req.json()) as Record<string, unknown>;
    const rawMode = body.resolutionMode;
    const resolutionMode: ResolutionMode | null | undefined =
      rawMode === null || rawMode === 'INHERIT'
        ? null
        : rawMode === 'MANUAL' || rawMode === 'API_AUTO' || rawMode === 'DEMO_SIM'
          ? rawMode
          : undefined;

    const rawStatus = body.status;
    const status: Extract<MarketStatus, 'LIVE' | 'AWAITING_RESOLVE'> | undefined =
      rawStatus === 'LIVE' || rawStatus === 'AWAITING_RESOLVE' ? rawStatus : undefined;

    const res = adminManageMarkets({
      action: 'update_metric',
      actorUsername,
      marketId: String(body.marketId || ''),
      currentMetricValue:
        typeof body.currentMetricValue === 'number' &&
        Number.isFinite(body.currentMetricValue)
          ? body.currentMetricValue
          : undefined,
      closesInSeconds:
        typeof body.closesInSeconds === 'number' &&
        Number.isFinite(body.closesInSeconds)
          ? body.closesInSeconds
          : undefined,
      resolutionMode,
      status,
    });
    return NextResponse.json(res, {status: res.ok ? 200 : 400});
  } catch {
    return NextResponse.json(
      {ok: false, error: 'Invalid JSON request.'},
      {status: 400}
    );
  }
}
