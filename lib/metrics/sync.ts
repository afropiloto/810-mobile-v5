import {EngineError} from '@/lib/engine';
import type {MetricKey, Platform} from '@/lib/markets';
import {addMetricSnapshot, type Sql} from '@/lib/db';
import {READING_MESSAGE, readMetric} from './index';

interface Target {
  id: string;
  platform: Platform;
  source_url: string;
  metric_key: MetricKey;
}

/** Read one market's metric from its platform and store it as a snapshot. Returns the value. */
export async function fetchAndStoreMetric(sql: Sql, marketId: string, actorId: string | null): Promise<bigint> {
  const [m] = await sql<Target[]>`select id, platform, source_url, metric_key from markets where id = ${marketId}`;
  if (!m) throw new EngineError('NOT_FOUND', 'Market not found.');
  const r = await readMetric(m.platform, m.source_url, m.metric_key);
  if (!r.ok) throw new EngineError('VALIDATION', READING_MESSAGE[r.reason]);
  await addMetricSnapshot(sql, {marketId: m.id, value: r.value, source: `${m.platform.toLowerCase()}_api`, actorId});
  return r.value;
}

/**
 * Refresh readings for every published, unfinished market on an automated platform.
 * Failures are counted, not thrown, so one deleted video does not stop the rest.
 */
export async function refreshAutoMetrics(sql: Sql): Promise<{updated: number; failed: {marketId: string; reason: string}[]}> {
  const targets = await sql<Target[]>`
    select m.id, m.platform, m.source_url, m.metric_key
      from markets m join pools p on p.market_id = m.id and p.currency = 'GEMS'
     where m.status = 'published' and m.platform = 'YOUTUBE' and p.status in ('open', 'locked')`;
  let updated = 0;
  const failed: {marketId: string; reason: string}[] = [];
  for (const t of targets) {
    try {
      await fetchAndStoreMetric(sql, t.id, null);
      updated++;
    } catch (e) {
      failed.push({marketId: t.id, reason: e instanceof Error ? e.message : 'error'});
    }
  }
  return {updated, failed};
}
