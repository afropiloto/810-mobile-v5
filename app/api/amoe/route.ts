import {withLive} from '@/lib/live/route';
import {NextRequest, NextResponse} from 'next/server';
import {processServerAmoe, SESSION_COOKIE_NAME} from '@/lib/server-store';

async function POSTHandler(req: NextRequest) {
  try {
    const body = await req.json();
    const playerId =
      req.cookies.get(SESSION_COOKIE_NAME)?.value ||
      (typeof body.playerId === 'string' ? body.playerId : undefined);
    const type = body.type as 'daily' | 'refill';
    if (type !== 'daily' && type !== 'refill') {
      return NextResponse.json(
        {ok: false, error: 'Invalid free ATTN drop action.'},
        {status: 400}
      );
    }

    const result = processServerAmoe({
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
