import {withLive} from '@/lib/live/route';
import {NextRequest, NextResponse} from 'next/server';
import type {SocialProvider} from '@/lib/parimutuel';
import {
  getLeaderboardSnapshot,
  SESSION_COOKIE_NAME,
} from '@/lib/server-store';

export const dynamic = 'force-dynamic';

async function GETHandler(req: NextRequest) {
  const playerId = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const handle = req.nextUrl.searchParams.get('handle') || undefined;
  const provider =
    (req.nextUrl.searchParams.get('provider') as SocialProvider | null) ||
    undefined;
  return NextResponse.json(
    getLeaderboardSnapshot({playerId, handle, provider})
  );
}

export const GET = withLive(GETHandler);
