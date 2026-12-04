export type CoinType = 'CC';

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
  | 'Viral Rivals'
  | 'Trending Culture'
  | 'Off The Clock'
  | 'Wellness'
  | 'Flag Football'
  | 'Athletes'
  | 'NIL'
  | 'Creators'
  | 'Events'
  | 'Brands';

export type MarketStatus = 'LIVE' | 'SETTLED';

export type AttentionMetricLabel =
  | 'Views'
  | 'Likes'
  | 'Saves'
  | 'Shares'
  | 'Comments'
  | 'Peak Viewers'
  | 'Listens'
  | 'Replays'
  | 'Shopify Sales'
  | 'Tickets'
  | 'Netflix Views'
  | 'Box Office'
  | 'Shazams'
  | 'Entries'
  | 'BPM'
  | 'Strain'
  | 'Recovery %'
  | 'HRV ms';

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
    | 'Twitch Clip'
    | 'Spotify'
    | 'Shopify'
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
  likesCount: number;
  mediaKey: string;
  externalMediaUrl?: string;
  sourcePostUrl?: string;
  videoUrl?: string;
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
  recentActivity: CrowdActivityItem[];
  comments: MarketComment[];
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
  authMethod?: 'privy_jwt' | 'email_otp' | 'social';
}

export interface LeaderboardEntry {
  id: string;
  handle: string;
  provider: SocialProvider;
  superfanTag: string;
  netCC: number;
  winRatePct: number;
  streak: number;
  isCurrentUser?: boolean;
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

export function getCoinTicker(_coin?: CoinType): 'ATTN' {
  void _coin;
  return 'ATTN';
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
