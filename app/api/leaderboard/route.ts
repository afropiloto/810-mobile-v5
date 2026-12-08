import {NextRequest, NextResponse} from 'next/server';
import type {SocialProvider} from '@/lib/parimutuel';
import {ensureStoreHydrated, getLeaderboardSnapshot} from '@/lib/server-store';
import {getVerifiedPlayerId} from '@/lib/session-auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  await ensureStoreHydrated();
  const playerId = getVerifiedPlayerId(req);
  const handle = req.nextUrl.searchParams.get('handle') || undefined;
  const provider =
    (req.nextUrl.searchParams.get('provider') as SocialProvider | null) ||
    undefined;
  return NextResponse.json(
    getLeaderboardSnapshot({playerId, handle, provider})
  );
}
