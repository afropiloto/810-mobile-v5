import {withLive} from '@/lib/live/route';
import {NextRequest, NextResponse} from 'next/server';
import {processDailyAttnAction} from '@/lib/server-store';
import {getVerifiedPlayerId, isSameOriginPost} from '@/lib/session-auth';

async function POSTHandler(req: NextRequest) {
  if (!isSameOriginPost(req)) {
    return NextResponse.json(
      {ok: false, error: 'Invalid request origin.'},
      {status: 403}
    );
  }
  try {
    const body = await req.json();
    const playerId =
      getVerifiedPlayerId(req) ||
      (typeof body.playerId === 'string' ? body.playerId : undefined);
    const type = body.type as 'daily' | 'refill';
    if (type !== 'daily' && type !== 'refill') {
      return NextResponse.json(
        {ok: false, error: 'Invalid free ATTN drop action.'},
        {status: 400}
      );
    }

    const result = processDailyAttnAction({
      playerId,
      type,
    });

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

export const POST = withLive(POSTHandler);
