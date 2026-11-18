import {NextResponse} from 'next/server';
import {optionalUser} from '@/lib/auth';
import {db, getLeaderboardView} from '@/lib/db';
import {route} from '@/lib/http';

export const dynamic = 'force-dynamic';

/** Public leaderboard; marks the caller's row when signed in. */
export const GET = route(async (req: Request) => {
  const sql = db();
  const user = await optionalUser(sql, req);
  return NextResponse.json(await getLeaderboardView(sql, user?.id ?? null));
});
