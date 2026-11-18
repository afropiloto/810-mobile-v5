import {METRIC_NOUN, PLATFORM_CONTENT_LABEL} from './rules';
import type {MarketDraft} from './types';

/** 1500 -> "1.5K", 1000000 -> "1M", 2350000 -> "2.3M" (floored, never overstated). */
export function compactCount(n: bigint): string {
  const units: Array<[bigint, string]> = [
    [1_000_000_000n, 'B'],
    [1_000_000n, 'M'],
    [1_000n, 'K'],
  ];
  for (const [size, suffix] of units) {
    if (n >= size) {
      const tenths = (n * 10n) / size;
      const whole = tenths / 10n;
      const frac = tenths % 10n;
      return frac === 0n ? `${whole}${suffix}` : `${whole}.${frac}${suffix}`;
    }
  }
  return n.toString();
}

export function normalizeHandle(handle: string): string {
  const h = handle.trim();
  return h.startsWith('@') ? h : `@${h}`;
}

export function formatDeadline(date: Date, timeZone = 'America/New_York'): string {
  return new Intl.DateTimeFormat('en-US', {
    timeZone,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZoneName: 'short',
  }).format(date);
}

/** Canonical, objectively resolvable question. Free-text titles are not allowed. */
export function buildQuestion(d: MarketDraft, timeZone?: string): string {
  return `Will ${normalizeHandle(d.creatorHandle)}'s ${PLATFORM_CONTENT_LABEL[d.platform]} hit ${compactCount(
    d.threshold
  )} ${METRIC_NOUN[d.metricKey]} by ${formatDeadline(d.closeAt, timeZone)}?`;
}

/** Plain-language resolution criteria stored with the market and shown on the card. */
export function buildCriteria(d: MarketDraft, timeZone?: string): string {
  return (
    `Resolves YES if the ${METRIC_NOUN[d.metricKey]} count on ${d.sourceUrl} is at least ` +
    `${d.threshold.toLocaleString('en-US')} at ${formatDeadline(d.closeAt, timeZone)}, as shown publicly on ` +
    `${PLATFORM_CONTENT_LABEL[d.platform].split(' ')[0]}. Otherwise NO. ` +
    `Voids with full refunds if the post is removed or made private, or if only one side has bids at close.`
  );
}

export function deriveOutcome(finalValue: bigint, threshold: bigint): 'YES' | 'NO' {
  return finalValue >= threshold ? 'YES' : 'NO';
}
