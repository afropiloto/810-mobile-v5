import {after} from 'next/server';
import type {AttentionMarket} from '@/lib/parimutuel';
import type {PlatformAdminSettings} from '@/lib/server-store';

/*
 * Durable storage for markets and admin settings (Supabase project of the
 * DEMO_* variables). Without it they live only as long as one server instance.
 */
const SETTINGS_ID = '__settings';

export function isMarketDbConfigured(): boolean {
  return Boolean(
    process.env.DEMO_SUPABASE_URL &&
      process.env.DEMO_SUPABASE_ANON_KEY &&
      process.env.DEMO_DB_SECRET
  );
}

async function rpc(fn: string, body: Record<string, unknown>): Promise<unknown> {
  const key = process.env.DEMO_SUPABASE_ANON_KEY!;
  const res = await fetch(`${process.env.DEMO_SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      apikey: key,
      ...(key.startsWith('eyJ') ? {Authorization: `Bearer ${key}`} : {}),
    },
    body: JSON.stringify({p_secret: process.env.DEMO_DB_SECRET, ...body}),
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`${fn} failed: ${res.status}`);
  const text = await res.text();
  return text ? JSON.parse(text) : null;
}

export async function loadStored(): Promise<{
  markets: {market: AttentionMarket; savedAt: number}[];
  settings?: PlatformAdminSettings;
} | null> {
  if (!isMarketDbConfigured()) return null;
  try {
    const rows = (await rpc('app_kv_list', {})) as {id: string; payload: unknown}[];
    return {
      markets: rows
        .filter((r) => r.id !== SETTINGS_ID)
        .map((r) => {
          const {savedAt = Date.now(), ...market} = r.payload as AttentionMarket & {
            savedAt?: number;
          };
          // Take off the time that passed since it was saved.
          const elapsed = Math.max(0, Math.round((Date.now() - savedAt) / 1000));
          market.closesInSeconds = Math.max(0, market.closesInSeconds - elapsed);
          return {market, savedAt};
        }),
      settings: rows.find((r) => r.id === SETTINGS_ID)?.payload as
        | PlatformAdminSettings
        | undefined,
    };
  } catch (err) {
    console.warn('[market-db] load failed:', err);
    return null;
  }
}

function put(id: string, payload: unknown): Promise<boolean> {
  if (!isMarketDbConfigured()) return Promise.resolve(false);
  const write = rpc('app_kv_put', {p_id: id, p_payload: payload}).then(
    () => true,
    (err) => {
      console.warn('[market-db] save failed:', err);
      return false;
    }
  );
  try {
    after(write); // keep the server alive until the write lands
  } catch {
    // outside a request (background ticker)
  }
  return write;
}

export const storeMarket = (m: AttentionMarket) =>
  put(m.id, {...m, savedAt: Date.now()});
export const storeSettings = (s: PlatformAdminSettings) => put(SETTINGS_ID, s);
