import {computeFees, assertValidRates} from './fees';
import {prizePool, sideStakes} from './odds';
import {mulDiv} from './units';
import {voidReason, type VoidFlags} from './void';
import {
  EngineError,
  type FeeBreakdown,
  type FeeRates,
  type PoolTotals,
  type Side,
  type Stake,
} from './types';

export interface PayoutRow {
  stakeId: string;
  userId: string;
  stake: bigint;
  gross: bigint;
  fees: FeeBreakdown;
  net: bigint;
}

export interface SettlementResult {
  outcome: Side;
  prizePool: bigint;
  winningStakes: bigint;
  payouts: PayoutRow[];
  feeTotals: {protocol: bigint; marketCreator: bigint; postCreator: bigint};
  /** Rounding remainder from flooring gross payouts. Swept into the protocol bucket. */
  dust: bigint;
  /** Protocol fees plus dust: what the protocol account is credited. */
  protocolCredit: bigint;
}

/** Totals derived from the stake rows must equal the pool row. Catches a drifted pool. */
export function assertTotalsMatch(pool: PoolTotals, stakes: Stake[]): void {
  let yes = 0n;
  let no = 0n;
  for (const s of stakes) {
    if (s.amount <= 0n) throw new EngineError('INVALID_AMOUNT', `Non-positive stake ${s.id}`);
    if (s.side === 'YES') yes += s.amount;
    else no += s.amount;
  }
  if (yes !== pool.yesStakes || no !== pool.noStakes) {
    throw new EngineError(
      'TOTALS_MISMATCH',
      `Pool totals (${pool.yesStakes}/${pool.noStakes}) do not match stakes (${yes}/${no}).`
    );
  }
}

/** Gross payout for one winning stake against final totals. Shared by quote and settle. */
export function grossPayout(stake: bigint, prize: bigint, winningStakes: bigint): bigint {
  return mulDiv(stake, prize, winningStakes);
}

/**
 * Settle a pool. Payouts are computed exactly once, here, from final totals as of lock.
 * Throws MUST_VOID for zero-volume or one-sided pools. Guarantees exactly:
 *   sum(net) + sum(fees) + dust == prize_pool
 */
export function settlePool(
  pool: PoolTotals,
  stakes: Stake[],
  outcome: Side,
  rates: FeeRates,
  flags: VoidFlags = {}
): SettlementResult {
  assertValidRates(rates);
  assertTotalsMatch(pool, stakes);
  const reason = voidReason(pool, flags);
  if (reason) throw new EngineError('MUST_VOID', `Pool must void: ${reason}`);

  const prize = prizePool(pool);
  const winning = sideStakes(pool, outcome);

  const payouts: PayoutRow[] = [];
  const feeTotals = {protocol: 0n, marketCreator: 0n, postCreator: 0n};
  let grossSum = 0n;

  for (const s of stakes) {
    if (s.side !== outcome) continue;
    const gross = grossPayout(s.amount, prize, winning);
    const fees = computeFees(gross, pool.type, rates);
    grossSum += gross;
    feeTotals.protocol += fees.protocol;
    feeTotals.marketCreator += fees.marketCreator;
    feeTotals.postCreator += fees.postCreator;
    payouts.push({
      stakeId: s.id,
      userId: s.userId,
      stake: s.amount,
      gross,
      fees,
      net: gross - fees.total,
    });
  }

  const dust = prize - grossSum;
  const netSum = payouts.reduce((a, p) => a + p.net, 0n);
  const feeSum = feeTotals.protocol + feeTotals.marketCreator + feeTotals.postCreator;
  if (dust < 0n || netSum + feeSum + dust !== prize) {
    throw new EngineError(
      'RECONCILIATION_FAILED',
      `Settlement does not reconcile: net ${netSum} + fees ${feeSum} + dust ${dust} != prize ${prize}`
    );
  }

  return {
    outcome,
    prizePool: prize,
    winningStakes: winning,
    payouts,
    feeTotals,
    dust,
    protocolCredit: feeTotals.protocol + dust,
  };
}
