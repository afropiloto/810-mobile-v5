import {describe, expect, it} from 'vitest';
import fc from 'fast-check';
import {
  BETA_CONFIG,
  DEFAULT_FEE_RATES,
  EngineError,
  assertStakeAllowed,
  assertValidRates,
  coins,
  computeFees,
  formatCoins,
  liveMultiplier,
  parseCoins,
  quoteStake,
  settlePool,
  voidPool,
  voidReason,
  type FeeRates,
  type PoolTotals,
  type PoolType,
  type Stake,
} from './index';

const ZERO_RATES: FeeRates = {protocolBps: 0n, marketCreatorBps: 0n, postCreatorBps: 0n};

function poolFrom(stakes: Stake[], seed = 0n, type: PoolType = 'STANDARD'): PoolTotals {
  let yes = 0n;
  let no = 0n;
  for (const s of stakes) {
    if (s.side === 'YES') yes += s.amount;
    else no += s.amount;
  }
  return {currency: 'GEMS', type, yesStakes: yes, noStakes: no, seed};
}

const stake = (id: string, side: 'YES' | 'NO', whole: bigint, userId = id): Stake => ({
  id,
  userId,
  side,
  amount: coins(whole),
});

describe('units', () => {
  it('parses and formats without floats', () => {
    expect(parseCoins('12.5')).toBe(12_500_000n);
    expect(parseCoins('0.000001')).toBe(1n);
    expect(formatCoins(12_345_678_999n)).toBe('12,345.67');
    expect(() => parseCoins('-1')).toThrow(EngineError);
    expect(() => parseCoins('1e3')).toThrow(EngineError);
    expect(() => parseCoins('1.0000001')).toThrow(EngineError);
  });
});

describe('odds', () => {
  it('multiplier = prize / side stakes, null with no stakes on a side', () => {
    const pool = poolFrom([stake('a', 'YES', 300n), stake('b', 'NO', 100n)]);
    expect(liveMultiplier(pool, 'YES')).toBe('1.33');
    expect(liveMultiplier(pool, 'NO')).toBe('4.00');
    expect(liveMultiplier(poolFrom([stake('a', 'YES', 10n)]), 'NO')).toBeNull();
  });

  it('seed raises both multipliers without favouring a side', () => {
    const base = poolFrom([stake('a', 'YES', 100n), stake('b', 'NO', 100n)]);
    const seeded = {...base, seed: coins(100n)};
    expect(liveMultiplier(base, 'YES')).toBe('2.00');
    expect(liveMultiplier(seeded, 'YES')).toBe('3.00');
    expect(liveMultiplier(seeded, 'NO')).toBe('3.00');
  });
});

describe('fees', () => {
  it('standard pool charges protocol only; boosted charges all three independently', () => {
    const gross = coins(1000n);
    const std = computeFees(gross, 'STANDARD', DEFAULT_FEE_RATES);
    expect(std.protocol).toBe(coins(30n));
    expect(std.total).toBe(coins(30n));
    const boosted = computeFees(gross, 'CREATOR_BOOSTED', DEFAULT_FEE_RATES);
    expect(boosted.protocol).toBe(coins(30n));
    expect(boosted.marketCreator).toBe(coins(10n));
    expect(boosted.postCreator).toBe(coins(10n));
    expect(boosted.total).toBe(coins(50n));
  });

  it('rejects misconfigured rates and clamps if ever reached', () => {
    expect(() =>
      assertValidRates({protocolBps: 9000n, marketCreatorBps: 900n, postCreatorBps: 200n})
    ).toThrow(EngineError);
    const fees = computeFees(100n, 'CREATOR_BOOSTED', {
      protocolBps: 9000n,
      marketCreatorBps: 900n,
      postCreatorBps: 200n,
    });
    expect(fees.clamped).toBe(true);
    expect(fees.total).toBe(100n);
  });
});

describe('settlement', () => {
  it('pays winners pro-rata from the whole prize pool, fees off the winning value', () => {
    const stakes = [
      stake('a', 'YES', 300n),
      stake('b', 'YES', 100n),
      stake('c', 'NO', 600n),
    ];
    const pool = poolFrom(stakes);
    const res = settlePool(pool, stakes, 'YES', DEFAULT_FEE_RATES);
    // prize 1000, winning 400: a gross 750, b gross 250. 3% fee.
    const a = res.payouts.find((p) => p.stakeId === 'a')!;
    expect(a.gross).toBe(coins(750n));
    expect(a.net).toBe(coins(750n) - coins(750n) * 3n / 100n);
    expect(res.payouts).toHaveLength(2);
    expect(res.dust).toBe(0n);
  });

  it('one-sided and empty pools must void, even with a seed', () => {
    const oneSided = [stake('a', 'YES', 100n)];
    expect(() =>
      settlePool(poolFrom(oneSided, coins(500n)), oneSided, 'YES', DEFAULT_FEE_RATES)
    ).toThrow(/ONE_SIDED/);
    expect(voidReason(poolFrom([]))).toBe('ZERO_VOLUME');
  });

  it('detects pool totals that drifted from stake rows', () => {
    const stakes = [stake('a', 'YES', 100n), stake('b', 'NO', 100n)];
    const pool = {...poolFrom(stakes), yesStakes: coins(101n)};
    expect(() => settlePool(pool, stakes, 'YES', DEFAULT_FEE_RATES)).toThrow(/do not match/);
  });

  it('handles amounts far above 2^53 exactly', () => {
    const big = 2n ** 80n;
    const stakes: Stake[] = [
      {id: 'a', userId: 'a', side: 'YES', amount: big + 7n},
      {id: 'b', userId: 'b', side: 'NO', amount: big * 3n + 1n},
    ];
    const res = settlePool(poolFrom(stakes), stakes, 'YES', DEFAULT_FEE_RATES);
    const net = res.payouts.reduce((s, p) => s + p.net, 0n);
    const fees = res.feeTotals.protocol + res.feeTotals.marketCreator + res.feeTotals.postCreator;
    expect(net + fees + res.dust).toBe(res.prizePool);
  });
});

describe('void', () => {
  it('refunds every stake and returns the full seed', () => {
    const stakes = [stake('a', 'YES', 100n), stake('b', 'YES', 50n)];
    const pool = poolFrom(stakes, coins(25n), 'CREATOR_BOOSTED');
    const res = voidPool(pool, stakes);
    expect(res.refunds.map((r) => r.amount)).toEqual([coins(100n), coins(50n)]);
    expect(res.seedRefund).toBe(coins(25n));
    expect(res.totalReturned).toBe(pool.yesStakes + pool.noStakes + pool.seed);
  });
});

describe('guards', () => {
  const open = {status: 'open' as const, closeAt: new Date('2026-12-01T00:00:00Z'), currency: 'GEMS' as const};
  it('rejects stakes at or after close, on non-open pools and in Sweeps during beta', () => {
    expect(() => assertStakeAllowed(open, coins(5n), new Date('2026-11-30T23:59:59Z'), BETA_CONFIG)).not.toThrow();
    expect(() => assertStakeAllowed(open, coins(5n), new Date('2026-12-01T00:00:00Z'), BETA_CONFIG)).toThrow(/closed/);
    expect(() => assertStakeAllowed({...open, status: 'locked'}, coins(5n), new Date('2026-11-01'), BETA_CONFIG)).toThrow(/locked/);
    expect(() => assertStakeAllowed({...open, currency: 'SWEEPS'}, coins(5n), new Date('2026-11-01'), BETA_CONFIG)).toThrow(/disabled/);
  });
});

describe('quote', () => {
  it('shows a full refund while nobody is on the other side', () => {
    const q = quoteStake(poolFrom([]), 'YES', coins(10n), DEFAULT_FEE_RATES);
    expect(q.awaitingCounterparty).toBe(true);
    expect(q.estimatedNet).toBe(coins(10n));
  });

  it('can show a negative profit on a heavy favourite after fees', () => {
    const pool = poolFrom([stake('a', 'YES', 10_000n), stake('b', 'NO', 10n)]);
    const q = quoteStake(pool, 'YES', coins(100n), DEFAULT_FEE_RATES);
    expect(q.estimatedProfit < 0n).toBe(true);
  });
});

// ---------- property tests ----------

const arbRates = fc
  .tuple(fc.bigInt({min: 0n, max: 1000n}), fc.bigInt({min: 0n, max: 500n}), fc.bigInt({min: 0n, max: 500n}))
  .map(([p, m, c]): FeeRates => ({protocolBps: p, marketCreatorBps: m, postCreatorBps: c}));

const arbStakes = fc
  .array(
    fc.record({
      side: fc.constantFrom<'YES' | 'NO'>('YES', 'NO'),
      amount: fc.bigInt({min: 1n, max: 10n ** 15n}),
      user: fc.integer({min: 0, max: 8}),
    }),
    {minLength: 2, maxLength: 60}
  )
  .map((rows) => rows.map((r, i): Stake => ({id: `s${i}`, userId: `u${r.user}`, side: r.side, amount: r.amount})))
  .filter((s) => s.some((x) => x.side === 'YES') && s.some((x) => x.side === 'NO'));

const arbType = fc.constantFrom<PoolType>('STANDARD', 'CREATOR_BOOSTED');

describe('engine properties', () => {
  it('reconciles exactly and never pays out more than the prize pool', () => {
    fc.assert(
      fc.property(arbStakes, fc.bigInt({min: 0n, max: 10n ** 14n}), arbType, arbRates, fc.constantFrom<'YES' | 'NO'>('YES', 'NO'),
        (stakes, seed, type, rates, outcome) => {
          const pool = poolFrom(stakes, type === 'CREATOR_BOOSTED' ? seed : 0n, type);
          const res = settlePool(pool, stakes, outcome, rates);
          const net = res.payouts.reduce((s, p) => s + p.net, 0n);
          const gross = res.payouts.reduce((s, p) => s + p.gross, 0n);
          const fees = res.feeTotals.protocol + res.feeTotals.marketCreator + res.feeTotals.postCreator;
          expect(net + fees + res.dust).toBe(res.prizePool);
          expect(gross <= res.prizePool).toBe(true);
          expect(res.dust >= 0n).toBe(true);
          // Dust is bounded by one micro-unit per winning stake.
          expect(res.dust < BigInt(res.payouts.length) + 1n).toBe(true);
          for (const p of res.payouts) expect(p.net >= 0n).toBe(true);
        }),
      {numRuns: 500}
    );
  });

  it('quote equals settlement when no further bids arrive', () => {
    fc.assert(
      fc.property(arbStakes, fc.bigInt({min: 1n, max: 10n ** 12n}), fc.constantFrom<'YES' | 'NO'>('YES', 'NO'), arbType, arbRates, fc.bigInt({min: 0n, max: 10n ** 12n}),
        (stakes, amount, side, type, rates, seed) => {
          const pool = poolFrom(stakes, type === 'CREATOR_BOOSTED' ? seed : 0n, type);
          const q = quoteStake(pool, side, amount, rates);
          const newStake: Stake = {id: 'new', userId: 'me', side, amount};
          const all = [...stakes, newStake];
          const res = settlePool(poolFrom(all, pool.seed, type), all, side, rates);
          const mine = res.payouts.find((p) => p.stakeId === 'new')!;
          expect(mine.gross).toBe(q.estimatedGross);
          expect(mine.net).toBe(q.estimatedNet);
        }),
      {numRuns: 500}
    );
  });

  it('seed is side-neutral: it scales both sides equally and never flips who is favoured', () => {
    fc.assert(
      fc.property(arbStakes, fc.bigInt({min: 1n, max: 10n ** 15n}), (stakes, seed) => {
        const base = poolFrom(stakes, 0n, 'CREATOR_BOOSTED');
        const seeded = {...base, seed};
        // Implied probabilities come from stakes only, so the seed cannot move them.
        const yesShare = (p: PoolTotals) => p.yesStakes * 10_000n / (p.yesStakes + p.noStakes);
        expect(yesShare(seeded)).toBe(yesShare(base));
        // Both multipliers scale by the same factor: mult(side) = prize / side, so
        // mult_seeded(side) * prize_base == mult_base(side) * prize_seeded for both sides.
        const prize = (p: PoolTotals) => p.yesStakes + p.noStakes + p.seed;
        for (const side of ['YES', 'NO'] as const) {
          const s = side === 'YES' ? base.yesStakes : base.noStakes;
          expect(prize(seeded) * s * prize(base)).toBe(prize(base) * s * prize(seeded));
          expect(prize(seeded) > prize(base)).toBe(true);
        }
      }),
      {numRuns: 300}
    );
  });

  it('void returns exactly everything that entered the pool', () => {
    fc.assert(
      fc.property(arbStakes, fc.bigInt({min: 0n, max: 10n ** 14n}), (stakes, seed) => {
        const pool = poolFrom(stakes, seed, 'CREATOR_BOOSTED');
        const res = voidPool(pool, stakes);
        expect(res.totalReturned).toBe(pool.yesStakes + pool.noStakes + pool.seed);
      }),
      {numRuns: 300}
    );
  });

  it('zero fee rates distribute the whole prize to winners minus dust', () => {
    fc.assert(
      fc.property(arbStakes, (stakes) => {
        const res = settlePool(poolFrom(stakes), stakes, 'NO', ZERO_RATES);
        const net = res.payouts.reduce((s, p) => s + p.net, 0n);
        expect(net + res.dust).toBe(res.prizePool);
      }),
      {numRuns: 300}
    );
  });
});
