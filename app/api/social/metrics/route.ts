import {withLive} from '@/lib/live/route';
import {NextRequest, NextResponse} from 'next/server';
import {getStateSnapshot, syncServerSocialMetric} from '@/lib/server-store';

export const dynamic = 'force-dynamic';

async function GETHandler(req: NextRequest) {
  const marketId = req.nextUrl.searchParams.get('marketId');
  const {markets} = getStateSnapshot();

  if (marketId) {
    const market = markets.find((m) => m.id === marketId);
    if (!market) {
      return NextResponse.json({ok: false, error: 'Not found'}, {status: 404});
    }
    return NextResponse.json({
      ok: true,
      provider: market.socialSource,
      handle: market.handle,
      metricLabel: market.metricLabel,
      currentMetricValue: market.currentMetricValue,
      targetMetricValue: market.targetMetricValue,
      likesCount: market.likesCount,
    });
  }

  return NextResponse.json({
    ok: true,
    feeds: markets.map((m) => ({
      marketId: m.id,
      provider: m.socialSource,
      handle: m.handle,
      metricLabel: m.metricLabel,
      currentMetricValue: m.currentMetricValue,
      targetMetricValue: m.targetMetricValue,
      likesCount: m.likesCount,
    })),
  });
}

async function POSTHandler(req: NextRequest) {
  try {
    const body = await req.json();
    const marketId = String(body.marketId || '');
    const action = body.action === 'ingest' ? 'ingest' : 'like';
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

    const result = syncServerSocialMetric({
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

export const GET = withLive(GETHandler);
export const POST = withLive(POSTHandler);
