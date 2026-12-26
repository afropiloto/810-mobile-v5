import {NextRequest} from 'next/server';
import {
  buildDataThesisSnapshot,
  getPublicBaseUrl,
  MCP_TOOLS,
} from '@/lib/mcp-server';
import {marketIndexLines} from '@/lib/discovery';
import {ensureStoreHydrated} from '@/lib/server-store';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  await ensureStoreHydrated();
  const baseUrl = getPublicBaseUrl(req);
  const thesis = buildDataThesisSnapshot(baseUrl);
  const {liveMarkets, marketsCount, totalPoolAttn, totalViews, totalLikes} =
    thesis.currentStage.liveSummary;

  const lines = [
    '# 810 · LockIn Attention Markets',
    '',
    '> Live predictive crowd sentiment, campaign velocity, and outbound conversion attribution across creators, athletes, NIL, brands, sports, and live events.',
    '',
    '## Connect Live (Phase 1 — Open Discovery)',
    `- Live Markets: ${liveMarkets} live (${marketsCount} total) · ${totalPoolAttn.toLocaleString('en-US')} ATTN pooled · ${totalViews.toLocaleString('en-US')} views · ${totalLikes.toLocaleString('en-US')} likes`,
    `- Remote MCP Endpoint (Streamable HTTP for Claude / ChatGPT / Cursor): ${baseUrl}/api/mcp`,
    `- MCP Discovery Card: ${baseUrl}/.well-known/mcp.json`,
    `- Live Markets JSON Feed: ${baseUrl}/api/markets`,
    `- Live Telemetry Feed: ${baseUrl}/api/social/metrics`,
    `- Privacy Policy: ${baseUrl}/privacy`,
    `- Terms of Service: ${baseUrl}/terms`,
    '',
    '## Markets (one JSON file and one llms.txt each)',
    `- Index: ${baseUrl}/markets/index.json`,
    ...marketIndexLines(baseUrl),
    '',
    '## Proprietary Data Layers Created',
    ...thesis.proprietaryDataAssetsCreated.map(
      (d) => `- ${d.name} (${d.signal}): ${d.whyItMatters}`
    ),
    '',
    '## Phase 2 Roadmap (Gated B2B Data & Counterpart Agent Mesh)',
    ...thesis.phase2CommercialRoadmap.map(
      (r) => `- ${r.pillar} [${r.buyers}]: ${r.unlock}`
    ),
    '',
    '## MCP Tools',
    ...MCP_TOOLS.map((t) => `- ${t.name}: ${t.description}`),
    '',
    '## MCP Resources & Prompts',
    '- lockin://markets/live — Live sanitized markets, odds, and campaign conversion metrics.',
    '- lockin://analytics/summary — Category & platform rollups.',
    '- lockin://platform/data-thesis — Live network stats + proprietary data thesis + Phase 2 roadmap.',
    '- Prompt `investor_and_brand_brief` — Guided investor & partner walkthrough backed by live numbers.',
    '',
  ];

  return new Response(lines.join('\n'), {
    status: 200,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
    },
  });
}
