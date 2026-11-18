import {NextResponse} from 'next/server';
import {parseDraft} from '@/lib/admin/parse';
import {requireAdmin} from '@/lib/auth';
import {createMarket, db, listAdminMarkets} from '@/lib/db';
import {jsonBody, route} from '@/lib/http';

export const dynamic = 'force-dynamic';

export const GET = route(async (req: Request) => {
  const sql = db();
  await requireAdmin(sql, req, 'viewer');
  return NextResponse.json({markets: await listAdminMarkets(sql)});
});

/** Create a market from a metric-anchored draft. Question and criteria text are generated, never free text. */
export const POST = route(async (req: Request) => {
  const sql = db();
  const admin = await requireAdmin(sql, req);
  const body = await jsonBody(req);
  const created = await createMarket(sql, parseDraft(body), admin.id, {publish: body.publish === true});
  return NextResponse.json(created, {status: 201});
});
