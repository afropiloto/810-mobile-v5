import {liveMultiplier, prizePool, type FeeRates, type PoolStatus, type PoolTotals, type PoolType} from '@/lib/engine';
import {METRIC_NOUN, compactCount, normalizeHandle, type MetricKey, type Platform} from '@/lib/markets';
import {formatGems, pct} from '@/lib/view/format';
import type {MarketPhase, MarketView, Side} from '@/lib/view/types';
import type {Sql} from './client';
import {currentFeeRates} from './pools';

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

/** Published markets with their Gems pool, open ones first (soonest close), then the rest. */
export async function listMarketViews(sql: Sql, limit = 50): Promise<MarketView[]> {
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
     where m.status = 'published'
     order by (p.status = 'open' and p.close_at > now()) desc,
              case when p.status = 'open' then p.close_at end asc,
              p.close_at desc
     limit ${limit}`;
  return rows.map((r) => toMarketView(r, rates, now));
}
