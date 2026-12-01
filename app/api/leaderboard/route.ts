import {withLive} from '@/lib/live/route';
import {NextRequest, NextResponse} from 'next/server';
import type {SocialProvider} from '@/lib/parimutuel';
import {getLeaderboardSnapshot} from '@/lib/server-store';
import {getVerifiedPlayerId} from '@/lib/session-auth';

export const dynamic = 'force-dynamic';

async function GETHandler(req: NextRequest) {
  const playerId = getVerifiedPlayerId(req);
  const handle = req.nextUrl.searchParams.get('handle') || undefined;
  const provider =
    (req.nextUrl.searchParams.get('provider') as SocialProvider | null) ||
    undefined;
  return NextResponse.json(
    getLeaderboardSnapshot({playerId, handle, provider})
  );
}

export const GET = withLive(GETHandler);
