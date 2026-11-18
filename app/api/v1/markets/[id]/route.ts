import {db, getPublicMarket} from '@/lib/db';
import {preflight, publicJson, publicRoute} from '@/lib/public/http';

export const dynamic = 'force-dynamic';

export const GET = publicRoute(async (_req: Request, ctx: {params: Promise<{id: string}>}) => {
  const {id} = await ctx.params;
  return publicJson({market: await getPublicMarket(db(), id)});
});

export const OPTIONS = preflight;
