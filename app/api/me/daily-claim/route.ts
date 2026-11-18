import {NextResponse} from 'next/server';
import {requireUser} from '@/lib/auth';
import {claimDaily, db, getMeView} from '@/lib/db';
import {route} from '@/lib/http';
import {formatGems} from '@/lib/view/format';

export const dynamic = 'force-dynamic';

/** Claim today's free Gems. 409 if already claimed today. */
export const POST = route(async (req: Request) => {
  const sql = db();
  const user = await requireUser(sql, req);
  const {amount} = await claimDaily(sql, user.id);
  return NextResponse.json({me: await getMeView(sql, user), claimed: formatGems(amount)});
});
