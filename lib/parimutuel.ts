import {
  DEFAULT_FEE_RATES,
  impliedProbabilityBps,
  prizePool as enginePrizePool,
  quoteStake,
  type PoolTotals,
} from './engine';

/**
 * Single coin: 'CC' is ATTN, the demo's only (play-money) coin.
 * Pools settle with beta's pool engine.
 */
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
  /** Side-neutral sponsor seed added to the prize pool (beta rules). Refunded on void. */
  seed?: number;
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
  /** Live markets: absolute open/close times (ISO) so countdowns survive serverless restarts. */
  opensAt?: string;
  closesAt?: string;
  /** Live markets: real source media (e.g. YouTube video thumbnail + embeddable video). */
  youtubeVideoId?: string;
  mediaUrl?: string;
  sourceUrl?: string;
  startMetricValue?: number;
  status: MarketStatus;
  outcome?: BidSide;
  /** Set when the market voided instead of settling (everyone refunded). */
  voided?: boolean;
  voidReason?: string;
  /** Demo sample market: metric is simulated, and it re-opens as a new round after settling. */
  simulated?: boolean;
  durationSeconds?: number;
  round?: number;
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
  /** Market voided: the stake was refunded in full. */
  voided?: boolean;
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

/** Coins (number) <-> engine micro-units (bigint). Conversion happens only at the edges. */
export function toMicro(coins: number): bigint {
  return BigInt(Math.round(Math.max(0, coins) * 1_000_000));
}
export function fromMicro(micro: bigint): number {
  return Number(micro) / 1_000_000;
}

export function poolTotals(pool: PoolPair): PoolTotals {
  const seed = toMicro(pool.seed ?? 0);
  return {
    // ATTN is play money, which beta's engine calls GEMS.
    currency: 'GEMS',
    type: seed > 0n ? 'CREATOR_BOOSTED' : 'STANDARD',
    yesStakes: toMicro(pool.yes),
    noStakes: toMicro(pool.no),
    seed,
  };
}

function ratio(num: bigint, den: bigint): number {
  return den > 0n ? Number((num * 10_000n) / den) / 10_000 : 0;
}

/**
 * Quote using beta's pool engine (same math as settlement): prize = stakes + seed,
 * fees taken off each winner's payout (3% protocol, +1% +1% creator fees on seeded pools).
 * Multipliers are 0 when nobody has backed that side yet (beta shows no fake odds).
 */
export function calculateParimutuelQuote(
  yesPool: number,
  noPool: number,
  side: BidSide,
  stake: number,
  pool?: Partial<PoolPair>
): ParimutuelQuote {
  const totals = poolTotals({yes: yesPool, no: noPool, seed: pool?.seed});
  const keep = 10_000n - DEFAULT_FEE_RATES.protocolBps -
    (totals.type === 'CREATOR_BOOSTED'
      ? DEFAULT_FEE_RATES.marketCreatorBps + DEFAULT_FEE_RATES.postCreatorBps
      : 0n);
  const netMult = (prize: bigint, sideStake: bigint) =>
    sideStake > 0n ? ratio(prize * keep, sideStake * 10_000n) : 0;
  const pct = (t: PoolTotals) => {
    const bps = impliedProbabilityBps(t, 'YES');
    return bps === null ? 50 : Number(bps) / 100;
  };

  const prizeBefore = enginePrizePool(totals);
  const stakeMicro = toMicro(stake);
  const q = stakeMicro > 0n ? quoteStake(totals, side, stakeMicro, DEFAULT_FEE_RATES) : null;
  const after: PoolTotals = q ? q.after : totals;
  const prizeAfter = enginePrizePool(after);
  const sideAfter = side === 'YES' ? after.yesStakes : after.noStakes;

  const currentYesPct = pct(totals);
  const postYesPct = pct(after);
  const projectedMult = q
    ? ratio(q.estimatedNet, stakeMicro)
    : netMult(prizeAfter, sideAfter);

  return {
    currentYesPool: yesPool,
    currentNoPool: noPool,
    currentTotalPool: fromMicro(prizeBefore),
    currentYesPct,
    currentNoPct: 100 - currentYesPct,
    currentYesMult: netMult(prizeBefore, totals.yesStakes),
    currentNoMult: netMult(prizeBefore, totals.noStakes),
    postYesPool: fromMicro(after.yesStakes),
    postNoPool: fromMicro(after.noStakes),
    postTotalPool: fromMicro(prizeAfter),
    postYesPct,
    postNoPct: 100 - postYesPct,
    netPrizePool: fromMicro((prizeAfter * keep) / 10_000n),
    projectedMult,
    projectedPayout: q ? fromMicro(q.estimatedNet) : 0,
    poolSharePct: q ? Number(q.poolShareBps) / 100 : 0,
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
