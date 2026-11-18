import {MARKET_WINDOW, PLATFORM_HOSTS, PLATFORM_METRICS} from './rules';
import type {MarketDraft} from './types';

const HANDLE_RE = /^@?[A-Za-z0-9._]{2,30}$/;
const ACCOUNT_RE = /^creator:[A-Za-z0-9._@-]{2,64}$/;

function hostMatches(host: string, allowed: readonly string[]): boolean {
  const h = host.toLowerCase().replace(/^www\.|^m\./, '');
  return allowed.some((a) => h === a || h.endsWith(`.${a}`));
}

/** Returns a list of problems; an empty list means the draft can be published. */
export function validateMarketDraft(d: MarketDraft): string[] {
  const errors: string[] = [];

  if (!PLATFORM_METRICS[d.platform]?.includes(d.metricKey)) {
    errors.push(`${d.platform} does not support the ${d.metricKey} metric.`);
  }

  let url: URL | null = null;
  try {
    url = new URL(d.sourceUrl);
  } catch {
    errors.push('Source URL is not a valid URL.');
  }
  if (url) {
    if (url.protocol !== 'https:') errors.push('Source URL must use https.');
    if (!hostMatches(url.hostname, PLATFORM_HOSTS[d.platform] ?? [])) {
      errors.push(`Source URL host ${url.hostname} does not match ${d.platform}.`);
    }
  }

  if (!HANDLE_RE.test(d.creatorHandle.trim())) errors.push('Creator handle is invalid.');

  if (d.baselineValue < 0n) errors.push('Baseline value cannot be negative.');
  if (d.threshold <= d.baselineValue) {
    errors.push('Threshold must be above the current metric value, or the market is already decided.');
  }

  const openMs = d.closeAt.getTime() - d.opensAt.getTime();
  if (!(openMs >= MARKET_WINDOW.minOpenMs)) errors.push('Market must stay open at least 15 minutes.');
  if (openMs > MARKET_WINDOW.maxOpenMs) errors.push('Market cannot stay open longer than 30 days.');
  const resolveDelay = d.resolveBy.getTime() - d.closeAt.getTime();
  if (resolveDelay < 0) errors.push('Resolve-by must be at or after close.');
  if (resolveDelay > MARKET_WINDOW.maxResolveDelayMs) errors.push('Resolve-by must be within 7 days of close.');

  const seed = d.seed ?? 0n;
  if (seed < 0n) errors.push('Seed cannot be negative.');
  if (d.poolType === 'STANDARD' && seed > 0n) errors.push('Only creator-boosted pools can carry a seed.');
  if (seed > 0n && !d.seedSponsor) errors.push('A seeded pool needs a sponsor to refund on void.');
  if (d.poolType === 'CREATOR_BOOSTED') {
    if (!d.marketCreatorAccount || !ACCOUNT_RE.test(d.marketCreatorAccount)) {
      errors.push('Creator-boosted pools need a market creator account (creator:<handle>).');
    }
    if (!d.postCreatorAccount || !ACCOUNT_RE.test(d.postCreatorAccount)) {
      errors.push('Creator-boosted pools need a post creator account (creator:<handle>).');
    }
  }

  return errors;
}
