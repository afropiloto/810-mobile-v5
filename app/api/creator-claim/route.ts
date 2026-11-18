import {withLive} from '@/lib/live/route';
import {NextRequest, NextResponse} from 'next/server';
import {
  findMarketByIdOrToken,
  processCreatorClaimAction,
} from '@/lib/server-store';

export const dynamic = 'force-dynamic';

async function GETHandler(req: NextRequest) {
  const idOrToken = req.nextUrl.searchParams.get('id') || '';
  if (!idOrToken) {
    return NextResponse.json(
      {ok: false, error: 'Missing creator market id or claim token.'},
      {status: 400}
    );
  }

  const market = findMarketByIdOrToken(idOrToken);
  if (!market) {
    return NextResponse.json(
      {ok: false, error: 'Creator pool not found.'},
      {status: 404}
    );
  }

  return NextResponse.json({ok: true, market});
}

async function POSTHandler(req: NextRequest) {
  try {
    const body = await req.json();
    const marketId = String(body.marketId || '');
    const action = body.action as 'notify' | 'claim' | 'donate';

    if (
      !marketId ||
      (action !== 'notify' && action !== 'claim' && action !== 'donate')
    ) {
      return NextResponse.json(
        {ok: false, error: 'Invalid creator claim payload.'},
        {status: 400}
      );
    }

    const result = processCreatorClaimAction({
      marketId,
      action,
      recipientHandle:
        typeof body.recipientHandle === 'string'
          ? body.recipientHandle
          : undefined,
      donatedCause:
        typeof body.donatedCause === 'string' ? body.donatedCause : undefined,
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

export const GET = withLive(GETHandler);
export const POST = withLive(POSTHandler);
