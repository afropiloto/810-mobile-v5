import type {AttentionMarket, MarketCategory} from '../parimutuel';
import {MARKET_DURATION_MS} from './config';
import type {YtVideo} from './youtube';

export const SEED_AURA = 500;
export const SEED_SC = 5;

const GRADIENTS = [
  'from-indigo-950 via-zinc-900 to-black',
  'from-emerald-950 via-zinc-900 to-black',
  'from-rose-950 via-zinc-900 to-black',
  'from-amber-950 via-zinc-900 to-black',
];

export function formatCompact(n: number): string {
  if (n >= 1_000_000_000) return `${+(n / 1_000_000_000).toFixed(2)}B`;
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${+(n / 1_000).toFixed(1)}K`;
  return String(n);
}

/** Round to 2 significant digits, always strictly above `floor`. */
function niceTarget(n: number, floor: number): number {
  const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(n)) - 1));
  let t = Math.round(n / p) * p;
  if (t <= floor * 1.005) t = Math.ceil((floor * 1.01) / p) * p;
  return t;
}

/**
 * Targets the view count we expect the video to reach in 24h, so the market
 * starts close to 50/50. Heuristic: lifetime views-per-hour, damped for older videos.
 */
export function pickTarget(views: number, publishedAtMs: number, nowMs: number): number {
  const ageH = Math.max(6, (nowMs - publishedAtMs) / 3_600_000);
  const vph = views / ageH;
  const decay = 1 / (1 + ageH / 24);
  const gain = vph * 24 * decay;
  return niceTarget(views + gain, views);
}

function mapCategory(categoryId: string): {
  category: Exclude<MarketCategory, 'All'>;
  subCategory: string;
} {
  switch (categoryId) {
    case '17':
      return {category: 'Athletes', subCategory: 'Sports'};
    case '20':
      return {category: 'Trending Culture', subCategory: 'Gaming'};
    case '10':
      return {category: 'Trending Culture', subCategory: 'Music'};
    case '24':
    case '1':
      return {category: 'Trending Culture', subCategory: 'Entertainment'};
    case '22':
    case '23':
    case '26':
      return {category: 'Creators', subCategory: 'Creators'};
    default:
      return {category: 'Trending Culture', subCategory: 'Trending'};
  }
}

function truncate(s: string, n: number): string {
  return s.length <= n ? s : `${s.slice(0, n - 1).trimEnd()}…`;
}

function handleFor(channel: string): string {
  const slug = channel.toLowerCase().replace(/[^a-z0-9]+/g, '');
  return `@${slug || 'creator'}`;
}

export function buildMarketFromVideo(v: YtVideo, nowMs: number): AttentionMarket {
  const target = pickTarget(v.views, Date.parse(v.publishedAt) || nowMs, nowMs);
  const closesAtMs = nowMs + MARKET_DURATION_MS;
  const {category, subCategory} = mapCategory(v.categoryId);
  const id = `mkt-yt-${v.id}`;
  return {
    id,
    handle: handleFor(v.channelTitle),
    creatorName: truncate(v.title, 38),
    creatorRole: v.channelTitle,
    category,
    subCategory,
    isOffTheClock: false,
    socialSource: 'YouTube Shorts',
    question: `Will “${truncate(v.title, 64)}” hit ${formatCompact(target)} views in 24 hours?`,
    resolutionCriteria: `Settles YES if the public YouTube view count is at least ${target.toLocaleString(
      'en-US'
    )} when the market closes (${new Date(closesAtMs).toISOString()}). Source: YouTube Data API.`,
    metricLabel: 'Views',
    currentMetricValue: v.views,
    startMetricValue: v.views,
    targetMetricValue: target,
    opensAt: new Date(nowMs).toISOString(),
    closesAt: new Date(closesAtMs).toISOString(),
    closesInSeconds: Math.floor(MARKET_DURATION_MS / 1000),
    status: 'LIVE',
    likesCount: v.likes,
    mediaKey: '',
    mediaUrl: v.thumb,
    youtubeVideoId: v.id,
    sourceUrl: `https://www.youtube.com/watch?v=${v.id}`,
    fallbackGradient: GRADIENTS[Math.abs(v.id.charCodeAt(0)) % GRADIENTS.length],
    // Beta rules: no fake bets. The sponsor seed is side-neutral prize money,
    // refunded if nobody takes the other side.
    pools: {
      SC: {yes: 0, no: 0, seed: SEED_SC},
      CC: {yes: 0, no: 0, seed: SEED_AURA},
    },
    creatorPool: {
      scAmount: 0,
      ccAmount: 0,
      claimStatus: 'UNCLAIMED',
      claimToken: `claim-${v.id}`,
      notified: false,
    },
    recentActivity: [],
    comments: [],
  };
}
