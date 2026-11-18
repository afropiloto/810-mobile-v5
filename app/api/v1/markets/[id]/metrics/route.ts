import {db, publicMetricHistory} from '@/lib/db';
import {preflight, publicJson, publicRoute} from '@/lib/public/http';

export const dynamic = 'force-dynamic';

/** GET /api/v1/markets/:id/metrics?limit=1..500 — readings of the post's metric, newest first. */
export const GET = publicRoute(async (req: Request, ctx: {params: Promise<{id: string}>}) => {
  const {id} = await ctx.params;
  const limit = Number(new URL(req.url).searchParams.get('limit') ?? 100) || 100;
  return publicJson(await publicMetricHistory(db(), id, limit));
});

export const OPTIONS = preflight;
