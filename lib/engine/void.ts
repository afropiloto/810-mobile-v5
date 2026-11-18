import type {PoolTotals, Stake} from './types';

export type VoidReason =
  | 'ZERO_VOLUME'
  | 'ONE_SIDED'
  | 'MANUAL'
  | 'POST_REMOVED'
  | 'MANIPULATION';

export interface VoidFlags {
  manual?: boolean;
  postRemoved?: boolean;
  manipulation?: boolean;
}

/**
 * Decide whether a pool must void instead of settle. A one-sided pool always voids:
 * there is no opposing stake to fund winners, and the seed never turns it into a win.
 */
export function voidReason(pool: PoolTotals, flags: VoidFlags = {}): VoidReason | null {
  if (flags.manipulation) return 'MANIPULATION';
  if (flags.postRemoved) return 'POST_REMOVED';
  if (flags.manual) return 'MANUAL';
  if (pool.yesStakes === 0n && pool.noStakes === 0n) return 'ZERO_VOLUME';
  if (pool.yesStakes === 0n || pool.noStakes === 0n) return 'ONE_SIDED';
  return null;
}

export interface VoidStake extends Stake {
  /** Any fee already charged against this stake (zero in the current model, where fees are only taken at settlement). */
  feePaid?: bigint;
}

export interface VoidResult {
  refunds: Array<{stakeId: string; userId: string; amount: bigint}>;
  seedRefund: bigint;
  totalReturned: bigint;
}

/** Refund every stake plus any fee taken, and return the full seed to the sponsor. Nobody ends up behind. */
export function voidPool(pool: PoolTotals, stakes: VoidStake[]): VoidResult {
  const refunds = stakes.map((s) => ({
    stakeId: s.id,
    userId: s.userId,
    amount: s.amount + (s.feePaid ?? 0n),
  }));
  const stakeRefunds = refunds.reduce((a, r) => a + r.amount, 0n);
  return {
    refunds,
    seedRefund: pool.seed,
    totalReturned: stakeRefunds + pool.seed,
  };
}
