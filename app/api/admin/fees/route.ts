import {NextResponse} from 'next/server';
import {intField} from '@/lib/admin/parse';
import {requireAdmin} from '@/lib/auth';
import {currentFeeRates, db, setFeeRates} from '@/lib/db';
import {jsonBody, route} from '@/lib/http';

export const dynamic = 'force-dynamic';

const view = (r: {protocolBps: bigint; marketCreatorBps: bigint; postCreatorBps: bigint}) => ({
  protocolBps: r.protocolBps.toString(),
  marketCreatorBps: r.marketCreatorBps.toString(),
  postCreatorBps: r.postCreatorBps.toString(),
});

export const GET = route(async (req: Request) => {
  const sql = db();
  await requireAdmin(sql, req, 'viewer');
  return NextResponse.json({rates: view(await currentFeeRates(sql))});
});

/** New fee rates in basis points, effective now. Superadmin only. */
export const POST = route(async (req: Request) => {
  const sql = db();
  const admin = await requireAdmin(sql, req, 'superadmin');
  const body = await jsonBody(req);
  const rates = await setFeeRates(
    sql,
    {
      protocolBps: intField(body, 'protocolBps'),
      marketCreatorBps: intField(body, 'marketCreatorBps'),
      postCreatorBps: intField(body, 'postCreatorBps'),
    },
    admin.id
  );
  return NextResponse.json({rates: view(rates)});
});
