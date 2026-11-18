/**
 * Integration tests against a real Postgres. Set TEST_DATABASE_URL to a throwaway database;
 * the `lockin` schema is dropped and recreated from supabase/migrations on every run.
 */
import {readFileSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {afterAll, beforeAll, beforeEach, describe, expect, it} from 'vitest';
import {coins, EngineError} from '@/lib/engine';
import type {MarketDraft} from '@/lib/markets';
import {
  claimDaily,
  closeDuePools,
  createMarket,
  createSql,
  getWallet,
  listMarketViews,
  placeStake,
  postLedger,
  resolveMarket,
  upsertUserByPrivyDid,
  voidMarket,
  type Sql,
} from './index';

const url = process.env.TEST_DATABASE_URL;
const MIGRATIONS = path.resolve(__dirname, '../../supabase/migrations');

describe.skipIf(!url)('db integration', () => {
  let sql: Sql;

  beforeAll(async () => {
    sql = createSql(url!, 60);
  });
  afterAll(async () => {
    await sql?.end();
  });
  beforeEach(async () => {
    await sql.unsafe('drop schema if exists lockin cascade');
    for (const f of readdirSync(MIGRATIONS).sort()) {
      await sql.unsafe(readFileSync(path.join(MIGRATIONS, f), 'utf8'));
    }
  });

  const draft = (over: Partial<MarketDraft> = {}): MarketDraft => ({
    platform: 'TIKTOK',
    sourceUrl: 'https://www.tiktok.com/@creator/video/1',
    creatorHandle: 'creator',
    metricKey: 'VIEWS',
    threshold: 1_000_000n,
    baselineValue: 10_000n,
    opensAt: new Date(Date.now() - 60 * 60_000),
    closeAt: new Date(Date.now() + 60 * 60_000),
    resolveBy: new Date(Date.now() + 2 * 60 * 60_000),
    poolType: 'STANDARD',
    ...over,
  });

  async function fundedUser(name: string, gems = 1000n) {
    const u = await upsertUserByPrivyDid(sql, `did:privy:${name}`);
    await sql.begin((tx) =>
      postLedger(tx, {
        currency: 'GEMS',
        kind: 'TEST_GRANT',
        lines: [
          {account: 'faucet', amount: -coins(gems)},
          {account: `user:${u.id}`, amount: coins(gems)},
        ],
      })
    );
    return u;
  }

  async function expireMarket(marketId: string) {
    await sql`update pools set close_at = now() - interval '1 second' where market_id = ${marketId}`;
  }

  /** Global invariants that must hold after any sequence of operations. */
  async function assertBooksBalance() {
    const [unbalanced] = await sql`
      select count(*)::int as n from (
        select txn_id, currency from ledger_entries group by 1, 2 having sum(amount) <> 0) t`;
    expect(unbalanced.n).toBe(0);
    const drift = await sql`
      select w.user_id from wallets w
      left join (select account, currency, sum(amount) as s from ledger_entries group by 1, 2) l
        on l.account = 'user:' || w.user_id and l.currency = w.currency
      where coalesce(l.s, 0) <> w.balance`;
    expect(drift).toHaveLength(0);
    const pools = await sql`
      select p.id from pools p
      where p.yes_stakes <> coalesce((select sum(amount) from contributions c where c.pool_id = p.id and kind='STAKE' and side='YES'), 0)
         or p.no_stakes  <> coalesce((select sum(amount) from contributions c where c.pool_id = p.id and kind='STAKE' and side='NO'), 0)`;
    expect(pools).toHaveLength(0);
    // Finished pools hold nothing; live pools hold exactly stakes + seed.
    const escrow = await sql`
      select p.id from pools p
      left join (select account, sum(amount) s from ledger_entries group by 1) l on l.account = 'pool:' || p.id
      where coalesce(l.s, 0) <> case when p.status in ('settled','voided') then 0 else p.yes_stakes + p.no_stakes + p.seed end`;
    expect(escrow).toHaveLength(0);
  }

  it('stakes debit the wallet and are idempotent', async () => {
    const u = await fundedUser('a');
    const {poolId} = await createMarket(sql, draft(), null, {publish: true});
    const r1 = await placeStake(sql, {userId: u.id, poolId, side: 'YES', amount: coins(100n), idempotencyKey: 'k1'});
    const r2 = await placeStake(sql, {userId: u.id, poolId, side: 'YES', amount: coins(100n), idempotencyKey: 'k1'});
    expect(r2.duplicate).toBe(true);
    expect(r2.contributionId).toBe(r1.contributionId);
    expect(await getWallet(sql, u.id)).toBe(coins(900n));
    await assertBooksBalance();
  });

  it('rejects insufficient funds and Sweeps without writing anything', async () => {
    const u = await fundedUser('b', 10n);
    const {poolId} = await createMarket(sql, draft(), null, {publish: true});
    await expect(
      placeStake(sql, {userId: u.id, poolId, side: 'NO', amount: coins(11n), idempotencyKey: 'x'})
    ).rejects.toMatchObject({code: 'INSUFFICIENT_FUNDS'});
    await sql`update pools set currency = 'SWEEPS' where id = ${poolId}`;
    await expect(
      placeStake(sql, {userId: u.id, poolId, side: 'NO', amount: coins(1n), idempotencyKey: 'y'})
    ).rejects.toMatchObject({code: 'CURRENCY_DISABLED'});
    const [{n}] = await sql`select count(*)::int as n from contributions`;
    expect(n).toBe(0);
    expect(await getWallet(sql, u.id)).toBe(coins(10n));
  });

  it('accepts no stake once the close time has passed, even before the cron runs', async () => {
    const users = await Promise.all(Array.from({length: 50}, (_, i) => fundedUser(`late${i}`)));
    const {marketId, poolId} = await createMarket(sql, draft(), null, {publish: true});
    await expireMarket(marketId);
    const results = await Promise.allSettled(
      users.map((u, i) => placeStake(sql, {userId: u.id, poolId, side: i % 2 ? 'YES' : 'NO', amount: coins(5n), idempotencyKey: `l${i}`}))
    );
    expect(results.every((r) => r.status === 'rejected' && (r.reason as EngineError).code === 'POOL_CLOSED')).toBe(true);
    const [{n}] = await sql`select count(*)::int as n from contributions`;
    expect(n).toBe(0);
  });

  it('stays consistent when 50 concurrent stakes race the close', async () => {
    const users = await Promise.all(Array.from({length: 50}, (_, i) => fundedUser(`race${i}`)));
    const {marketId, poolId} = await createMarket(sql, draft(), null, {publish: true});
    const stakes = users.map((u, i) =>
      new Promise((r) => setTimeout(r, i * 4)).then(() =>
        placeStake(sql, {userId: u.id, poolId, side: i % 3 ? 'YES' : 'NO', amount: coins(10n), idempotencyKey: `r${i}`})
      )
    );
    const closer = new Promise((r) => setTimeout(r, 100)).then(async () => {
      await expireMarket(marketId);
      return closeDuePools(sql);
    });
    const [results, closed] = await Promise.all([Promise.allSettled(stakes), closer]);
    expect(closed).toContain(poolId);
    const accepted = results.filter((r) => r.status === 'fulfilled').length;
    const rejected = results.filter((r) => r.status === 'rejected');
    for (const r of rejected) {
      expect(['POOL_CLOSED', 'POOL_NOT_OPEN']).toContain(((r as PromiseRejectedResult).reason as EngineError).code);
    }
    const [{n}] = await sql`select count(*)::int as n from contributions where kind = 'STAKE'`;
    expect(n).toBe(accepted);
    expect(accepted).toBeGreaterThan(0);
    expect(rejected.length).toBeGreaterThan(0);
    await assertBooksBalance();
  });

  it('resolves from the final metric value and pays winners exactly', async () => {
    const [a, b, c] = await Promise.all(['ra', 'rb', 'rc'].map((n) => fundedUser(n)));
    const {marketId, poolId} = await createMarket(sql, draft(), null, {publish: true});
    await placeStake(sql, {userId: a.id, poolId, side: 'YES', amount: coins(300n), idempotencyKey: '1'});
    await placeStake(sql, {userId: b.id, poolId, side: 'YES', amount: coins(100n), idempotencyKey: '2'});
    await placeStake(sql, {userId: c.id, poolId, side: 'NO', amount: coins(600n), idempotencyKey: '3'});

    await expect(
      resolveMarket(sql, {marketId, finalValue: 2_000_000n, evidenceUrl: 'https://x.test/e', actorId: a.id})
    ).rejects.toMatchObject({code: 'NOT_CLOSED'});

    await expireMarket(marketId);
    const res = await resolveMarket(sql, {marketId, finalValue: 1_000_000n, evidenceUrl: 'https://x.test/e', actorId: a.id});
    expect(res).toEqual({result: 'SETTLED', outcome: 'YES'});
    // Prize 1000. a: gross 750, 3% fee 22.5 -> net 727.5. b: gross 250 -> net 242.5.
    expect(await getWallet(sql, a.id)).toBe(coins(700n) + 727_500_000n);
    expect(await getWallet(sql, b.id)).toBe(coins(900n) + 242_500_000n);
    expect(await getWallet(sql, c.id)).toBe(coins(400n));
    const [{s}] = await sql`select coalesce(sum(amount),0)::bigint as s from ledger_entries where account = 'protocol'`;
    expect(s).toBe(coins(30n));
    await assertBooksBalance();
    await expect(
      resolveMarket(sql, {marketId, finalValue: 1n, evidenceUrl: 'https://x.test/e', actorId: a.id})
    ).rejects.toMatchObject({code: 'POOL_NOT_SETTLEABLE'});
  });

  it('voids a one-sided pool at resolve and refunds stakes and seed', async () => {
    const a = await fundedUser('va');
    const {marketId, poolId} = await createMarket(
      sql,
      draft({
        poolType: 'CREATOR_BOOSTED',
        seed: coins(50n),
        seedSponsor: 'sponsor:brand',
        marketCreatorAccount: 'creator:maker',
        postCreatorAccount: 'creator:poster',
      }),
      null,
      {publish: true}
    );
    await placeStake(sql, {userId: a.id, poolId, side: 'YES', amount: coins(100n), idempotencyKey: 'v'});
    await expireMarket(marketId);
    const res = await resolveMarket(sql, {marketId, finalValue: 5_000_000n, evidenceUrl: 'https://x.test/e', actorId: a.id});
    expect(res).toEqual({result: 'VOIDED', voidReason: 'ONE_SIDED'});
    expect(await getWallet(sql, a.id)).toBe(coins(1000n));
    const [{s}] = await sql`select coalesce(sum(amount),0)::bigint as s from ledger_entries where account = 'sponsor:brand'`;
    expect(s).toBe(0n);
    await assertBooksBalance();
  });

  it('pays creator fees on boosted pools and voids manually on post removal', async () => {
    const [a, b] = await Promise.all(['ca', 'cb'].map((n) => fundedUser(n)));
    const boosted = {
      poolType: 'CREATOR_BOOSTED' as const,
      marketCreatorAccount: 'creator:maker',
      postCreatorAccount: 'creator:poster',
    };
    const m1 = await createMarket(sql, draft(boosted), null, {publish: true});
    await placeStake(sql, {userId: a.id, poolId: m1.poolId, side: 'YES', amount: coins(100n), idempotencyKey: '1'});
    await placeStake(sql, {userId: b.id, poolId: m1.poolId, side: 'NO', amount: coins(100n), idempotencyKey: '2'});
    await expireMarket(m1.marketId);
    await resolveMarket(sql, {marketId: m1.marketId, finalValue: 0n, evidenceUrl: 'https://x.test/e', actorId: a.id});
    // b wins 200 gross: 3% + 1% + 1% = 10 in fees.
    expect(await getWallet(sql, b.id)).toBe(coins(900n) + coins(190n));
    const fees = await sql`select account, sum(amount)::bigint as s from ledger_entries where account like 'creator:%' group by 1 order by 1`;
    expect(fees.map((f) => [f.account, f.s])).toEqual([['creator:maker', coins(2n)], ['creator:poster', coins(2n)]]);

    const m2 = await createMarket(sql, draft(boosted), null, {publish: true});
    await placeStake(sql, {userId: a.id, poolId: m2.poolId, side: 'YES', amount: coins(40n), idempotencyKey: '3'});
    await voidMarket(sql, {marketId: m2.marketId, reason: 'POST_REMOVED', actorId: a.id});
    expect(await getWallet(sql, a.id)).toBe(coins(900n));
    await assertBooksBalance();
  });

  it('daily claim pays once per day under concurrent requests', async () => {
    const u = await upsertUserByPrivyDid(sql, 'did:privy:claimer');
    const results = await Promise.allSettled(Array.from({length: 10}, () => claimDaily(sql, u.id)));
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(await getWallet(sql, u.id)).toBe(coins(100n));
    await assertBooksBalance();
  });

  it('database refuses unbalanced or edited ledger entries', async () => {
    await expect(
      sql.begin((tx) => tx`insert into ledger_entries (txn_id, account, currency, amount, kind)
                           values (gen_random_uuid(), 'protocol', 'GEMS', 5, 'HACK')`)
    ).rejects.toThrow(/unbalanced/);
    const u = await fundedUser('immut', 1n);
    await expect(sql`update ledger_entries set amount = 999 where account = ${'user:' + u.id}`).rejects.toThrow(/append-only/);
  });

  it('rejects invalid market drafts', async () => {
    await expect(createMarket(sql, draft({threshold: 5n, baselineValue: 10n}), null)).rejects.toMatchObject({
      code: 'VALIDATION',
    });
  });

  it('lists published markets in the screen contract shape', async () => {
    const a = await fundedUser('va');
    const b = await fundedUser('vb');
    const {marketId, poolId} = await createMarket(sql, draft({category: 'Creators'}), null, {publish: true});
    await createMarket(sql, draft({sourceUrl: 'https://www.tiktok.com/@creator/video/2'}), null); // draft: hidden
    await placeStake(sql, {userId: a.id, poolId, side: 'YES', amount: coins(300n), idempotencyKey: 'v1'});
    await placeStake(sql, {userId: b.id, poolId, side: 'NO', amount: coins(100n), idempotencyKey: 'v2'});
    await sql`insert into metric_snapshots (market_id, value, source) values (${marketId}, 250000, 'test')`;

    const views = await listMarketViews(sql);
    expect(views).toHaveLength(1);
    const [v] = views;
    expect(JSON.parse(JSON.stringify(v))).toEqual(v); // plain JSON, no bigint
    expect(v).toMatchObject({
      id: marketId,
      phase: 'OPEN',
      category: 'Creators',
      platformLabel: 'TikTok',
      metric: {label: 'views', currentDisplay: '250K', targetDisplay: '1M', progressPct: 25},
      pool: {totalDisplay: '400', yesPct: 75, noPct: 25, yesMultiplier: '1.33', noMultiplier: '4.00', stakeCount: 2},
    });

    await expireMarket(marketId);
    expect((await listMarketViews(sql))[0].phase).toBe('LOCKED');
  });
});
