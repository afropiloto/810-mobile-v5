import {NextResponse} from 'next/server';
import {requireUser} from '@/lib/auth';
import {audit, db, deleteAccount, getMeView, setHandle} from '@/lib/db';
import {jsonBody, route, str} from '@/lib/http';

export const dynamic = 'force-dynamic';

/** The signed-in user's handle, Gems and daily claim state. 401 when signed out. */
export const GET = route(async (req: Request) => {
  const sql = db();
  const user = await requireUser(sql, req);
  return NextResponse.json({me: await getMeView(sql, user)});
});

/** Change handle. Body: {handle} */
export const PATCH = route(async (req: Request) => {
  const sql = db();
  const user = await requireUser(sql, req);
  const handle = await setHandle(sql, user.id, str(await jsonBody(req), 'handle', {max: 30}));
  return NextResponse.json({me: await getMeView(sql, {...user, handle})});
});

/** Delete the account (in-app deletion, required by the App Store). */
export const DELETE = route(async (req: Request) => {
  const sql = db();
  const user = await requireUser(sql, req);
  await deleteAccount(sql, user.id);
  await audit(sql, {actorId: user.id, action: 'account.delete', targetId: user.id});
  return NextResponse.json({ok: true});
});
