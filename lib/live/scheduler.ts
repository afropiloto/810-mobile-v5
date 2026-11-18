import {
  getMarketsRaw,
  getStoreMeta,
  markDirty,
  adminManageMarkets,
  removeMarkets,
  seedOfflineMarkets,
  settleServerMarket,
} from '../server-store';
import {MARKETS_PER_DAY, MARKET_DURATION_MS, TICK_MIN_INTERVAL_MS} from './config';
import {buildMarketFromVideo} from './market-factory';
import {createYoutubeApi, type YtApi, type YtVideo} from './youtube';

export interface TickResult {
  skipped?: boolean;
  opened: string[];
  resolved: {id: string; outcome: 'YES' | 'NO'}[];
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
    // If the video vanished, fall back to the last known count after 6h.
    if (!st && overdueH < 6) continue;
    const outcome = m.currentMetricValue >= m.targetMetricValue ? 'YES' : 'NO';
    const res = settleServerMarket(m.id, outcome, undefined, 'auto-resolver');
    if (res.ok) result.resolved.push({id: m.id, outcome});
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

  // 4) Drop old settled markets so state stays small.
  removeMarkets(
    (m) =>
      m.status === 'SETTLED' &&
      !!m.closesAt &&
      nowMs - Date.parse(m.closesAt) > KEEP_SETTLED_MS
  );

  return result;
}
