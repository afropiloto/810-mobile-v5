import {NextRequest, NextResponse} from 'next/server';
import type {BidSide} from '@/lib/parimutuel';
import {addServerComment, ensureStoreHydrated} from '@/lib/server-store';
import {
  checkRateLimit,
  getVerifiedPlayerId,
  isSameOriginPost,
} from '@/lib/session-auth';

export async function POST(req: NextRequest) {
  if (!isSameOriginPost(req)) {
    return NextResponse.json(
      {ok: false, error: 'Invalid request origin.'},
      {status: 403}
    );
  }
  await ensureStoreHydrated();

  const playerId = getVerifiedPlayerId(req);
  if (!playerId) {
    return NextResponse.json(
      {ok: false, error: 'Sign in with a social account to comment.'},
      {status: 401}
    );
  }

  if (!checkRateLimit(`cmt:${playerId}`, 20, 60_000)) {
    return NextResponse.json(
      {ok: false, error: 'Comment limit reached. Try again in a moment.'},
      {status: 429}
    );
  }

  try {
    const body = await req.json();
    const marketId = String(body.marketId || '');
    const text = String(body.text || '');
    const stance =
      body.stance === 'YES' || body.stance === 'NO'
        ? (body.stance as BidSide)
        : undefined;

    const result = addServerComment({playerId, marketId, text, stance});
    if (!result.ok) {
      return NextResponse.json(result, {status: 400});
    }
    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      {ok: false, error: 'Invalid JSON request.'},
      {status: 400}
    );
  }
}
