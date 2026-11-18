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
