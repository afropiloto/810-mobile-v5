export type CoinType = 'CC';

export const STARTING_ATTN_BALANCE = 1000;
export const DAILY_CLAIM_ATTN = 300;
export const MIN_LOCKIN_ATTN = 100;
export const STAKE_PRESET_AMOUNTS = [100, 250, 500, 1000] as const;
export const AMPLIFY_REWARD_XP = 35;
export const AMPLIFY_REWARD_ATTN = 50;
export const POST_CLICK_REWARD_XP = 15;
export const SHARE_REWARD_XP = 25;
export const FOLLOW_REWARD_XP = 10;
export const LIKE_REWARD_XP = 5;

export type BidSide = 'YES' | 'NO';

export type SocialProvider =
  | 'Apple'
  | 'Google'
  | 'TikTok'
  | 'Instagram'
  | 'Snapchat'
  | 'Whop'
  | 'Email';

export type MarketCategory =
  | 'All'
  | "Women's Basketball"
  | 'Athletes'
  | 'NIL'
  | 'Wellness'
  | 'Tech'
  | 'Brands'
  | 'Viral Rivals'
  | 'Trending Culture'
  | 'Off The Clock'
  | 'Flag Football'
  | 'Creators'
  | 'Events';

export type MarketStatus = 'LIVE' | 'AWAITING_RESOLVE' | 'SETTLED';

export type ResolutionMode = 'MANUAL' | 'API_AUTO' | 'DEMO_SIM';

export type AttentionMetricLabel =
  | 'Views'
  | 'Likes'
  | 'Saves'
  | 'Shares'
  | 'Comments'
  | 'Subscribers'
  | 'Restacks'
  | 'Peak Viewers'
  | 'Listens'
  | 'Replays'
  | 'Shopify Sales'
  | 'Merch Orders'
  | 'Resale Sales'
  | 'Last Sale'
  | 'Tickets'
  | 'Netflix Views'
  | 'Box Office'
  | 'Shazams'
  | 'Entries'
  | 'BPM'
  | 'Strain'
  | 'Recovery %'
  | 'HRV ms'
  | 'Creators'
  | 'Deals'
  | 'Events';

export interface CrowdActivityItem {
  id: string;
  handle: string;
  side: BidSide;
  amount: number;
  coin: CoinType;
  timeAgo: string;
}

export interface MarketComment {
  id: string;
  handle: string;
  text: string;
  stance?: BidSide;
  timeAgo: string;
}

export interface PoolPair {
  yes: number;
  no: number;
}

export interface CreatorPoolState {
  ccAmount: number;
  claimStatus: 'UNCLAIMED' | 'CLAIMED' | 'DONATED';
  claimToken: string;
  notified: boolean;
  amplifierCount?: number;
  amplifierIds?: string[];
  claimedAt?: string;
  donatedCause?: string;
  recipientHandle?: string;
}

export interface AttentionMarket {
  id: string;
  handle: string;
  creatorName: string;
  creatorRole: string;
  category: Exclude<MarketCategory, 'All'>;
  subCategory: string;
  isOffTheClock: boolean;
  socialSource:
    | 'TikTok'
    | 'IG Reels'
    | 'YouTube Shorts'
    | 'Snapchat'
    | 'Substack'
    | 'Twitch Clip'
    | 'Spotify'
    | 'Shopify'
    | 'StockX'
    | 'Fanatics'
    | 'Live Nation'
    | 'Live Stream'
    | 'Ticket Drop'
    | 'Netflix'
    | 'Box Office'
    | 'Shazam'
    | 'SNKRS'
    | 'WHOOP Live';
  question: string;
  resolutionCriteria: string;
  metricLabel: AttentionMetricLabel;
  metricPrefix?: '$';
  currentMetricValue: number;
  targetMetricValue: number;
  closesInSeconds: number;
  status: MarketStatus;
  outcome?: BidSide;
  resolutionMode?: ResolutionMode;
  verifiedApiSource?: string;
  lastVerifiedAt?: string;
  likesCount: number;
  sharesCount?: number;
  viewsCount?: number;
  outboundClicks?: number;
  mediaKey: string;
  externalMediaUrl?: string;
  sourcePostUrl?: string;
  videoUrl?: string;
  mediaLayout?: 'portrait' | 'landscape';
  fallbackGradient: string;
  pools: {
    CC: PoolPair;
  };
  creatorPool: CreatorPoolState;
  rivalsMatchup?: {
    leftLabel: string;
    rightLabel: string;
  };
  vitalsTelemetry?: BiometricVitalsTelemetry;
  stravaTelemetry?: StravaCourseTelemetry;
  carousel?: MarketCarouselData;
  recentActivity: CrowdActivityItem[];
  comments: MarketComment[];
}

export interface MarketCarouselItem {
  id: string;
  title: string;
  subtitle: string;
  priceOrDate: string;
  statusText: string;
  metricValue: string;
}

export interface MarketCarouselData {
  kind: 'products' | 'merch' | 'events';
  providerLabel: string;
  items: MarketCarouselItem[];
}

export interface StravaCourseCheckpoint {
  name: string;
  split: string;
  status: 'done' | 'active' | 'upcoming';
}

export interface StravaCourseTelemetry {
  sourceLabel: string;
  eventPhase: string;
  routeTitle: string;
  distanceLabel: string;
  paceLabel: string;
  clubOrElevLabel: string;
  clubOrElevHeading: string;
  progressPct: number;
  routePoints: [number, number][];
  checkpoints: StravaCourseCheckpoint[];
}

export interface BiometricVitalsTelemetry {
  sourceLabel: string;
  bpm: number;
  strain: number;
  recoveryPct: number;
  hrvMs: number;
  extraMetric?: {
    label: string;
    value: string;
  };
  rivalComparison?: {
    leftName: string;
    leftBpm: number;
    leftStrain: number;
    leftRecoveryPct: number;
    rightName: string;
    rightBpm: number;
    rightStrain: number;
    rightRecoveryPct: number;
  };
}

export interface UserBid {
  id: string;
  marketId: string;
  marketQuestion: string;
  creatorHandle: string;
  side: BidSide;
  amount: number;
  coin: CoinType;
  entryMultiplier: number;
  createdAt: string;
  settled: boolean;
  won?: boolean;
  payout?: number;
}

export interface PrivySession {
  id: string;
  handle: string;
  provider: SocialProvider;
  displayName: string;
  email?: string;
  authMethod?: 'privy_jwt' | 'email_otp' | 'email_password' | 'social';
}

export interface LeaderboardEntry {
  id: string;
  handle: string;
  provider: SocialProvider;
  superfanTag: string;
  netCC: number;
  winRatePct: number;
  streak: number;
  xp: number;
  xpTier: string;
  isCurrentUser?: boolean;
}

export interface XpTierInfo {
  level: number;
  title: string;
  label: string;
  minXp: number;
  nextXp: number;
  progressPct: number;
}

const XP_TIERS = [
  {level: 1, title: 'Rookie', minXp: 0, nextXp: 500},
  {level: 2, title: 'Scout', minXp: 500, nextXp: 1500},
  {level: 3, title: 'Caller', minXp: 1500, nextXp: 3500},
  {level: 4, title: 'Contrarian', minXp: 3500, nextXp: 7500},
  {level: 5, title: 'Whale', minXp: 7500, nextXp: 15000},
  {level: 6, title: '810 Oracle', minXp: 15000, nextXp: 30000},
] as const;

export function getXpTier(rawXp = 0): XpTierInfo {
  const xp = Math.max(0, Math.round(rawXp));
  let tier: (typeof XP_TIERS)[number] = XP_TIERS[0];
  for (const candidate of XP_TIERS) {
    if (xp >= candidate.minXp) {
      tier = candidate;
    }
  }
  const span = Math.max(1, tier.nextXp - tier.minXp);
  const progressPct =
    tier.level === 6
      ? 100
      : Math.min(100, Math.max(0, ((xp - tier.minXp) / span) * 100));
  return {
    level: tier.level,
    title: tier.title,
    label: `Lv.${tier.level} ${tier.title}`,
    minXp: tier.minXp,
    nextXp: tier.nextXp,
    progressPct,
  };
}

export interface ParimutuelQuote {
  currentYesPool: number;
  currentNoPool: number;
  currentTotalPool: number;
  currentYesPct: number;
  currentNoPct: number;
  currentYesMult: number;
  currentNoMult: number;
  postYesPool: number;
  postNoPool: number;
  postTotalPool: number;
  postYesPct: number;
  postNoPct: number;
  netPrizePool: number;
  projectedMult: number;
  projectedPayout: number;
  poolSharePct: number;
}

const POOL_TAKEOUT_RATE = 0.08;

export function calculateParimutuelQuote(
  yesPool: number,
  noPool: number,
  side: BidSide,
  stake: number
): ParimutuelQuote {
  const safeYes = Math.max(yesPool, 1);
  const safeNo = Math.max(noPool, 1);
  const safeStake = Math.max(stake, 0);

  const currentTotalPool = safeYes + safeNo;
  const currentNetPool = currentTotalPool * (1 - POOL_TAKEOUT_RATE);

  const currentYesPct = (safeYes / currentTotalPool) * 100;
  const currentNoPct = 100 - currentYesPct;
  const currentYesMult = Math.max(1.01, currentNetPool / safeYes);
  const currentNoMult = Math.max(1.01, currentNetPool / safeNo);

  const postYesPool = side === 'YES' ? safeYes + safeStake : safeYes;
  const postNoPool = side === 'NO' ? safeNo + safeStake : safeNo;
  const postTotalPool = postYesPool + postNoPool;

  const postYesPct = (postYesPool / postTotalPool) * 100;
  const postNoPct = 100 - postYesPct;

  const netPrizePool = postTotalPool * (1 - POOL_TAKEOUT_RATE);
  const winningSidePool = side === 'YES' ? postYesPool : postNoPool;
  const projectedMult = Math.max(1.01, netPrizePool / winningSidePool);
  const projectedPayout = safeStake * projectedMult;
  const poolSharePct = safeStake > 0 ? (safeStake / winningSidePool) * 100 : 0;

  return {
    currentYesPool: safeYes,
    currentNoPool: safeNo,
    currentTotalPool,
    currentYesPct,
    currentNoPct,
    currentYesMult,
    currentNoMult,
    postYesPool,
    postNoPool,
    postTotalPool,
    postYesPct,
    postNoPct,
    netPrizePool,
    projectedMult,
    projectedPayout,
    poolSharePct,
  };
}

export function formatCoinAmount(amount: number, _coin?: CoinType): string {
  void _coin;
  const rounded =
    Math.abs(amount) >= 10 || Math.abs(amount % 1) < 0.01
      ? Math.round(amount)
      : Number(amount.toFixed(2));
  return `${rounded.toLocaleString('en-US', {
    minimumFractionDigits: rounded % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })} ATTN`;
}

export function formatCompactCount(num: number): string {
  if (num >= 1_000_000) {
    return `${(num / 1_000_000).toFixed(2).replace(/\.?0+$/, '')}M`;
  }
  if (num >= 1_000) {
    return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return Number.isInteger(num) ? String(num) : num.toFixed(1);
}

export function formatMetricProgress(
  current: number,
  target: number,
  label: AttentionMetricLabel,
  prefix = ''
): string {
  return `${prefix}${formatCompactCount(current)} / ${prefix}${formatCompactCount(target)} ${label}`;
}

export function formatCountdown(totalSeconds: number): string {
  if (totalSeconds <= 0) return '00:00';
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = totalSeconds % 60;
  const pad = (v: number) => String(v).padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}h ${pad(mins)}m ${pad(secs)}s`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function toBooleanLookup(items?: string[]): Record<string, boolean> {
  const map: Record<string, boolean> = {};
  if (!items) return map;
  for (const item of items) {
    map[item] = true;
  }
  return map;
}

export function getSideDisplayLabel(
  market: Pick<AttentionMarket, 'rivalsMatchup'>,
  side: BidSide
): string {
  if (!market.rivalsMatchup) return side;
  return side === 'YES'
    ? market.rivalsMatchup.rightLabel
    : market.rivalsMatchup.leftLabel;
}
