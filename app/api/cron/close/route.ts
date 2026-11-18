import {timingSafeEqual} from 'node:crypto';
import {NextResponse} from 'next/server';
import {closeDuePools, db} from '@/lib/db';
import {route} from '@/lib/http';

export const dynamic = 'force-dynamic';

function authorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET;
  const header = req.headers.get('authorization') ?? '';
  if (!secret) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Lock every open pool past its close time. Called by Vercel Cron with
 * `Authorization: Bearer $CRON_SECRET`. Staking already refuses late bids on its own
 * (it checks the database clock under the pool lock), so this only tidies status.
 */
export const GET = route(async (req: Request) => {
  if (!authorized(req)) return NextResponse.json({error: {code: 'UNAUTHORIZED', message: 'Unauthorized'}}, {status: 401});
  const closed = await closeDuePools(db());
  return NextResponse.json({closed: closed.length});
});
