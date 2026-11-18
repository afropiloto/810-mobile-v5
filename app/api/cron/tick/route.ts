import {NextRequest, NextResponse} from 'next/server';
import {isLiveStoreMode} from '@/lib/live/config';
import {tickMarkets} from '@/lib/live/scheduler';
import {withLiveStore} from '@/lib/live/with-store';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

// Optional heartbeat (e.g. Supabase pg_cron or an external pinger). Normal traffic
// already ticks the scheduler, so this just keeps markets resolving with no visitors.
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const provided =
    req.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ??
    req.headers.get('x-cron-secret');
  if (!secret || provided !== secret) {
    return NextResponse.json({ok: false, error: 'Unauthorized'}, {status: 401});
  }
  if (!isLiveStoreMode()) {
    return NextResponse.json({ok: false, error: 'Live mode is not configured.'}, {status: 400});
  }
  const result = await withLiveStore(() => tickMarkets({force: true}), {tick: false});
  return NextResponse.json({ok: true, ...result});
}
