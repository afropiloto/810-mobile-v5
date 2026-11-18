/**
 * API route tests against a real Postgres, with real ES256 token verification.
 * A throwaway key pair stands in for Privy's: tokens are signed here and verified by lib/auth.
 */
import {readFileSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {SignJWT, exportSPKI, generateKeyPair, type CryptoKey} from 'jose';
import {afterAll, beforeAll, beforeEach, describe, expect, it, vi} from 'vitest';
import {coins} from '@/lib/engine';
import {createMarket, createSql, db, postLedger, type Sql} from '@/lib/db';
import type {LeaderboardView, MarketView, MeView, PositionView} from '@/lib/view/types';

const url = process.env.TEST_DATABASE_URL;
const MIGRATIONS = path.resolve(__dirname, '../supabase/migrations');
const APP_ID = 'test-app-id';

describe.skipIf(!url)('api integration', () => {
  let sql: Sql;
  let privateKey: CryptoKey;
  let routes: {
    markets: typeof import('@/app/api/markets/route');
    me: typeof import('@/app/api/me/route');
    positions: typeof import('@/app/api/me/positions/route');
    daily: typeof import('@/app/api/me/daily-claim/route');
    stakes: typeof import('@/app/api/stakes/route');
    leaderboard: typeof import('@/app/api/leaderboard/route');
    cron: typeof import('@/app/api/cron/close/route');
    adminMarkets: typeof import('@/app/api/admin/markets/route');
    adminAction: typeof import('@/app/api/admin/markets/[id]/[action]/route');
    adminFees: typeof import('@/app/api/admin/fees/route');
    adminAudit: typeof import('@/app/api/admin/audit/route');
    v1List: typeof import('@/app/api/v1/markets/route');
    v1Quote: typeof import('@/app/api/v1/markets/[id]/quote/route');
    mcp: typeof import('@/app/api/mcp/route');
  };

  beforeAll(async () => {
    const pair = await generateKeyPair('ES256', {extractable: true});
    privateKey = pair.privateKey;
    process.env.DATABASE_URL = url;
    process.env.CRON_SECRET = 'cron-test-secret';
    process.env.NEXT_PUBLIC_PRIVY_APP_ID = APP_ID;
    process.env.PRIVY_VERIFICATION_KEY = await exportSPKI(pair.publicKey);
    sql = createSql(url!, 5);
    routes = {
      markets: await import('@/app/api/markets/route'),
      me: await import('@/app/api/me/route'),
      positions: await import('@/app/api/me/positions/route'),
      daily: await import('@/app/api/me/daily-claim/route'),
      stakes: await import('@/app/api/stakes/route'),
      leaderboard: await import('@/app/api/leaderboard/route'),
      cron: await import('@/app/api/cron/close/route'),
      adminMarkets: await import('@/app/api/admin/markets/route'),
      adminAction: await import('@/app/api/admin/markets/[id]/[action]/route'),
      adminFees: await import('@/app/api/admin/fees/route'),
      adminAudit: await import('@/app/api/admin/audit/route'),
      v1List: await import('@/app/api/v1/markets/route'),
      v1Quote: await import('@/app/api/v1/markets/[id]/quote/route'),
      mcp: await import('@/app/api/mcp/route'),
    };
  });
  afterAll(async () => {
    await sql?.end();
    await db().end();
  });
  beforeEach(async () => {
    await sql.unsafe('drop schema if exists lockin cascade');
    for (const f of readdirSync(MIGRATIONS).sort()) await sql.unsafe(readFileSync(path.join(MIGRATIONS, f), 'utf8'));
  });

  const token = (did: string, opts: {aud?: string; exp?: string; key?: CryptoKey} = {}) =>
    new SignJWT({sid: 'sess'})
      .setProtectedHeader({alg: 'ES256'})
      .setIssuer('privy.io')
      .setAudience(opts.aud ?? APP_ID)
      .setSubject(did)
      .setIssuedAt()
      .setExpirationTime(opts.exp ?? '1h')
      .sign(opts.key ?? privateKey);

  const req = async (method: string, body?: unknown, did?: string, rawToken?: string) => {
    const headers: Record<string, string> = {'content-type': 'application/json'};
    const t = rawToken ?? (did ? await token(did) : null);
    if (t) headers.authorization = `Bearer ${t}`;
    return new Request('http://test/api', {method, headers, body: body === undefined ? undefined : JSON.stringify(body)});
  };

  const json = async <T>(res: Response) => ({status: res.status, body: (await res.json()) as T});

  async function openMarket() {
    const h = (n: number) => new Date(Date.now() + n * 3_600_000);
    return createMarket(
      sql,
      {
        platform: 'TIKTOK',
        sourceUrl: 'https://www.tiktok.com/@creator/video/1',
        creatorHandle: 'creator',
        metricKey: 'VIEWS',
        threshold: 1_000_000n,
        baselineValue: 1_000n,
        opensAt: h(-1),
        closeAt: h(2),
        resolveBy: h(3),
        poolType: 'STANDARD',
      },
      null,
      {publish: true}
    );
  }

  it('rejects missing, forged, expired and wrong-app tokens', async () => {
    const {privateKey: otherKey} = await generateKeyPair('ES256');
    expect((await routes.me.GET(await req('GET'))).status).toBe(401);
    expect((await routes.me.GET(await req('GET', undefined, undefined, 'not-a-jwt'))).status).toBe(401);
    expect((await routes.me.GET(await req('GET', undefined, undefined, await token('did:x', {key: otherKey})))).status).toBe(401);
    expect((await routes.me.GET(await req('GET', undefined, undefined, await token('did:x', {aud: 'other-app'})))).status).toBe(401);
    expect((await routes.me.GET(await req('GET', undefined, undefined, await token('did:x', {exp: '1s ago'})))).status).toBe(401);
    const [{n}] = await sql`select count(*)::int as n from lockin.users`;
    expect(n).toBe(0);
  });

  it('creates the user on first sign-in, claims daily Gems once, stakes, and lists positions', async () => {
    const {marketId} = await openMarket();

    const me1 = await json<{me: MeView}>(await routes.me.GET(await req('GET', undefined, 'did:privy:alice')));
    expect(me1.status).toBe(200);
    expect(me1.body.me).toMatchObject({signedIn: true, gemsDisplay: '0', daily: {available: true, streak: 0, nextAmountDisplay: '100'}});
    expect(me1.body.me.handle).toMatch(/^fan_[0-9a-f]{8}$/);

    const claim = await json<{me: MeView; claimed: string}>(await routes.daily.POST(await req('POST', undefined, 'did:privy:alice')));
    expect(claim.body).toMatchObject({claimed: '100', me: {gemsDisplay: '100', daily: {available: false, streak: 1, nextAmountDisplay: '110'}}});
    const again = await json<{error: {code: string}}>(await routes.daily.POST(await req('POST', undefined, 'did:privy:alice')));
    expect(again).toMatchObject({status: 409, body: {error: {code: 'ALREADY_CLAIMED'}}});

    const stake = {marketId, side: 'YES', amount: '40', idempotencyKey: 'k-1'};
    const s1 = await json<{me: MeView; market: MarketView}>(await routes.stakes.POST(await req('POST', stake, 'did:privy:alice')));
    expect(s1.status).toBe(200);
    expect(s1.body.me.gemsDisplay).toBe('60');
    expect(s1.body.market.pool).toMatchObject({totalDisplay: '40', stakeCount: 1});
    // Same idempotency key: no second debit.
    const s2 = await json<{me: MeView}>(await routes.stakes.POST(await req('POST', stake, 'did:privy:alice')));
    expect(s2.body.me.gemsDisplay).toBe('60');

    const pos = await json<{positions: PositionView[]}>(await routes.positions.GET(await req('GET', undefined, 'did:privy:alice')));
    expect(pos.body.positions).toHaveLength(1);
    expect(pos.body.positions[0]).toMatchObject({marketId, side: 'YES', stakeDisplay: '40', status: 'LIVE', payoutDisplay: '40'});
  });

  it('validates stake input and balance', async () => {
    const {marketId} = await openMarket();
    const bad = async (body: unknown) => (await routes.stakes.POST(await req('POST', body, 'did:privy:bob'))).status;
    expect(await bad({marketId, side: 'MAYBE', amount: '1', idempotencyKey: 'a'})).toBe(400);
    expect(await bad({marketId, side: 'YES', amount: '-1', idempotencyKey: 'b'})).toBe(400);
    expect(await bad({marketId, side: 'YES', amount: '1e9', idempotencyKey: 'c'})).toBe(400);
    expect(await bad({marketId: 'nope', side: 'YES', amount: '1', idempotencyKey: 'd'})).toBe(400);
    expect(await bad({marketId: '00000000-0000-0000-0000-000000000000', side: 'YES', amount: '1', idempotencyKey: 'e'})).toBe(404);
    const broke = await json<{error: {message: string}}>(
      await routes.stakes.POST(await req('POST', {marketId, side: 'YES', amount: '5', idempotencyKey: 'f'}, 'did:privy:bob'))
    );
    expect(broke).toMatchObject({status: 400, body: {error: {message: 'Not enough Gems.'}}});
  });

  it('changes handle with validation and uniqueness', async () => {
    const patch = async (did: string, handle: string) => routes.me.PATCH(await req('PATCH', {handle}, did));
    const ok = await json<{me: MeView}>(await patch('did:privy:carol', '@Carol_810'));
    expect(ok.body.me.handle).toBe('carol_810');
    expect((await patch('did:privy:dave', 'carol_810')).status).toBe(400);
    expect((await patch('did:privy:dave', 'no spaces')).status).toBe(400);
  });

  it('deletes the account: personal data erased, token no longer works', async () => {
    await routes.me.GET(await req('GET', undefined, 'did:privy:erin'));
    expect((await routes.me.DELETE(await req('DELETE', undefined, 'did:privy:erin'))).status).toBe(200);
    const [u] = await sql`select handle, privy_did, deleted_at from lockin.users`;
    expect(u.handle).toBeNull();
    expect(u.privy_did).toMatch(/^deleted:/);
    expect(u.deleted_at).not.toBeNull();
    // Signing in again with the same Privy account starts a fresh, empty account.
    const again = await json<{me: MeView}>(await routes.me.GET(await req('GET', undefined, 'did:privy:erin')));
    expect(again.body.me.gemsDisplay).toBe('0');
  });

  it('ranks the leaderboard from settled pools only', async () => {
    const empty = await json<LeaderboardView>(await routes.leaderboard.GET(await req('GET')));
    expect(empty.body).toEqual({top: [], bottom: []});

    const {marketId} = await openMarket();
    for (const [did, side] of [['did:privy:win', 'YES'], ['did:privy:lose', 'NO']] as const) {
      const r = await json<{me: MeView}>(await routes.me.GET(await req('GET', undefined, did)));
      const [{id}] = await sql`select id from lockin.users where handle = ${r.body.me.handle}`;
      await sql.begin((tx) =>
        postLedger(tx, {currency: 'GEMS', kind: 'TEST_GRANT', lines: [{account: 'faucet', amount: -coins(100n)}, {account: `user:${id}`, amount: coins(100n)}]})
      );
      await routes.stakes.POST(await req('POST', {marketId, side, amount: '100', idempotencyKey: did}, did));
    }
    const {resolveMarket} = await import('@/lib/db');
    await sql`update lockin.pools set close_at = now() - interval '1 second'`;
    const [admin] = await sql`insert into lockin.users (privy_did) values ('did:admin') returning id`;
    await resolveMarket(sql, {marketId, finalValue: 2_000_000n, evidenceUrl: 'https://example.com/e', actorId: admin.id});

    const board = await json<LeaderboardView>(await routes.leaderboard.GET(await req('GET', undefined, 'did:privy:win')));
    // Winner: prize 200, gross 200, 3% protocol fee = 6 -> net 194, profit +94.
    expect(board.body.top).toEqual([expect.objectContaining({rank: 1, netDisplay: '+94', winRatePct: 100, isYou: true})]);
    expect(board.body.bottom).toEqual([expect.objectContaining({rank: 1, netDisplay: '-100', winRatePct: 0, isYou: false})]);
  });

  it('cron close needs the secret and locks only due pools', async () => {
    const {marketId} = await openMarket();
    await openMarket();
    await sql`update lockin.pools set close_at = now() - interval '1 second' where market_id = ${marketId}`;
    const call = (auth?: string) =>
      routes.cron.GET(new Request('http://test/api/cron/close', {headers: auth ? {authorization: auth} : {}}));
    expect((await call()).status).toBe(401);
    expect((await call('Bearer wrong')).status).toBe(401);
    const ok = await json<{closed: number}>(await call('Bearer cron-test-secret'));
    expect(ok.body.closed).toBe(1);
    const statuses = await sql`select status from lockin.pools order by status`;
    expect(statuses.map((r) => r.status)).toEqual(['locked', 'open']);
  });

  it('admin: role checks, create, metric, resolve, void, fees, audit', async () => {
    const makeAdmin = async (did: string, role: string) => {
      await routes.me.GET(await req('GET', undefined, did));
      await sql`insert into lockin.admin_users (user_id, role) select id, ${role} from lockin.users where privy_did = ${did}`;
    };
    await makeAdmin('did:privy:op', 'operator');
    await makeAdmin('did:privy:root', 'superadmin');
    const action = async (id: string, act: string, body: unknown, did = 'did:privy:op') =>
      routes.adminAction.POST(await req('POST', body, did), {params: Promise.resolve({id, action: act})});

    expect((await routes.adminMarkets.GET(await req('GET', undefined, 'did:privy:nobody'))).status).toBe(403);
    const meOp = await json<{me: MeView}>(await routes.me.GET(await req('GET', undefined, 'did:privy:op')));
    const meNobody = await json<{me: MeView}>(await routes.me.GET(await req('GET', undefined, 'did:privy:nobody')));
    expect([meOp.body.me.isAdmin, meNobody.body.me.isAdmin]).toEqual([true, false]);
    expect((await routes.adminMarkets.GET(await req('GET'))).status).toBe(401);

    const h = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();
    const draft = {
      platform: 'TIKTOK', metricKey: 'VIEWS', sourceUrl: 'https://www.tiktok.com/@c/video/9', creatorHandle: '@creator9',
      threshold: '1,000,000', baselineValue: '5000', closeAt: h(1), resolveBy: h(2),
    };
    const bad = await json<{error: {message: string}}>(
      await routes.adminMarkets.POST(await req('POST', {...draft, sourceUrl: 'https://evil.example/x'}, 'did:privy:op'))
    );
    expect(bad.status).toBe(400);
    expect(bad.body.error.message).toMatch(/does not match TIKTOK/);

    const created = await json<{marketId: string}>(await routes.adminMarkets.POST(await req('POST', draft, 'did:privy:op')));
    expect(created.status).toBe(201);
    const id = created.body.marketId;
    expect((await json<{markets: MarketView[]}>(await routes.markets.GET())).body.markets).toHaveLength(0); // draft hidden
    expect((await action(id, 'publish', undefined)).status).toBe(200);
    expect((await action(id, 'metric', {value: '250000'})).status).toBe(200);
    const pub = (await json<{markets: MarketView[]}>(await routes.markets.GET())).body.markets[0];
    expect(pub.metric.currentDisplay).toBe('250K');

    // Cannot resolve before close; cannot pick a side.
    expect((await action(id, 'resolve', {finalValue: '2000000', evidenceUrl: 'https://e.example/1'})).status).toBe(409);
    await sql`update lockin.pools set close_at = now() - interval '1 second'`;
    const res = await json<{result: string; voidReason?: string}>(
      await action(id, 'resolve', {finalValue: '2000000', evidenceUrl: 'https://e.example/1', outcome: 'NO'})
    );
    expect(res.body).toMatchObject({result: 'VOIDED', voidReason: 'ZERO_VOLUME'});

    // Void path on a second market.
    const second = await json<{marketId: string}>(await routes.adminMarkets.POST(await req('POST', {...draft, publish: true}, 'did:privy:op')));
    expect((await action(second.body.marketId, 'void', {reason: 'NOPE', note: 'x'})).status).toBe(400);
    expect((await action(second.body.marketId, 'void', {reason: 'POST_REMOVED', note: 'deleted by creator'})).status).toBe(200);

    // Fees: superadmin only, validated.
    const fees = {protocolBps: '250', marketCreatorBps: '100', postCreatorBps: '100'};
    expect((await routes.adminFees.POST(await req('POST', fees, 'did:privy:op'))).status).toBe(403);
    expect((await routes.adminFees.POST(await req('POST', {...fees, protocolBps: '9900'}, 'did:privy:root'))).status).toBe(400);
    const ok = await json<{rates: typeof fees}>(await routes.adminFees.POST(await req('POST', fees, 'did:privy:root')));
    expect(ok.body.rates).toEqual(fees);

    const log = await json<{entries: {action: string}[]}>(await routes.adminAudit.GET(await req('GET', undefined, 'did:privy:op')));
    expect(log.body.entries.map((e) => e.action)).toEqual(
      expect.arrayContaining(['market.create', 'market.publish', 'metric.snapshot', 'market.void', 'fees.update'])
    );
  });

  it('public v1 API: list, quote, errors with CORS', async () => {
    const {marketId} = await openMarket();
    await routes.daily.POST(await req('POST', undefined, 'did:privy:v1'));
    await routes.stakes.POST(await req('POST', {marketId, side: 'YES', amount: '100', idempotencyKey: 'v1'}, 'did:privy:v1'));

    const list = await routes.v1List.GET(new Request('http://test/api/v1/markets?status=open'));
    expect(list.headers.get('access-control-allow-origin')).toBe('*');
    const {markets} = (await list.json()) as {markets: {id: string; pool: Record<string, unknown>}[]};
    expect(markets[0]).toMatchObject({id: marketId, pool: {yesStakes: '100000000', noStakes: '0', unit: 'micro-gems', yesProbabilityBps: 10000}});

    const quote = async (qs: string) =>
      routes.v1Quote.GET(new Request(`http://test/api/v1/markets/${marketId}/quote?${qs}`), {params: Promise.resolve({id: marketId})});
    const q = (await (await quote('side=NO&amount=100')).json()) as {quote: Record<string, unknown>};
    // prize 200, NO side 100 -> gross 200, 3% fee 6 -> net 194
    expect(q.quote).toMatchObject({estimatedGross: '200000000', estimatedFees: '6000000', estimatedNet: '194000000', multiplierAfterFees: '1.94'});
    const badQ = await quote('side=NO&amount=-5');
    expect(badQ.status).toBe(400);
    expect(badQ.headers.get('access-control-allow-origin')).toBe('*');
    expect((await routes.v1List.GET(new Request('http://test/api/v1/markets?status=weird'))).status).toBe(400);
  });

  it('MCP server: lists tools and answers read-only calls', async () => {
    const {Client} = await import('@modelcontextprotocol/sdk/client/index.js');
    const {StreamableHTTPClientTransport} = await import('@modelcontextprotocol/sdk/client/streamableHttp.js');
    const {marketId} = await openMarket();
    await sql`insert into lockin.metric_snapshots (market_id, value, source) values (${marketId}, 420000, 'test')`;

    const client = new Client({name: 'test', version: '1.0.0'});
    const transport = new StreamableHTTPClientTransport(new URL('http://test/api/mcp'), {
      fetch: async (input, init) => routes.mcp.POST(new Request(input, init)),
    });
    await client.connect(transport);

    const tools = (await client.listTools()).tools.map((t) => t.name).sort();
    expect(tools).toEqual(['get_market', 'get_market_metrics', 'get_quote', 'list_markets']);

    const listed = await client.callTool({name: 'list_markets', arguments: {status: 'open'}});
    expect((listed.structuredContent as {markets: {id: string}[]}).markets[0].id).toBe(marketId);

    const metrics = await client.callTool({name: 'get_market_metrics', arguments: {market_id: marketId}});
    expect((metrics.structuredContent as {points: {value: string}[]}).points[0].value).toBe('420000');

    const quote = await client.callTool({name: 'get_quote', arguments: {market_id: marketId, side: 'YES', amount_gems: '10'}});
    expect((quote.structuredContent as {quote: {awaitingCounterparty: boolean}}).quote.awaitingCounterparty).toBe(true);

    const missing = await client.callTool({name: 'get_market', arguments: {market_id: '00000000-0000-4000-8000-000000000000'}});
    expect(missing.isError).toBe(true);
    await client.close();
  });

  it('YouTube: admin fetch stores a live reading; daily job refreshes open YouTube markets', async () => {
    await routes.me.GET(await req('GET', undefined, 'did:privy:yt'));
    await sql`insert into lockin.admin_users (user_id, role) select id, 'operator' from lockin.users where privy_did = 'did:privy:yt'`;
    const h = (n: number) => new Date(Date.now() + n * 3_600_000).toISOString();
    const created = await json<{marketId: string}>(
      await routes.adminMarkets.POST(
        await req('POST', {
          platform: 'YOUTUBE', metricKey: 'VIEWS', sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          creatorHandle: '@rick', threshold: '2000000000', baselineValue: '1800000000', closeAt: h(1), resolveBy: h(2), publish: true,
        }, 'did:privy:yt')
      )
    );
    const id = created.body.marketId;

    process.env.YOUTUBE_API_KEY = 'test-key';
    let views = '1838389480';
    const realFetch = globalThis.fetch;
    vi.stubGlobal('fetch', async (input: RequestInfo | URL, init?: RequestInit) =>
      String(input).startsWith('https://www.googleapis.com/youtube/v3/videos')
        ? new Response(JSON.stringify({items: [{statistics: {viewCount: views}}]}))
        : realFetch(input, init)
    );
    try {
      const r = await json<{value: string}>(
        await routes.adminAction.POST(await req('POST', undefined, 'did:privy:yt'), {params: Promise.resolve({id, action: 'fetch'})})
      );
      expect(r).toMatchObject({status: 200, body: {value: '1838389480'}});

      views = '1900000000';
      const cron = await json<{metrics: {updated: number}}>(
        await routes.cron.GET(new Request('http://test/api/cron/close', {headers: {authorization: 'Bearer cron-test-secret'}}))
      );
      expect(cron.body.metrics.updated).toBe(1);
      const [{value, source}] = await sql`select value, source from lockin.metric_snapshots order by id desc limit 1`;
      expect([value, source]).toEqual([1900000000n, 'youtube_api']);
    } finally {
      vi.unstubAllGlobals();
      delete process.env.YOUTUBE_API_KEY;
    }
  });
});
