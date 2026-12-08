import {NextRequest, NextResponse} from 'next/server';
import {ensureStoreHydrated, getStateSnapshot} from '@/lib/server-store';
import {getVerifiedPlayerId} from '@/lib/session-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  await ensureStoreHydrated();
  const playerId = getVerifiedPlayerId(req);
  return NextResponse.json(getStateSnapshot(playerId));
}
