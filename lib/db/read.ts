import {
  computeFees,
  grossPayout,
  liveMultiplier,
  prizePool,
  type FeeRates,
  type PoolStatus,
  type PoolTotals,
  type PoolType,
} from '@/lib/engine';
import {METRIC_NOUN, compactCount, normalizeHandle, type MetricKey, type Platform} from '@/lib/markets';
import {formatGems, formatSignedGems, pct} from '@/lib/view/format';
import type {
  LeaderboardEntryView,
  LeaderboardView,
  MarketPhase,
  MarketView,
  MeView,
  PositionView,
  Side,
} from '@/lib/view/types';
import {DEFAULT_DAILY_CLAIM, dailyAmount, type DailyClaimConfig} from './claims';
import type {Sql} from './client';
import {currentFeeRates} from './pools';
import {getWallet, isAdmin, type UserRow} from './users';

const PLATFORM_LABEL: Record<Platform, string> = {
  TIKTOK: 'TikTok',
  INSTAGRAM: 'Instagram',
  YOUTUBE: 'YouTube',
  TWITCH: 'Twitch',
  X: 'X',
};

interface MarketPoolRow {
  id: string;
  question: string;
  criteria_text: string;
  creator_handle: string;
  platform: Platform;
  category: string | null;
  source_url: string;
  media_url: string | null;
  metric_key: MetricKey;
  threshold: bigint;
  baseline_value: bigint;
  /** The pool's close time: the one staking enforces. */
  close_at: Date;
  outcome: Side | null;
  void_reason: string | null;
  pool_type: PoolType;
  pool_status: PoolStatus;
  yes_stakes: bigint;
  no_stakes: bigint;
  seed: bigint;
  stake_count: bigint;
  latest_value: bigint | null;
}

function phaseOf(status: PoolStatus, closeAt: Date, now: Date): MarketPhase {
  if (status === 'settled') return 'SETTLED';
  if (status === 'voided') return 'VOIDED';
  if (status === 'open' && closeAt > now) return 'OPEN';
  return 'LOCKED';
}

export function toMarketView(row: MarketPoolRow, rates: FeeRates, now: Date): MarketView {
  const totals: PoolTotals = {
    currency: 'GEMS',
    type: row.pool_type,
    yesStakes: row.yes_stakes,
    noStakes: row.no_stakes,
    seed: row.seed,
  };
  const staked = row.yes_stakes + row.no_stakes;
  const yesPct = staked === 0n ? 50 : pct(row.yes_stakes, staked);
  const current = row.latest_value ?? row.baseline_value;

  return {
    id: row.id,
    question: row.question,
    criteria: row.criteria_text,
    creatorHandle: normalizeHandle(row.creator_handle),
    platform: row.platform,
    platformLabel: PLATFORM_LABEL[row.platform],
    category: row.category,
    sourceUrl: row.source_url,
    mediaUrl: row.media_url,
    phase: phaseOf(row.pool_status, row.close_at, now),
    closeAt: row.close_at.toISOString(),
    outcome: row.outcome,
    voidReason: row.void_reason,
    metric: {
      label: METRIC_NOUN[row.metric_key],
      currentDisplay: compactCount(current),
      targetDisplay: compactCount(row.threshold),
      progressPct: pct(current, row.threshold),
    },
    pool: {
      totalDisplay: formatGems(prizePool(totals)),
      yesPct,
      noPct: 100 - yesPct,
      yesMultiplier: liveMultiplier(totals, 'YES'),
      noMultiplier: liveMultiplier(totals, 'NO'),
      stakeCount: Number(row.stake_count),
      quoteInputs: {
        type: row.pool_type,
        yesMicro: row.yes_stakes.toString(),
        noMicro: row.no_stakes.toString(),
        seedMicro: row.seed.toString(),
        protocolBps: rates.protocolBps.toString(),
        marketCreatorBps: rates.marketCreatorBps.toString(),
        postCreatorBps: rates.postCreatorBps.toString(),
      },
    },
  };
}

async function queryMarketViews(sql: Sql, filter: {id?: string; includeDrafts?: boolean}, limit: number) {
  const now = new Date();
  const rates = await currentFeeRates(sql);
  const rows = await sql<MarketPoolRow[]>`
    select m.id, m.question, m.criteria_text, m.creator_handle, m.platform, m.category,
           m.source_url, m.media_url, m.metric_key, m.threshold, m.baseline_value, p.close_at,
           m.outcome, m.void_reason,
           p.type as pool_type, p.status as pool_status, p.yes_stakes, p.no_stakes, p.seed,
           (select count(*) from contributions c where c.pool_id = p.id and c.kind = 'STAKE') as stake_count,
           (select s.value from metric_snapshots s where s.market_id = m.id
             order by s.captured_at desc limit 1) as latest_value
      from markets m
      join pools p on p.market_id = m.id and p.currency = 'GEMS'
     where ${filter.includeDrafts ? sql`m.status <> 'archived'` : sql`m.status = 'published'`}
       ${filter.id ? sql`and m.id = ${filter.id}` : sql``}
     order by (p.status = 'open' and p.close_at > now()) desc,
              case when p.status = 'open' then p.close_at end asc,
              p.close_at desc
     limit ${limit}`;
  return rows.map((r) => toMarketView(r, rates, now));
}

/** Published markets with their Gems pool, open ones first (soonest close), then the rest. */
export async function listMarketViews(sql: Sql, limit = 50): Promise<MarketView[]> {
  return queryMarketViews(sql, {}, limit);
}

/** One published market, or null. */
export async function getMarketView(sql: Sql, marketId: string): Promise<MarketView | null> {
  if (!UUID_RE.test(marketId)) return null;
  const [v] = await queryMarketViews(sql, {id: marketId}, 1);
  return v ?? null;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// ---------- the signed-in user ----------

export async function getMeView(sql: Sql, user: UserRow, cfg: DailyClaimConfig = DEFAULT_DAILY_CLAIM): Promise<MeView> {
  const [balance, admin] = await Promise.all([getWallet(sql, user.id), isAdmin(sql, user.id, 'viewer')]);
  const [d] = await sql<{today_streak: number | null; yesterday_streak: number | null}[]>`
    with today as (select (now() at time zone ${cfg.timeZone})::date as d)
    select (select streak from daily_claims, today where user_id = ${user.id} and claim_date = today.d) as today_streak,
           (select streak from daily_claims, today where user_id = ${user.id} and claim_date = today.d - 1) as yesterday_streak`;
  const claimedToday = d.today_streak !== null;
  const nextStreak = claimedToday ? d.today_streak! + 1 : (d.yesterday_streak ?? 0) + 1;
  return {
    signedIn: true,
    handle: user.handle,
    gemsDisplay: formatGems(balance),
    gemsMicro: balance.toString(),
    isAdmin: admin,
    daily: {
      available: !claimedToday,
      streak: claimedToday ? d.today_streak! : (d.yesterday_streak ?? 0),
      nextAmountDisplay: formatGems(dailyAmount(nextStreak, cfg)),
    },
  };
}

interface PositionRow {
  id: string;
  market_id: string;
  question: string;
  creator_handle: string;
  side: Side;
  amount: bigint;
  created_at: Date;
  pool_type: PoolType;
  pool_status: PoolStatus;
  yes_stakes: bigint;
  no_stakes: bigint;
  seed: bigint;
  payout_kind: 'WIN' | 'REFUND' | null;
  payout_net: bigint | null;
}

export async function listPositionViews(sql: Sql, userId: string, limit = 100): Promise<PositionView[]> {
  const rates = await currentFeeRates(sql);
  const rows = await sql<PositionRow[]>`
    select c.id, m.id as market_id, m.question, m.creator_handle, c.side, c.amount, c.created_at,
           p.type as pool_type, p.status as pool_status, p.yes_stakes, p.no_stakes, p.seed,
           po.kind as payout_kind, po.net as payout_net
      from contributions c
      join pools p on p.id = c.pool_id
      join markets m on m.id = p.market_id
      left join payouts po on po.contribution_id = c.id
     where c.user_id = ${userId} and c.kind = 'STAKE'
     order by c.created_at desc
     limit ${limit}`;
  return rows.map((r) => {
    const base = {
      id: r.id,
      marketId: r.market_id,
      question: r.question,
      creatorHandle: normalizeHandle(r.creator_handle),
      side: r.side,
      stakeDisplay: formatGems(r.amount),
      placedAt: r.created_at.toISOString(),
    };
    if (r.pool_status === 'settled' || r.pool_status === 'voided') {
      if (r.payout_kind === 'REFUND') return {...base, status: 'REFUNDED' as const, multiplier: null, payoutDisplay: formatGems(r.payout_net!)};
      if (r.payout_kind === 'WIN') return {...base, status: 'WON' as const, multiplier: null, payoutDisplay: formatGems(r.payout_net!)};
      return {...base, status: 'LOST' as const, multiplier: null, payoutDisplay: null};
    }
    // Live: what this stake returns if the pool closed now with the current totals.
    const totals: PoolTotals = {currency: 'GEMS', type: r.pool_type, yesStakes: r.yes_stakes, noStakes: r.no_stakes, seed: r.seed};
    const other = r.side === 'YES' ? r.no_stakes : r.yes_stakes;
    const side = r.side === 'YES' ? r.yes_stakes : r.no_stakes;
    const gross = other === 0n ? r.amount : grossPayout(r.amount, prizePool(totals), side);
    const net = other === 0n ? gross : gross - computeFees(gross, r.pool_type, rates).total;
    return {...base, status: 'LIVE' as const, multiplier: liveMultiplier(totals, r.side), payoutDisplay: formatGems(net)};
  });
}

// ---------- leaderboard ----------

interface BoardRow {
  user_id: string;
  handle: string;
  net: bigint;
  wins: bigint;
  decided: bigint;
}

/**
 * Net Gems from settled markets only: payouts received minus stakes on decided pools.
 * Voided (refunded) stakes do not count either way. Deleted accounts are excluded.
 */
export async function getLeaderboardView(sql: Sql, meId: string | null, size = 20): Promise<LeaderboardView> {
  const rows = await sql<BoardRow[]>`
    with decided as (
      select c.user_id, c.amount, coalesce(po.net, 0) as net, (po.kind = 'WIN') as won
        from contributions c
        join pools p on p.id = c.pool_id and p.status = 'settled'
        left join payouts po on po.contribution_id = c.id
       where c.kind = 'STAKE'
    )
    select d.user_id, u.handle, sum(d.net - d.amount)::bigint as net,
           count(*) filter (where d.won) as wins, count(*) as decided
      from decided d join users u on u.id = d.user_id
     where u.deleted_at is null and u.handle is not null
     group by d.user_id, u.handle`;
  const toEntry = (r: BoardRow, rank: number): LeaderboardEntryView => ({
    rank,
    handle: `@${r.handle}`,
    netDisplay: formatSignedGems(r.net),
    winRatePct: pct(r.wins, r.decided),
    isYou: r.user_id === meId,
  });
  const byNet = [...rows].sort((a, b) => (a.net === b.net ? 0 : a.net > b.net ? -1 : 1));
  return {
    top: byNet.filter((r) => r.net > 0n).slice(0, size).map((r, i) => toEntry(r, i + 1)),
    bottom: byNet.filter((r) => r.net < 0n).reverse().slice(0, size).map((r, i) => toEntry(r, i + 1)),
  };
}
