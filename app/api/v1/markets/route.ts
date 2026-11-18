import {db, listPublicMarkets, type V1Status} from '@/lib/db';
import {badRequest} from '@/lib/http';
import {preflight, publicJson, publicRoute} from '@/lib/public/http';

export const dynamic = 'force-dynamic';

const STATUSES = ['open', 'closed', 'settled', 'voided', 'all'];

/** GET /api/v1/markets?status=open|closed|settled|voided|all&limit=1..200 */
export const GET = publicRoute(async (req: Request) => {
  const q = new URL(req.url).searchParams;
  const status = q.get('status') ?? 'open';
  if (!STATUSES.includes(status)) badRequest('status must be open, closed, settled, voided or all.');
  const limit = Number(q.get('limit') ?? 50);
  if (!Number.isInteger(limit)) badRequest('limit must be a whole number.');
  return publicJson({markets: await listPublicMarkets(db(), {status: status as V1Status | 'all', limit})});
});

export const OPTIONS = preflight;
