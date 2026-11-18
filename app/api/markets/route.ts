import {NextRequest, NextResponse} from 'next/server';
import {getStateSnapshot, SESSION_COOKIE_NAME} from '@/lib/server-store';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const playerId = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  return NextResponse.json(getStateSnapshot(playerId));
}
