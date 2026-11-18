import {NextResponse} from 'next/server';
import {requireAdmin} from '@/lib/auth';
import {db, listAudit} from '@/lib/db';
import {route} from '@/lib/http';

export const dynamic = 'force-dynamic';

export const GET = route(async (req: Request) => {
  const sql = db();
  await requireAdmin(sql, req, 'viewer');
  return NextResponse.json({entries: await listAudit(sql)});
});
