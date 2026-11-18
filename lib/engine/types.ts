/**
 * Core types for the 810 attention-market pool engine.
 *
 * Every currency amount is a `bigint` in micro-units (see units.ts).
 * A `number` must never hold a currency amount.
 */

/** GEMS = play money, never redeemable. SWEEPS = redeemable (disabled in beta). */
export type Currency = 'GEMS' | 'SWEEPS';

export type Side = 'YES' | 'NO';

/** STAKE takes a side; SEED is a side-neutral sponsor bonus added to the prize pool. */
export type ContributionKind = 'STAKE' | 'SEED';

/** STANDARD: protocol fee only. CREATOR_BOOSTED: may carry a seed and charges creator fees too. */
export type PoolType = 'STANDARD' | 'CREATOR_BOOSTED';

export type PoolStatus =
  | 'draft'
  | 'open'
  | 'locked'
  | 'resolving'
  | 'settled'
  | 'voided';

/** Live totals of a single-currency pool. */
export interface PoolTotals {
  currency: Currency;
  type: PoolType;
  yesStakes: bigint;
  noStakes: bigint;
  seed: bigint;
}

export interface Stake {
  id: string;
  userId: string;
  side: Side;
  amount: bigint;
}

/** Fee rates in basis points (1 bp = 0.01%). Admin-adjustable, never hardcoded at call sites. */
export interface FeeRates {
  protocolBps: bigint;
  marketCreatorBps: bigint;
  postCreatorBps: bigint;
}

/** Fees charged to one winner, all taken off that winner's gross payout. */
export interface FeeBreakdown {
  protocol: bigint;
  marketCreator: bigint;
  postCreator: bigint;
  total: bigint;
  /** True when configured rates exceeded the gross payout and fees were clamped. */
  clamped: boolean;
}

export class EngineError extends Error {
  constructor(
    public readonly code:
      | 'INVALID_AMOUNT'
      | 'INVALID_RATES'
      | 'POOL_NOT_OPEN'
      | 'POOL_CLOSED'
      | 'POOL_NOT_SETTLEABLE'
      | 'CURRENCY_MISMATCH'
      | 'CURRENCY_DISABLED'
      | 'MUST_VOID'
      | 'TOTALS_MISMATCH'
      | 'RECONCILIATION_FAILED'
      | 'INSUFFICIENT_FUNDS'
      | 'NOT_FOUND'
      | 'NOT_CLOSED'
      | 'ALREADY_CLAIMED'
      | 'VALIDATION',
    message: string
  ) {
    super(message);
    this.name = 'EngineError';
  }
}
