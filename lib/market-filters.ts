import type {
  AttentionMarket,
  CoinType,
  MarketCategory,
} from '@/lib/parimutuel';
import type {SelectOption} from '@/components/CustomSelect';

export type MarketSort = 'hot' | 'ending' | 'pool' | 'progress';

export const MARKET_CATEGORIES: MarketCategory[] = [
  'All',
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

export const MARKET_SORT_OPTIONS: SelectOption<MarketSort>[] = [
  {value: 'hot', label: 'Hot', shortLabel: 'Hot'},
  {value: 'ending', label: 'Ending Soon', shortLabel: 'Ending'},
  {value: 'pool', label: 'Top Pool', shortLabel: 'Pool'},
  {value: 'progress', label: 'Near Goal', shortLabel: 'Goal'},
];

export function filterAndSortMarkets(
  markets: AttentionMarket[],
  options: {
    category: MarketCategory;
    sortBy: MarketSort;
    query?: string;
    activeCoin?: CoinType;
  }
): AttentionMarket[] {
  const {category, sortBy, query = '', activeCoin = 'CC'} = options;
  const q = query.trim().toLowerCase();

  const filtered = markets.filter((m) => {
    const matchesCategory =
      category === 'All' ||
      m.category === category ||
      m.subCategory === category ||
      (category === 'Off The Clock' && m.isOffTheClock);

    if (!matchesCategory) return false;
    if (!q) return true;

    return (
      m.question.toLowerCase().includes(q) ||
      m.handle.toLowerCase().includes(q) ||
      m.creatorName.toLowerCase().includes(q) ||
      m.category.toLowerCase().includes(q) ||
      m.subCategory.toLowerCase().includes(q) ||
      Boolean(
        m.rivalsMatchup?.leftLabel.toLowerCase().includes(q) ||
          m.rivalsMatchup?.rightLabel.toLowerCase().includes(q)
      )
    );
  });

  return [...filtered].sort((a, b) => {
    const statusOrder = {LIVE: 0, AWAITING_RESOLVE: 1, SETTLED: 2} as const;
    if (a.status !== b.status) {
      return statusOrder[a.status] - statusOrder[b.status];
    }
    if (sortBy === 'hot') {
      return 0;
    }
    if (sortBy === 'ending') {
      return a.closesInSeconds - b.closesInSeconds;
    }
    if (sortBy === 'pool') {
      const poolA = a.pools[activeCoin].yes + a.pools[activeCoin].no;
      const poolB = b.pools[activeCoin].yes + b.pools[activeCoin].no;
      return poolB - poolA;
    }
    const pctA =
      a.targetMetricValue > 0 ? a.currentMetricValue / a.targetMetricValue : 0;
    const pctB =
      b.targetMetricValue > 0 ? b.currentMetricValue / b.targetMetricValue : 0;
    return pctB - pctA;
  });
}

export function getCreatorSocialUrl(
  handle: string,
  source: AttentionMarket['socialSource']
): string {
  const clean = handle.replace(/^@/, '');
  if (source === 'YouTube Shorts') return `https://www.youtube.com/@${clean}`;
  if (
    source === 'IG Reels' ||
    source === 'Shopify' ||
    source === 'SNKRS' ||
    source === 'WHOOP Live'
  ) {
    return `https://www.instagram.com/${clean}/`;
  }
  if (source === 'Snapchat') {
    return `https://www.snapchat.com/add/${encodeURIComponent(clean)}`;
  }
  if (source === 'Substack') {
    return `https://substack.com/@${encodeURIComponent(clean)}`;
  }
  if (source === 'Twitch Clip' || source === 'Live Stream') {
    return `https://www.twitch.tv/${clean}`;
  }
  if (source === 'Spotify' || source === 'Shazam') {
    return `https://open.spotify.com/search/${encodeURIComponent(clean)}`;
  }
  if (source === 'Netflix') {
    return `https://www.netflix.com/search?q=${encodeURIComponent(clean)}`;
  }
  if (source === 'Box Office') {
    return `https://www.imdb.com/find/?q=${encodeURIComponent(clean)}`;
  }
  if (source === 'StockX') {
    return `https://stockx.com/search?s=${encodeURIComponent(clean)}`;
  }
  if (source === 'Fanatics') {
    return `https://www.fanatics.com/`;
  }
  if (source === 'Live Nation') {
    return `https://www.livenation.com/search?q=${encodeURIComponent(clean)}`;
  }
  if (source === 'Ticket Drop') {
    return `https://www.ticketmaster.com/search?q=${encodeURIComponent(clean)}`;
  }
  return `https://www.tiktok.com/@${clean}`;
}

export function safeExternalUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

