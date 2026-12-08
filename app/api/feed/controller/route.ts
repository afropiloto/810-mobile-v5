import {NextRequest, NextResponse} from 'next/server';
import {
  ensureStoreHydrated,
  getControllerStatsSnapshot,
  ingestControllerTelemetry,
  syncControllerMarkets,
} from '@/lib/server-store';
import {
  checkRateLimit,
  getClientIp,
  isControllerAuthorized,
  isSameOriginPost,
} from '@/lib/session-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  await ensureStoreHydrated();
  const marketId = req.nextUrl.searchParams.get('marketId') || undefined;
  const provider = req.nextUrl.searchParams.get('provider') || undefined;
  const refresh = req.nextUrl.searchParams.get('refresh') === '1';

  if (refresh && !checkRateLimit(`ctrl-get:${getClientIp(req)}`, 15, 60_000)) {
    return NextResponse.json(
      {ok: false, error: 'Too many sync refreshes. Wait a moment.'},
      {status: 429}
    );
  }

  const snapshot = refresh
    ? await syncControllerMarkets({marketId, provider})
    : getControllerStatsSnapshot({marketId, provider});

  if (marketId && snapshot.statistics.length === 0) {
    return NextResponse.json(
      {ok: false, error: 'Market telemetry not found.'},
      {status: 404}
    );
  }

  return NextResponse.json(snapshot);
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
    const action = body.action === 'ingest' ? 'ingest' : 'sync';

    if (action === 'ingest') {
      if (!isControllerAuthorized(req)) {
        return NextResponse.json(
          {ok: false, error: 'Controller authorization required.'},
          {status: 401}
        );
      }

      const marketId = String(body.marketId || '').trim();
      if (!marketId) {
        return NextResponse.json(
          {ok: false, error: 'marketId is required.'},
          {status: 400}
        );
      }

      const result = ingestControllerTelemetry({
        marketId,
        currentMetricValue:
          typeof body.currentMetricValue === 'number'
            ? body.currentMetricValue
            : undefined,
        metricDelta:
          typeof body.metricDelta === 'number' ? body.metricDelta : undefined,
        likesCount:
          typeof body.likesCount === 'number' ? body.likesCount : undefined,
        likesDelta:
          typeof body.likesDelta === 'number' ? body.likesDelta : undefined,
        vitalsTelemetry:
          body.vitalsTelemetry && typeof body.vitalsTelemetry === 'object'
            ? body.vitalsTelemetry
            : undefined,
        stravaProgressPct:
          typeof body.stravaProgressPct === 'number'
            ? body.stravaProgressPct
            : undefined,
        sourceMode: 'webhook',
      });

      if (!result.ok) {
        return NextResponse.json(result, {status: 404});
      }
      return NextResponse.json(result);
    }

    if (!checkRateLimit(`ctrl-sync:${getClientIp(req)}`, 15, 60_000)) {
      return NextResponse.json(
        {ok: false, error: 'Too many sync requests. Wait a moment.'},
        {status: 429}
      );
    }

    const marketId =
      typeof body.marketId === 'string' && body.marketId.trim()
        ? body.marketId.trim()
        : undefined;
    const provider =
      typeof body.provider === 'string' && body.provider.trim()
        ? body.provider.trim()
        : undefined;

    const controller = await syncControllerMarkets({marketId, provider});
    return NextResponse.json(controller);
  } catch {
    return NextResponse.json(
      {ok: false, error: 'Invalid JSON request.'},
      {status: 400}
    );
  }
}
