/**
 * Live (database-backed) mode is on only when the demo database env vars exist.
 * Without them the app keeps its original in-memory behaviour.
 */
export function isLiveStoreMode(): boolean {
  return Boolean(
    process.env.DEMO_SUPABASE_URL &&
      process.env.DEMO_SUPABASE_ANON_KEY &&
      process.env.DEMO_DB_SECRET
  );
}

export const MARKETS_PER_DAY = 5;
export const MARKET_DURATION_MS = 24 * 60 * 60 * 1000;
export const TICK_MIN_INTERVAL_MS = 90 * 1000;
