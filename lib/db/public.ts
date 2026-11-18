/**
 * Public, read-only data for /api/v1 and the MCP server: the "attention layer" API.
 * Machine-friendly: integer strings (no thousands separators), ISO times, explicit units.
 * Amounts are micro-Gems (1 Gem = 1,000,000) as decimal integer strings.
 */
import {
  EngineError,
  impliedProbabilityBps,
  liveMultiplier,
  prizePool,
  quoteStake,
  type PoolStatus,
  type PoolTotals,
  type PoolType,
  type Side,
} from '@/lib/engine';
import type {MetricKey, Platform} from '@/lib/markets';
import type {Sql} from './client';
import {currentFeeRates} from './pools';
import {UUID_RE} from './read';

export type V1Status = 'open' | 'closed' | 'settled' | 'voided';

export interface V1Market {
  id: string;
  question: string;
  criteria: string;
  platform: Platform;
  sourceUrl: string;
  creatorHandle: string;
  category: string | null;
  metric: {key: MetricKey; threshold: string; baselineValue: string; latestValue: string | null; latestAt: string | null};
  status: V1Status;
  closeAt: string;
  resolveBy: string;
  outcome: Side | null;
  voidReason: string | null;
  finalValue: string | null;
  pool: {
    currency: 'GEMS';
    unit: 'micro-gems';
    type: PoolType;
    yesStakes: string;
    noStakes: string;
    seed: string;
    prizePool: string;
    stakeCount: number;
    yesMultiplier: string | null;
    noMultiplier: string | null;
    yesProbabilityBps: number | null;
  };
}

interface Row {
  id: string;
  question: string;
  criteria_text: string;
  platform: Platform;
  source_url: string;
  creator_handle: string;
  category: string | null;
  metric_key: MetricKey;
  threshold: bigint;
  baseline_value: bigint;
  latest_value: bigint | null;
  latest_at: Date | null;
  close_at: Date;
  resolve_by: Date;
  outcome: Side | null;
  void_reason: string | null;
  final_value: bigint | null;
  pool_type: PoolType;
  pool_status: PoolStatus;
  yes_stakes: bigint;
  no_stakes: bigint;
  seed: bigint;
  stake_count: bigint;
}

function statusOf(s: PoolStatus, closeAt: Date, now: Date): V1Status {
  if (s === 'settled') return 'settled';
  if (s === 'voided') return 'voided';
  return s === 'open' && closeAt > now ? 'open' : 'closed';
}

function toV1(r: Row, now: Date): V1Market {
  const totals: PoolTotals = {currency: 'GEMS', type: r.pool_type, yesStakes: r.yes_stakes, noStakes: r.no_stakes, seed: r.seed};
  const prob = impliedProbabilityBps(totals, 'YES');
  return {
    id: r.id,
    question: r.question,
    criteria: r.criteria_text,
    platform: r.platform,
    sourceUrl: r.source_url,
    creatorHandle: r.creator_handle.replace(/^@?/, '@'),
    category: r.category,
    metric: {
      key: r.metric_key,
      threshold: r.threshold.toString(),
      baselineValue: r.baseline_value.toString(),
      latestValue: r.latest_value?.toString() ?? null,
      latestAt: r.latest_at?.toISOString() ?? null,
    },
    status: statusOf(r.pool_status, r.close_at, now),
    closeAt: r.close_at.toISOString(),
    resolveBy: r.resolve_by.toISOString(),
    outcome: r.outcome,
    voidReason: r.void_reason,
    finalValue: r.final_value?.toString() ?? null,
    pool: {
      currency: 'GEMS',
      unit: 'micro-gems',
      type: r.pool_type,
      yesStakes: r.yes_stakes.toString(),
      noStakes: r.no_stakes.toString(),
      seed: r.seed.toString(),
      prizePool: prizePool(totals).toString(),
      stakeCount: Number(r.stake_count),
      yesMultiplier: liveMultiplier(totals, 'YES'),
      noMultiplier: liveMultiplier(totals, 'NO'),
      yesProbabilityBps: prob === null ? null : Number(prob),
    },
  };
}

async function query(sql: Sql, f: {id?: string; status?: V1Status | 'all'; limit: number}) {
  const now = new Date();
  const st = f.status ?? 'all';
  const rows = await sql<Row[]>`
    select m.id, m.question, m.criteria_text, m.platform, m.source_url, m.creator_handle, m.category,
           m.metric_key, m.threshold, m.baseline_value, p.close_at, m.resolve_by, m.outcome, m.void_reason, m.final_value,
           p.type as pool_type, p.status as pool_status, p.yes_stakes, p.no_stakes, p.seed,
           (select count(*) from contributions c where c.pool_id = p.id and c.kind = 'STAKE') as stake_count,
           s.value as latest_value, s.captured_at as latest_at
      from markets m
      join pools p on p.market_id = m.id and p.currency = 'GEMS'
      left join lateral (select value, captured_at from metric_snapshots
                          where market_id = m.id order by captured_at desc limit 1) s on true
     where m.status = 'published'
       ${f.id ? sql`and m.id = ${f.id}` : sql``}
       ${st === 'open' ? sql`and p.status = 'open' and p.close_at > now()` : sql``}
       ${st === 'closed' ? sql`and p.status in ('open','locked','resolving') and p.close_at <= now()` : sql``}
       ${st === 'settled' ? sql`and p.status = 'settled'` : sql``}
       ${st === 'voided' ? sql`and p.status = 'voided'` : sql``}
     order by p.close_at ${st === 'open' ? sql`asc` : sql`desc`}
     limit ${f.limit}`;
  return rows.map((r) => toV1(r, now));
}

export function listPublicMarkets(sql: Sql, opts: {status?: V1Status | 'all'; limit?: number} = {}) {
  return query(sql, {status: opts.status, limit: Math.min(Math.max(opts.limit ?? 50, 1), 200)});
}

export async function getPublicMarket(sql: Sql, id: string): Promise<V1Market> {
  const [m] = UUID_RE.test(id) ? await query(sql, {id, limit: 1}) : [];
  if (!m) throw new EngineError('NOT_FOUND', 'Market not found.');
  return m;
}

export interface V1Quote {
  marketId: string;
  side: Side;
  unit: 'micro-gems';
  stake: string;
  estimatedGross: string;
  estimatedFees: string;
  estimatedNet: string;
  multiplierAfterFees: string | null;
  prizePoolAfter: string;
  awaitingCounterparty: boolean;
  note: string;
}

/** What a stake would return if no one else bids before close. Read-only: nothing is placed. */
export async function quotePublic(sql: Sql, id: string, side: Side, stakeMicro: bigint): Promise<V1Quote> {
  const m = await getPublicMarket(sql, id);
  if (m.status !== 'open') throw new EngineError('POOL_CLOSED', 'Market is not open.');
  const totals: PoolTotals = {
    currency: 'GEMS',
    type: m.pool.type,
    yesStakes: BigInt(m.pool.yesStakes),
    noStakes: BigInt(m.pool.noStakes),
    seed: BigInt(m.pool.seed),
  };
  const q = quoteStake(totals, side, stakeMicro, await currentFeeRates(sql));
  return {
    marketId: m.id,
    side,
    unit: 'micro-gems',
    stake: stakeMicro.toString(),
    estimatedGross: q.estimatedGross.toString(),
    estimatedFees: q.estimatedFees.total.toString(),
    estimatedNet: q.estimatedNet.toString(),
    multiplierAfterFees: side === 'YES' ? q.after.yesNetMultiplier : q.after.noNetMultiplier,
    prizePoolAfter: q.after.prizePool.toString(),
    awaitingCounterparty: q.awaitingCounterparty,
    note: q.awaitingCounterparty
      ? 'Nobody is on the other side yet; if that holds at close the stake is refunded.'
      : 'Estimate only. Parimutuel payouts move with every stake until close.',
  };
}

export interface V1MetricPoint {
  value: string;
  at: string;
  source: string;
}

export async function publicMetricHistory(sql: Sql, id: string, limit = 100): Promise<{market: V1Market; points: V1MetricPoint[]}> {
  const market = await getPublicMarket(sql, id);
  const rows = await sql<{value: bigint; captured_at: Date; source: string}[]>`
    select value, captured_at, source from metric_snapshots
     where market_id = ${id} order by captured_at desc limit ${Math.min(Math.max(limit, 1), 500)}`;
  return {market, points: rows.map((r) => ({value: r.value.toString(), at: r.captured_at.toISOString(), source: r.source}))};
}
