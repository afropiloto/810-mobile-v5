/**
 * The market agent's tools against a real Postgres, with YouTube faked. The model is not called:
 * these check what the tools let it do (validate, save drafts only, cap drafts, never publish).
 */
import {readFileSync, readdirSync} from 'node:fs';
import path from 'node:path';
import {afterAll, beforeAll, beforeEach, describe, expect, it} from 'vitest';
import {createSql, upsertUserByPrivyDid, type Sql} from '@/lib/db';
import type {YoutubeVideoInfo} from '@/lib/metrics/youtube';
import {buildMarketAgentTools, type SavedDraft} from './market-agent';

const url = process.env.TEST_DATABASE_URL;
const MIGRATIONS = path.resolve(__dirname, '../../supabase/migrations');
const NOW = new Date('2026-11-18T12:00:00Z');

const video: YoutubeVideoInfo = {
  videoId: 'dQw4w9WgXcQ',
  url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  title: 'Test video',
  channelTitle: 'Creator',
  channelHandle: '@creator',
  publishedAt: '2026-11-18T00:00:00Z',
  hoursSincePublished: 12,
  views: 1_200_000,
  likes: 50_000,
  comments: 3_000,
  viewsPerHour: 100_000,
  thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
};

describe.skipIf(!url)('market agent tools', () => {
  let sql: Sql;
  let actorId: string;

  beforeAll(() => {
    sql = createSql(url!, 5);
  });
  afterAll(async () => {
    await sql?.end();
  });
  beforeEach(async () => {
    await sql.unsafe('drop schema if exists lockin cascade');
    for (const f of readdirSync(MIGRATIONS).sort()) await sql.unsafe(readFileSync(path.join(MIGRATIONS, f), 'utf8'));
    actorId = (await upsertUserByPrivyDid(sql, 'did:privy:admin')).id;
  });

  const setup = () => {
    const saved: SavedDraft[] = [];
    const tools = buildMarketAgentTools(
      {sql, actorId, now: NOW, search: async () => [video], details: async () => [video]},
      saved
    );
    const byName = Object.fromEntries(tools.map((t) => [t.name, t]));
    return {saved, run: (name: string, input: unknown) => byName[name].run(input as never) as Promise<string>};
  };

  const draft = {
    platform: 'YOUTUBE',
    source_url: video.url,
    creator_handle: '@creator',
    metric: 'VIEWS',
    threshold: 3_000_000,
    baseline_value: 1_200_000,
    close_at: '2026-11-19T12:00:00Z',
    resolve_by: '2026-11-19T14:00:00Z',
    category: 'Creators',
    media_url: video.thumbnailUrl,
  };

  it('reads YouTube through the injected client', async () => {
    const {run} = setup();
    expect(JSON.parse(await run('search_youtube', {query: 'creator', max_results: 5, order: 'date'}))[0].views).toBe(1_200_000);
    expect(JSON.parse(await run('get_youtube_video', {url: video.url})).channelHandle).toBe('@creator');
    expect(await run('get_youtube_video', {url: 'https://example.com/x'})).toMatch(/not a YouTube/);
  });

  it('previews: returns the generated question, or the problems to fix', async () => {
    const {run} = setup();
    const ok = JSON.parse(await run('preview_market', draft));
    expect(ok.ok).toBe(true);
    expect(ok.question).toMatch(/^Will @creator's YouTube video hit 3M views by/);
    const bad = JSON.parse(await run('preview_market', {...draft, threshold: 1_000_000, metric: 'SAVES', close_at: '2026-12-30T00:00:00Z'}));
    expect(bad.ok).toBe(false);
    expect(bad.problems.join(' ')).toMatch(/SAVES/);
    expect(bad.problems.join(' ')).toMatch(/above the current metric/);
    expect(bad.problems.join(' ')).toMatch(/7 days/);
  });

  it('saves drafts only (never published), with the rationale as admin notes, capped per run', async () => {
    const {run, saved} = setup();
    const res = JSON.parse(await run('save_draft', {...draft, rationale: 'Reading 1.2M at 12:00 UTC, 100K/h, projected ~3.1M at close.'}));
    expect(res.ok).toBe(true);
    const [m] = await sql`select m.status, p.status as pool_status, m.draft_notes, m.created_by from lockin.markets m join lockin.pools p on p.market_id = m.id`;
    expect(m).toMatchObject({status: 'draft', pool_status: 'draft', created_by: actorId});
    expect(m.draft_notes).toMatch(/^Market agent: Reading 1\.2M/);

    expect(JSON.parse(await run('save_draft', {...draft, threshold: 5, rationale: 'x'.repeat(30)})).ok).toBe(false);
    for (let i = 0; i < 4; i++) await run('save_draft', {...draft, rationale: 'y'.repeat(30)});
    expect(saved).toHaveLength(5);
    expect(await run('save_draft', {...draft, rationale: 'z'.repeat(30)})).toMatch(/limit of 5/);
    const [{n}] = await sql`select count(*)::int as n from lockin.markets where status = 'published'`;
    expect(n).toBe(0);
  });
});
