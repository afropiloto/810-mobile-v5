import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';
import {z} from 'zod';
import {EngineError} from '@/lib/engine';
import {getPublicMarket, listPublicMarkets, publicMetricHistory, quotePublic, type Sql} from '@/lib/db';
import {parseGemsInput} from '@/lib/view/format';

const ok = (data: unknown) => ({
  content: [{type: 'text' as const, text: JSON.stringify(data, null, 2)}],
  structuredContent: data as Record<string, unknown>,
});

const fail = (e: unknown) => ({
  isError: true,
  content: [{type: 'text' as const, text: e instanceof EngineError ? e.message : 'Request failed.'}],
});

async function run(fn: () => Promise<unknown>) {
  try {
    return ok(await fn());
  } catch (e) {
    if (!(e instanceof EngineError)) console.error('mcp tool failed', e);
    return fail(e);
  }
}

const UNITS =
  'Amounts are micro-Gems as integer strings (1 Gem = 1,000,000). Gems are play money. ' +
  'Multipliers are prize pool / side stakes, live estimates until close.';

/**
 * 810 attention markets over MCP. Read-only: agents can discover markets, read odds,
 * price a hypothetical stake and follow the metric. Placing stakes is not exposed.
 */
export function createMcpServer(sql: Sql): McpServer {
  const server = new McpServer({name: '810-attention-markets', version: '1.0.0'});

  server.registerTool(
    'list_markets',
    {
      title: 'List attention markets',
      description: `List 810 markets: YES/NO pools on whether a social post reaches a metric (views, likes...) by a deadline. ${UNITS}`,
      inputSchema: {
        status: z.enum(['open', 'closed', 'settled', 'voided', 'all']).default('open').describe('Filter by market state.'),
        limit: z.number().int().min(1).max(200).default(25),
      },
      annotations: {readOnlyHint: true, openWorldHint: false},
    },
    ({status, limit}) => run(async () => ({markets: await listPublicMarkets(sql, {status, limit})}))
  );

  server.registerTool(
    'get_market',
    {
      title: 'Get one market',
      description: `Full detail for one market: question, resolution criteria, metric line, pool totals and live multipliers. ${UNITS}`,
      inputSchema: {market_id: z.string().uuid()},
      annotations: {readOnlyHint: true, openWorldHint: false},
    },
    ({market_id}) => run(async () => ({market: await getPublicMarket(sql, market_id)}))
  );

  server.registerTool(
    'get_quote',
    {
      title: 'Quote a hypothetical stake',
      description: `Estimate the payout of staking an amount of Gems on YES or NO right now, net of fees, using the same engine that settles pools. Nothing is placed. ${UNITS}`,
      inputSchema: {
        market_id: z.string().uuid(),
        side: z.enum(['YES', 'NO']),
        amount_gems: z.string().describe('Gems as a decimal string, e.g. "25" or "12.5".'),
      },
      annotations: {readOnlyHint: true, openWorldHint: false},
    },
    ({market_id, side, amount_gems}) =>
      run(async () => {
        const amount = parseGemsInput(amount_gems);
        if (amount === null || amount <= 0n) throw new EngineError('VALIDATION', 'amount_gems must be a positive number of Gems.');
        return {quote: await quotePublic(sql, market_id, side, amount)};
      })
  );

  server.registerTool(
    'get_market_metrics',
    {
      title: 'Metric history for a market',
      description: 'Recorded readings of the post metric (e.g. view count) for a market, newest first, with the target line.',
      inputSchema: {market_id: z.string().uuid(), limit: z.number().int().min(1).max(500).default(50)},
      annotations: {readOnlyHint: true, openWorldHint: false},
    },
    ({market_id, limit}) =>
      run(async () => {
        const {market, points} = await publicMetricHistory(sql, market_id, limit);
        return {marketId: market.id, metric: market.metric, status: market.status, points};
      })
  );

  return server;
}
