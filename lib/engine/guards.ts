import {EngineError, type Currency, type PoolStatus} from './types';

export interface EngineConfig {
  /** Sweeps Coins are disabled for the no-money beta. */
  sweepsEnabled: boolean;
  /** Minimum stake in micro-units. */
  minStake: bigint;
  /** Maximum stake in micro-units. */
  maxStake: bigint;
}

export const BETA_CONFIG: EngineConfig = {
  sweepsEnabled: false,
  minStake: 1_000_000n, // 1 coin
  maxStake: 1_000_000_000_000n, // 1,000,000 coins
};

export function assertCurrencyEnabled(currency: Currency, config: EngineConfig): void {
  if (currency === 'SWEEPS' && !config.sweepsEnabled) {
    throw new EngineError('CURRENCY_DISABLED', 'Sweeps Coins are disabled.');
  }
}

/** A pool and the wallet paying into or out of it must use the same currency. */
export function assertSameCurrency(pool: Currency, wallet: Currency): void {
  if (pool !== wallet) {
    throw new EngineError(
      'CURRENCY_MISMATCH',
      `Currency mismatch: pool ${pool}, wallet ${wallet}.`
    );
  }
}

/**
 * Stake acceptance check. Callers MUST run this inside the same DB transaction
 * as the insert, after `SELECT ... FOR UPDATE` on the pool row.
 */
export function assertStakeAllowed(
  pool: {status: PoolStatus; closeAt: Date; currency: Currency},
  amount: bigint,
  now: Date,
  config: EngineConfig
): void {
  assertCurrencyEnabled(pool.currency, config);
  if (pool.status !== 'open') {
    throw new EngineError('POOL_NOT_OPEN', `Pool is ${pool.status}.`);
  }
  if (now.getTime() >= pool.closeAt.getTime()) {
    throw new EngineError('POOL_CLOSED', 'Pool closed.');
  }
  if (amount < config.minStake || amount > config.maxStake) {
    throw new EngineError('INVALID_AMOUNT', 'Stake outside allowed range.');
  }
}

/** Settlement or void may only run against a locked or resolving pool. */
export function assertSettleable(status: PoolStatus): void {
  if (status !== 'locked' && status !== 'resolving') {
    throw new EngineError('POOL_NOT_SETTLEABLE', `Cannot settle a ${status} pool.`);
  }
}
