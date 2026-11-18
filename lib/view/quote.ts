import {prizePool, quoteStake, type FeeRates, type PoolTotals} from '@/lib/engine';
import {formatGems, parseGemsInput} from './format';
import type {MarketView, QuoteInputs, QuoteView, Side} from './types';

export function totalsFrom(q: QuoteInputs): PoolTotals {
  return {
    currency: 'GEMS',
    type: q.type,
    yesStakes: BigInt(q.yesMicro),
    noStakes: BigInt(q.noMicro),
    seed: BigInt(q.seedMicro),
  };
}

export function ratesFrom(q: QuoteInputs): FeeRates {
  return {
    protocolBps: BigInt(q.protocolBps),
    marketCreatorBps: BigInt(q.marketCreatorBps),
    postCreatorBps: BigInt(q.postCreatorBps),
  };
}

/**
 * Live quote for a typed amount, computed by the same engine that settles the pool.
 * It is an estimate: every later bid moves it until the market closes.
 */
export function quoteFor(
  market: MarketView,
  side: Side,
  amountInput: string,
  balanceMicro?: bigint
): QuoteView {
  const totals = totalsFrom(market.pool.quoteInputs);
  const empty: QuoteView = {
    valid: false,
    error: null,
    stakeDisplay: '0',
    multiplier: null,
    estPayoutDisplay: '0',
    feesDisplay: '0',
    poolAfterDisplay: formatGems(prizePool(totals)),
    awaitingCounterparty: false,
  };

  if (market.phase !== 'OPEN') return {...empty, error: 'This market is closed.'};
  const stake = parseGemsInput(amountInput);
  if (stake === null) return {...empty, error: 'Enter a valid amount.'};
  if (stake <= 0n) return {...empty, error: 'Enter an amount above zero.'};

  const q = quoteStake(totals, side, stake, ratesFrom(market.pool.quoteInputs));
  const over = balanceMicro !== undefined && stake > balanceMicro;
  return {
    valid: !over,
    error: over ? 'Not enough Gems.' : null,
    stakeDisplay: formatGems(stake),
    multiplier: side === 'YES' ? q.after.yesNetMultiplier : q.after.noNetMultiplier,
    estPayoutDisplay: formatGems(q.estimatedNet),
    feesDisplay: formatGems(q.estimatedFees.total),
    poolAfterDisplay: formatGems(q.after.prizePool),
    awaitingCounterparty: q.awaitingCounterparty,
  };
}
