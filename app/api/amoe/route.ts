import {withLive} from '@/lib/live/route';
import {NextRequest, NextResponse} from 'next/server';
import {processServerAmoe, SESSION_COOKIE_NAME} from '@/lib/server-store';

async function POSTHandler(req: NextRequest) {
  try {
    const body = await req.json();
    const playerId =
      req.cookies.get(SESSION_COOKIE_NAME)?.value ||
      (typeof body.playerId === 'string' ? body.playerId : undefined);
    const type = body.type as 'daily' | 'digital' | 'pack';
    if (type !== 'daily' && type !== 'digital' && type !== 'pack') {
      return NextResponse.json(
        {ok: false, error: 'Invalid AMOE action type.'},
        {status: 400}
      );
    }

    const result = processServerAmoe({
      playerId,
      type,
      emailOrHandle: body.emailOrHandle,
      ccGain: typeof body.ccGain === 'number' ? body.ccGain : undefined,
      scBonus: typeof body.scBonus === 'number' ? body.scBonus : undefined,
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
