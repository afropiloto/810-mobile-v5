import type {NextRequest} from 'next/server';
import {
  type AttentionMarket,
  calculateParimutuelQuote,
  type MarketCategory,
} from '@/lib/parimutuel';
import {
  ensureStoreHydrated,
  getControllerStatsSnapshot,
  getStateSnapshot,
} from '@/lib/server-store';

/**
 * Public read-only MCP engine for 810 / LockIn Attention Markets.
 *
 * Phase 1 (current): open discovery so developers, brand buyers, and investors
 * can inspect live predictive sentiment and campaign telemetry from Claude,
 * ChatGPT, or Cursor. Sensitive account fields and creator claim tokens are
 * stripped before leaving the server.
 *
 * Phase 2 (gated commercial tier): toggle `MCP_API_KEY` (or per-partner keys)
 * to meter historical tick exports, counterpart agent liquidity feeds, and
 * automated campaign attribution webhooks.
 */

export const MCP_SERVER_INFO = {
  name: '810-lockin-attention-markets',
  title: '810 · LockIn Attention Markets Intelligence',
  version: '1.0.0',
} as const;

export const SUPPORTED_MCP_PROTOCOL_VERSIONS = [
  '2025-06-18',
  '2025-03-26',
  '2024-11-05',
] as const;

export const MCP_INSTRUCTIONS = [
  'You are connected to 810 (LockIn) Attention Markets — a live predictive sentiment and media-attribution layer across creators, athletes, NIL, sports, brands, and culture drops.',
  'Use live tools to inspect implied crowd probabilities (YES/NO pool odds), metric pacing, outbound post click-through rates (CTR), qualitative fan stances, and athlete/commerce telemetry.',
  'Never invent numbers. Always cite marketUrl and sourcePostUrl when available. When asked about business potential or future roadmap, also read lockin://platform/data-thesis.',
].join(' ');

export function getPublicBaseUrl(req: NextRequest): string {
  const proto = req.headers.get('x-forwarded-proto') || 'https';
  const host =
    req.headers.get('x-forwarded-host') ||
    req.headers.get('host') ||
    'localhost:3000';
  return `${proto}://${host}`;
}

export function buildMcpCorsHeaders(
  req: NextRequest,
  extra: Record<string, string> = {}
): Record<string, string> {
  const sessionId = req.headers.get('mcp-session-id');
  const protocolVersion = req.headers.get('mcp-protocol-version');
  return {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':
      'Content-Type, Authorization, Accept, Mcp-Session-Id, Mcp-Protocol-Version, x-api-key',
    'Access-Control-Expose-Headers': 'Mcp-Session-Id, Mcp-Protocol-Version',
    'Cache-Control': 'no-store',
    ...(sessionId ? {'Mcp-Session-Id': sessionId} : {}),
    ...(protocolVersion ? {'Mcp-Protocol-Version': protocolVersion} : {}),
    ...extra,
  };
}

export interface McpToolDefinition {
  name: string;
  description: string;
  annotations: {
    readOnlyHint: boolean;
    destructiveHint: boolean;
    idempotentHint: boolean;
    openWorldHint: boolean;
  };
  inputSchema: {
    type: 'object';
    properties: Record<string, unknown>;
    required?: string[];
  };
}

export const MCP_TOOLS: McpToolDefinition[] = [
  {
    name: 'get_attention_pulse',
    description:
      'Pull live or settled attention markets ranked by pool liquidity, views, outbound post clicks, likes, crowd YES conviction, or closing countdown.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        category: {
          type: 'string',
          description:
            "Optional category: All, Women's Basketball, Athletes, NIL, Wellness, Tech, Brands, Viral Rivals, Trending Culture, Off The Clock, Flag Football, Creators, Events.",
        },
        socialSource: {
          type: 'string',
          description:
            'Optional source: TikTok, IG Reels, YouTube Shorts, Snapchat, Substack, Spotify, Shopify, StockX, Fanatics, Live Nation, WHOOP Live, Twitch Clip.',
        },
        status: {
          type: 'string',
          enum: ['LIVE', 'AWAITING_RESOLVE', 'SETTLED', 'ALL'],
          description: 'Market lifecycle filter (defaults to LIVE).',
        },
        sortBy: {
          type: 'string',
          enum: [
            'pool',
            'views',
            'clicks',
            'likes',
            'sentiment_yes',
            'closing_soon',
          ],
          description: 'Ranking order (defaults to pool).',
        },
        limit: {
          type: 'number',
          description: 'Maximum rows to return (1-50, defaults to 15).',
        },
      },
    },
  },
  {
    name: 'analyze_market_sentiment',
    description:
      'Deep campaign and sentiment readout for one market or creator/brand handle: compares crowd YES % vs metric completion %, comment stance split, outbound CTR, and athlete/commerce telemetry.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        marketId: {
          type: 'string',
          description: 'Exact market ID (e.g. mkt-shopify-summer-products).',
        },
        handle: {
          type: 'string',
          description: 'Creator, athlete, or brand handle (e.g. @shopify).',
        },
      },
    },
  },
  {
    name: 'get_campaign_analytics',
    description:
      'Roll up live attention pool liquidity, views, outbound clicks, CTR %, likes, shares, and average crowd sentiment by category or social platform.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        groupBy: {
          type: 'string',
          enum: ['category', 'socialSource'],
          description: 'Rollup dimension (defaults to category).',
        },
        status: {
          type: 'string',
          enum: ['LIVE', 'AWAITING_RESOLVE', 'SETTLED', 'ALL'],
          description: 'Lifecycle filter (defaults to ALL).',
        },
      },
    },
  },
  {
    name: 'list_sentiment_divergences',
    description:
      'Spot market inefficiencies in real time: overhyped posts (crowd odds way ahead of real metric pace), sleeper hits (metric pacing ahead of crowd odds), and top outbound traffic drivers.',
    annotations: {
      readOnlyHint: true,
      destructiveHint: false,
      idempotentHint: true,
      openWorldHint: false,
    },
    inputSchema: {
      type: 'object',
      properties: {
        limit: {
          type: 'number',
          description: 'Max entries per bucket (1-15, defaults to 5).',
        },
      },
    },
  },
];

export const MCP_RESOURCES = [
  {
    uri: 'lockin://markets/live',
    name: 'Live Attention Markets Feed',
    description:
      'Real-time sanitized snapshot of active markets, implied odds, and engagement conversion.',
    mimeType: 'application/json',
  },
  {
    uri: 'lockin://analytics/summary',
    name: 'Ecosystem Analytics Summary',
    description:
      'Category and platform rollups across views, outbound post clicks, likes, shares, and sentiment.',
    mimeType: 'application/json',
  },
  {
    uri: 'lockin://platform/data-thesis',
    name: '810 Data Assets & Commercial Roadmap',
    description:
      'Live platform stats paired with the proprietary data layers created by 810 and the Phase 2 roadmap for gated B2B data feeds and counterpart agents.',
    mimeType: 'application/json',
  },
] as const;

export const MCP_PROMPTS = [
  {
    name: 'investor_and_brand_brief',
    description:
      'Walk an investor, brand, or media partner through 810 live market numbers, proprietary sentiment signals, and Phase 2 monetizable agent/data feeds.',
    arguments: [
      {
        name: 'audience',
        description:
          'Optional lens: Investor, Brand Media Buyer, Sports/NIL, or Creator Agency.',
        required: false,
      },
    ],
  },
  {
    name: 'campaign_intelligence_brief',
    description:
      'Produce an actionable campaign pacing, sentiment divergence, and outbound CTR report from live 810 markets.',
    arguments: [
      {
        name: 'focus',
        description:
          'Optional vertical or platform (e.g. Athletes, Brands, Creators, TikTok, Shopify).',
        required: false,
      },
    ],
  },
  {
    name: 'creator_brand_spotlight',
    description:
      'Evaluate crowd conviction vs real engagement performance for a specific creator, athlete, or brand handle.',
    arguments: [
      {
        name: 'handle',
        description: 'Creator or brand handle to inspect (e.g. @shopify).',
        required: true,
      },
    ],
  },
] as const;

interface SanitizedMarketIntel {
  marketId: string;
  handle: string;
  creatorName: string;
  creatorRole: string;
  category: AttentionMarket['category'];
  subCategory: string;
  socialSource: AttentionMarket['socialSource'];
  question: string;
  resolutionCriteria: string;
  status: AttentionMarket['status'];
  outcome?: AttentionMarket['outcome'];
  closesInSeconds: number;
  metricLabel: AttentionMarket['metricLabel'];
  metricPrefix?: '$';
  currentMetricValue: number;
  targetMetricValue: number;
  progressPct: number;
  impliedYesPct: number;
  impliedNoPct: number;
  yesMultiplier: number;
  noMultiplier: number;
  totalPoolAttn: number;
  hypeSpreadPct: number;
  viewsCount: number;
  likesCount: number;
  sharesCount: number;
  outboundClicks: number;
  ctrPct: number;
  commentStances: {
    yes: number;
    no: number;
    neutral: number;
    total: number;
  };
  creatorPool: {
    ccAmount: number;
    claimStatus: AttentionMarket['creatorPool']['claimStatus'];
    recipientHandle?: string;
    donatedCause?: string;
  };
  sourceMode: string;
  lastUpdatedAt: string;
  marketUrl: string;
  sourcePostUrl?: string;
  vitalsTelemetry?: AttentionMarket['vitalsTelemetry'];
  stravaTelemetry?: AttentionMarket['stravaTelemetry'];
  carousel?: AttentionMarket['carousel'];
}

export function buildSanitizedMarkets(baseUrl: string): SanitizedMarketIntel[] {
  const {markets} = getStateSnapshot();
  const controller = getControllerStatsSnapshot();
  const statById = new Map(controller.statistics.map((s) => [s.marketId, s]));
  const normalizedBase = baseUrl.replace(/\/$/, '');

  return markets.map((m) => {
    const stat = statById.get(m.id);
    const quote = calculateParimutuelQuote(
      m.pools.CC.yes,
      m.pools.CC.no,
      'YES',
      0
    );
    const viewsCount =
      stat?.viewsCount ??
      (typeof m.viewsCount === 'number'
        ? m.viewsCount
        : m.metricLabel === 'Views'
          ? m.currentMetricValue
          : Math.max(2500, Math.round(m.likesCount * 9.5)));
    const sharesCount =
      stat?.sharesCount ??
      (typeof m.sharesCount === 'number'
        ? m.sharesCount
        : Math.max(120, Math.round(m.likesCount * 0.14)));
    const outboundClicks =
      stat?.outboundClicks ??
      (typeof m.outboundClicks === 'number' ? m.outboundClicks : 0);
    const progressPct = Number(
      Math.min(
        100,
        Math.max(
          0,
          (m.currentMetricValue / Math.max(1, m.targetMetricValue)) * 100
        )
      ).toFixed(2)
    );
    const impliedYesPct = Number(quote.currentYesPct.toFixed(1));
    const impliedNoPct = Number(quote.currentNoPct.toFixed(1));

    let yesComments = 0;
    let noComments = 0;
    let neutralComments = 0;
    for (const c of m.comments) {
      if (c.stance === 'YES') yesComments += 1;
      else if (c.stance === 'NO') noComments += 1;
      else neutralComments += 1;
    }

    return {
      marketId: m.id,
      handle: m.handle,
      creatorName: m.creatorName,
      creatorRole: m.creatorRole,
      category: m.category,
      subCategory: m.subCategory,
      socialSource: m.socialSource,
      question: m.question,
      resolutionCriteria: m.resolutionCriteria,
      status: m.status,
      ...(m.outcome ? {outcome: m.outcome} : {}),
      closesInSeconds: m.closesInSeconds,
      metricLabel: m.metricLabel,
      ...(m.metricPrefix ? {metricPrefix: m.metricPrefix} : {}),
      currentMetricValue: m.currentMetricValue,
      targetMetricValue: m.targetMetricValue,
      progressPct,
      impliedYesPct,
      impliedNoPct,
      yesMultiplier: Number(quote.currentYesMult.toFixed(2)),
      noMultiplier: Number(quote.currentNoMult.toFixed(2)),
      totalPoolAttn: Math.round(quote.currentTotalPool),
      // Positive spread = crowd YES conviction running ahead of current metric progress
      hypeSpreadPct: Number((impliedYesPct - progressPct).toFixed(1)),
      viewsCount,
      likesCount: m.likesCount,
      sharesCount,
      outboundClicks,
      ctrPct: Number(
        ((outboundClicks / Math.max(1, viewsCount)) * 100).toFixed(4)
      ),
      commentStances: {
        yes: yesComments,
        no: noComments,
        neutral: neutralComments,
        total: m.comments.length,
      },
      // Strip private claimToken before exposing creatorPool publicly
      creatorPool: {
        ccAmount: m.creatorPool.ccAmount,
        claimStatus: m.creatorPool.claimStatus,
        ...(m.creatorPool.recipientHandle
          ? {recipientHandle: m.creatorPool.recipientHandle}
          : {}),
        ...(m.creatorPool.donatedCause
          ? {donatedCause: m.creatorPool.donatedCause}
          : {}),
      },
      sourceMode: stat?.sourceMode ?? 'realtime_stream',
      lastUpdatedAt: stat?.lastUpdatedAt ?? controller.lastSyncAt,
      marketUrl: `${normalizedBase}/?market=${encodeURIComponent(m.id)}`,
      ...(m.sourcePostUrl ? {sourcePostUrl: m.sourcePostUrl} : {}),
      ...(m.vitalsTelemetry ? {vitalsTelemetry: m.vitalsTelemetry} : {}),
      ...(m.stravaTelemetry ? {stravaTelemetry: m.stravaTelemetry} : {}),
      ...(m.carousel ? {carousel: m.carousel} : {}),
    };
  });
}

function clampLimit(raw: unknown, fallback: number, max: number): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(1, Math.min(max, Math.round(n)));
}

function executeGetAttentionPulse(
  args: Record<string, unknown>,
  baseUrl: string
) {
  const all = buildSanitizedMarkets(baseUrl);
  const category =
    typeof args.category === 'string'
      ? (args.category.trim() as MarketCategory)
      : 'All';
  const socialSource =
    typeof args.socialSource === 'string' ? args.socialSource.trim() : '';
  const status =
    args.status === 'SETTLED' ||
    args.status === 'AWAITING_RESOLVE' ||
    args.status === 'ALL'
      ? args.status
      : 'LIVE';
  const sortBy = typeof args.sortBy === 'string' ? args.sortBy : 'pool';
  const limit = clampLimit(args.limit, 15, 50);

  let filtered = all.filter((m) => {
    if (status !== 'ALL' && m.status !== status) return false;
    if (
      category &&
      category !== 'All' &&
      m.category.toLowerCase() !== category.toLowerCase()
    ) {
      return false;
    }
    if (
      socialSource &&
      m.socialSource.toLowerCase() !== socialSource.toLowerCase()
    ) {
      return false;
    }
    return true;
  });

  filtered = filtered.sort((a, b) => {
    switch (sortBy) {
      case 'views':
        return b.viewsCount - a.viewsCount;
      case 'clicks':
        return b.outboundClicks - a.outboundClicks || b.ctrPct - a.ctrPct;
      case 'likes':
        return b.likesCount - a.likesCount;
      case 'sentiment_yes':
        return b.impliedYesPct - a.impliedYesPct;
      case 'closing_soon':
        return a.closesInSeconds - b.closesInSeconds;
      case 'pool':
      default:
        return b.totalPoolAttn - a.totalPoolAttn;
    }
  });

  return {
    generatedAt: new Date().toISOString(),
    totalMatching: filtered.length,
    filtersApplied: {category, socialSource: socialSource || null, status, sortBy},
    markets: filtered.slice(0, limit),
  };
}

function executeAnalyzeMarketSentiment(
  args: Record<string, unknown>,
  baseUrl: string
) {
  const all = buildSanitizedMarkets(baseUrl);
  const marketId =
    typeof args.marketId === 'string' ? args.marketId.trim() : '';
  const handle = typeof args.handle === 'string' ? args.handle.trim() : '';
  const normalizedHandle = handle.replace(/^@/, '').toLowerCase();

  let matched: SanitizedMarketIntel[] = [];
  if (marketId) {
    matched = all.filter((m) => m.marketId === marketId);
  } else if (normalizedHandle) {
    matched = all.filter(
      (m) =>
        m.handle.replace(/^@/, '').toLowerCase() === normalizedHandle ||
        m.creatorName.toLowerCase().includes(normalizedHandle)
    );
  }

  if (matched.length === 0) {
    return {
      found: false,
      error:
        'No matching market found. Try get_attention_pulse first to pick a marketId or handle.',
    };
  }

  const primary = matched[0];
  let sentimentSignal = 'Balanced consensus';
  if (primary.hypeSpreadPct >= 20) {
    sentimentSignal =
      'High fan conviction: crowd YES odds are outrunning current metric pace';
  } else if (primary.hypeSpreadPct <= -20) {
    sentimentSignal =
      'Underpriced sleeper: real metric velocity is ahead of crowd YES odds';
  }

  return {
    found: true,
    generatedAt: new Date().toISOString(),
    sentimentSignal,
    market: primary,
    relatedMarketsForCreator: matched.slice(1, 5),
  };
}

function executeGetCampaignAnalytics(
  args: Record<string, unknown>,
  baseUrl: string
) {
  const all = buildSanitizedMarkets(baseUrl);
  const groupBy = args.groupBy === 'socialSource' ? 'socialSource' : 'category';
  const status =
    args.status === 'LIVE' ||
    args.status === 'AWAITING_RESOLVE' ||
    args.status === 'SETTLED'
      ? args.status
      : 'ALL';

  const scoped = all.filter((m) => status === 'ALL' || m.status === status);
  const groups = new Map<
    string,
    {
      key: string;
      marketsCount: number;
      liveCount: number;
      settledCount: number;
      totalPoolAttn: number;
      totalViews: number;
      totalOutboundClicks: number;
      totalLikes: number;
      totalShares: number;
      yesSentimentSum: number;
      topHandle: string;
      topPoolAttn: number;
    }
  >();

  let totalViews = 0;
  let totalOutboundClicks = 0;
  let totalLikes = 0;
  let totalShares = 0;
  let totalPoolAttn = 0;

  for (const m of scoped) {
    const key = groupBy === 'socialSource' ? m.socialSource : m.category;
    totalViews += m.viewsCount;
    totalOutboundClicks += m.outboundClicks;
    totalLikes += m.likesCount;
    totalShares += m.sharesCount;
    totalPoolAttn += m.totalPoolAttn;

    const cur = groups.get(key) ?? {
      key,
      marketsCount: 0,
      liveCount: 0,
      settledCount: 0,
      totalPoolAttn: 0,
      totalViews: 0,
      totalOutboundClicks: 0,
      totalLikes: 0,
      totalShares: 0,
      yesSentimentSum: 0,
      topHandle: m.handle,
      topPoolAttn: -1,
    };

    cur.marketsCount += 1;
    if (m.status === 'LIVE') cur.liveCount += 1;
    else if (m.status === 'SETTLED') cur.settledCount += 1;
    cur.totalPoolAttn += m.totalPoolAttn;
    cur.totalViews += m.viewsCount;
    cur.totalOutboundClicks += m.outboundClicks;
    cur.totalLikes += m.likesCount;
    cur.totalShares += m.sharesCount;
    cur.yesSentimentSum += m.impliedYesPct;
    if (m.totalPoolAttn > cur.topPoolAttn) {
      cur.topPoolAttn = m.totalPoolAttn;
      cur.topHandle = m.handle;
    }
    groups.set(key, cur);
  }

  const breakdown = Array.from(groups.values())
    .map((g) => ({
      [groupBy]: g.key,
      marketsCount: g.marketsCount,
      liveCount: g.liveCount,
      settledCount: g.settledCount,
      totalPoolAttn: g.totalPoolAttn,
      totalViews: g.totalViews,
      totalOutboundClicks: g.totalOutboundClicks,
      avgCtrPct: Number(
        ((g.totalOutboundClicks / Math.max(1, g.totalViews)) * 100).toFixed(4)
      ),
      totalLikes: g.totalLikes,
      totalShares: g.totalShares,
      avgImpliedYesPct: Number(
        (g.yesSentimentSum / Math.max(1, g.marketsCount)).toFixed(1)
      ),
      topHandle: g.topHandle,
    }))
    .sort((a, b) => b.totalPoolAttn - a.totalPoolAttn);

  return {
    generatedAt: new Date().toISOString(),
    statusScope: status,
    groupBy,
    totals: {
      marketsCount: scoped.length,
      liveMarkets: scoped.filter((m) => m.status === 'LIVE').length,
      awaitingResolveMarkets: scoped.filter((m) => m.status === 'AWAITING_RESOLVE').length,
      settledMarkets: scoped.filter((m) => m.status === 'SETTLED').length,
      totalPoolAttn,
      totalViews,
      totalOutboundClicks,
      avgCtrPct: Number(
        ((totalOutboundClicks / Math.max(1, totalViews)) * 100).toFixed(4)
      ),
      totalLikes,
      totalShares,
    },
    breakdown,
  };
}

function executeListSentimentDivergences(
  args: Record<string, unknown>,
  baseUrl: string
) {
  const limit = clampLimit(args.limit, 5, 15);
  const live = buildSanitizedMarkets(baseUrl).filter(
    (m) => m.status === 'LIVE'
  );

  const overhyped = [...live]
    .filter((m) => m.hypeSpreadPct > 12)
    .sort((a, b) => b.hypeSpreadPct - a.hypeSpreadPct)
    .slice(0, limit);

  const underpricedSleepers = [...live]
    .filter((m) => m.hypeSpreadPct < -10)
    .sort((a, b) => a.hypeSpreadPct - b.hypeSpreadPct)
    .slice(0, limit);

  const topTrafficDrivers = [...live]
    .sort(
      (a, b) =>
        b.outboundClicks - a.outboundClicks || b.viewsCount - a.viewsCount
    )
    .slice(0, limit);

  return {
    generatedAt: new Date().toISOString(),
    liveMarketsEvaluated: live.length,
    overhyped,
    underpricedSleepers,
    topTrafficDrivers,
  };
}

export function buildDataThesisSnapshot(baseUrl: string) {
  const analytics = executeGetCampaignAnalytics(
    {groupBy: 'category', status: 'ALL'},
    baseUrl
  );
  const platforms = executeGetCampaignAnalytics(
    {groupBy: 'socialSource', status: 'ALL'},
    baseUrl
  );

  return {
    generatedAt: analytics.generatedAt,
    platform: '810 / LockIn Attention Markets',
    currentStage: {
      phase: 'Phase 1 — Open Discovery & Live Sentiment Preview',
      accessModel: process.env.MCP_API_KEY?.trim()
        ? 'API key gated'
        : 'Open read-only MCP & JSON discovery (rate-limited)',
      liveSummary: analytics.totals,
      topVerticals: analytics.breakdown.slice(0, 5),
      topPlatforms: platforms.breakdown.slice(0, 5),
    },
    proprietaryDataAssetsCreated: [
      {
        name: 'Predictive Crowd Odds vs. Metric Velocity',
        signal: 'impliedYesPct vs. progressPct (hypeSpreadPct)',
        whyItMatters:
          'Traditional analytics only report lagging views and likes. 810 captures real-time predictive conviction before a drop, match, or reel peaks.',
      },
      {
        name: 'Verified Outbound Campaign Attribution',
        signal: 'outboundClicks, viewsCount, ctrPct back to sourcePostUrl',
        whyItMatters:
          'Gamified prediction cards reward fans for inspecting the original creator post, turning passive scrollers into tracked outbound traffic.',
      },
      {
        name: 'Multi-Vertical Telemetry Fusion',
        signal: 'TikTok/IG Reels/YouTube + WHOOP biometrics + Strava + Shopify + Spotify',
        whyItMatters:
          'Links athlete strain, race splits, music streams, and live merch velocity directly to fan sentiment in one normalized schema.',
      },
      {
        name: 'Qualitative Conviction Graph',
        signal: 'commentStances (YES/NO/Neutral) + pool depth',
        whyItMatters:
          'Separates true conviction from rage-bait engagement by pairing sentiment direction with staked ATTN liquidity.',
      },
      {
        name: 'Creator Pool Economics',
        signal: 'creatorPool.ccAmount + claim/donation routing',
        whyItMatters:
          'Quantifies organic creator & NIL value per campaign and turns creators into active distribution partners.',
      },
    ],
    phase2CommercialRoadmap: [
      {
        pillar: 'Gated B2B Sentiment & Firehose API',
        buyers: 'Consumer brands, media buyers, sportsbooks, NIL collectives, talent agencies',
        unlock:
          'Per-seat / metered API keys (MCP_API_KEY + scoped OAuth) exposing historical odds curves, cohort conviction splits, and category benchmarks.',
      },
      {
        pillar: 'Counterpart Agents & Autonomous Liquidity',
        buyers: 'Market makers, quantitative media funds, creator syndicates',
        unlock:
          'Authenticated counterpart agents price sentiment mispricings (hypeSpreadPct), hedge campaign risk, and provide continuous market depth.',
      },
      {
        pillar: 'Real-Time Campaign Routing Webhooks',
        buyers: 'Performance marketing & sponsorship teams',
        unlock:
          'Streaming triggers when ctrPct spikes or sentiment crosses breakout thresholds so ad spend shifts mid-campaign instead of post-mortem.',
      },
    ],
  };
}

export interface JsonRpcRequest {
  jsonrpc?: string;
  id?: string | number | null;
  method?: string;
  params?: Record<string, unknown>;
}

export interface JsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
  };
}

function negotiateProtocolVersion(requested?: unknown): string {
  if (
    typeof requested === 'string' &&
    (SUPPORTED_MCP_PROTOCOL_VERSIONS as readonly string[]).includes(requested)
  ) {
    return requested;
  }
  return SUPPORTED_MCP_PROTOCOL_VERSIONS[1];
}

export async function handleMcpRpcMessage(
  msg: JsonRpcRequest,
  baseUrl: string
): Promise<JsonRpcResponse | null> {
  if (!msg || typeof msg !== 'object' || msg.jsonrpc !== '2.0' || !msg.method) {
    return {
      jsonrpc: '2.0',
      id: msg?.id ?? null,
      error: {code: -32600, message: 'Invalid JSON-RPC 2.0 request.'},
    };
  }

  // Per JSON-RPC 2.0 / MCP spec, notifications omit `id` and expect no reply body
  if (msg.id === undefined) {
    return null;
  }

  const id = msg.id ?? null;
  const params =
    msg.params && typeof msg.params === 'object' ? msg.params : {};

  await ensureStoreHydrated();

  switch (msg.method) {
    case 'initialize': {
      const protocolVersion = negotiateProtocolVersion(params.protocolVersion);
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion,
          capabilities: {
            tools: {listChanged: false},
            resources: {subscribe: false, listChanged: false},
            prompts: {listChanged: false},
          },
          serverInfo: MCP_SERVER_INFO,
          instructions: MCP_INSTRUCTIONS,
        },
      };
    }

    case 'ping':
      return {jsonrpc: '2.0', id, result: {}};

    case 'tools/list':
      return {
        jsonrpc: '2.0',
        id,
        result: {tools: MCP_TOOLS},
      };

    case 'tools/call': {
      const name = typeof params.name === 'string' ? params.name : '';
      const toolArgs =
        params.arguments && typeof params.arguments === 'object'
          ? (params.arguments as Record<string, unknown>)
          : {};

      let data: Record<string, unknown>;
      if (name === 'get_attention_pulse') {
        data = executeGetAttentionPulse(toolArgs, baseUrl);
      } else if (name === 'analyze_market_sentiment') {
        data = executeAnalyzeMarketSentiment(toolArgs, baseUrl);
      } else if (name === 'get_campaign_analytics') {
        data = executeGetCampaignAnalytics(toolArgs, baseUrl);
      } else if (name === 'list_sentiment_divergences') {
        data = executeListSentimentDivergences(toolArgs, baseUrl);
      } else {
        return {
          jsonrpc: '2.0',
          id,
          error: {code: -32601, message: `Unknown tool: ${name}`},
        };
      }

      return {
        jsonrpc: '2.0',
        id,
        result: {
          content: [{type: 'text', text: JSON.stringify(data, null, 2)}],
          structuredContent: data,
          isError: false,
        },
      };
    }

    case 'resources/list':
      return {
        jsonrpc: '2.0',
        id,
        result: {resources: MCP_RESOURCES},
      };

    case 'resources/read': {
      const uri = typeof params.uri === 'string' ? params.uri : '';
      if (uri === 'lockin://markets/live') {
        const liveData = executeGetAttentionPulse(
          {status: 'LIVE', limit: 50},
          baseUrl
        );
        return {
          jsonrpc: '2.0',
          id,
          result: {
            contents: [
              {
                uri,
                mimeType: 'application/json',
                text: JSON.stringify(liveData, null, 2),
              },
            ],
          },
        };
      }
      if (uri === 'lockin://analytics/summary') {
        const summary = executeGetCampaignAnalytics(
          {groupBy: 'category', status: 'ALL'},
          baseUrl
        );
        return {
          jsonrpc: '2.0',
          id,
          result: {
            contents: [
              {
                uri,
                mimeType: 'application/json',
                text: JSON.stringify(summary, null, 2),
              },
            ],
          },
        };
      }
      if (uri === 'lockin://platform/data-thesis') {
        const thesis = buildDataThesisSnapshot(baseUrl);
        return {
          jsonrpc: '2.0',
          id,
          result: {
            contents: [
              {
                uri,
                mimeType: 'application/json',
                text: JSON.stringify(thesis, null, 2),
              },
            ],
          },
        };
      }
      return {
        jsonrpc: '2.0',
        id,
        error: {code: -32002, message: `Resource not found: ${uri}`},
      };
    }

    case 'prompts/list':
      return {
        jsonrpc: '2.0',
        id,
        result: {prompts: MCP_PROMPTS},
      };

    case 'prompts/get': {
      const name = typeof params.name === 'string' ? params.name : '';
      const promptArgs =
        params.arguments && typeof params.arguments === 'object'
          ? (params.arguments as Record<string, unknown>)
          : {};

      if (name === 'investor_and_brand_brief') {
        const audience =
          typeof promptArgs.audience === 'string' && promptArgs.audience.trim()
            ? promptArgs.audience.trim()
            : 'Investor / Brand Media Partner';
        return {
          jsonrpc: '2.0',
          id,
          result: {
            description:
              'Live data walkthrough and Phase 2 commercial roadmap brief for 810 Attention Markets.',
            messages: [
              {
                role: 'user',
                content: {
                  type: 'text',
                  text: `Read lockin://platform/data-thesis and call get_attention_pulse (limit: 5) and list_sentiment_divergences. Present a crisp briefing tailored for a ${audience}: (1) live network scale and real market examples right now across brands, athletes, and creators, (2) why 810's predictive odds + outbound CTR + telemetry fusion beats lagging social vanity metrics, and (3) what unlocks in Phase 2 when gated B2B feeds and counterpart agents plug in.`,
                },
              },
            ],
          },
        };
      }

      if (name === 'campaign_intelligence_brief') {
        const focus =
          typeof promptArgs.focus === 'string' && promptArgs.focus.trim()
            ? promptArgs.focus.trim()
            : 'Creators, Athletes, Brands, and Trending Culture';
        return {
          jsonrpc: '2.0',
          id,
          result: {
            description:
              'Executive campaign, sentiment, and traffic conversion brief.',
            messages: [
              {
                role: 'user',
                content: {
                  type: 'text',
                  text: `Use get_campaign_analytics, get_attention_pulse, and list_sentiment_divergences focusing on ${focus}. Summarize: (1) top momentum campaigns by ATTN pool & views, (2) overhyped vs underpriced sleeper markets based on hypeSpreadPct, and (3) outbound post click CTR performance with direct marketUrl and sourcePostUrl links.`,
                },
              },
            ],
          },
        };
      }

      if (name === 'creator_brand_spotlight') {
        const handle =
          typeof promptArgs.handle === 'string' && promptArgs.handle.trim()
            ? promptArgs.handle.trim()
            : '@shopify';
        return {
          jsonrpc: '2.0',
          id,
          result: {
            description: 'Creator/brand crowd sentiment and conversion analysis.',
            messages: [
              {
                role: 'user',
                content: {
                  type: 'text',
                  text: `Call analyze_market_sentiment for ${handle} and report crowd YES/NO odds, metric pacing, comment stance sentiment, outboundClicks CTR, and creatorPool status.`,
                },
              },
            ],
          },
        };
      }

      return {
        jsonrpc: '2.0',
        id,
        error: {code: -32601, message: `Unknown prompt: ${name}`},
      };
    }

    default:
      return {
        jsonrpc: '2.0',
        id,
        error: {code: -32601, message: `Method not found: ${msg.method}`},
      };
  }
}
