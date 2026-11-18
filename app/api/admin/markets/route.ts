import {withLive} from '@/lib/live/route';
import {NextRequest, NextResponse} from 'next/server';
import type {AttentionMarket, BidSide} from '@/lib/parimutuel';
import {adminManageMarkets, settleServerMarket} from '@/lib/server-store';

export const dynamic = 'force-dynamic';

function isAuthorized(req: NextRequest): boolean {
  const configuredKey = process.env.ADMIN_API_KEY;
  if (!configuredKey) return false; // no key configured = locked
  const provided = req.headers.get('x-admin-key');
  return provided === configuredKey;
}

async function GETHandler(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ok: false, error: 'Unauthorized'}, {status: 401});
  }
  const result = adminManageMarkets({action: 'list_audit'});
  return NextResponse.json(result);
}

async function POSTHandler(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ok: false, error: 'Unauthorized'}, {status: 401});
  }
  try {
    const body = await req.json();
    if (body.action === 'settle') {
      const marketId = String(body.marketId || '');
      const winningSide = body.winningSide as BidSide;
      const res = settleServerMarket(marketId, winningSide);
      return NextResponse.json(res, {status: res.ok ? 200 : 400});
    }

    if (body.action === 'create' && body.market) {
      const res = adminManageMarkets({
        action: 'create',
        market: body.market as AttentionMarket,
      });
      return NextResponse.json(res, {status: res.ok ? 200 : 400});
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

async function PATCHHandler(req: NextRequest) {
  if (!isAuthorized(req)) {
    return NextResponse.json({ok: false, error: 'Unauthorized'}, {status: 401});
  }
  try {
    const body = await req.json();
    const res = adminManageMarkets({
      action: 'update_metric',
      marketId: String(body.marketId || ''),
      currentMetricValue:
        typeof body.currentMetricValue === 'number'
          ? body.currentMetricValue
          : undefined,
      closesInSeconds:
        typeof body.closesInSeconds === 'number'
          ? body.closesInSeconds
          : undefined,
    });
    return NextResponse.json(res, {status: res.ok ? 200 : 400});
  } catch {
    return NextResponse.json(
      {ok: false, error: 'Invalid JSON request.'},
      {status: 400}
    );
  }
}

export const GET = withLive(GETHandler);
export const POST = withLive(POSTHandler);
export const PATCH = withLive(PATCHHandler);
