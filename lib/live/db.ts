import type {PersistedStorePayload} from '../server-store';

interface DbRow {
  version: number;
  payload: PersistedStorePayload | null;
}

async function rpc<T>(fn: string, body: Record<string, unknown>): Promise<T> {
  const url = process.env.DEMO_SUPABASE_URL!;
  const key = process.env.DEMO_SUPABASE_ANON_KEY!;
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    apikey: key,
  };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;
  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    throw new Error(`demo db ${fn} failed: ${res.status}`);
  }
  return (await res.json()) as T;
}

export async function dbGet(): Promise<DbRow> {
  const row = await rpc<DbRow>('demo_state_get', {
    p_secret: process.env.DEMO_DB_SECRET,
  });
  return {version: Number(row.version) || 0, payload: row.payload ?? null};
}

/** Compare-and-swap write. Returns the new version, or null if another writer won. */
export async function dbPut(
  expectedVersion: number,
  payload: PersistedStorePayload
): Promise<number | null> {
  const v = await rpc<number | null>('demo_state_put', {
    p_secret: process.env.DEMO_DB_SECRET,
    p_expected_version: expectedVersion,
    p_payload: payload,
  });
  return v === null || v === undefined ? null : Number(v);
}
