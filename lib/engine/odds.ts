import {BPS_DENOMINATOR, formatRatio, mulDiv} from './units';
import {applicableRates} from './fees';
import type {FeeRates, PoolTotals, Side} from './types';

/** Prize pool = all stakes + side-neutral seed. */
export function prizePool(pool: PoolTotals): bigint {
  return pool.yesStakes + pool.noStakes + pool.seed;
}

export function sideStakes(pool: PoolTotals, side: Side): bigint {
  return side === 'YES' ? pool.yesStakes : pool.noStakes;
}

/**
 * Live gross multiplier for a side: prize_pool / side_stakes, as a display string.
 * Returns null when nobody has staked that side yet (no fake liquidity, no floors).
 * This is a live estimate, not a commitment: it moves with every bid until lock.
 */
export function liveMultiplier(pool: PoolTotals, side: Side): string | null {
  return formatRatio(prizePool(pool), sideStakes(pool, side));
}

/** Live multiplier after fees: prize * (1 - total applicable fee rate) / side_stakes. */
export function liveNetMultiplier(
  pool: PoolTotals,
  side: Side,
  rates: FeeRates
): string | null {
  const r = applicableRates(pool.type, rates);
  const keepBps = BPS_DENOMINATOR - r.protocolBps - r.marketCreatorBps - r.postCreatorBps;
  const den = sideStakes(pool, side) * BPS_DENOMINATOR;
  if (den === 0n) return null;
  return formatRatio(prizePool(pool) * keepBps, den);
}

/** Crowd-implied probability of a side, in basis points (0..10000), from stake shares only. Null when no stakes. */
export function impliedProbabilityBps(pool: PoolTotals, side: Side): bigint | null {
  const total = pool.yesStakes + pool.noStakes;
  if (total === 0n) return null;
  return mulDiv(sideStakes(pool, side), BPS_DENOMINATOR, total);
}
