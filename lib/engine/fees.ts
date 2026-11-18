import {BPS_DENOMINATOR, mulDiv} from './units';
import {EngineError, type FeeBreakdown, type FeeRates, type PoolType} from './types';

/** Spec defaults: 3% protocol, 1% market creator, 1% post creator. Admin settings override these. */
export const DEFAULT_FEE_RATES: FeeRates = {
  protocolBps: 300n,
  marketCreatorBps: 100n,
  postCreatorBps: 100n,
};

/** Validate an admin fee configuration. Each rate must be 0..10000 bps and the total must not exceed 100%. */
export function assertValidRates(rates: FeeRates): void {
  const all = [rates.protocolBps, rates.marketCreatorBps, rates.postCreatorBps];
  for (const r of all) {
    if (r < 0n || r > BPS_DENOMINATOR) {
      throw new EngineError('INVALID_RATES', `Fee rate out of range: ${r} bps`);
    }
  }
  const total = all.reduce((a, b) => a + b, 0n);
  if (total > BPS_DENOMINATOR) {
    throw new EngineError('INVALID_RATES', `Total fee rate ${total} bps exceeds 100%`);
  }
}

/** Rates that apply to a given pool type (creator fees only on creator-boosted pools). */
export function applicableRates(type: PoolType, rates: FeeRates): FeeRates {
  return type === 'CREATOR_BOOSTED'
    ? rates
    : {protocolBps: rates.protocolBps, marketCreatorBps: 0n, postCreatorBps: 0n};
}

/**
 * Fees for one winner. Each fee is floor(gross * rate) taken independently off the
 * same gross payout (never stacked or compounded). If the sum would exceed gross,
 * fees are clamped in order protocol -> market creator -> post creator and flagged.
 */
export function computeFees(gross: bigint, type: PoolType, rates: FeeRates): FeeBreakdown {
  const r = applicableRates(type, rates);
  const raw = [
    mulDiv(gross, r.protocolBps, BPS_DENOMINATOR),
    mulDiv(gross, r.marketCreatorBps, BPS_DENOMINATOR),
    mulDiv(gross, r.postCreatorBps, BPS_DENOMINATOR),
  ];
  let remaining = gross;
  let clamped = false;
  const out = raw.map((fee) => {
    if (fee > remaining) {
      clamped = true;
      const taken = remaining;
      remaining = 0n;
      return taken;
    }
    remaining -= fee;
    return fee;
  });
  if (clamped) {
    console.error(
      `[engine] Fee clamp: configured rates exceed gross payout ${gross}. Check admin fee settings.`
    );
  }
  return {
    protocol: out[0],
    marketCreator: out[1],
    postCreator: out[2],
    total: out[0] + out[1] + out[2],
    clamped,
  };
}
