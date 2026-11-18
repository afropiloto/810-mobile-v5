import type {PoolType} from '@/lib/engine';
import {PLATFORM_METRICS, type MarketDraft, type MetricKey, type Platform} from '@/lib/markets';
import {badRequest, str} from '@/lib/http';
import {parseGemsInput} from '@/lib/view/format';

const INT_RE = /^\d{1,15}$/;

export function intField(body: Record<string, unknown>, key: string): bigint {
  const v = String(body[key] ?? '').replace(/[,_\s]/g, '');
  if (!INT_RE.test(v)) badRequest(`${key} must be a whole number.`);
  return BigInt(v);
}

function dateField(body: Record<string, unknown>, key: string): Date {
  const d = new Date(str(body, key));
  if (Number.isNaN(d.getTime())) badRequest(`${key} must be a date and time.`);
  return d;
}

/** Admin "create market" body -> MarketDraft. Business rules are checked later by validateMarketDraft. */
export function parseDraft(body: Record<string, unknown>): MarketDraft {
  const platform = str(body, 'platform') as Platform;
  if (!(platform in PLATFORM_METRICS)) badRequest('Unknown platform.');
  const metricKey = str(body, 'metricKey') as MetricKey;
  const poolType = (str(body, 'poolType', {optional: true}) || 'STANDARD') as PoolType;
  if (poolType !== 'STANDARD' && poolType !== 'CREATOR_BOOSTED') badRequest('Unknown pool type.');

  const seedInput = str(body, 'seedGems', {optional: true});
  const seed = seedInput ? parseGemsInput(seedInput) : 0n;
  if (seed === null) badRequest('Seed must be a Gems amount.');

  const opt = (key: string, max = 200) => str(body, key, {optional: true, max}) || undefined;
  return {
    platform,
    sourceUrl: str(body, 'sourceUrl', {max: 500}),
    creatorHandle: str(body, 'creatorHandle', {max: 40}),
    metricKey,
    threshold: intField(body, 'threshold'),
    baselineValue: intField(body, 'baselineValue'),
    opensAt: body.opensAt ? dateField(body, 'opensAt') : new Date(),
    closeAt: dateField(body, 'closeAt'),
    resolveBy: dateField(body, 'resolveBy'),
    poolType,
    seed,
    seedSponsor: opt('seedSponsor', 64),
    marketCreatorAccount: opt('marketCreatorAccount', 72),
    postCreatorAccount: opt('postCreatorAccount', 72),
    category: opt('category', 40),
    mediaUrl: opt('mediaUrl', 500),
  };
}
