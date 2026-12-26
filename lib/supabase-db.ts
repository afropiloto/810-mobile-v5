import {
  type AttentionMarket,
  type PrivySession,
  type SocialProvider,
  STARTING_ATTN_BALANCE,
  type UserBid,
} from './parimutuel';
import type {PlayerRecord} from './server-store';

interface SupabasePlayerRow {
  player_id: string;
  handle: string;
  handle_lower?: string | null;
  provider: SocialProvider;
  display_name: string;
  email: string | null;
  password_hash?: string | null;
  auth_method: PrivySession['authMethod'] | null;
  external_user_id?: string | null;
  cc_balance: number;
  xp: number | null;
  daily_claimed: boolean;
  last_daily_claim_date: string | null;
  liked_market_ids: string[] | null;
  followed_handles: string[] | null;
  clicked_market_ids?: string[] | null;
  created_at?: string | null;
}

interface SupabaseBidRow {
  id: string;
  player_id: string;
  market_id: string;
  market_question: string;
  creator_handle: string;
  side: 'YES' | 'NO';
  amount: number;
  coin: 'CC';
  entry_multiplier: number;
  created_at: string;
  settled: boolean;
  won: boolean | null;
  payout: number | null;
}

interface SupabaseMarketRow {
  id: string;
  payload: AttentionMarket;
}

function getSupabaseCreds(): {url: string; key: string} | null {
  const url = process.env.SUPABASE_URL?.trim().replace(/\/+$/, '');
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ||
    process.env.SUPABASE_ANON_KEY?.trim();
  if (!url || !key) return null;
  return {url, key};
}

export function isSupabaseDbConfigured(): boolean {
  return Boolean(getSupabaseCreds());
}

function buildHeaders(key: string, prefer?: string): Record<string, string> {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...(prefer ? {Prefer: prefer} : {}),
  };
}

function mapSupabasePlayerRow(
  row: SupabasePlayerRow,
  bids: UserBid[]
): PlayerRecord {
  const isGuest = row.player_id === 'guest';
  return {
    playerId: row.player_id,
    session: isGuest
      ? null
      : {
          id: row.player_id,
          handle: row.handle,
          provider: row.provider,
          displayName: row.display_name,
          ...(row.email ? {email: row.email} : {}),
          ...(row.auth_method ? {authMethod: row.auth_method} : {}),
        },
    account: {
      ccBalance: Number(row.cc_balance ?? STARTING_ATTN_BALANCE),
      dailyClaimed: Boolean(row.daily_claimed),
      xp: Number(row.xp ?? 100),
    },
    ...(row.last_daily_claim_date
      ? {lastDailyClaimDate: row.last_daily_claim_date}
      : {}),
    bids,
    likedMarketIds: Array.isArray(row.liked_market_ids)
      ? row.liked_market_ids
      : [],
    followedHandles: Array.isArray(row.followed_handles)
      ? row.followed_handles
      : [],
    clickedMarketIds: Array.isArray(row.clicked_market_ids)
      ? row.clicked_market_ids
      : [],
    ...(row.password_hash ? {passwordHash: row.password_hash} : {}),
    ...(row.external_user_id ? {externalUserId: row.external_user_id} : {}),
    ...(row.created_at ? {createdAt: row.created_at} : {}),
  };
}

function mapSupabaseBidRow(row: SupabaseBidRow): UserBid {
  return {
    id: row.id,
    marketId: row.market_id,
    marketQuestion: row.market_question,
    creatorHandle: row.creator_handle,
    side: row.side,
    amount: Number(row.amount),
    coin: 'CC',
    entryMultiplier: Number(row.entry_multiplier),
    createdAt: row.created_at,
    settled: Boolean(row.settled),
    ...(row.won !== null ? {won: Boolean(row.won)} : {}),
    ...(row.payout !== null ? {payout: Number(row.payout)} : {}),
  };
}

export async function loadSnapshotFromSupabase(): Promise<{
  players: Record<string, PlayerRecord>;
  markets: AttentionMarket[];
} | null> {
  const creds = getSupabaseCreds();
  if (!creds) return null;

  try {
    const [playersRes, bidsRes, marketsRes] = await Promise.all([
      fetch(`${creds.url}/rest/v1/app_players?select=*`, {
        headers: buildHeaders(creds.key),
        cache: 'no-store',
      }),
      fetch(`${creds.url}/rest/v1/app_bids?select=*&order=updated_at.desc`, {
        headers: buildHeaders(creds.key),
        cache: 'no-store',
      }),
      fetch(`${creds.url}/rest/v1/app_markets?select=id,payload`, {
        headers: buildHeaders(creds.key),
        cache: 'no-store',
      }),
    ]);

    if (!playersRes.ok || !bidsRes.ok || !marketsRes.ok) {
      console.warn('[supabase-db] Snapshot load failed:', {
        players: playersRes.status,
        bids: bidsRes.status,
        markets: marketsRes.status,
      });
      return null;
    }

    const playerRows = (await playersRes.json()) as SupabasePlayerRow[];
    const bidRows = (await bidsRes.json()) as SupabaseBidRow[];
    const marketRows = (await marketsRes.json()) as SupabaseMarketRow[];

    const bidsByPlayer = new Map<string, UserBid[]>();
    for (const row of bidRows) {
      const list = bidsByPlayer.get(row.player_id) ?? [];
      list.push(mapSupabaseBidRow(row));
      bidsByPlayer.set(row.player_id, list);
    }

    const players: Record<string, PlayerRecord> = {};
    for (const row of playerRows) {
      players[row.player_id] = mapSupabasePlayerRow(
        row,
        bidsByPlayer.get(row.player_id) ?? []
      );
    }

    const markets = marketRows
      .map((r) => r.payload)
      .filter((m): m is AttentionMarket => Boolean(m && typeof m.id === 'string'));

    return {players, markets};
  } catch (err) {
    console.warn('[supabase-db] Snapshot load error:', err);
    return null;
  }
}

export async function findPlayerByEmailInSupabase(
  email: string
): Promise<PlayerRecord | null> {
  const creds = getSupabaseCreds();
  if (!creds || !email.trim()) return null;
  const normalized = email.trim().toLowerCase();

  try {
    const res = await fetch(
      `${creds.url}/rest/v1/app_players?email=eq.${encodeURIComponent(normalized)}&limit=1`,
      {
        headers: buildHeaders(creds.key),
        cache: 'no-store',
      }
    );
    if (!res.ok) return null;
    const rows = (await res.json()) as SupabasePlayerRow[];
    const row = rows[0];
    if (!row) return null;

    const bidsRes = await fetch(
      `${creds.url}/rest/v1/app_bids?player_id=eq.${encodeURIComponent(row.player_id)}&order=updated_at.desc`,
      {
        headers: buildHeaders(creds.key),
        cache: 'no-store',
      }
    );
    const bids = bidsRes.ok
      ? ((await bidsRes.json()) as SupabaseBidRow[]).map(mapSupabaseBidRow)
      : [];
    return mapSupabasePlayerRow(row, bids);
  } catch {
    return null;
  }
}

export async function syncPlayerToSupabase(player: PlayerRecord): Promise<void> {
  const creds = getSupabaseCreds();
  if (!creds || player.playerId === 'guest') return;

  try {
    const handle = player.session?.handle ?? '@guest.810';
    const playerPayload = {
      player_id: player.playerId,
      handle,
      handle_lower: handle.toLowerCase(),
      provider: player.session?.provider ?? 'Email',
      display_name: player.session?.displayName ?? 'Guest',
      email: player.session?.email?.trim().toLowerCase() ?? null,
      ...(player.passwordHash ? {password_hash: player.passwordHash} : {}),
      auth_method: player.session?.authMethod ?? null,
      ...(player.externalUserId ? {external_user_id: player.externalUserId} : {}),
      cc_balance: Math.round(player.account.ccBalance),
      xp: Math.round(player.account.xp ?? 0),
      daily_claimed: player.account.dailyClaimed,
      last_daily_claim_date: player.lastDailyClaimDate ?? null,
      liked_market_ids: player.likedMarketIds ?? [],
      followed_handles: player.followedHandles ?? [],
      clicked_market_ids: player.clickedMarketIds ?? [],
      updated_at: new Date().toISOString(),
    };

    const playerRes = await fetch(`${creds.url}/rest/v1/app_players`, {
      method: 'POST',
      headers: buildHeaders(creds.key, 'resolution=merge-duplicates,return=minimal'),
      body: JSON.stringify(playerPayload),
    });
    if (!playerRes.ok) {
      console.warn('[supabase-db] Failed syncing player:', playerRes.status);
    }

    if (player.bids.length > 0) {
      const bidRows = player.bids.map((b) => ({
        id: b.id,
        player_id: player.playerId,
        market_id: b.marketId,
        market_question: b.marketQuestion,
        creator_handle: b.creatorHandle,
        side: b.side,
        amount: Math.round(b.amount),
        coin: 'CC',
        entry_multiplier: b.entryMultiplier,
        created_at: b.createdAt,
        settled: b.settled,
        won: typeof b.won === 'boolean' ? b.won : null,
        payout: typeof b.payout === 'number' ? Math.round(b.payout) : null,
        updated_at: new Date().toISOString(),
      }));

      const bidsRes = await fetch(`${creds.url}/rest/v1/app_bids`, {
        method: 'POST',
        headers: buildHeaders(creds.key, 'resolution=merge-duplicates,return=minimal'),
        body: JSON.stringify(bidRows),
      });
      if (!bidsRes.ok) {
        console.warn('[supabase-db] Failed syncing bids:', bidsRes.status);
      }
    }
  } catch (err) {
    console.warn('[supabase-db] Player sync error:', err);
  }
}

export async function deletePlayerFromSupabase(playerId: string): Promise<void> {
  const creds = getSupabaseCreds();
  if (!creds || playerId === 'guest') return;

  try {
    const res = await fetch(
      `${creds.url}/rest/v1/app_players?player_id=eq.${encodeURIComponent(playerId)}`,
      {
        method: 'DELETE',
        headers: buildHeaders(creds.key),
      }
    );
    if (!res.ok) {
      console.warn('[supabase-db] Failed deleting player:', res.status);
    }
  } catch (err) {
    console.warn('[supabase-db] Player delete error:', err);
  }
}

export async function loadMarketsFromSupabase(): Promise<AttentionMarket[]> {
  const creds = getSupabaseCreds();
  if (!creds) return [];
  try {
    const res = await fetch(`${creds.url}/rest/v1/app_markets?select=id,payload`, {
      headers: buildHeaders(creds.key),
      cache: 'no-store',
    });
    if (!res.ok) return [];
    const rows = (await res.json()) as SupabaseMarketRow[];
    return rows
      .map((r) => r.payload)
      .filter((m): m is AttentionMarket => Boolean(m && typeof m.id === 'string'));
  } catch {
    return [];
  }
}

export async function syncMarketToSupabase(
  market: AttentionMarket
): Promise<void> {
  const creds = getSupabaseCreds();
  if (!creds) return;

  try {
    const res = await fetch(`${creds.url}/rest/v1/app_markets`, {
      method: 'POST',
      headers: buildHeaders(creds.key, 'resolution=merge-duplicates,return=minimal'),
      body: JSON.stringify({
        id: market.id,
        payload: market,
        updated_at: new Date().toISOString(),
      }),
    });
    if (!res.ok) {
      console.warn('[supabase-db] Failed syncing market:', res.status);
    }
  } catch (err) {
    console.warn('[supabase-db] Market sync error:', err);
  }
}
