import {buildSanitizedMarkets} from '@/lib/mcp-server';

/*
 * Per-market discovery files for search engines and AI agents.
 * Nothing is written to disk: every file is built from the market store when
 * requested, so a new market or campaign has its files as soon as it exists.
 */

export const DISCOVERY_NOTICE =
  'ATTN are play points with no cash value. Some figures are seeded or simulated demo data.';

export const DISCOVERY_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  // Served from the CDN for a minute so crawlers do not keep the server busy.
  'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300',
};

type PublicMarket = ReturnType<typeof buildSanitizedMarkets>[number];

export function marketFileUrls(baseUrl: string, id: string) {
  const root = `${baseUrl.replace(/\/$/, '')}/markets/${encodeURIComponent(id)}`;
  return {json: `${root}/data.json`, llmsTxt: `${root}/llms.txt`};
}

export function getPublicMarket(baseUrl: string, id: string) {
  return buildSanitizedMarkets(baseUrl).find((m) => m.marketId === id);
}

export function marketIndex(baseUrl: string) {
  return buildSanitizedMarkets(baseUrl).map((m) => ({
    id: m.marketId,
    handle: m.handle,
    question: m.question,
    category: m.category,
    status: m.status,
    url: m.marketUrl,
    ...marketFileUrls(baseUrl, m.marketId),
  }));
}

// User-supplied text is kept to one line so it cannot forge headings.
const oneLine = (v: string) => v.replace(/\s+/g, ' ').trim();

export function marketIndexLines(baseUrl: string): string[] {
  return marketIndex(baseUrl).map(
    (m) => `- [${oneLine(m.question).replace(/[[\]]/g, '')}](${m.llmsTxt}) (${m.status})`
  );
}

export function marketLlmsTxt(baseUrl: string, m: PublicMarket): string {
  const files = marketFileUrls(baseUrl, m.marketId);
  const n = (v: number) => v.toLocaleString('en-US');
  return [
    `# ${oneLine(m.question)}`,
    '',
    `> ${oneLine(m.creatorName)} (${oneLine(m.handle)}) · ${m.category} · ${m.socialSource} · status ${m.status}`,
    '',
    `- How it settles: ${oneLine(m.resolutionCriteria)}`,
    `- Progress: ${n(m.currentMetricValue)} of ${n(m.targetMetricValue)} ${m.metricLabel} (${m.progressPct}%)`,
    `- Crowd view: YES ${m.impliedYesPct}% / NO ${m.impliedNoPct}%`,
    `- Pool: ${n(m.totalPoolAttn)} ATTN`,
    ...(m.outcome ? [`- Outcome: ${m.outcome}`] : []),
    ...(m.sourcePostUrl ? [`- Source post: ${m.sourcePostUrl}`] : []),
    '',
    '## Links',
    `- Open the market: ${m.marketUrl}`,
    `- JSON: ${files.json}`,
    `- All markets: ${baseUrl}/llms.txt`,
    '',
    DISCOVERY_NOTICE,
    '',
  ].join('\n');
}
