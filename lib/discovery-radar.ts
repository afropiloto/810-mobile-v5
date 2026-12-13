import {GoogleGenAI} from '@google/genai';
import {assertSafePublicHttpUrl} from './feed-controller';
import {MARKET_MEDIA} from './market-media';
import type {
  AttentionMarket,
  AttentionMetricLabel,
  MarketCategory,
} from './parimutuel';

export interface RadarMarketSignal {
  id: string;
  handle: string;
  creatorName: string;
  category: Exclude<MarketCategory, 'All'>;
  socialSource: AttentionMarket['socialSource'];
  question: string;
  metricLabel: AttentionMetricLabel;
  metricPrefix: '' | '$';
  currentMetricValue: number;
  targetMetricValue: number;
  progressPct: number;
  impliedYesPct: number;
  hypeSpreadPct: number;
  totalPoolAttn: number;
  outboundClicks: number;
  viewsCount: number;
  ctrPct: number;
  closesInSeconds: number;
  sourcePostUrl: string | null;
}

export interface RadarCategoryBalance {
  category: Exclude<MarketCategory, 'All'>;
  liveCount: number;
  totalPoolAttn: number;
  totalClicks: number;
}

export interface LiveRadarSnapshot {
  generatedAt: string;
  liveCount: number;
  awaitingResolveCount: number;
  aiReady: boolean;
  underpricedSleepers: RadarMarketSignal[];
  overhyped: RadarMarketSignal[];
  topTrafficDrivers: RadarMarketSignal[];
  closingSoon: RadarMarketSignal[];
  categoryCoverage: RadarCategoryBalance[];
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface RadarCandidateDraft {
  id: string;
  handle: string;
  creatorName: string;
  creatorRole: string;
  category: Exclude<MarketCategory, 'All'>;
  socialSource: AttentionMarket['socialSource'];
  question: string;
  resolutionCriteria: string;
  metricLabel: AttentionMetricLabel;
  metricPrefix: '' | '$';
  currentMetricValue: number;
  targetMetricValue: number;
  closesInHours: number;
  suggestedYesPool: number;
  suggestedNoPool: number;
  sourcePostUrl: string;
  mediaKey: string;
  catalystNote: string;
  evidenceTitle: string;
  evidenceUrl: string;
}

export interface DiscoverySweepResult {
  focus: string;
  summary: string;
  candidates: RadarCandidateDraft[];
  groundingSources: GroundingSource[];
  searchedAt: string;
}

const VALID_CATEGORIES: Exclude<MarketCategory, 'All'>[] = [
  "Women's Basketball",
  'Athletes',
  'NIL',
  'Wellness',
  'Tech',
  'Brands',
  'Viral Rivals',
  'Trending Culture',
  'Off The Clock',
  'Flag Football',
  'Creators',
  'Events',
];

const VALID_SOURCES: AttentionMarket['socialSource'][] = [
  'TikTok',
  'IG Reels',
  'YouTube Shorts',
  'Snapchat',
  'Substack',
  'Twitch Clip',
  'Spotify',
  'Shopify',
  'StockX',
  'Fanatics',
  'Live Nation',
  'Live Stream',
  'Ticket Drop',
  'Netflix',
  'Box Office',
  'Shazam',
  'SNKRS',
  'WHOOP Live',
];

const VALID_METRICS: AttentionMetricLabel[] = [
  'Views',
  'Likes',
  'Saves',
  'Shares',
  'Comments',
  'Subscribers',
  'Restacks',
  'Peak Viewers',
  'Listens',
  'Replays',
  'Shopify Sales',
  'Merch Orders',
  'Resale Sales',
  'Last Sale',
  'Tickets',
  'Netflix Views',
  'Box Office',
  'Shazams',
  'Entries',
  'Creators',
  'Deals',
  'Events',
];

function computeSignal(market: AttentionMarket): RadarMarketSignal {
  const yes = Number(market.pools?.CC?.yes || 0);
  const no = Number(market.pools?.CC?.no || 0);
  const totalPoolAttn = yes + no;
  const impliedYesPct =
    totalPoolAttn > 0 ? Number(((yes / totalPoolAttn) * 100).toFixed(1)) : 50;
  const current = Number(market.currentMetricValue || 0);
  const target = Math.max(1, Number(market.targetMetricValue || 1));
  const progressPct = Number(
    Math.min(100, Math.max(0, (current / target) * 100)).toFixed(1)
  );
  const hypeSpreadPct = Number((impliedYesPct - progressPct).toFixed(1));
  const viewsCount =
    typeof market.viewsCount === 'number'
      ? market.viewsCount
      : market.metricLabel === 'Views'
        ? current
        : Math.max(2500, Math.round(market.likesCount * 9.5));
  const outboundClicks =
    typeof market.outboundClicks === 'number' ? market.outboundClicks : 0;
  const ctrPct =
    viewsCount > 0 ? Number(((outboundClicks / viewsCount) * 100).toFixed(2)) : 0;

  return {
    id: market.id,
    handle: market.handle,
    creatorName: market.creatorName,
    category: market.category,
    socialSource: market.socialSource,
    question: market.question,
    metricLabel: market.metricLabel,
    metricPrefix: market.metricPrefix === '$' ? '$' : '',
    currentMetricValue: current,
    targetMetricValue: target,
    progressPct,
    impliedYesPct,
    hypeSpreadPct,
    totalPoolAttn,
    outboundClicks,
    viewsCount,
    ctrPct,
    closesInSeconds: market.closesInSeconds,
    sourcePostUrl: market.sourcePostUrl || null,
  };
}

export function computeLiveRadarSignals(
  markets: AttentionMarket[]
): LiveRadarSnapshot {
  const liveMarkets = markets.filter((m) => m.status === 'LIVE');
  const awaitingResolveCount = markets.filter(
    (m) => m.status === 'AWAITING_RESOLVE'
  ).length;

  const liveSignals = liveMarkets.map(computeSignal);

  const underpricedSleepers = [...liveSignals]
    .sort((a, b) => a.hypeSpreadPct - b.hypeSpreadPct)
    .slice(0, 6);

  const overhyped = [...liveSignals]
    .sort((a, b) => b.hypeSpreadPct - a.hypeSpreadPct)
    .slice(0, 6);

  const topTrafficDrivers = [...liveSignals]
    .sort((a, b) => b.outboundClicks - a.outboundClicks || b.ctrPct - a.ctrPct)
    .slice(0, 6);

  const closingSoon = [...liveSignals]
    .filter((s) => s.closesInSeconds > 0 && s.closesInSeconds <= 7200)
    .sort((a, b) => a.closesInSeconds - b.closesInSeconds)
    .slice(0, 6);

  const categoryMap = new Map<Exclude<MarketCategory, 'All'>, RadarCategoryBalance>();
  for (const cat of VALID_CATEGORIES) {
    categoryMap.set(cat, {
      category: cat,
      liveCount: 0,
      totalPoolAttn: 0,
      totalClicks: 0,
    });
  }
  for (const sig of liveSignals) {
    const existing = categoryMap.get(sig.category);
    if (existing) {
      existing.liveCount += 1;
      existing.totalPoolAttn += sig.totalPoolAttn;
      existing.totalClicks += sig.outboundClicks;
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    liveCount: liveMarkets.length,
    awaitingResolveCount,
    aiReady: Boolean(process.env.GEMINI_API_KEY?.trim()),
    underpricedSleepers,
    overhyped,
    topTrafficDrivers,
    closingSoon,
    categoryCoverage: [...categoryMap.values()].sort(
      (a, b) => a.liveCount - b.liveCount || a.totalPoolAttn - b.totalPoolAttn
    ),
  };
}

function sanitizeCategory(raw: unknown): Exclude<MarketCategory, 'All'> {
  const s = String(raw || '').trim();
  const exact = VALID_CATEGORIES.find(
    (c) => c.toLowerCase() === s.toLowerCase()
  );
  return exact ?? 'Trending Culture';
}

function sanitizeSource(raw: unknown): AttentionMarket['socialSource'] {
  const s = String(raw || '').trim();
  const exact = VALID_SOURCES.find((c) => c.toLowerCase() === s.toLowerCase());
  return exact ?? 'TikTok';
}

function sanitizeMetric(raw: unknown): AttentionMetricLabel {
  const s = String(raw || '').trim();
  const exact = VALID_METRICS.find((c) => c.toLowerCase() === s.toLowerCase());
  return exact ?? 'Views';
}

function sanitizeMediaKey(
  raw: unknown,
  category: Exclude<MarketCategory, 'All'>,
  source: AttentionMarket['socialSource']
): string {
  const s = String(raw || '').trim();
  if (s && s in MARKET_MEDIA) {
    return s;
  }
  if (source === 'Spotify' || source === 'Shazam') return 'mfdoom_vinyl_sampler';
  if (source === 'StockX') return 'mfdoom_dunk_vault';
  if (source === 'Shopify') return 'shopify_creator_products';
  if (source === 'Live Nation') return 'livenation_stadium_presale';
  if (category === "Women's Basketball") return 'womens_basketball_tunnel';
  if (category === 'Events') return 'festival_stage';
  if (category === 'Brands') return 'nike_viral_drop';
  if (category === 'Wellness') return 'female_wellness_studio';
  if (category === 'Tech') return 'viral_tech_launch';
  return 'viral_bodega_shoot';
}

function sanitizePublicUrl(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return assertSafePublicHttpUrl(trimmed)?.toString() ?? '';
}

function extractJsonObject(text: string): Record<string, unknown> | null {
  const trimmed = text.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1].trim() : trimmed;
  try {
    const parsed = JSON.parse(candidate);
    if (parsed && typeof parsed === 'object') {
      return parsed as Record<string, unknown>;
    }
  } catch {
    const firstBrace = candidate.indexOf('{');
    const lastBrace = candidate.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      try {
        const sliced = JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
        if (sliced && typeof sliced === 'object') {
          return sliced as Record<string, unknown>;
        }
      } catch {
        return null;
      }
    }
  }
  return null;
}

export async function runGeminiDiscoverySweep(params: {
  focus: string;
  categoryHint?: string;
  platformHint?: string;
  count?: number;
  existingMarkets: AttentionMarket[];
}): Promise<
  | {ok: true; result: DiscoverySweepResult}
  | {ok: false; status: number; error: string}
> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    return {
      ok: false,
      status: 503,
      error:
        'GEMINI_API_KEY is not set on the server. Add GEMINI_API_KEY in Settings -> Secrets to run live Google Search discovery.',
    };
  }

  const focus = params.focus.trim().slice(0, 240);
  if (!focus) {
    return {
      ok: false,
      status: 400,
      error: 'Enter a topic, artist, movie, brand, or drop to scan.',
    };
  }

  const count = Math.max(2, Math.min(4, Math.round(params.count ?? 3)));
  const existingTitles = params.existingMarkets
    .slice(0, 18)
    .map((m) => `${m.handle}: ${m.question}`)
    .join('\n');

  const availableMediaKeys = Object.keys(MARKET_MEDIA).slice(0, 40).join(', ');

  const prompt = `You are the 810 Attention Markets Culture Discovery Agent.
Use live Google Search to find current, real-world viral momentum, music catalog surges, movie/trailer hype, creator drops, live events, or collectible/sneaker demand related to:
Focus: "${focus}"
${params.categoryHint ? `Preferred category: ${params.categoryHint}` : ''}
${params.platformHint ? `Preferred platform: ${params.platformHint}` : ''}

Avoid duplicating these active 810 markets:
${existingTitles}

Propose ${count} distinct, clickable, high-conviction Yes/No attention markets for 810.
Every market MUST link cleanly to real culture (e.g., official artist Spotify/YouTube/TikTok/Shopify/StockX/event page when found via search) and have a concrete verifiable threshold.

Valid categories: ${VALID_CATEGORIES.join(', ')}
Valid socialSource platforms: ${VALID_SOURCES.join(', ')}
Valid metricLabel values: ${VALID_METRICS.join(', ')}
Sample mediaKey options: ${availableMediaKeys}

Return ONLY valid JSON inside a single \`\`\`json code block matching this exact structure:
{
  "summary": "2-sentence overview of live cultural spikes found right now.",
  "candidates": [
    {
      "handle": "@handle",
      "creatorName": "Creator or Campaign Name",
      "creatorRole": "Short subtitle like Viral Sound · Spotify",
      "category": "Trending Culture",
      "socialSource": "TikTok",
      "question": "Crisp Yes/No prediction market question ending in ?",
      "resolutionCriteria": "Exact measurable YES condition and close window.",
      "metricLabel": "Views",
      "metricPrefix": "",
      "currentMetricValue": 420000,
      "targetMetricValue": 750000,
      "closesInHours": 24,
      "suggestedYesPool": 55000,
      "suggestedNoPool": 32000,
      "sourcePostUrl": "https://...",
      "mediaKey": "mfdoom_doomsday_stage",
      "catalystNote": "1-sentence cultural catalyst explaining why attention is spiking.",
      "evidenceTitle": "Source headline",
      "evidenceUrl": "https://..."
    }
  ]
}`;

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        tools: [{googleSearch: {}}],
      },
    });

    const rawText = response.text || '';
    const parsed = extractJsonObject(rawText);

    const chunks =
      response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
    const seenUris = new Set<string>();
    const groundingSources: GroundingSource[] = [];
    for (const chunk of chunks) {
      const web = (chunk as {web?: {uri?: string; title?: string}})?.web;
      const safeUri = sanitizePublicUrl(web?.uri);
      if (!safeUri || seenUris.has(safeUri)) continue;
      seenUris.add(safeUri);
      groundingSources.push({
        title: String(web?.title || safeUri).trim().slice(0, 140),
        uri: safeUri,
      });
    }

    const rawCandidates = Array.isArray(parsed?.candidates)
      ? (parsed.candidates as Array<Record<string, unknown>>)
      : [];

    if (rawCandidates.length === 0) {
      return {
        ok: false,
        status: 502,
        error:
          'Discovery agent completed web search but did not return structured market candidates. Try refining the focus prompt.',
      };
    }

    const candidates: RadarCandidateDraft[] = rawCandidates
      .slice(0, 4)
      .map((item, idx) => {
        const rawHandle = String(item.handle || '@trending').trim();
        const handle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`;
        const category = sanitizeCategory(item.category);
        const socialSource = sanitizeSource(item.socialSource);
        const metricLabel = sanitizeMetric(item.metricLabel);
        const metricPrefix = item.metricPrefix === '$' ? '$' : '';
        const currentMetricValue = Math.max(
          0,
          Math.round(Number(item.currentMetricValue) || 250000)
        );
        const rawTarget = Math.round(Number(item.targetMetricValue) || 0);
        const targetMetricValue =
          rawTarget > currentMetricValue
            ? rawTarget
            : Math.max(100, Math.round(currentMetricValue * 1.35));
        const closesInHours = Math.max(
          1,
          Math.min(168, Number(item.closesInHours) || 24)
        );
        const suggestedYesPool = Math.max(
          5000,
          Math.round(Number(item.suggestedYesPool) || 45000)
        );
        const suggestedNoPool = Math.max(
          5000,
          Math.round(Number(item.suggestedNoPool) || 30000)
        );
        const sourcePostUrl =
          sanitizePublicUrl(item.sourcePostUrl) ||
          sanitizePublicUrl(item.evidenceUrl) ||
          groundingSources[idx]?.uri ||
          '';
        const evidenceUrl =
          sanitizePublicUrl(item.evidenceUrl) ||
          groundingSources[idx]?.uri ||
          sourcePostUrl;

        return {
          id: `radar-${Date.now()}-${idx}`,
          handle,
          creatorName:
            String(item.creatorName || '').trim() || handle.replace(/^@/, ''),
          creatorRole:
            String(item.creatorRole || '').trim() ||
            `${category} · ${socialSource}`,
          category,
          socialSource,
          question:
            String(item.question || '').trim() ||
            `Will ${handle} pass ${targetMetricValue.toLocaleString('en-US')} ${metricLabel} in ${closesInHours}h?`,
          resolutionCriteria:
            String(item.resolutionCriteria || '').trim() ||
            `Settles YES if ${handle} reaches ${metricPrefix}${targetMetricValue.toLocaleString('en-US')} ${metricLabel.toLowerCase()} within ${closesInHours}h.`,
          metricLabel,
          metricPrefix,
          currentMetricValue,
          targetMetricValue,
          closesInHours,
          suggestedYesPool,
          suggestedNoPool,
          sourcePostUrl,
          mediaKey: sanitizeMediaKey(item.mediaKey, category, socialSource),
          catalystNote: String(item.catalystNote || '').trim(),
          evidenceTitle:
            String(item.evidenceTitle || '').trim() ||
            groundingSources[idx]?.title ||
            'Web Search Signal',
          evidenceUrl,
        };
      });

    return {
      ok: true,
      result: {
        focus,
        summary:
          String(parsed?.summary || '').trim() ||
          `Discovered ${candidates.length} live culture market opportunities for "${focus}".`,
        candidates,
        groundingSources,
        searchedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Discovery agent request failed.';
    return {
      ok: false,
      status: 502,
      error: `Gemini Discovery Radar failed: ${message}`,
    };
  }
}
