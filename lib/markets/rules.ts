import type {MetricKey, Platform} from './types';

/** Metrics each platform exposes publicly in a way we can verify at resolution. */
export const PLATFORM_METRICS: Record<Platform, readonly MetricKey[]> = {
  TIKTOK: ['VIEWS', 'LIKES', 'SHARES', 'SAVES', 'COMMENTS'],
  INSTAGRAM: ['VIEWS', 'LIKES', 'SHARES', 'SAVES', 'COMMENTS'],
  YOUTUBE: ['VIEWS', 'LIKES', 'COMMENTS'],
  TWITCH: ['PEAK_VIEWERS', 'VIEWS'],
  X: ['VIEWS', 'LIKES', 'SHARES', 'COMMENTS'],
};

export const PLATFORM_HOSTS: Record<Platform, readonly string[]> = {
  TIKTOK: ['tiktok.com', 'vm.tiktok.com'],
  INSTAGRAM: ['instagram.com'],
  YOUTUBE: ['youtube.com', 'youtu.be'],
  TWITCH: ['twitch.tv'],
  X: ['x.com', 'twitter.com'],
};

export const PLATFORM_CONTENT_LABEL: Record<Platform, string> = {
  TIKTOK: 'TikTok',
  INSTAGRAM: 'Instagram post',
  YOUTUBE: 'YouTube video',
  TWITCH: 'Twitch stream',
  X: 'X post',
};

export const METRIC_NOUN: Record<MetricKey, string> = {
  VIEWS: 'views',
  LIKES: 'likes',
  SHARES: 'shares',
  SAVES: 'saves',
  COMMENTS: 'comments',
  PEAK_VIEWERS: 'peak live viewers',
};

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;

export const MARKET_WINDOW = {
  minOpenMs: 15 * MINUTE,
  maxOpenMs: 30 * DAY,
  maxResolveDelayMs: 7 * DAY,
};
