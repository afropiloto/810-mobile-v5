import type {MetricKey, Platform} from '@/lib/markets';
import {readYoutubeMetric, type YoutubeReading} from './youtube';

export type MetricReading = YoutubeReading | {ok: false; reason: 'UNSUPPORTED_PLATFORM'};

/** Read a post's public metric from the platform's API. Only YouTube is automated so far. */
export async function readMetric(platform: Platform, url: string, metric: MetricKey): Promise<MetricReading> {
  if (platform === 'YOUTUBE') return readYoutubeMetric(url, metric);
  return {ok: false, reason: 'UNSUPPORTED_PLATFORM'};
}

export const READING_MESSAGE: Record<Exclude<MetricReading, {ok: true}>['reason'], string> = {
  NO_KEY: 'YouTube readings are not configured (YOUTUBE_API_KEY).',
  BAD_URL: 'Could not find a video ID in the post URL.',
  UNSUPPORTED_METRIC: 'This metric cannot be read automatically.',
  NOT_FOUND: 'Video not found: it may be deleted or private. Consider voiding (post removed).',
  HIDDEN: 'The creator hides this count on YouTube.',
  API_ERROR: 'YouTube API error. Try again or record the reading manually.',
  UNSUPPORTED_PLATFORM: 'Automatic readings are only available for YouTube so far.',
};

export {youtubeVideoId} from './youtube';
