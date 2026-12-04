import {
  consumeDirty,
  exportStorePayload,
  importStorePayload,
  refreshMarketClocks,
} from '../server-store';
import {isLiveStoreMode} from './config';
import {dbGet, dbPut} from './db';
import {syncMarketsFromFile, tickMarkets} from './scheduler';

// One instance can serve several requests at once, but the in-memory store is a
// single shared object. Run the load -> mutate -> save sections one at a time so
// interleaved requests can't overwrite each other's state. Separate instances are
// protected by the database version check below.
let queue: Promise<unknown> = Promise.resolve();

export function withLiveStore<T>(
  fn: () => Promise<T> | T,
  opts?: {tick?: boolean}
): Promise<T> {
  if (!isLiveStoreMode()) return Promise.resolve().then(fn);
  const run = queue.then(() => runWithState(fn, opts));
  queue = run.catch(() => undefined);
  return run;
}

/**
 * Serverless-safe state access. Loads the shared state from the database, runs `fn`
 * (which uses the normal synchronous store functions), then writes back with an
 * optimistic version check. On a write conflict the whole thing is re-run on fresh
 * state. Outside live mode it just calls `fn`.
 */
async function runWithState<T>(
  fn: () => Promise<T> | T,
  opts?: {tick?: boolean}
): Promise<T> {

  for (let attempt = 0; attempt < 5; attempt++) {
    const row = await dbGet();
    importStorePayload(row.payload);
    refreshMarketClocks(Date.now());
    if (opts?.tick !== false) {
      try {
        syncMarketsFromFile();
        await tickMarkets();
      } catch (err) {
        // A failed refresh must never block users, but do leave a trace.
        console.error('[live] tickMarkets failed:', err instanceof Error ? err.stack : err);
      }
    }
    const result = await fn();
    if (!consumeDirty()) return result;
    const next = await dbPut(row.version, exportStorePayload());
    if (next !== null) return result;
  }
  throw new Error('State conflict after retries');
}
