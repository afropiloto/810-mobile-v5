import type {MetricKey} from '@/lib/markets';

const API = 'https://www.googleapis.com/youtube/v3/videos';
const ID_RE = /^[A-Za-z0-9_-]{11}$/;

/** Video ID from youtube.com/watch?v=, youtu.be/, /shorts/, /live/ or /embed/ URLs; null if none. */
export function youtubeVideoId(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^(www\.|m\.|music\.)/, '');
  let id: string | null = null;
  if (host === 'youtu.be') id = u.pathname.split('/')[1] ?? null;
  else if (host === 'youtube.com') {
    id = u.searchParams.get('v');
    if (!id) {
      const [, kind, rest] = u.pathname.split('/');
      if (['shorts', 'live', 'embed'].includes(kind)) id = rest ?? null;
    }
  }
  return id && ID_RE.test(id) ? id : null;
}

const FIELD: Partial<Record<MetricKey, 'viewCount' | 'likeCount' | 'commentCount'>> = {
  VIEWS: 'viewCount',
  LIKES: 'likeCount',
  COMMENTS: 'commentCount',
};

export type YoutubeReading =
  | {ok: true; value: bigint}
  | {ok: false; reason: 'NO_KEY' | 'BAD_URL' | 'UNSUPPORTED_METRIC' | 'NOT_FOUND' | 'HIDDEN' | 'API_ERROR'; detail?: string};

/**
 * Public count for a YouTube video from the YouTube Data API v3.
 * NOT_FOUND means the video is gone or private (grounds to void); HIDDEN means the creator hides that count.
 */
export async function readYoutubeMetric(
  url: string,
  metric: MetricKey,
  opts: {apiKey?: string; fetchImpl?: typeof fetch} = {}
): Promise<YoutubeReading> {
  const key = opts.apiKey ?? process.env.YOUTUBE_API_KEY;
  if (!key) return {ok: false, reason: 'NO_KEY'};
  const field = FIELD[metric];
  if (!field) return {ok: false, reason: 'UNSUPPORTED_METRIC'};
  const id = youtubeVideoId(url);
  if (!id) return {ok: false, reason: 'BAD_URL'};

  const res = await (opts.fetchImpl ?? fetch)(`${API}?part=statistics&id=${id}&key=${encodeURIComponent(key)}`, {
    cache: 'no-store',
  });
  if (!res.ok) return {ok: false, reason: 'API_ERROR', detail: `HTTP ${res.status}`};
  const data = (await res.json()) as {items?: {statistics?: Record<string, string>}[]};
  const stats = data.items?.[0]?.statistics;
  if (!stats) return {ok: false, reason: 'NOT_FOUND'};
  const raw = stats[field];
  if (raw === undefined) return {ok: false, reason: 'HIDDEN'};
  if (!/^\d+$/.test(raw)) return {ok: false, reason: 'API_ERROR', detail: 'Unexpected count format'};
  return {ok: true, value: BigInt(raw)};
}

export interface YoutubeVideoInfo {
  videoId: string;
  url: string;
  title: string;
  channelTitle: string;
  /** Channel handle such as "@mrbeast", when the channel has one. */
  channelHandle: string | null;
  publishedAt: string;
  hoursSincePublished: number;
  views: number | null;
  likes: number | null;
  comments: number | null;
  viewsPerHour: number | null;
  thumbnailUrl: string | null;
}

type Fetch = typeof fetch;

async function ytGet<T>(path: string, params: Record<string, string>, key: string, f: Fetch): Promise<T> {
  const qs = new URLSearchParams({...params, key});
  const res = await f(`https://www.googleapis.com/youtube/v3/${path}?${qs}`, {cache: 'no-store'});
  if (!res.ok) throw new Error(`YouTube API ${path} failed (HTTP ${res.status})`);
  return (await res.json()) as T;
}

interface VideosResponse {
  items?: {
    id: string;
    snippet?: {title: string; channelId: string; channelTitle: string; publishedAt: string; thumbnails?: Record<string, {url: string}>};
    statistics?: {viewCount?: string; likeCount?: string; commentCount?: string};
  }[];
}

/** Title, channel, publish time, live counts and growth rate for up to 50 videos. Missing videos are omitted. */
export async function youtubeVideoDetails(
  ids: string[],
  opts: {apiKey?: string; fetchImpl?: Fetch; now?: Date; withHandles?: boolean} = {}
): Promise<YoutubeVideoInfo[]> {
  const key = opts.apiKey ?? process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error('YOUTUBE_API_KEY is not set.');
  const f = opts.fetchImpl ?? fetch;
  if (ids.length === 0) return [];
  const data = await ytGet<VideosResponse>('videos', {part: 'snippet,statistics', id: ids.slice(0, 50).join(',')}, key, f);
  const items = data.items ?? [];

  const handles = new Map<string, string>();
  if (opts.withHandles && items.length) {
    const channelIds = [...new Set(items.map((v) => v.snippet?.channelId).filter((c): c is string => !!c))];
    const ch = await ytGet<{items?: {id: string; snippet?: {customUrl?: string}}[]}>(
      'channels',
      {part: 'snippet', id: channelIds.join(',')},
      key,
      f
    );
    for (const c of ch.items ?? []) if (c.snippet?.customUrl) handles.set(c.id, c.snippet.customUrl);
  }

  const nowMs = (opts.now ?? new Date()).getTime();
  const num = (s?: string) => (s && /^\d+$/.test(s) ? Number(s) : null);
  return items.map((v) => {
    const sn = v.snippet!;
    const hours = Math.max(0.1, (nowMs - Date.parse(sn.publishedAt)) / 3_600_000);
    const views = num(v.statistics?.viewCount);
    const thumbs = sn.thumbnails ?? {};
    return {
      videoId: v.id,
      url: `https://www.youtube.com/watch?v=${v.id}`,
      title: sn.title,
      channelTitle: sn.channelTitle,
      channelHandle: handles.get(sn.channelId) ?? null,
      publishedAt: sn.publishedAt,
      hoursSincePublished: Math.round(hours * 10) / 10,
      views,
      likes: num(v.statistics?.likeCount),
      comments: num(v.statistics?.commentCount),
      viewsPerHour: views === null ? null : Math.round(views / hours),
      thumbnailUrl: (thumbs.maxres ?? thumbs.high ?? thumbs.medium ?? thumbs.default)?.url ?? null,
    };
  });
}

/** Search public videos, then enrich them with live counts. Costs ~101 quota units per call. */
export async function youtubeSearch(
  q: {query: string; maxResults: number; order: 'relevance' | 'date' | 'viewCount'; publishedWithinHours?: number},
  opts: {apiKey?: string; fetchImpl?: Fetch; now?: Date} = {}
): Promise<YoutubeVideoInfo[]> {
  const key = opts.apiKey ?? process.env.YOUTUBE_API_KEY;
  if (!key) throw new Error('YOUTUBE_API_KEY is not set.');
  const f = opts.fetchImpl ?? fetch;
  const params: Record<string, string> = {
    part: 'id',
    type: 'video',
    q: q.query,
    maxResults: String(Math.min(Math.max(q.maxResults, 1), 10)),
    order: q.order,
  };
  if (q.publishedWithinHours) {
    params.publishedAfter = new Date((opts.now ?? new Date()).getTime() - q.publishedWithinHours * 3_600_000).toISOString();
  }
  const s = await ytGet<{items?: {id?: {videoId?: string}}[]}>('search', params, key, f);
  const ids = (s.items ?? []).map((i) => i.id?.videoId).filter((x): x is string => !!x);
  return youtubeVideoDetails(ids, {...opts, apiKey: key, fetchImpl: f});
}
