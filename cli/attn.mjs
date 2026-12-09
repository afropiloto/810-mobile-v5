#!/usr/bin/env node

const DEFAULT_BASE_URL = 'http://localhost:3000';

function parseArgs(argv) {
  const positionals = [];
  const flags = {};

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '-h' || token === '--help') {
      flags.help = true;
      continue;
    }
    if (token.startsWith('--')) {
      const eqIdx = token.indexOf('=');
      if (eqIdx !== -1) {
        const key = token.slice(2, eqIdx);
        flags[key] = token.slice(eqIdx + 1);
      } else {
        const key = token.slice(2);
        const next = argv[i + 1];
        if (next && !next.startsWith('-')) {
          flags[key] = next;
          i += 1;
        } else {
          flags[key] = true;
        }
      }
      continue;
    }
    positionals.push(token);
  }

  return {command: positionals[0] || 'help', args: positionals.slice(1), flags};
}

function resolveBaseUrl(rawFlag) {
  const raw = String(
    rawFlag || process.env.ATTN_BASE_URL || DEFAULT_BASE_URL
  ).trim();
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error(`Invalid base URL: ${raw}`);
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported URL protocol: ${parsed.protocol}`);
  }
  return parsed.toString().replace(/\/$/, '');
}

function buildHeaders(flags) {
  const headers = {Accept: 'application/json'};
  const token = String(
    flags.key || process.env.ATTN_API_KEY || process.env.MCP_API_KEY || ''
  ).trim();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchJson(baseUrl, path, flags) {
  const res = await fetch(`${baseUrl}${path}`, {
    headers: buildHeaders(flags),
    signal: AbortSignal.timeout(10000),
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Non-JSON response (${res.status}) from ${path}`);
  }
  if (!res.ok) {
    throw new Error(data?.error || `HTTP ${res.status} from ${path}`);
  }
  return data;
}

function computeMarketMetrics(market) {
  const yesPool = Number(market?.pools?.CC?.yes || 0);
  const noPool = Number(market?.pools?.CC?.no || 0);
  const totalPool = yesPool + noPool;
  const impliedYesPct =
    totalPool > 0 ? Number(((yesPool / totalPool) * 100).toFixed(1)) : 50;

  const currentVal = Number(market?.currentMetricValue || 0);
  const targetVal = Number(market?.targetMetricValue || 0);
  const progressPct =
    targetVal > 0 ? Number(((currentVal / targetVal) * 100).toFixed(1)) : 0;

  const views = Number(
    market?.viewsCount ?? Math.round((market?.likesCount || 0) * 9.5)
  );
  const clicks = Number(market?.outboundClicks || 0);
  const ctrPct = views > 0 ? Number(((clicks / views) * 100).toFixed(2)) : 0;
  const hypeSpreadPct = Number((impliedYesPct - progressPct).toFixed(1));

  return {
    id: market.id,
    handle: market.handle,
    socialSource: market.socialSource,
    category: market.category,
    status: market.status,
    outcome: market.outcome || null,
    question: market.question,
    metricLabel: market.metricLabel,
    metricPrefix: market.metricPrefix || '',
    currentMetricValue: currentVal,
    targetMetricValue: targetVal,
    progressPct,
    impliedYesPct,
    hypeSpreadPct,
    totalPoolAttn: totalPool,
    yesPoolAttn: yesPool,
    noPoolAttn: noPool,
    viewsCount: views,
    likesCount: Number(market?.likesCount || 0),
    sharesCount: Number(market?.sharesCount || 0),
    outboundClicks: clicks,
    ctrPct,
    closesInSeconds: Number(market?.closesInSeconds || 0),
    resolutionMode: market?.resolutionMode || 'INHERIT',
    sourcePostUrl: market?.sourcePostUrl || null,
  };
}

function printJson(payload) {
  process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
}

function printMarketsSummary(rows) {
  if (rows.length === 0) {
    console.log('No markets matched the filter.');
    return;
  }
  for (const r of rows) {
    const line = [
      r.id,
      r.handle,
      `[${r.socialSource}]`,
      r.status,
      `YES ${r.impliedYesPct}%`,
      `Goal ${r.progressPct}%`,
      `Pool ${r.totalPoolAttn.toLocaleString('en-US')} ATTN`,
      `CTR ${r.ctrPct}%`,
    ].join('  |  ');
    console.log(`${line}\n  ${r.question}`);
  }
}

async function runPulse(baseUrl, flags) {
  const {markets = []} = await fetchJson(baseUrl, '/api/markets', flags);
  const categoryFilter =
    typeof flags.category === 'string' ? flags.category.toLowerCase() : null;
  const sourceFilter =
    typeof flags.source === 'string' ? flags.source.toLowerCase() : null;
  const statusFilter =
    typeof flags.status === 'string' ? flags.status.toUpperCase() : 'LIVE';
  const sortBy = typeof flags.sort === 'string' ? flags.sort : 'pool';
  const limit = Math.max(1, Math.min(50, Number(flags.limit) || 15));

  const enriched = markets
    .filter((m) => {
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      if (
        categoryFilter &&
        categoryFilter !== 'all' &&
        m.category.toLowerCase() !== categoryFilter &&
        m.subCategory.toLowerCase() !== categoryFilter
      ) {
        return false;
      }
      if (sourceFilter && m.socialSource.toLowerCase() !== sourceFilter) {
        return false;
      }
      return true;
    })
    .map(computeMarketMetrics)
    .sort((a, b) => {
      if (sortBy === 'views') return b.viewsCount - a.viewsCount;
      if (sortBy === 'clicks') return b.outboundClicks - a.outboundClicks;
      if (sortBy === 'likes') return b.likesCount - a.likesCount;
      if (sortBy === 'sentiment_yes') return b.impliedYesPct - a.impliedYesPct;
      if (sortBy === 'closing_soon') return a.closesInSeconds - b.closesInSeconds;
      return b.totalPoolAttn - a.totalPoolAttn;
    })
    .slice(0, limit);

  if (flags.json) {
    printJson({ok: true, count: enriched.length, markets: enriched});
    return;
  }
  printMarketsSummary(enriched);
}

async function runMarket(baseUrl, queryArg, flags) {
  if (!queryArg) {
    throw new Error('Usage: attn market <marketId-or-@handle>');
  }
  const {markets = []} = await fetchJson(baseUrl, '/api/markets', flags);
  const q = queryArg.trim().toLowerCase();
  const found = markets.find(
    (m) =>
      m.id.toLowerCase() === q ||
      m.handle.toLowerCase() === q ||
      m.handle.toLowerCase() === `@${q}`
  );
  if (!found) {
    throw new Error(`Market not found for "${queryArg}"`);
  }

  const metrics = computeMarketMetrics(found);
  const payload = {
    ok: true,
    market: {
      ...metrics,
      resolutionCriteria: found.resolutionCriteria,
      creatorPool: found.creatorPool,
      comments: Array.isArray(found.comments) ? found.comments.slice(0, 10) : [],
      vitalsTelemetry: found.vitalsTelemetry || null,
      stravaTelemetry: found.stravaTelemetry || null,
    },
  };

  if (flags.json) {
    printJson(payload);
    return;
  }
  printMarketsSummary([metrics]);
  console.log(`  Criteria: ${found.resolutionCriteria}`);
  console.log(
    `  Metric: ${metrics.metricPrefix}${metrics.currentMetricValue.toLocaleString('en-US')} / ${metrics.metricPrefix}${metrics.targetMetricValue.toLocaleString('en-US')} ${metrics.metricLabel} | Hype Spread: ${metrics.hypeSpreadPct >= 0 ? '+' : ''}${metrics.hypeSpreadPct}%`
  );
}

async function runAnalytics(baseUrl, flags) {
  const {markets = []} = await fetchJson(baseUrl, '/api/markets', flags);
  const groupBy = flags.group === 'source' ? 'socialSource' : 'category';
  const groups = new Map();

  for (const m of markets) {
    const key = m[groupBy];
    const metrics = computeMarketMetrics(m);
    const prev = groups.get(key) || {
      key,
      marketsCount: 0,
      liveCount: 0,
      awaitingResolveCount: 0,
      settledCount: 0,
      totalPoolAttn: 0,
      totalViews: 0,
      totalOutboundClicks: 0,
      totalLikes: 0,
      totalShares: 0,
      yesPctSum: 0,
    };
    prev.marketsCount += 1;
    if (m.status === 'LIVE') prev.liveCount += 1;
    else if (m.status === 'AWAITING_RESOLVE') prev.awaitingResolveCount += 1;
    else prev.settledCount += 1;

    prev.totalPoolAttn += metrics.totalPoolAttn;
    prev.totalViews += metrics.viewsCount;
    prev.totalOutboundClicks += metrics.outboundClicks;
    prev.totalLikes += metrics.likesCount;
    prev.totalShares += metrics.sharesCount;
    prev.yesPctSum += metrics.impliedYesPct;
    groups.set(key, prev);
  }

  const rollups = [...groups.values()]
    .map((g) => ({
      [groupBy]: g.key,
      marketsCount: g.marketsCount,
      liveCount: g.liveCount,
      awaitingResolveCount: g.awaitingResolveCount,
      settledCount: g.settledCount,
      totalPoolAttn: g.totalPoolAttn,
      totalViews: g.totalViews,
      totalOutboundClicks: g.totalOutboundClicks,
      avgCtrPct:
        g.totalViews > 0
          ? Number(((g.totalOutboundClicks / g.totalViews) * 100).toFixed(2))
          : 0,
      avgImpliedYesPct: Number((g.yesPctSum / g.marketsCount).toFixed(1)),
      totalLikes: g.totalLikes,
      totalShares: g.totalShares,
    }))
    .sort((a, b) => b.totalPoolAttn - a.totalPoolAttn);

  if (flags.json) {
    printJson({ok: true, groupBy, rollups});
    return;
  }
  for (const r of rollups) {
    console.log(
      `${r[groupBy]}  |  ${r.marketsCount} mkts (${r.liveCount} live)  |  Pool ${r.totalPoolAttn.toLocaleString('en-US')} ATTN  |  Clicks ${r.totalOutboundClicks} (CTR ${r.avgCtrPct}%)`
    );
  }
}

async function runDivergences(baseUrl, flags) {
  const {markets = []} = await fetchJson(baseUrl, '/api/markets', flags);
  const limit = Math.max(1, Math.min(25, Number(flags.limit) || 5));
  const live = markets
    .filter((m) => m.status === 'LIVE')
    .map(computeMarketMetrics);

  const overhyped = [...live]
    .sort((a, b) => b.hypeSpreadPct - a.hypeSpreadPct)
    .slice(0, limit);
  const sleepers = [...live]
    .sort((a, b) => a.hypeSpreadPct - b.hypeSpreadPct)
    .slice(0, limit);
  const topDrivers = [...live]
    .sort((a, b) => b.outboundClicks - a.outboundClicks || b.ctrPct - a.ctrPct)
    .slice(0, limit);

  const payload = {ok: true, overhyped, underpricedSleepers: sleepers, topTrafficDrivers: topDrivers};
  if (flags.json) {
    printJson(payload);
    return;
  }
  console.log('=== Overhyped (High Crowd YES vs Metric Progress) ===');
  printMarketsSummary(overhyped);
  console.log('\n=== Underpriced Momentum (Metric Outpacing Crowd Odds) ===');
  printMarketsSummary(sleepers);
  console.log('\n=== Top Outbound Traffic Drivers ===');
  printMarketsSummary(topDrivers);
}

async function runProviders(baseUrl, flags) {
  const data = await fetchJson(baseUrl, '/api/feed/controller', flags);
  const providers = Array.isArray(data?.providers) ? data.providers : [];
  if (flags.json) {
    printJson({
      ok: true,
      status: data.status,
      lastSyncAt: data.lastSyncAt,
      liveMarketsCount: data.liveMarketsCount,
      providers,
    });
    return;
  }
  for (const p of providers) {
    console.log(
      `${p.provider}  |  ${p.configured ? 'Configured' : 'Manual / Unconfigured'}  |  ${p.mode}  |  Env: ${(p.envKeys || []).join(', ')}`
    );
  }
}

async function runThesis(baseUrl, flags) {
  const card = await fetchJson(baseUrl, '/.well-known/mcp.json', flags);
  if (flags.json) {
    printJson(card);
    return;
  }
  console.log(`${card.serverInfo?.name || '810'} (${card.mcpEndpoint})`);
  console.log(card.description);
  if (card.stats) {
    console.log(
      `Live: ${card.stats.liveMarkets}/${card.stats.marketsCount} markets | Pool: ${Number(card.stats.totalPoolAttn || 0).toLocaleString('en-US')} ATTN | Views: ${Number(card.stats.totalViews || 0).toLocaleString('en-US')} | Clicks: ${card.stats.totalOutboundClicks || 0}`
    );
  }
}

async function runWatch(baseUrl, flags) {
  const maxEvents = Number(flags.limit || flags.events || 0);
  const res = await fetch(`${baseUrl}/api/creator-socket`, {
    headers: {Accept: 'text/event-stream'},
  });
  if (!res.ok || !res.body) {
    throw new Error(`Stream connection failed (${res.status})`);
  }

  const decoder = new TextDecoder();
  let buffer = '';
  let seen = 0;

  for await (const chunk of res.body) {
    buffer += decoder.decode(chunk, {stream: true});
    const frames = buffer.split('\n\n');
    buffer = frames.pop() || '';
    for (const frame of frames) {
      const dataLine = frame
        .split('\n')
        .find((line) => line.startsWith('data: '));
      if (!dataLine) continue;
      const rawJson = dataLine.slice(6);
      if (flags.json) {
        process.stdout.write(`${rawJson}\n`);
      } else {
        try {
          const parsed = JSON.parse(rawJson);
          console.log(`[${new Date().toISOString()}] ${parsed.type || 'event'}`);
        } catch {
          console.log(rawJson);
        }
      }
      seen += 1;
      if (maxEvents > 0 && seen >= maxEvents) {
        return;
      }
    }
  }
}

function printHelp() {
  console.log(`attn — Read-optimized CLI for 810 Attention Markets

Usage:
  attn <command> [options]

Commands:
  pulse         Rank markets by pool, views, clicks, likes, sentiment_yes, closing_soon
  market <id>   Inspect one market by ID or @handle
  analytics     Aggregate pool, views, clicks, and CTR by category or source
  divergences   Show overhyped pools, sleeper momentum, and top traffic drivers
  providers     Check upstream social/commerce API connector status
  thesis        Read discovery card, live network stats, and Phase 2 data thesis
  watch         Stream real-time SSE market updates from /api/creator-socket

Global Options:
  --url <url>   Target 810 deployment (or ATTN_BASE_URL, default ${DEFAULT_BASE_URL})
  --key <key>   Optional Bearer key (or ATTN_API_KEY)
  --json        Emit machine-readable JSON
  -h, --help    Show help

Examples:
  attn pulse --category Creators --sort clicks --limit 10 --json
  attn market @kendall_fan --json
  attn analytics --group source --json
  attn divergences --limit 5 --json
  attn watch --limit 3 --json`);
}

async function main() {
  const {command, args, flags} = parseArgs(process.argv.slice(2));
  if (flags.help || command === 'help') {
    printHelp();
    return;
  }

  const baseUrl = resolveBaseUrl(flags.url);

  switch (command) {
    case 'pulse':
      await runPulse(baseUrl, flags);
      break;
    case 'market':
      await runMarket(baseUrl, args[0], flags);
      break;
    case 'analytics':
      await runAnalytics(baseUrl, flags);
      break;
    case 'divergences':
      await runDivergences(baseUrl, flags);
      break;
    case 'providers':
      await runProviders(baseUrl, flags);
      break;
    case 'thesis':
      await runThesis(baseUrl, flags);
      break;
    case 'watch':
      await runWatch(baseUrl, flags);
      break;
    default:
      throw new Error(`Unknown command "${command}". Run "attn --help".`);
  }
}

main().catch((err) => {
  console.error(JSON.stringify({ok: false, error: err?.message || String(err)}));
  process.exit(1);
});
