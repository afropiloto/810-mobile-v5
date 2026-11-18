import {EngineError, assertValidRates, formatCoins, type FeeRates} from '@/lib/engine';
import {audit} from './audit';
import type {Sql} from './client';
import {currentFeeRates} from './pools';

export interface AdminMarketRow {
  id: string;
  status: 'draft' | 'published' | 'archived';
  poolStatus: string;
  question: string;
  platform: string;
  sourceUrl: string;
  metricKey: string;
  threshold: string;
  latestValue: string | null;
  closeAt: string;
  resolveBy: string;
  stakeCount: number;
  yesGems: string;
  noGems: string;
  seedGems: string;
  outcome: string | null;
  voidReason: string | null;
  finalValue: string | null;
  evidenceUrl: string | null;
  notes: string | null;
}

/** Every market with the fields admins need to run it. Newest first. */
export async function listAdminMarkets(sql: Sql, limit = 200): Promise<AdminMarketRow[]> {
  const rows = await sql<
    {
      id: string;
      status: AdminMarketRow['status'];
      pool_status: string;
      question: string;
      platform: string;
      source_url: string;
      metric_key: string;
      threshold: bigint;
      latest_value: bigint | null;
      close_at: Date;
      resolve_by: Date;
      stake_count: bigint;
      yes_stakes: bigint;
      no_stakes: bigint;
      seed: bigint;
      outcome: string | null;
      void_reason: string | null;
      final_value: bigint | null;
      evidence_url: string | null;
      draft_notes: string | null;
    }[]
  >`
    select m.id, m.status, p.status as pool_status, m.question, m.platform, m.source_url, m.metric_key,
           m.threshold, p.close_at, m.resolve_by, m.outcome, m.void_reason, m.final_value, m.evidence_url, m.draft_notes,
           p.yes_stakes, p.no_stakes, p.seed,
           (select count(*) from contributions c where c.pool_id = p.id and c.kind = 'STAKE') as stake_count,
           (select s.value from metric_snapshots s where s.market_id = m.id order by s.captured_at desc limit 1) as latest_value
      from markets m join pools p on p.market_id = m.id and p.currency = 'GEMS'
     order by m.created_at desc
     limit ${limit}`;
  return rows.map((r) => ({
    id: r.id,
    status: r.status,
    poolStatus: r.pool_status,
    question: r.question,
    platform: r.platform,
    sourceUrl: r.source_url,
    metricKey: r.metric_key,
    threshold: r.threshold.toString(),
    latestValue: r.latest_value?.toString() ?? null,
    closeAt: r.close_at.toISOString(),
    resolveBy: r.resolve_by.toISOString(),
    stakeCount: Number(r.stake_count),
    yesGems: formatCoins(r.yes_stakes, 2),
    noGems: formatCoins(r.no_stakes, 2),
    seedGems: formatCoins(r.seed, 2),
    outcome: r.outcome,
    voidReason: r.void_reason,
    finalValue: r.final_value?.toString() ?? null,
    evidenceUrl: r.evidence_url,
    notes: r.draft_notes,
  }));
}

/** Record a reading of the market's metric (shown on cards as the live progress). */
export async function addMetricSnapshot(
  sql: Sql,
  params: {marketId: string; value: bigint; source: string; actorId: string | null}
): Promise<void> {
  if (params.value < 0n) throw new EngineError('VALIDATION', 'Metric value cannot be negative.');
  await sql.begin(async (tx) => {
    const [m] = await tx`select id from markets where id = ${params.marketId}`;
    if (!m) throw new EngineError('NOT_FOUND', 'Market not found.');
    await tx`insert into metric_snapshots (market_id, value, source) values (${params.marketId}, ${params.value}, ${params.source})`;
    await audit(tx, {actorId: params.actorId, action: 'metric.snapshot', targetId: params.marketId, details: {value: params.value, source: params.source}});
  });
}

/**
 * New fee rates, effective now. Pools settle with the rates in force at their close,
 * so a change never alters a pool that has already closed.
 */
export async function setFeeRates(sql: Sql, rates: FeeRates, actorId: string): Promise<FeeRates> {
  assertValidRates(rates);
  const before = await currentFeeRates(sql);
  await sql.begin(async (tx) => {
    await tx`insert into fee_settings (protocol_bps, market_creator_bps, post_creator_bps, created_by)
             values (${rates.protocolBps}, ${rates.marketCreatorBps}, ${rates.postCreatorBps}, ${actorId})`;
    await audit(tx, {actorId, action: 'fees.update', details: {before, after: rates}});
  });
  return rates;
}

export interface AuditRow {
  id: string;
  at: string;
  actor: string | null;
  action: string;
  targetId: string | null;
  details: Record<string, unknown>;
}

export async function listAudit(sql: Sql, limit = 100): Promise<AuditRow[]> {
  const rows = await sql<
    {id: bigint; created_at: Date; handle: string | null; actor_id: string | null; action: string; target_id: string | null; details: Record<string, unknown>}[]
  >`
    select a.id, a.created_at, u.handle, a.actor_id, a.action, a.target_id, a.details
      from audit_log a left join users u on u.id = a.actor_id
     order by a.id desc limit ${limit}`;
  return rows.map((r) => ({
    id: r.id.toString(),
    at: r.created_at.toISOString(),
    actor: r.handle ? `@${r.handle}` : r.actor_id,
    action: r.action,
    targetId: r.target_id,
    details: r.details,
  }));
}
