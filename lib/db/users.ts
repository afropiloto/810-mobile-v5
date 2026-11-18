import {EngineError} from '@/lib/engine';
import type {Sql} from './client';

export interface UserRow {
  id: string;
  privy_did: string;
  handle: string | null;
  display_name: string | null;
  deleted_at: Date | null;
}

/** 3-20 chars: lowercase letters, digits, underscore. Stored without the leading @. */
export const HANDLE_RE = /^[a-z0-9_]{3,20}$/;

/**
 * Find or create the user for a Privy DID. New users get a default handle
 * ("fan_" + 8 hex chars derived from the DID) they can change later.
 */
export async function upsertUserByPrivyDid(
  sql: Sql,
  privyDid: string,
  profile: {displayName?: string | null} = {}
): Promise<UserRow> {
  const [row] = await sql<UserRow[]>`
    insert into users (privy_did, handle, display_name)
    values (${privyDid}, 'fan_' || substr(md5(${privyDid}), 1, 8), ${profile.displayName ?? null})
    on conflict (privy_did) do update
      set display_name = coalesce(excluded.display_name, users.display_name)
    returning id, privy_did, handle, display_name, deleted_at`;
  return row;
}

export async function setHandle(sql: Sql, userId: string, raw: string): Promise<string> {
  const handle = raw.trim().replace(/^@/, '').toLowerCase();
  if (!HANDLE_RE.test(handle)) {
    throw new EngineError('VALIDATION', 'Handles are 3-20 characters: letters, numbers and _.');
  }
  const rows = await sql`
    update users set handle = ${handle}
     where id = ${userId}
       and not exists (select 1 from users where handle = ${handle} and id <> ${userId})
    returning id`;
  if (rows.length === 0) throw new EngineError('VALIDATION', 'That handle is taken.');
  return handle;
}

/**
 * Delete an account: personal fields are erased and the account can no longer sign in.
 * Ledger, stakes and payouts stay (they are the books of record), linked only to the
 * anonymous user id. Remaining Gems are play money and are forfeited.
 */
export async function deleteAccount(sql: Sql, userId: string): Promise<void> {
  await sql`
    update users
       set deleted_at = now(), handle = null, display_name = null,
           privy_did = 'deleted:' || id::text
     where id = ${userId} and deleted_at is null`;
}

export async function getWallet(sql: Sql, userId: string, currency = 'GEMS'): Promise<bigint> {
  const [row] = await sql<{balance: bigint}[]>`
    select balance from wallets where user_id = ${userId} and currency = ${currency}`;
  return row?.balance ?? 0n;
}

export async function isAdmin(sql: Sql, userId: string, minRole: 'viewer' | 'operator' | 'superadmin' = 'operator') {
  const order = {viewer: 1, operator: 2, superadmin: 3};
  const [row] = await sql<{role: keyof typeof order}[]>`select role from admin_users where user_id = ${userId}`;
  return !!row && order[row.role] >= order[minRole];
}
