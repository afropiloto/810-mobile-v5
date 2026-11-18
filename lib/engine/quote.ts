import {BPS_DENOMINATOR, mulDiv} from './units';
import {computeFees} from './fees';
import {
  impliedProbabilityBps,
  liveMultiplier,
  liveNetMultiplier,
  prizePool,
  sideStakes,
} from './odds';
import {grossPayout} from './settle';
import {EngineError, type FeeBreakdown, type FeeRates, type PoolTotals, type Side} from './types';

export interface StakeQuote {
  side: Side;
  stake: bigint;
  before: {
    prizePool: bigint;
    yesMultiplier: string | null;
    noMultiplier: string | null;
    yesProbabilityBps: bigint | null;
  };
  after: PoolTotals & {
    prizePool: bigint;
    yesMultiplier: string | null;
    noMultiplier: string | null;
    yesNetMultiplier: string | null;
    noNetMultiplier: string | null;
    yesProbabilityBps: bigint | null;
  };
  /** Share of the chosen side after this stake, in bps. */
  poolShareBps: bigint;
  /**
   * True when nobody is on the other side yet. If that is still true at close the pool
   * voids and this stake is refunded in full, so the estimate shows the refund.
   */
  awaitingCounterparty: boolean;
  estimatedGross: bigint;
  estimatedFees: FeeBreakdown;
  estimatedNet: bigint;
  /** estimatedNet - stake. Can be negative on a heavy favourite once fees apply. */
  estimatedProfit: bigint;
}

/**
 * Quote a stake against live totals. This is an ESTIMATE: the payout ratio keeps
 * moving with every later bid until lock. Uses the same grossPayout/computeFees as
 * settlement, so the quote equals settlement if no further bids arrive.
 */
export function quoteStake(
  pool: PoolTotals,
  side: Side,
  stake: bigint,
  rates: FeeRates
): StakeQuote {
  if (stake <= 0n) throw new EngineError('INVALID_AMOUNT', 'Stake must be positive.');

  const after: PoolTotals = {
    ...pool,
    yesStakes: side === 'YES' ? pool.yesStakes + stake : pool.yesStakes,
    noStakes: side === 'NO' ? pool.noStakes + stake : pool.noStakes,
  };
  const prizeAfter = prizePool(after);
  const sideAfter = sideStakes(after, side);
  const otherAfter = sideStakes(after, side === 'YES' ? 'NO' : 'YES');
  const awaitingCounterparty = otherAfter === 0n;

  const zeroFees: FeeBreakdown = {
    protocol: 0n,
    marketCreator: 0n,
    postCreator: 0n,
    total: 0n,
    clamped: false,
  };
  const estimatedGross = awaitingCounterparty ? stake : grossPayout(stake, prizeAfter, sideAfter);
  const estimatedFees = awaitingCounterparty
    ? zeroFees
    : computeFees(estimatedGross, after.type, rates);
  const estimatedNet = estimatedGross - estimatedFees.total;

  return {
    side,
    stake,
    before: {
      prizePool: prizePool(pool),
      yesMultiplier: liveMultiplier(pool, 'YES'),
      noMultiplier: liveMultiplier(pool, 'NO'),
      yesProbabilityBps: impliedProbabilityBps(pool, 'YES'),
    },
    after: {
      ...after,
      prizePool: prizeAfter,
      yesMultiplier: liveMultiplier(after, 'YES'),
      noMultiplier: liveMultiplier(after, 'NO'),
      yesNetMultiplier: liveNetMultiplier(after, 'YES', rates),
      noNetMultiplier: liveNetMultiplier(after, 'NO', rates),
      yesProbabilityBps: impliedProbabilityBps(after, 'YES'),
    },
    poolShareBps: mulDiv(stake, BPS_DENOMINATOR, sideAfter),
    awaitingCounterparty,
    estimatedGross,
    estimatedFees,
    estimatedNet,
    estimatedProfit: estimatedNet - stake,
  };
}
