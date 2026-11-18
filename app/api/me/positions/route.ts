import {NextResponse} from 'next/server';
import {requireUser} from '@/lib/auth';
import {db, listPositionViews} from '@/lib/db';
import {route} from '@/lib/http';

export const dynamic = 'force-dynamic';

export const GET = route(async (req: Request) => {
  const sql = db();
  const user = await requireUser(sql, req);
  return NextResponse.json({positions: await listPositionViews(sql, user.id)});
});
