import {
  BETA_CONFIG,
  EngineError,
  assertSettleable,
  assertStakeAllowed,
  settlePool,
  voidPool,
  voidReason,
  type Currency,
  type FeeRates,
  type PoolStatus,
  type PoolTotals,
  type PoolType,
  type Side,
  type Stake,
} from '@/lib/engine';
import {buildCriteria, buildQuestion, deriveOutcome, validateMarketDraft, type MarketDraft} from '@/lib/markets';
import {audit} from './audit';
import type {Sql, Tx} from './client';
import {PROTOCOL_ACCOUNT, poolAccount, postLedger, userAccount, type LedgerLine} from './ledger';

export interface PoolRow {
  id: string;
  market_id: string;
  currency: Currency;
  type: PoolType;
  status: PoolStatus;
  yes_stakes: bigint;
  no_stakes: bigint;
  seed: bigint;
  seed_sponsor: string | null;
  close_at: Date;
}

export function toTotals(p: PoolRow): PoolTotals {
  return {currency: p.currency, type: p.type, yesStakes: p.yes_stakes, noStakes: p.no_stakes, seed: p.seed};
}

async function lockPool(tx: Tx, poolId: string): Promise<PoolRow> {
  const [pool] = await tx<PoolRow[]>`select * from pools where id = ${poolId} for update`;
  if (!pool) throw new EngineError('NOT_FOUND', 'Pool not found.');
  return pool;
}

/** Wall clock read after the row lock is held (not the txn start time), so a bid that waited on the lock cannot land after close. */
async function dbNow(tx: Tx): Promise<Date> {
  const [{now}] = await tx<{now: Date}[]>`select clock_timestamp() as now`;
  return now;
}

/** Fee rates in force when the pool closed. */
async function ratesAt(tx: Tx, at: Date): Promise<FeeRates> {
  const [r] = await tx<{protocol_bps: bigint; market_creator_bps: bigint; post_creator_bps: bigint}[]>`
    select protocol_bps, market_creator_bps, post_creator_bps from fee_settings
     where effective_from <= ${at} order by effective_from desc, id desc limit 1`;
  if (!r) throw new EngineError('INVALID_RATES', 'No fee settings in force.');
  return {protocolBps: r.protocol_bps, marketCreatorBps: r.market_creator_bps, postCreatorBps: r.post_creator_bps};
}

export async function currentFeeRates(sql: Sql): Promise<FeeRates> {
  return sql.begin((tx) => ratesAt(tx, new Date()));
}

// ---------- create ----------

export async function createMarket(
  sql: Sql,
  draft: MarketDraft,
  actorId: string | null,
  opts: {publish?: boolean; timeZone?: string} = {}
): Promise<{marketId: string; poolId: string}> {
  const errors = validateMarketDraft(draft);
  if (errors.length) throw new EngineError('VALIDATION', errors.join(' '));
  const seed = draft.seed ?? 0n;

  return sql.begin(async (tx) => {
    const [m] = await tx<{id: string}[]>`
      insert into markets (status, platform, source_url, creator_handle, metric_key, threshold, baseline_value,
        question, criteria_text, category, media_url, opens_at, close_at, resolve_by,
        market_creator_account, post_creator_account, created_by, draft_notes)
      values (${opts.publish ? 'published' : 'draft'}, ${draft.platform}, ${draft.sourceUrl}, ${draft.creatorHandle},
        ${draft.metricKey}, ${draft.threshold}, ${draft.baselineValue},
        ${buildQuestion(draft, opts.timeZone)}, ${buildCriteria(draft, opts.timeZone)},
        ${draft.category ?? null}, ${draft.mediaUrl ?? null}, ${draft.opensAt}, ${draft.closeAt}, ${draft.resolveBy},
        ${draft.marketCreatorAccount ?? null}, ${draft.postCreatorAccount ?? null}, ${actorId}, ${draft.notes ?? null})
      returning id`;
    const [p] = await tx<{id: string}[]>`
      insert into pools (market_id, currency, type, status, close_at, seed, seed_sponsor)
      values (${m.id}, 'GEMS', ${draft.poolType}, ${opts.publish ? 'open' : 'draft'}, ${draft.closeAt},
        ${seed}, ${draft.seedSponsor ?? null})
      returning id`;
    if (seed > 0n) {
      const [c] = await tx<{id: string}[]>`
        insert into contributions (pool_id, kind, amount, idempotency_key)
        values (${p.id}, 'SEED', ${seed}, ${'seed:' + p.id}) returning id`;
      await postLedger(tx, {
        currency: 'GEMS',
        kind: 'SEED',
        refId: c.id,
        lines: [
          {account: draft.seedSponsor!, amount: -seed},
          {account: poolAccount(p.id), amount: seed},
        ],
      });
    }
    await audit(tx, {actorId, action: 'market.create', targetId: m.id, details: {publish: !!opts.publish}});
    return {marketId: m.id, poolId: p.id};
  });
}

export async function publishMarket(sql: Sql, marketId: string, actorId: string) {
  await sql.begin(async (tx) => {
    const [m] = await tx`update markets set status = 'published' where id = ${marketId} and status = 'draft' returning id`;
    if (!m) throw new EngineError('NOT_FOUND', 'Draft market not found.');
    await tx`update pools set status = 'open' where market_id = ${marketId} and status = 'draft'`;
    await audit(tx, {actorId, action: 'market.publish', targetId: marketId});
  });
}

// ---------- stake ----------

export interface PlaceStakeResult {
  contributionId: string;
  duplicate: boolean;
  pool: PoolTotals;
}

/**
 * Place a stake atomically: lock the pool row, check it is open and before close
 * (DB clock), debit the wallet, record the contribution and ledger lines, update totals.
 * The same idempotency key for the same pool is a no-op returning the original stake.
 */
export async function placeStake(
  sql: Sql,
  params: {userId: string; poolId: string; side: Side; amount: bigint; idempotencyKey: string; referralCode?: string}
): Promise<PlaceStakeResult> {
  if (!params.idempotencyKey || params.idempotencyKey.length > 128) {
    throw new EngineError('VALIDATION', 'idempotencyKey is required (max 128 chars).');
  }
  return sql.begin(async (tx) => {
    const pool = await lockPool(tx, params.poolId);
    const [existing] = await tx<{id: string; user_id: string}[]>`
      select id, user_id from contributions where pool_id = ${pool.id} and idempotency_key = ${params.idempotencyKey}`;
    if (existing) {
      if (existing.user_id !== params.userId) throw new EngineError('VALIDATION', 'Idempotency key already used.');
      return {contributionId: existing.id, duplicate: true, pool: toTotals(pool)};
    }

    assertStakeAllowed(
      {status: pool.status, closeAt: pool.close_at, currency: pool.currency},
      params.amount,
      await dbNow(tx),
      BETA_CONFIG
    );

    const [c] = await tx<{id: string}[]>`
      insert into contributions (pool_id, user_id, kind, side, amount, idempotency_key, referral_code)
      values (${pool.id}, ${params.userId}, 'STAKE', ${params.side}, ${params.amount}, ${params.idempotencyKey},
        ${params.referralCode ?? null})
      returning id`;
    await postLedger(tx, {
      currency: pool.currency,
      kind: 'STAKE',
      refId: c.id,
      lines: [
        {account: userAccount(params.userId), amount: -params.amount},
        {account: poolAccount(pool.id), amount: params.amount},
      ],
    });
    const [updated] = params.side === 'YES'
      ? await tx<PoolRow[]>`update pools set yes_stakes = yes_stakes + ${params.amount} where id = ${pool.id} returning *`
      : await tx<PoolRow[]>`update pools set no_stakes = no_stakes + ${params.amount} where id = ${pool.id} returning *`;
    return {contributionId: c.id, duplicate: false, pool: toTotals(updated)};
  });
}

// ---------- close ----------

/** Lock every open pool past its close time. Run from cron; stakes also re-check close inside their txn. */
export async function closeDuePools(sql: Sql): Promise<string[]> {
  const rows = await sql<{id: string}[]>`
    update pools set status = 'locked' where status = 'open' and close_at <= now() returning id`;
  return rows.map((r) => r.id);
}

// ---------- resolve / void ----------

async function loadStakes(tx: Tx, poolId: string): Promise<Stake[]> {
  const rows = await tx<{id: string; user_id: string; side: Side; amount: bigint}[]>`
    select id, user_id, side, amount from contributions where pool_id = ${poolId} and kind = 'STAKE' order by created_at, id`;
  return rows.map((r) => ({id: r.id, userId: r.user_id, side: r.side, amount: r.amount}));
}

async function writeVoid(tx: Tx, pool: PoolRow, reason: string) {
  const stakes = await loadStakes(tx, pool.id);
  const totals = toTotals(pool);
  const res = voidPool(totals, stakes);
  const lines: LedgerLine[] = [{account: poolAccount(pool.id), amount: -res.totalReturned}];
  for (const r of res.refunds) lines.push({account: userAccount(r.userId), amount: r.amount});
  if (res.seedRefund > 0n) lines.push({account: pool.seed_sponsor!, amount: res.seedRefund});
  const txnId = await postLedger(tx, {currency: pool.currency, kind: 'VOID_REFUND', refId: pool.id, lines});
  for (const r of res.refunds) {
    await tx`insert into payouts (contribution_id, pool_id, user_id, kind, gross, net)
             values (${r.stakeId}, ${pool.id}, ${r.userId}, 'REFUND', ${r.amount}, ${r.amount})`;
  }
  await tx`insert into settlements (pool_id, result, void_reason, prize_pool, ledger_txn_id)
           values (${pool.id}, 'VOIDED', ${reason}, ${res.totalReturned}, ${txnId})`;
  await tx`update pools set status = 'voided' where id = ${pool.id}`;
}

async function writeSettlement(
  tx: Tx,
  pool: PoolRow,
  outcome: Side,
  accounts: {marketCreator: string | null; postCreator: string | null}
) {
  const stakes = await loadStakes(tx, pool.id);
  const rates = await ratesAt(tx, pool.close_at);
  const res = settlePool(toTotals(pool), stakes, outcome, rates);

  if (pool.type === 'CREATOR_BOOSTED' && (!accounts.marketCreator || !accounts.postCreator)) {
    throw new EngineError('VALIDATION', 'Creator-boosted pool is missing creator accounts.');
  }
  const lines: LedgerLine[] = [
    {account: poolAccount(pool.id), amount: -res.prizePool},
    {account: PROTOCOL_ACCOUNT, amount: res.protocolCredit},
  ];
  if (res.feeTotals.marketCreator > 0n) lines.push({account: accounts.marketCreator!, amount: res.feeTotals.marketCreator});
  if (res.feeTotals.postCreator > 0n) lines.push({account: accounts.postCreator!, amount: res.feeTotals.postCreator});
  for (const p of res.payouts) lines.push({account: userAccount(p.userId), amount: p.net});

  const txnId = await postLedger(tx, {currency: pool.currency, kind: 'SETTLEMENT', refId: pool.id, lines});
  for (const p of res.payouts) {
    await tx`insert into payouts (contribution_id, pool_id, user_id, kind, gross, fee_protocol, fee_market, fee_post, net)
             values (${p.stakeId}, ${pool.id}, ${p.userId}, 'WIN', ${p.gross}, ${p.fees.protocol},
                     ${p.fees.marketCreator}, ${p.fees.postCreator}, ${p.net})`;
  }
  await tx`insert into settlements (pool_id, result, outcome, prize_pool, winning_stakes, dust,
             protocol_bps, market_creator_bps, post_creator_bps, ledger_txn_id)
           values (${pool.id}, 'SETTLED', ${outcome}, ${res.prizePool}, ${res.winningStakes}, ${res.dust},
             ${rates.protocolBps}, ${rates.marketCreatorBps}, ${rates.postCreatorBps}, ${txnId})`;
  await tx`update pools set status = 'settled' where id = ${pool.id}`;
  return res;
}

interface MarketRow {
  id: string;
  threshold: bigint;
  market_creator_account: string | null;
  post_creator_account: string | null;
  resolved_at: Date | null;
}

/**
 * Resolve a closed market from the final metric value. The outcome is derived
 * (value >= threshold), never chosen. Zero-volume / one-sided pools void instead.
 */
export async function resolveMarket(
  sql: Sql,
  params: {marketId: string; finalValue: bigint; evidenceUrl: string; actorId: string}
): Promise<{result: 'SETTLED' | 'VOIDED'; outcome?: Side; voidReason?: string}> {
  if (params.finalValue < 0n) throw new EngineError('VALIDATION', 'Final value cannot be negative.');
  if (!/^https:\/\//.test(params.evidenceUrl)) throw new EngineError('VALIDATION', 'Evidence URL must be https.');

  return sql.begin(async (tx) => {
    const [m] = await tx<MarketRow[]>`
      select id, threshold, market_creator_account, post_creator_account, resolved_at
        from markets where id = ${params.marketId} for update`;
    if (!m) throw new EngineError('NOT_FOUND', 'Market not found.');
    const [pref] = await tx<{id: string}[]>`select id from pools where market_id = ${m.id} and currency = 'GEMS'`;
    let pool = await lockPool(tx, pref.id);

    const now = await dbNow(tx);
    if (pool.status === 'open') {
      if (now < pool.close_at) throw new EngineError('NOT_CLOSED', 'Market has not closed yet.');
      [pool] = await tx<PoolRow[]>`update pools set status = 'locked' where id = ${pool.id} returning *`;
    }
    assertSettleable(pool.status);
    [pool] = await tx<PoolRow[]>`update pools set status = 'resolving' where id = ${pool.id} returning *`;

    const outcome = deriveOutcome(params.finalValue, m.threshold);
    const reason = voidReason(toTotals(pool));
    await tx`update markets set final_value = ${params.finalValue}, evidence_url = ${params.evidenceUrl},
               resolved_at = now(), resolved_by = ${params.actorId},
               outcome = ${reason ? null : outcome}, void_reason = ${reason}
             where id = ${m.id}`;

    if (reason) {
      await writeVoid(tx, pool, reason);
      await audit(tx, {actorId: params.actorId, action: 'market.void', targetId: m.id, details: {reason, finalValue: params.finalValue}});
      return {result: 'VOIDED' as const, voidReason: reason};
    }
    const res = await writeSettlement(tx, pool, outcome, {
      marketCreator: m.market_creator_account,
      postCreator: m.post_creator_account,
    });
    await audit(tx, {
      actorId: params.actorId,
      action: 'market.resolve',
      targetId: m.id,
      details: {outcome, finalValue: params.finalValue, prize: res.prizePool, dust: res.dust},
    });
    return {result: 'SETTLED' as const, outcome};
  });
}

export type ManualVoidReason = 'MANUAL' | 'POST_REMOVED' | 'MANIPULATION';

/** Void a market early or after close (post removed, manipulation, admin call). Refunds everyone. */
export async function voidMarket(
  sql: Sql,
  params: {marketId: string; reason: ManualVoidReason; note?: string; actorId: string}
) {
  await sql.begin(async (tx) => {
    const [m] = await tx<{id: string}[]>`select id from markets where id = ${params.marketId} for update`;
    if (!m) throw new EngineError('NOT_FOUND', 'Market not found.');
    const [pref] = await tx<{id: string}[]>`select id from pools where market_id = ${m.id} and currency = 'GEMS'`;
    let pool = await lockPool(tx, pref.id);
    if (pool.status === 'open' || pool.status === 'draft') {
      [pool] = await tx<PoolRow[]>`update pools set status = 'locked' where id = ${pool.id} returning *`;
    }
    assertSettleable(pool.status);
    await tx`update markets set void_reason = ${params.reason}, resolved_at = now(), resolved_by = ${params.actorId}
             where id = ${m.id}`;
    await writeVoid(tx, pool, params.reason);
    await audit(tx, {actorId: params.actorId, action: 'market.void', targetId: m.id, details: {reason: params.reason, note: params.note}});
  });
}


/** The Gems pool of a published market (what users stake into). */
export async function gemsPoolIdForMarket(sql: Sql, marketId: string): Promise<string> {
  const [p] = await sql<{id: string}[]>`
    select p.id from pools p join markets m on m.id = p.market_id
     where m.id = ${marketId} and m.status = 'published' and p.currency = 'GEMS'`;
  if (!p) throw new EngineError('NOT_FOUND', 'Market not found.');
  return p.id;
}
