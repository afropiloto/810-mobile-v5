import crypto from 'node:crypto';
import {NextRequest, NextResponse} from 'next/server';
import {marketFileUrls, marketIndex} from '@/lib/discovery';
import {buildAdminMarketPayload} from '@/lib/market-payload';
import {getPublicBaseUrl} from '@/lib/mcp-server';
import {getPartner} from '@/lib/partner-auth';
import {adminManageMarkets, ensureStoreHydrated} from '@/lib/server-store';
import {checkRateLimit, getClientIp} from '@/lib/session-auth';
import {isMarketDbConfigured, storeMarket} from '@/lib/market-db';

export const dynamic = 'force-dynamic';

/*
 * Self-serve campaigns for businesses.
 *   GET  /api/partner/markets   list your campaigns
 *   POST /api/partner/markets   {handle, question, targetMetricValue,
 *        metricLabel?, category?, resolutionCriteria?, closesInSeconds?,
 *        sourcePostUrl?, creatorName?}
 */

function fail(status: number, error: string) {
  return NextResponse.json({ok: false, error}, {status});
}

function gate(req: NextRequest): {partner: string} | {response: NextResponse} {
  if (!checkRateLimit(`partner:${getClientIp(req)}`, 30, 60_000)) {
    return {response: fail(429, 'Rate limit exceeded.')};
  }
  const partner = getPartner(req);
  if (!partner) return {response: fail(401, 'Unauthorized')};
  // Without a database a new campaign would vanish when the server restarts.
  if (!isMarketDbConfigured()) {
    return {response: fail(503, 'Campaign storage is not set up yet.')};
  }
  return {partner};
}

const prefixFor = (partner: string) => `mkt-p-${partner}__`;

export async function GET(req: NextRequest) {
  const access = gate(req);
  if ('response' in access) return access.response;
  await ensureStoreHydrated();
  const prefix = prefixFor(access.partner);
  return NextResponse.json({
    ok: true,
    markets: marketIndex(getPublicBaseUrl(req)).filter((m) => m.id.startsWith(prefix)),
  });
}

// Only these fields are taken from a business. Pools, views, likes and comments
// are never accepted, so a campaign cannot start with made-up traction.
const ALLOWED = [
  'handle', 'question', 'targetMetricValue', 'metricLabel', 'category',
  'resolutionCriteria', 'closesInSeconds', 'sourcePostUrl', 'creatorName',
] as const;

export async function POST(req: NextRequest) {
  const access = gate(req);
  if ('response' in access) return access.response;

  let body: Record<string, unknown>;
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return fail(400, 'Invalid JSON.');
  }

  const input: Record<string, unknown> = {};
  for (const field of ALLOWED) {
    const value = body?.[field];
    if (typeof value === 'string') input[field] = value.slice(0, 500);
    else if (typeof value === 'number') input[field] = value;
  }
  input.id = `${prefixFor(access.partner)}${crypto.randomBytes(8).toString('hex')}`;
  input.resolutionMode = 'MANUAL';

  const built = buildAdminMarketPayload(input);
  if (!built.ok) return fail(400, built.error);
  const market = {
    ...built.market,
    currentMetricValue: 0,
    likesCount: 0,
    viewsCount: 0,
    sharesCount: 0,
  };

  await ensureStoreHydrated();
  const result = adminManageMarkets({
    action: 'create',
    market,
    actorUsername: `partner:${access.partner}`,
  });
  if (!result.ok) return fail(409, result.error ?? 'Could not create campaign.');
  if (!(await storeMarket(market))) {
    return fail(503, 'Campaign was not saved. Please try again.');
  }

  const baseUrl = getPublicBaseUrl(req);
  return NextResponse.json(
    {
      ok: true,
      id: market.id,
      url: `${baseUrl}/?market=${market.id}`,
      files: marketFileUrls(baseUrl, market.id),
    },
    {status: 201}
  );
}
