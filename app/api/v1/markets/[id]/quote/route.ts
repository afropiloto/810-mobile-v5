import {db, quotePublic} from '@/lib/db';
import {badRequest} from '@/lib/http';
import {preflight, publicJson, publicRoute} from '@/lib/public/http';
import {parseGemsInput} from '@/lib/view/format';

export const dynamic = 'force-dynamic';

/** GET /api/v1/markets/:id/quote?side=YES&amount=25  (amount in Gems, decimal). Read-only. */
export const GET = publicRoute(async (req: Request, ctx: {params: Promise<{id: string}>}) => {
  const {id} = await ctx.params;
  const q = new URL(req.url).searchParams;
  const side = q.get('side');
  if (side !== 'YES' && side !== 'NO') badRequest('side must be YES or NO.');
  const amount = parseGemsInput(q.get('amount') ?? '');
  if (amount === null || amount <= 0n) badRequest('amount must be a positive Gems amount, e.g. 25 or 12.5.');
  return publicJson({quote: await quotePublic(db(), id, side, amount)}, 2);
});

export const OPTIONS = preflight;
