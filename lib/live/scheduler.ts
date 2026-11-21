import {
  getMarketsRaw,
  getStoreMeta,
  markDirty,
  adminManageMarkets,
  removeMarkets,
  seedOfflineMarkets,
  settleServerMarket,
  voidServerMarket,
} from '../server-store';
import {INITIAL_MARKETS} from '../initial-markets';
import type {AttentionMarket} from '../parimutuel';
import {MARKETS_PER_DAY, MARKET_DURATION_MS, TICK_MIN_INTERVAL_MS} from './config';
import {SEED_AURA, SEED_SC, buildMarketFromVideo} from './market-factory';
import {deleteMedia} from './media';
import {createYoutubeApi, type YtApi, type YtVideo} from './youtube';

export interface TickResult {
  skipped?: boolean;
  opened: string[];
  resolved: {id: string; outcome: 'YES' | 'NO' | 'VOID'}[];
  refreshed: number;
  note?: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;
const KEEP_SETTLED_MS = 36 * 60 * 60 * 1000;

/** Five evenly spaced slots per UTC day (every 4h48m). */
export function slotsAround(nowMs: number): {key: string; atMs: number}[] {
  const dayStart = Math.floor(nowMs / DAY_MS) * DAY_MS;
  const out: {key: string; atMs: number}[] = [];
  for (const base of [dayStart - DAY_MS, dayStart]) {
    for (let i = 0; i < MARKETS_PER_DAY; i++) {
      out.push({
        key: `${new Date(base).toISOString().slice(0, 10)}#${i}`,
        atMs: base + Math.round((i * DAY_MS) / MARKETS_PER_DAY),
      });
    }
  }
  return out;
}

function pickVideos(
  candidates: YtVideo[],
  used: Set<string>,
  count: number,
  nowMs: number
): YtVideo[] {
  const fresh = candidates
    .filter((v) => !used.has(v.id))
    // Viral-but-young videos make real 24h markets; skip tiny and ancient ones.
    .filter((v) => v.views >= 50_000)
    .filter((v) => nowMs - Date.parse(v.publishedAt) <= 14 * DAY_MS);
  const picked: YtVideo[] = [];
  const perCategory: Record<string, number> = {};
  // First pass: spread across categories. Second pass: fill the rest.
  for (const pass of [1, 2]) {
    for (const v of fresh) {
      if (picked.length >= count) return picked;
      if (picked.includes(v)) continue;
      if (pass === 1 && (perCategory[v.categoryId] ?? 0) >= 1) continue;
      picked.push(v);
      perCategory[v.categoryId] = (perCategory[v.categoryId] ?? 0) + 1;
    }
  }
  return picked;
}

export async function tickMarkets(opts?: {
  force?: boolean;
  nowMs?: number;
  yt?: YtApi | null;
}): Promise<TickResult> {
  const nowMs = opts?.nowMs ?? Date.now();
  const meta = getStoreMeta();
  const result: TickResult = {opened: [], resolved: [], refreshed: 0};

  if (!opts?.force && nowMs - meta.lastTickAt < TICK_MIN_INTERVAL_MS) {
    return {...result, skipped: true};
  }
  meta.lastTickAt = nowMs;
  markDirty();

  runSampleMarkets(nowMs, result);

  const apiKey = process.env.YOUTUBE_API_KEY;
  const yt: YtApi | null =
    opts?.yt !== undefined ? opts.yt : apiKey ? createYoutubeApi(apiKey) : null;

  if (!yt) {
    // No YouTube key yet: show the built-in sample markets once so the feed isn't empty.
    if (!meta.seeded && getMarketsRaw().length === 0) {
      seedOfflineMarkets();
      meta.seeded = true;
      result.note = 'no YOUTUBE_API_KEY; seeded sample markets';
    } else {
      result.note = 'no YOUTUBE_API_KEY';
    }
    return result;
  }

  // 0) One-time migration: early YouTube markets carried fake 150 SC / 5,000 Aura bets
  // on each side. Beta has no fake liquidity, so turn that into a side-neutral seed.
  for (const m of getMarketsRaw()) {
    if (!m.youtubeVideoId || m.status !== 'LIVE' || m.pools.CC.seed !== undefined) continue;
    m.pools.CC = {yes: Math.max(0, m.pools.CC.yes - 5000), no: Math.max(0, m.pools.CC.no - 5000), seed: SEED_AURA};
    m.pools.SC = {yes: Math.max(0, m.pools.SC.yes - 150), no: Math.max(0, m.pools.SC.no - 150), seed: SEED_SC};
    markDirty();
  }

  // 1) Refresh real view counts for open markets.
  const live = getMarketsRaw().filter((m) => m.status === 'LIVE' && m.youtubeVideoId);
  let stats: Record<string, {views: number; likes: number}> = {};
  if (live.length > 0) {
    try {
      stats = await yt.fetchStats(live.map((m) => m.youtubeVideoId!));
    } catch {
      result.note = 'stats refresh failed';
    }
  }
  for (const m of live) {
    const st = stats[m.youtubeVideoId!];
    if (st) {
      m.currentMetricValue = st.views;
      m.likesCount = st.likes;
      result.refreshed++;
    }
  }

  // 2) Resolve markets whose 24h window has ended, using the real count.
  for (const m of live) {
    if (!m.closesAt || Date.parse(m.closesAt) > nowMs) continue;
    const st = stats[m.youtubeVideoId!];
    const overdueH = (nowMs - Date.parse(m.closesAt)) / 3_600_000;
    if (!st) {
      // Video removed or made private: beta rule is VOID and refund everyone.
      // Wait a few hours first in case the API call just failed.
      if (overdueH >= 6) {
        const res = voidServerMarket(m.id, 'postRemoved', 'auto-resolver');
        if (res.ok) result.resolved.push({id: m.id, outcome: 'VOID'});
      }
      continue;
    }
    const outcome = m.currentMetricValue >= m.targetMetricValue ? 'YES' : 'NO';
    const res = settleServerMarket(m.id, outcome, undefined, 'auto-resolver');
    if (res.ok) {
      result.resolved.push({id: m.id, outcome: res.market.voided ? 'VOID' : outcome});
    }
  }

  // 3) Open any due slots (5 per UTC day), one fresh trending video each.
  const opened = new Set(meta.openedSlots);
  const due = slotsAround(nowMs).filter(
    (s) => s.atMs <= nowMs && nowMs - s.atMs < MARKET_DURATION_MS && !opened.has(s.key)
  );
  if (due.length > 0) {
    let candidates: YtVideo[] = [];
    try {
      candidates = await yt.fetchTrending();
    } catch {
      result.note = 'trending fetch failed';
    }
    const used = new Set(meta.usedVideoIds);
    const picks = pickVideos(candidates, used, due.length, nowMs);
    due.slice(0, picks.length).forEach((slot, i) => {
      const market = buildMarketFromVideo(picks[i], nowMs);
      const created = adminManageMarkets({action: 'create', market});
      if (created.ok) {
        opened.add(slot.key);
        meta.usedVideoIds = [picks[i].id, ...meta.usedVideoIds].slice(0, 300);
        result.opened.push(market.id);
      }
    });
    meta.openedSlots = [...opened].slice(-40);
  }

  // 4) Drop old settled markets so state stays small, and delete pulled media they used.
  const expired = getMarketsRaw().filter(
    (m) =>
      m.status === 'SETTLED' &&
      !!m.closesAt &&
      nowMs - Date.parse(m.closesAt) > KEEP_SETTLED_MS
  );
  await deleteMedia(expired.flatMap((m) => [m.videoUrl, m.externalMediaUrl]));
  removeMarkets(
    (m) =>
      m.status === 'SETTLED' &&
      !!m.closesAt &&
      nowMs - Date.parse(m.closesAt) > KEEP_SETTLED_MS
  );

  return result;
}

// ---------------------------------------------------------------------------
// Sample markets (GTA VI, MrBeast, ...): no real data source, so their metric is
// simulated. They get real open/close times, settle with the same engine as real
// markets, then re-open as a new round so the feed stays full.
// ---------------------------------------------------------------------------

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

function baseIdOf(id: string): string {
  return id.replace(/-r\d+$/, '');
}

function freshRound(template: AttentionMarket, round: number, nowMs: number): AttentionMarket {
  const durationSeconds = template.closesInSeconds;
  return {
    ...template,
    id: round === 1 ? template.id : `${template.id}-r${round}`,
    pools: {SC: {...template.pools.SC}, CC: {...template.pools.CC}},
    creatorPool: {...template.creatorPool},
    recentActivity: template.recentActivity.map((a) => ({...a})),
    comments: template.comments.map((c) => ({...c})),
    status: 'LIVE',
    outcome: undefined,
    simulated: true,
    round,
    durationSeconds,
    startMetricValue: template.currentMetricValue,
    opensAt: new Date(nowMs).toISOString(),
    closesAt: new Date(nowMs + durationSeconds * 1000).toISOString(),
    closesInSeconds: durationSeconds,
  };
}

// Fields that belong to a running round; everything else comes from the markets file.
const ROUND_STATE_KEYS = new Set([
  'id', 'pools', 'creatorPool', 'recentActivity', 'comments', 'status', 'outcome',
  'voided', 'voidReason', 'currentMetricValue', 'startMetricValue', 'targetMetricValue',
  'closesInSeconds', 'closesAt', 'opensAt', 'likesCount', 'simulated', 'round',
  'durationSeconds',
]);

/**
 * Keep the live demo in step with lib/initial-markets.ts (edited in AI Studio):
 * new markets in the file are opened, and edits to existing ones (text, images,
 * video, matchup labels) are applied to the running round without touching bets.
 */
function syncWithMarketsFile(nowMs: number, result: TickResult) {
  const markets = getMarketsRaw();
  const present = new Set(markets.map((m) => baseIdOf(m.id)));
  for (const template of INITIAL_MARKETS) {
    if (present.has(template.id)) continue;
    const next = freshRound(template, 1, nowMs);
    markets.push(next);
    result.opened.push(next.id);
    markDirty();
  }
  const templates = new Map(INITIAL_MARKETS.map((m) => [m.id, m]));
  for (const m of markets) {
    if (m.youtubeVideoId || m.status !== 'LIVE') continue;
    const template = templates.get(baseIdOf(m.id));
    if (!template) continue;
    for (const [key, value] of Object.entries(template)) {
      if (ROUND_STATE_KEYS.has(key)) continue;
      const current = (m as unknown as Record<string, unknown>)[key];
      if (JSON.stringify(current) !== JSON.stringify(value)) {
        (m as unknown as Record<string, unknown>)[key] = value;
        markDirty();
      }
    }
  }
}

function runSampleMarkets(nowMs: number, result: TickResult) {
  syncWithMarketsFile(nowMs, result);
  const markets = getMarketsRaw();
  const templates = new Map(INITIAL_MARKETS.map((m) => [m.id, m]));

  for (const m of markets) {
    // Pulled-post markets (Pull Post importer) run once: simulated, settle at close, no new round.
    const pulled = !!m.sourcePostUrl && !templates.has(baseIdOf(m.id));
    if (m.youtubeVideoId || m.status !== 'LIVE' || (!templates.has(baseIdOf(m.id)) && !pulled)) continue;

    // Older sample markets had only a static countdown: give them real times.
    if (!m.closesAt) {
      m.simulated = true;
      m.round = m.round ?? 1;
      m.durationSeconds = m.durationSeconds ?? m.closesInSeconds;
      m.startMetricValue = m.startMetricValue ?? m.currentMetricValue;
      m.opensAt = new Date(nowMs).toISOString();
      m.closesAt = new Date(nowMs + m.closesInSeconds * 1000).toISOString();
      markDirty();
    }

    // Simulated metric: eases from its start toward a per-round final value that
    // lands somewhere between 80% and 120% of the target, so either side can win.
    const opens = Date.parse(m.opensAt ?? m.closesAt);
    const closes = Date.parse(m.closesAt);
    const progress = Math.min(1, Math.max(0, (nowMs - opens) / Math.max(1, closes - opens)));
    const start = m.startMetricValue ?? m.currentMetricValue;
    const finalValue = m.targetMetricValue * (0.8 + (hash(m.id) % 41) / 100);
    const eased = 1 - Math.pow(1 - progress, 2);
    const next = Math.round(start + (finalValue - start) * eased);
    if (next > m.currentMetricValue) {
      m.currentMetricValue = next;
      markDirty();
    }

    if (nowMs >= closes) {
      const outcome = m.currentMetricValue >= m.targetMetricValue ? 'YES' : 'NO';
      const res = settleServerMarket(m.id, outcome, undefined, 'sample-resolver');
      if (res.ok) {
        result.resolved.push({id: m.id, outcome: res.market.voided ? 'VOID' : outcome});
        if (pulled) continue;
        const template = templates.get(baseIdOf(m.id))!;
        const round = (m.round ?? 1) + 1;
        const next = freshRound(template, round, nowMs);
        const list = getMarketsRaw();
        const at = list.indexOf(m);
        if (at >= 0) list[at] = next; // settled bids keep their own record in My 810s
        else list.push(next);
        markDirty();
        result.opened.push(next.id);
      }
    }
  }
}
