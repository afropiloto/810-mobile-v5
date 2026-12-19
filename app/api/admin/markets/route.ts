import crypto from 'node:crypto';
import {NextRequest, NextResponse} from 'next/server';
import {assertSafePublicHttpUrl} from '@/lib/feed-controller';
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

export const dynamic = 'force-dynamic';

function buildAdminMarketPayload(
  raw: Record<string, unknown>
): {ok: true; market: AttentionMarket} | {ok: false; error: string} {
  const rawHandle = String(raw.handle || '').trim();
  const question = String(raw.question || '').trim();
  if (!rawHandle || !question) {
    return {
      ok: false,
      error: 'Market handle and question are required.',
    };
  }

  const handle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`;
  const slug = `adm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const id = String(raw.id || '').trim() || `mkt-${slug}`;

  const rawSourceUrl =
    typeof raw.sourcePostUrl === 'string' ? raw.sourcePostUrl.trim() : '';
  const safeSourceUrl = rawSourceUrl
    ? assertSafePublicHttpUrl(rawSourceUrl)?.toString()
    : undefined;
  if (rawSourceUrl && !safeSourceUrl) {
    return {ok: false, error: 'Invalid or private sourcePostUrl.'};
  }

  const rawExtMedia =
    typeof raw.externalMediaUrl === 'string'
      ? raw.externalMediaUrl.trim()
      : '';
  const safeExtMedia = rawExtMedia
    ? rawExtMedia.startsWith('/api/media/')
      ? rawExtMedia
      : assertSafePublicHttpUrl(rawExtMedia)?.toString()
    : undefined;
  if (rawExtMedia && !safeExtMedia) {
    return {ok: false, error: 'Invalid externalMediaUrl.'};
  }

  const rawVideoUrl =
    typeof raw.videoUrl === 'string' ? raw.videoUrl.trim() : '';
  const safeVideoUrl = rawVideoUrl
    ? rawVideoUrl.startsWith('/api/media/')
      ? rawVideoUrl
      : assertSafePublicHttpUrl(rawVideoUrl)?.toString()
    : undefined;
  if (rawVideoUrl && !safeVideoUrl) {
    return {ok: false, error: 'Invalid videoUrl.'};
  }

  const rawPools = raw.pools as {CC?: {yes?: unknown; no?: unknown}} | undefined;
  const yesPool = Math.max(
    1000,
    Math.round(
      Number(rawPools?.CC?.yes ?? raw.initialPoolYes) || 25_000
    )
  );
  const noPool = Math.max(
    1000,
    Math.round(
      Number(rawPools?.CC?.no ?? raw.initialPoolNo) || 25_000
    )
  );

  const metricLabel =
    (raw.metricLabel as AttentionMarket['metricLabel']) || 'Views';
  const targetMetricValue = Math.max(
    1,
    Number(raw.targetMetricValue) || 1_000_000
  );
  const currentMetricValue = Math.max(
    0,
    Number(raw.currentMetricValue) || Math.round(targetMetricValue * 0.35)
  );
  const likesCount = Math.max(0, Math.round(Number(raw.likesCount) || 25_000));
  const rawCreatorPool = raw.creatorPool as
    | Partial<AttentionMarket['creatorPool']>
    | undefined;

  const market: AttentionMarket = {
    id,
    handle,
    creatorName:
      String(raw.creatorName || '').trim() || handle.replace(/^@/, ''),
    creatorRole:
      String(raw.creatorRole || '').trim() ||
      `${String(raw.category || 'Trending Culture')} · Featured`,
    category:
      (raw.category as AttentionMarket['category']) || 'Trending Culture',
    subCategory: String(raw.subCategory || '').trim() || 'Creators',
    isOffTheClock: Boolean(raw.isOffTheClock),
    socialSource:
      (raw.socialSource as AttentionMarket['socialSource']) || 'IG Reels',
    ...(safeSourceUrl ? {sourcePostUrl: safeSourceUrl} : {}),
    question,
    resolutionCriteria:
      String(raw.resolutionCriteria || '').trim() ||
      `Settles YES if ${handle} reaches ${targetMetricValue.toLocaleString('en-US')} ${metricLabel.toLowerCase()} before market close.`,
    metricLabel,
    ...(raw.metricPrefix === '$' ? {metricPrefix: '$' as const} : {}),
    currentMetricValue,
    targetMetricValue,
    closesInSeconds: Math.max(
      60,
      Math.round(Number(raw.closesInSeconds) || 21_600)
    ),
    status: 'LIVE',
    ...(raw.resolutionMode === 'MANUAL' ||
    raw.resolutionMode === 'API_AUTO' ||
    raw.resolutionMode === 'DEMO_SIM'
      ? {resolutionMode: raw.resolutionMode as ResolutionMode}
      : {}),
    likesCount,
    ...(typeof raw.sharesCount === 'number'
      ? {sharesCount: Math.max(0, Math.round(raw.sharesCount))}
      : {}),
    ...(typeof raw.viewsCount === 'number'
      ? {viewsCount: Math.max(0, Math.round(raw.viewsCount))}
      : {}),
    outboundClicks: 0,
    mediaKey: String(raw.mediaKey || '').trim() || 'viral_bodega_shoot',
    ...(safeExtMedia ? {externalMediaUrl: safeExtMedia} : {}),
    ...(safeVideoUrl ? {videoUrl: safeVideoUrl} : {}),
    ...(raw.mediaLayout === 'landscape' || raw.mediaLayout === 'portrait'
      ? {mediaLayout: raw.mediaLayout as 'portrait' | 'landscape'}
      : {}),
    fallbackGradient:
      String(raw.fallbackGradient || '').trim() ||
      'from-zinc-900 via-black to-black',
    pools: {
      CC: {yes: yesPool, no: noPool},
    },
    creatorPool: {
      ccAmount: Math.max(
        1000,
        Math.round(
          Number(rawCreatorPool?.ccAmount ?? raw.creatorPoolCc) ||
            Math.round((yesPool + noPool) * 0.05)
        )
      ),
      claimStatus: 'UNCLAIMED',
      claimToken:
        String(rawCreatorPool?.claimToken || '').trim() ||
        `claim-${crypto.randomBytes(16).toString('base64url')}`,
      notified: Boolean(rawCreatorPool?.notified),
    },
    recentActivity: Array.isArray(raw.recentActivity)
      ? (raw.recentActivity as AttentionMarket['recentActivity'])
      : [],
    comments: Array.isArray(raw.comments)
      ? (raw.comments as AttentionMarket['comments'])
      : [],
  };

  return {ok: true, market};
}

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
