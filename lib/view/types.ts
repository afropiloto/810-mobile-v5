/**
 * The screen contract. Every screen in components/ renders only these shapes and
 * never fetches data itself. The beta fills them from the API; the investor demo
 * fills them from its own sample data. Same screens, different data source.
 *
 * Rules:
 * - Plain JSON only (no bigint, no Date), so they cross the network unchanged.
 * - Money is always Gems. `*Display` fields are ready to print ("1,250");
 *   `*Micro` fields are integer strings in micro-units (1 Gem = 1,000,000) and
 *   exist only so the stake sheet can quote with the real engine.
 * - Percentages are whole numbers 0..100 for bars and labels.
 * - Times are ISO 8601 strings.
 */

export type Side = 'YES' | 'NO';

export type Platform = 'TIKTOK' | 'INSTAGRAM' | 'YOUTUBE' | 'TWITCH' | 'X';

/**
 * OPEN: taking stakes. LOCKED: closed, waiting for the final metric.
 * SETTLED: outcome known, winners paid. VOIDED: cancelled, everyone refunded.
 */
export type MarketPhase = 'OPEN' | 'LOCKED' | 'SETTLED' | 'VOIDED';

export interface MarketView {
  id: string;
  question: string;
  /** How the market resolves, in plain language. Always shown with the market. */
  criteria: string;
  creatorHandle: string;
  platform: Platform;
  /** e.g. "TikTok" */
  platformLabel: string;
  category: string | null;
  /** The post this market is about. */
  sourceUrl: string;
  /** Cover image for the card; null means show the gradient fallback. */
  mediaUrl: string | null;
  phase: MarketPhase;
  closeAt: string;
  outcome: Side | null;
  voidReason: string | null;
  metric: MetricView;
  pool: PoolView;
}

export interface MetricView {
  /** e.g. "views" */
  label: string;
  /** Latest reading, e.g. "1.2M" (the value at market creation until the first update). */
  currentDisplay: string;
  /** The line to reach for YES, e.g. "2M" */
  targetDisplay: string;
  /** Progress toward the target, 0..100. */
  progressPct: number;
}

export interface PoolView {
  /** Everything at stake plus any sponsor bonus, e.g. "12,500" */
  totalDisplay: string;
  /** Share of stakes on each side, 0..100. Both 50 when nobody has staked. */
  yesPct: number;
  noPct: number;
  /** Live gross multiplier, e.g. "1.85"; null when nobody is on that side yet. */
  yesMultiplier: string | null;
  noMultiplier: string | null;
  /** Number of stakes placed. */
  stakeCount: number;
  /** Engine inputs for live quotes. Screens should use lib/view/quote, not these. */
  quoteInputs: QuoteInputs;
}

export interface QuoteInputs {
  type: 'STANDARD' | 'CREATOR_BOOSTED';
  yesMicro: string;
  noMicro: string;
  seedMicro: string;
  protocolBps: string;
  marketCreatorBps: string;
  postCreatorBps: string;
}

/** What a stake would return if no one else bids before close. */
export interface QuoteView {
  valid: boolean;
  /** Why the amount cannot be quoted, e.g. "Enter an amount above zero." */
  error: string | null;
  stakeDisplay: string;
  multiplier: string | null;
  estPayoutDisplay: string;
  feesDisplay: string;
  poolAfterDisplay: string;
  /** Nobody on the other side yet: if that holds at close, the stake is refunded. */
  awaitingCounterparty: boolean;
}

export interface MeView {
  signedIn: boolean;
  /** Without the leading @ (screens add it). */
  handle: string | null;
  gemsDisplay: string;
  gemsMicro: string;
  daily: DailyView;
  /** True for operators and superadmins; shows the link to /admin. */
  isAdmin?: boolean;
}

export interface DailyView {
  /** True when today's free Gems are still unclaimed. */
  available: boolean;
  /** Consecutive days claimed, counting today if claimed. */
  streak: number;
  /** What the next claim pays, e.g. "110" */
  nextAmountDisplay: string;
}

export type PositionStatus = 'LIVE' | 'WON' | 'LOST' | 'REFUNDED';

export interface PositionView {
  id: string;
  marketId: string;
  question: string;
  creatorHandle: string;
  side: Side;
  stakeDisplay: string;
  status: PositionStatus;
  /** LIVE only: current gross multiplier for this side. */
  multiplier: string | null;
  /** LIVE: estimate if nothing changes. WON/REFUNDED: amount paid. LOST: null. */
  payoutDisplay: string | null;
  placedAt: string;
}

export interface LeaderboardEntryView {
  rank: number;
  handle: string;
  /** Net Gems won or lost, signed, e.g. "+1,250" or "-300" */
  netDisplay: string;
  winRatePct: number;
  isYou: boolean;
}

export interface LeaderboardView {
  top: LeaderboardEntryView[];
  bottom: LeaderboardEntryView[];
}

export interface CommentView {
  id: string;
  handle: string;
  text: string;
  stance: Side | null;
  createdAt: string;
}

/** Result of an action the user takes. `message` is safe to show as-is. */
export type ActionResult<T> = {ok: true; data: T; message: string} | {ok: false; message: string};
