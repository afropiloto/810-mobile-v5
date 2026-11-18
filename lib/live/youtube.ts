export interface YtVideo {
  id: string;
  title: string;
  channelTitle: string;
  publishedAt: string;
  categoryId: string;
  views: number;
  likes: number;
  thumb: string;
}

export interface YtStats {
  views: number;
  likes: number;
}

export interface YtApi {
  fetchTrending(): Promise<YtVideo[]>;
  fetchStats(ids: string[]): Promise<Record<string, YtStats>>;
}

const BASE = 'https://www.googleapis.com/youtube/v3/videos';

// General chart plus a few categories, so the feed mixes sports, gaming,
// music, entertainment and creators instead of one genre.
const CHART_QUERIES: string[] = [
  '',
  '&videoCategoryId=17',
  '&videoCategoryId=24',
  '&videoCategoryId=20',
  '&videoCategoryId=10',
  '&videoCategoryId=22',
];

async function getJson(url: string): Promise<any> {
  const res = await fetch(url, {
    cache: 'no-store',
    signal: AbortSignal.timeout(6000),
  });
  if (!res.ok) throw new Error(`youtube ${res.status}`);
  return res.json();
}

export function createYoutubeApi(apiKey: string): YtApi {
  return {
    async fetchTrending() {
      const all = await Promise.all(
        CHART_QUERIES.map(async (q) => {
          try {
            const data = await getJson(
              `${BASE}?part=snippet,statistics,status&chart=mostPopular&regionCode=US&maxResults=${
                q ? 15 : 40
              }${q}&key=${apiKey}`
            );
            return (data.items ?? []) as any[];
          } catch {
            return [];
          }
        })
      );
      const seen = new Set<string>();
      const out: YtVideo[] = [];
      for (const item of all.flat()) {
        if (!item?.id || seen.has(item.id)) continue;
        seen.add(item.id);
        const sn = item.snippet ?? {};
        // Only videos that allow embedding can play inside the hero card.
        if (item.status?.embeddable !== true) continue;
        if (sn.liveBroadcastContent && sn.liveBroadcastContent !== 'none') continue;
        const views = Number(item.statistics?.viewCount ?? 0);
        if (!views) continue;
        const th = sn.thumbnails ?? {};
        const thumb: string =
          th.maxres?.url ?? th.standard?.url ?? th.high?.url ?? th.medium?.url ?? '';
        if (!thumb) continue;
        out.push({
          id: item.id,
          title: String(sn.title ?? ''),
          channelTitle: String(sn.channelTitle ?? ''),
          publishedAt: String(sn.publishedAt ?? new Date().toISOString()),
          categoryId: String(sn.categoryId ?? ''),
          views,
          likes: Number(item.statistics?.likeCount ?? 0),
          thumb,
        });
      }
      return out;
    },

    async fetchStats(ids) {
      const result: Record<string, YtStats> = {};
      for (let i = 0; i < ids.length; i += 50) {
        const chunk = ids.slice(i, i + 50);
        const data = await getJson(
          `${BASE}?part=statistics&id=${chunk.join(',')}&key=${apiKey}`
        );
        for (const item of data.items ?? []) {
          result[item.id] = {
            views: Number(item.statistics?.viewCount ?? 0),
            likes: Number(item.statistics?.likeCount ?? 0),
          };
        }
      }
      return result;
    },
  };
}
