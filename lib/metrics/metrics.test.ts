import {describe, expect, it} from 'vitest';
import {readYoutubeMetric, youtubeVideoId} from './youtube';

const fakeFetch = (body: unknown, status = 200) =>
  (async () => new Response(JSON.stringify(body), {status})) as unknown as typeof fetch;

describe('youtubeVideoId', () => {
  it('handles the common URL shapes', () => {
    expect(youtubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=1')).toBe('dQw4w9WgXcQ');
    expect(youtubeVideoId('https://youtu.be/dQw4w9WgXcQ?si=x')).toBe('dQw4w9WgXcQ');
    expect(youtubeVideoId('https://youtube.com/shorts/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeVideoId('https://m.youtube.com/live/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(youtubeVideoId('https://www.youtube.com/@channel')).toBeNull();
    expect(youtubeVideoId('https://evil.com/watch?v=dQw4w9WgXcQ')).toBeNull();
    expect(youtubeVideoId('not a url')).toBeNull();
  });
});

describe('readYoutubeMetric', () => {
  const url = 'https://youtu.be/dQw4w9WgXcQ';
  const stats = {items: [{statistics: {viewCount: '1838389480', likeCount: '19510453', commentCount: '2462422'}}]};

  it('maps views, likes and comments to bigint', async () => {
    const opts = {apiKey: 'k', fetchImpl: fakeFetch(stats)};
    expect(await readYoutubeMetric(url, 'VIEWS', opts)).toEqual({ok: true, value: 1838389480n});
    expect(await readYoutubeMetric(url, 'LIKES', opts)).toEqual({ok: true, value: 19510453n});
    expect(await readYoutubeMetric(url, 'COMMENTS', opts)).toEqual({ok: true, value: 2462422n});
  });

  it('reports missing key, unsupported metric, bad URL, deleted video, hidden count, API errors', async () => {
    const prev = process.env.YOUTUBE_API_KEY;
    delete process.env.YOUTUBE_API_KEY;
    expect(await readYoutubeMetric(url, 'VIEWS')).toMatchObject({reason: 'NO_KEY'});
    if (prev !== undefined) process.env.YOUTUBE_API_KEY = prev;
    const o = (f: typeof fetch) => ({apiKey: 'k', fetchImpl: f});
    expect(await readYoutubeMetric(url, 'SHARES', o(fakeFetch(stats)))).toMatchObject({reason: 'UNSUPPORTED_METRIC'});
    expect(await readYoutubeMetric('https://x.com/a', 'VIEWS', o(fakeFetch(stats)))).toMatchObject({reason: 'BAD_URL'});
    expect(await readYoutubeMetric(url, 'VIEWS', o(fakeFetch({items: []})))).toMatchObject({reason: 'NOT_FOUND'});
    expect(await readYoutubeMetric(url, 'LIKES', o(fakeFetch({items: [{statistics: {viewCount: '5'}}]})))).toMatchObject({reason: 'HIDDEN'});
    expect(await readYoutubeMetric(url, 'VIEWS', o(fakeFetch({}, 403)))).toMatchObject({reason: 'API_ERROR'});
  });
});
