import {NextResponse} from 'next/server';
import {intField} from '@/lib/admin/parse';
import {requireAdmin} from '@/lib/auth';
import {addMetricSnapshot, db, publishMarket, resolveMarket, UUID_RE, voidMarket, type ManualVoidReason} from '@/lib/db';
import {badRequest, jsonBody, route, str} from '@/lib/http';
import {fetchAndStoreMetric} from '@/lib/metrics/sync';

export const dynamic = 'force-dynamic';

const VOID_REASONS: ManualVoidReason[] = ['MANUAL', 'POST_REMOVED', 'MANIPULATION'];

/**
 * POST /api/admin/markets/:id/publish
 * POST /api/admin/markets/:id/metric   {value, source?}
 * POST /api/admin/markets/:id/fetch    read the live count from the platform API and store it
 * POST /api/admin/markets/:id/resolve  {finalValue, evidenceUrl}  outcome is derived, never chosen
 * POST /api/admin/markets/:id/void     {reason: MANUAL|POST_REMOVED|MANIPULATION, note?}
 */
export const POST = route(async (req: Request, ctx: {params: Promise<{id: string; action: string}>}) => {
  const {id, action} = await ctx.params;
  if (!UUID_RE.test(id)) badRequest('Unknown market.');
  const sql = db();
  const admin = await requireAdmin(sql, req);

  switch (action) {
    case 'publish':
      await publishMarket(sql, id, admin.id);
      return NextResponse.json({ok: true});
    case 'metric': {
      const body = await jsonBody(req);
      await addMetricSnapshot(sql, {
        marketId: id,
        value: intField(body, 'value'),
        source: str(body, 'source', {optional: true, max: 60}) || 'admin',
        actorId: admin.id,
      });
      return NextResponse.json({ok: true});
    }
    case 'fetch': {
      const value = await fetchAndStoreMetric(sql, id, admin.id);
      return NextResponse.json({value: value.toString()});
    }
    case 'resolve': {
      const body = await jsonBody(req);
      const result = await resolveMarket(sql, {
        marketId: id,
        finalValue: intField(body, 'finalValue'),
        evidenceUrl: str(body, 'evidenceUrl', {max: 500}),
        actorId: admin.id,
      });
      return NextResponse.json(result);
    }
    case 'void': {
      const body = await jsonBody(req);
      const reason = str(body, 'reason') as ManualVoidReason;
      if (!VOID_REASONS.includes(reason)) badRequest('Unknown void reason.');
      await voidMarket(sql, {marketId: id, reason, note: str(body, 'note', {optional: true, max: 500}), actorId: admin.id});
      return NextResponse.json({ok: true});
    }
    default:
      return NextResponse.json({error: {code: 'NOT_FOUND', message: 'Unknown action.'}}, {status: 404});
  }
});
