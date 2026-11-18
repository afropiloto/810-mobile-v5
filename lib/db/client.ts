import postgres from 'postgres';

export type Sql = postgres.Sql<{bigint: bigint}>;
export type Tx = postgres.TransactionSql<{bigint: bigint}>;

let shared: Sql | null = null;

/**
 * Server-only Postgres connection. BIGINT columns come back as `bigint`.
 * `prepare: false` keeps it compatible with Supabase's transaction pooler.
 */
export function createSql(url: string, max = 5): Sql {
  return postgres(url, {
    max,
    prepare: false,
    types: {bigint: postgres.BigInt},
    connection: {search_path: 'lockin'},
  }) as unknown as Sql;
}

export function db(): Sql {
  if (!shared) {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error('DATABASE_URL is not set');
    shared = createSql(url);
  }
  return shared;
}
