import type {Sql} from './client';

export interface UserRow {
  id: string;
  privy_did: string;
  handle: string | null;
  display_name: string | null;
}

export async function upsertUserByPrivyDid(
  sql: Sql,
  privyDid: string,
  profile: {handle?: string | null; displayName?: string | null} = {}
): Promise<UserRow> {
  const [row] = await sql<UserRow[]>`
    insert into users (privy_did, handle, display_name)
    values (${privyDid}, ${profile.handle ?? null}, ${profile.displayName ?? null})
    on conflict (privy_did) do update
      set display_name = coalesce(excluded.display_name, users.display_name)
    returning id, privy_did, handle, display_name`;
  return row;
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
