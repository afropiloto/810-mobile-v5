import {NextResponse} from 'next/server';
import {requireUser} from '@/lib/auth';
import {db, gemsPoolIdForMarket, getMarketView, getMeView, placeStake, UUID_RE} from '@/lib/db';
import {badRequest, jsonBody, route, str} from '@/lib/http';
import {parseGemsInput} from '@/lib/view/format';

export const dynamic = 'force-dynamic';

/**
 * Place a stake. Body: {marketId, side: 'YES'|'NO', amount: "25" (Gems, decimal string), idempotencyKey}.
 * Retrying with the same idempotencyKey never stakes twice.
 */
export const POST = route(async (req: Request) => {
  const sql = db();
  const user = await requireUser(sql, req);
  const body = await jsonBody(req);

  const marketId = str(body, 'marketId');
  if (!UUID_RE.test(marketId)) badRequest('Unknown market.');
  const side = body.side;
  if (side !== 'YES' && side !== 'NO') badRequest('side must be YES or NO.');
  const amount = parseGemsInput(str(body, 'amount', {max: 24}));
  if (amount === null || amount <= 0n) badRequest('Enter an amount above zero.');
  const idempotencyKey = str(body, 'idempotencyKey', {max: 128});

  const poolId = await gemsPoolIdForMarket(sql, marketId);
  await placeStake(sql, {userId: user.id, poolId, side, amount, idempotencyKey});

  const [me, market] = await Promise.all([getMeView(sql, user), getMarketView(sql, marketId)]);
  return NextResponse.json({me, market});
});
