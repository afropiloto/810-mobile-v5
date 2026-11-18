/**
 * Fixed-point currency units. 1 coin = 1,000,000 micro-units.
 * Parsing and formatting happen only at the edges (API input / UI display).
 */
import {EngineError} from './types';

export const MICRO = 1_000_000n;
export const BPS_DENOMINATOR = 10_000n;

const DECIMAL_RE = /^(\d+)(?:\.(\d{1,6}))?$/;

/** Parse a decimal string like "12.5" into micro-units. Rejects negatives, exponents and >6 decimals. */
export function parseCoins(input: string): bigint {
  const trimmed = input.trim();
  const match = DECIMAL_RE.exec(trimmed);
  if (!match) {
    throw new EngineError('INVALID_AMOUNT', `Invalid coin amount: "${input}"`);
  }
  const whole = BigInt(match[1]);
  const frac = BigInt((match[2] ?? '').padEnd(6, '0'));
  return whole * MICRO + frac;
}

/** Whole coins (integer) to micro-units. */
export function coins(whole: bigint): bigint {
  return whole * MICRO;
}

/**
 * Format micro-units for display, flooring to `decimals` places (never rounds up,
 * so a displayed payout is never more than what will be paid).
 */
export function formatCoins(micro: bigint, decimals = 2): string {
  const negative = micro < 0n;
  const abs = negative ? -micro : micro;
  const whole = abs / MICRO;
  const scale = 10n ** BigInt(6 - decimals);
  const frac = (abs % MICRO) / scale;
  const wholeStr = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const body =
    decimals > 0
      ? `${wholeStr}.${frac.toString().padStart(decimals, '0')}`
      : wholeStr;
  return negative ? `-${body}` : body;
}

/** Floor of a * b / c for non-negative bigints. */
export function mulDiv(a: bigint, b: bigint, c: bigint): bigint {
  if (c <= 0n) throw new EngineError('INVALID_AMOUNT', 'Division by non-positive value');
  if (a < 0n || b < 0n) throw new EngineError('INVALID_AMOUNT', 'Negative operand');
  return (a * b) / c;
}

/** Format a ratio num/den as an x.xx multiplier string (floored). Returns null when den is 0. */
export function formatRatio(num: bigint, den: bigint, decimals = 2): string | null {
  if (den <= 0n) return null;
  const scale = 10n ** BigInt(decimals);
  const scaled = (num * scale) / den;
  const whole = scaled / scale;
  const frac = scaled % scale;
  return decimals > 0
    ? `${whole}.${frac.toString().padStart(decimals, '0')}`
    : whole.toString();
}
