import net from 'node:net';
import type {
  AttentionMarket,
  BiometricVitalsTelemetry,
  StravaCourseTelemetry,
} from './parimutuel';

export type FeedSourceMode =
  | 'realtime_stream'
  | 'provider_api'
  | 'webhook'
  | 'oembed';

export interface ProviderStatusInfo {
  provider: AttentionMarket['socialSource'] | 'Strava Telemetry';
  envKeys: string[];
  configured: boolean;
  mode: FeedSourceMode;
  endpoint: string;
}

export interface MarketTelemetryStats {
  marketId: string;
  handle: string;
  provider: AttentionMarket['socialSource'];
  metricLabel: AttentionMarket['metricLabel'];
  metricPrefix?: '$';
  currentMetricValue: number;
  targetMetricValue: number;
  progressPct: number;
  likesCount: number;
  sharesCount: number;
  viewsCount: number;
  outboundClicks: number;
  closesInSeconds: number;
  status: AttentionMarket['status'];
  sourceMode: FeedSourceMode;
  lastUpdatedAt: string;
  vitalsTelemetry?: BiometricVitalsTelemetry;
  stravaTelemetry?: StravaCourseTelemetry;
}

export interface FeedControllerSnapshot {
  ok: true;
  status: 'online';
  lastSyncAt: string;
  syncCycleCount: number;
  liveMarketsCount: number;
  providers: ProviderStatusInfo[];
  statistics: MarketTelemetryStats[];
}

interface ControllerRuntimeState {
  syncCycleCount: number;
  lastSyncAt: string;
  sourceModes: Map<string, FeedSourceMode>;
  lastUpdatedByMarket: Map<string, string>;
  spotifyToken?: string;
  spotifyTokenExpiresAt?: number;
}

declare global {
  var __810FeedControllerState: ControllerRuntimeState | undefined;
}

function getRuntime(): ControllerRuntimeState {
  if (!globalThis.__810FeedControllerState) {
    globalThis.__810FeedControllerState = {
      syncCycleCount: 0,
      lastSyncAt: new Date().toISOString(),
      sourceModes: new Map(),
      lastUpdatedByMarket: new Map(),
    };
  }
  return globalThis.__810FeedControllerState;
}

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true;
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === '::' || lower === '::1') return true;
  if (lower.startsWith('fc') || lower.startsWith('fd')) return true;
  if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
    return true;
  }
  if (lower.startsWith('::ffff:')) {
    const mapped = lower.slice(7);
    if (net.isIPv4(mapped)) return isPrivateIpv4(mapped);
  }
  return false;
}

export function assertSafePublicHttpUrl(rawUrl: string): URL | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    if (!hostname) return null;
    if (
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal')
    ) {
      return null;
    }
    const ipType = net.isIP(hostname);
    if (ipType === 4 && isPrivateIpv4(hostname)) return null;
    if (ipType === 6 && isPrivateIpv6(hostname)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function getProviderCatalog(): ProviderStatusInfo[] {
  const youtubeConfigured = Boolean(process.env.YOUTUBE_API_KEY?.trim());
  const tiktokConfigured = Boolean(
    process.env.TIKTOK_ACCESS_TOKEN?.trim() || process.env.TIKTOK_CLIENT_KEY?.trim()
  );
  const igConfigured = Boolean(
    process.env.INSTAGRAM_ACCESS_TOKEN?.trim() || process.env.META_ACCESS_TOKEN?.trim()
  );
  const snapConfigured = Boolean(
    process.env.SNAPCHAT_ACCESS_TOKEN?.trim() || process.env.SNAPCHAT_CLIENT_ID?.trim()
  );
  const substackConfigured = Boolean(process.env.SUBSTACK_API_KEY?.trim());
  const spotifyConfigured = Boolean(
    process.env.SPOTIFY_ACCESS_TOKEN?.trim() ||
      (process.env.SPOTIFY_CLIENT_ID?.trim() && process.env.SPOTIFY_CLIENT_SECRET?.trim())
  );
  const shopifyConfigured = Boolean(
    (process.env.SHOPIFY_STORE_DOMAIN?.trim() || process.env.SHOPIFY_DOMAIN?.trim()) &&
      (process.env.SHOPIFY_ADMIN_TOKEN?.trim() || process.env.SHOPIFY_STOREFRONT_TOKEN?.trim())
  );
  const stockxConfigured = Boolean(
    process.env.STOCKX_API_KEY?.trim() && process.env.STOCKX_ACCESS_TOKEN?.trim()
  );
  const whoopConfigured = Boolean(process.env.WHOOP_ACCESS_TOKEN?.trim());
  const stravaConfigured = Boolean(process.env.STRAVA_ACCESS_TOKEN?.trim());
  const fanaticsConfigured = Boolean(
    process.env.FANATICS_PARTNER_API_KEY?.trim() || process.env.FANATICS_FEED_KEY?.trim()
  );
  const liveNationConfigured = Boolean(process.env.TICKETMASTER_API_KEY?.trim());
  const twitchConfigured = Boolean(
    process.env.TWITCH_CLIENT_ID?.trim() && process.env.TWITCH_ACCESS_TOKEN?.trim()
  );

  return [
    {
      provider: 'YouTube Shorts',
      envKeys: ['YOUTUBE_API_KEY'],
      configured: youtubeConfigured,
      mode: youtubeConfigured ? 'provider_api' : 'oembed',
      endpoint: 'https://www.googleapis.com/youtube/v3/videos',
    },
    {
      provider: 'IG Reels',
      envKeys: ['INSTAGRAM_ACCESS_TOKEN', 'META_ACCESS_TOKEN'],
      configured: igConfigured,
      mode: igConfigured ? 'provider_api' : 'realtime_stream',
      endpoint: 'https://graph.facebook.com/v21.0/instagram_oembed',
    },
    {
      provider: 'TikTok',
      envKeys: ['TIKTOK_ACCESS_TOKEN', 'TIKTOK_CLIENT_KEY'],
      configured: tiktokConfigured,
      mode: tiktokConfigured ? 'provider_api' : 'oembed',
      endpoint: 'https://open.tiktokapis.com/v2/video/query/',
    },
    {
      provider: 'Snapchat',
      envKeys: ['SNAPCHAT_ACCESS_TOKEN', 'SNAPCHAT_CLIENT_ID'],
      configured: snapConfigured,
      mode: snapConfigured ? 'provider_api' : 'realtime_stream',
      endpoint: 'https://businessapi.snapchat.com/v1/public_profiles',
    },
    {
      provider: 'Substack',
      envKeys: ['SUBSTACK_API_KEY'],
      configured: substackConfigured,
      mode: substackConfigured ? 'provider_api' : 'oembed',
      endpoint: 'https://{publication}.substack.com/api/v1/posts/{slug}',
    },
    {
      provider: 'Spotify',
      envKeys: ['SPOTIFY_ACCESS_TOKEN', 'SPOTIFY_CLIENT_ID', 'SPOTIFY_CLIENT_SECRET'],
      configured: spotifyConfigured,
      mode: spotifyConfigured ? 'provider_api' : 'oembed',
      endpoint: 'https://api.spotify.com/v1/tracks',
    },
    {
      provider: 'Shopify',
      envKeys: ['SHOPIFY_STORE_DOMAIN', 'SHOPIFY_ADMIN_TOKEN'],
      configured: shopifyConfigured,
      mode: shopifyConfigured ? 'provider_api' : 'realtime_stream',
      endpoint: 'https://{SHOPIFY_STORE_DOMAIN}/admin/api/2025-01/orders/count.json',
    },
    {
      provider: 'StockX',
      envKeys: ['STOCKX_API_KEY', 'STOCKX_ACCESS_TOKEN'],
      configured: stockxConfigured,
      mode: stockxConfigured ? 'provider_api' : 'realtime_stream',
      endpoint: 'https://api.stockx.com/v2/catalog/search',
    },
    {
      provider: 'WHOOP Live',
      envKeys: ['WHOOP_ACCESS_TOKEN'],
      configured: whoopConfigured,
      mode: whoopConfigured ? 'provider_api' : 'realtime_stream',
      endpoint: 'https://api.prod.whoop.com/developer/v1/cycle',
    },
    {
      provider: 'Strava Telemetry',
      envKeys: ['STRAVA_ACCESS_TOKEN'],
      configured: stravaConfigured,
      mode: stravaConfigured ? 'provider_api' : 'realtime_stream',
      endpoint: 'https://www.strava.com/api/v3/athlete/activities',
    },
    {
      provider: 'Fanatics',
      envKeys: ['FANATICS_PARTNER_API_KEY'],
      configured: fanaticsConfigured,
      mode: fanaticsConfigured ? 'provider_api' : 'realtime_stream',
      endpoint: 'https://api.fanatics.com/v1/drops',
    },
    {
      provider: 'Live Nation',
      envKeys: ['TICKETMASTER_API_KEY'],
      configured: liveNationConfigured,
      mode: liveNationConfigured ? 'provider_api' : 'realtime_stream',
      endpoint: 'https://app.ticketmaster.com/discovery/v2/events.json',
    },
    {
      provider: 'Twitch Clip',
      envKeys: ['TWITCH_CLIENT_ID', 'TWITCH_ACCESS_TOKEN'],
      configured: twitchConfigured,
      mode: twitchConfigured ? 'provider_api' : 'realtime_stream',
      endpoint: 'https://api.twitch.tv/helix/streams',
    },
  ];
}

export function markMarketSourceMode(
  marketId: string,
  mode: FeedSourceMode
): void {
  const runtime = getRuntime();
  runtime.sourceModes.set(marketId, mode);
  runtime.lastUpdatedByMarket.set(marketId, new Date().toISOString());
}

export function recordControllerSyncCycle(marketIds: string[]): void {
  const runtime = getRuntime();
  const now = new Date().toISOString();
  runtime.syncCycleCount += 1;
  runtime.lastSyncAt = now;
  for (const id of marketIds) {
    if (!runtime.sourceModes.has(id)) {
      runtime.sourceModes.set(id, 'realtime_stream');
    }
    runtime.lastUpdatedByMarket.set(id, now);
  }
}

export function advanceMarketTelemetry(
  market: AttentionMarket,
  elapsedSeconds = 4
): {
  metricChanged: boolean;
  likesChanged: boolean;
  vitalsChanged: boolean;
  stravaChanged: boolean;
} {
  if (market.status !== 'LIVE') {
    return {
      metricChanged: false,
      likesChanged: false,
      vitalsChanged: false,
      stravaChanged: false,
    };
  }

  let metricChanged = false;
  let likesChanged = false;
  let vitalsChanged = false;
  let stravaChanged = false;

  const scale = Math.max(0.5, elapsedSeconds / 4);

  if (market.metricLabel === 'BPM') {
    const delta = Math.round((Math.random() - 0.44) * 3);
    const nextBpm = Math.max(
      105,
      Math.min(Math.round(market.targetMetricValue * 1.08), market.currentMetricValue + delta)
    );
    if (nextBpm !== market.currentMetricValue) {
      market.currentMetricValue = nextBpm;
      metricChanged = true;
    }
  } else if (market.metricLabel === 'Strain') {
    const step = Number((0.02 + Math.random() * 0.05).toFixed(2));
    const nextStrain = Number(
      Math.min(20.9, market.currentMetricValue + step).toFixed(1)
    );
    if (nextStrain !== market.currentMetricValue) {
      market.currentMetricValue = nextStrain;
      metricChanged = true;
    }
  } else if (market.metricLabel === 'Recovery %') {
    const delta = Math.random() > 0.55 ? 1 : -1;
    const nextRecovery = Math.max(
      25,
      Math.min(99, Math.round(market.currentMetricValue + delta))
    );
    if (nextRecovery !== market.currentMetricValue) {
      market.currentMetricValue = nextRecovery;
      metricChanged = true;
    }
  } else if (market.metricLabel === 'HRV ms') {
    const delta = Math.random() > 0.48 ? 1 : -1;
    const nextHrv = Math.max(
      20,
      Math.min(220, Math.round(market.currentMetricValue + delta))
    );
    if (nextHrv !== market.currentMetricValue) {
      market.currentMetricValue = nextHrv;
      metricChanged = true;
    }
  } else {
    const gap = Math.max(1, market.targetMetricValue - market.currentMetricValue);
    const rate =
      market.metricPrefix === '$'
        ? 0.0012 + Math.random() * 0.0022
        : 0.0008 + Math.random() * 0.0018;
    const inc = Math.max(
      1,
      Math.round(Math.max(gap, market.targetMetricValue * 0.02) * rate * scale)
    );
    market.currentMetricValue = Math.round(market.currentMetricValue + inc);
    metricChanged = true;
  }

  if (Math.random() > 0.25) {
    const likeInc = Math.max(1, Math.round((2 + Math.random() * 14) * scale));
    market.likesCount = Math.round(market.likesCount + likeInc);
    likesChanged = true;
  }

  const currentShares =
    typeof market.sharesCount === 'number'
      ? market.sharesCount
      : Math.max(120, Math.round(market.likesCount * 0.14));
  const currentViews =
    typeof market.viewsCount === 'number'
      ? market.viewsCount
      : market.metricLabel === 'Views'
        ? market.currentMetricValue
        : Math.max(2500, Math.round(market.likesCount * 9.5));

  if (Math.random() > 0.45) {
    market.sharesCount =
      currentShares + Math.max(1, Math.round(Math.random() * 4 * scale));
  } else if (typeof market.sharesCount !== 'number') {
    market.sharesCount = currentShares;
  }

  if (market.metricLabel === 'Views') {
    market.viewsCount = market.currentMetricValue;
  } else {
    market.viewsCount =
      currentViews + Math.max(12, Math.round((25 + Math.random() * 90) * scale));
  }

  if (market.vitalsTelemetry) {
    const v = market.vitalsTelemetry;
    const nextBpm =
      market.metricLabel === 'BPM'
        ? Math.round(market.currentMetricValue)
        : Math.max(60, Math.min(205, v.bpm + Math.round((Math.random() - 0.46) * 3)));
    const nextStrain =
      market.metricLabel === 'Strain'
        ? Number(market.currentMetricValue.toFixed(1))
        : Number(Math.min(20.9, v.strain + (Math.random() > 0.6 ? 0.1 : 0)).toFixed(1));
    const nextHrv =
      market.metricLabel === 'HRV ms'
        ? Math.round(market.currentMetricValue)
        : Math.max(18, Math.min(210, v.hrvMs + (Math.random() > 0.7 ? (Math.random() > 0.5 ? 1 : -1) : 0)));

    let nextRivalComparison = v.rivalComparison ? {...v.rivalComparison} : undefined;
    if (nextRivalComparison) {
      nextRivalComparison.leftBpm = Math.max(
        95,
        Math.min(204, nextRivalComparison.leftBpm + Math.round((Math.random() - 0.48) * 3))
      );
      nextRivalComparison.rightBpm =
        market.metricLabel === 'BPM'
          ? Math.round(market.currentMetricValue)
          : Math.max(
              95,
              Math.min(204, nextRivalComparison.rightBpm + Math.round((Math.random() - 0.48) * 3))
            );
      if (Math.random() > 0.65) {
        nextRivalComparison.leftStrain = Number(
          Math.min(20.9, nextRivalComparison.leftStrain + 0.1).toFixed(1)
        );
        nextRivalComparison.rightStrain = Number(
          Math.min(20.9, nextRivalComparison.rightStrain + 0.1).toFixed(1)
        );
      }
    }

    market.vitalsTelemetry = {
      ...v,
      bpm: nextBpm,
      strain: nextStrain,
      hrvMs: nextHrv,
      ...(nextRivalComparison ? {rivalComparison: nextRivalComparison} : {}),
    };
    vitalsChanged = true;
  }

  if (market.stravaTelemetry) {
    const st = market.stravaTelemetry;
    const nextPct = Number(
      Math.min(98.5, st.progressPct + 0.25 + Math.random() * 0.45).toFixed(1)
    );
    if (nextPct !== st.progressPct) {
      let nextCheckpoints = st.checkpoints;
      if (st.checkpoints.length > 0) {
        const ratio = nextPct / 100;
        const activeIdx = Math.min(
          st.checkpoints.length - 1,
          Math.floor(ratio * st.checkpoints.length)
        );
        nextCheckpoints = st.checkpoints.map((cp, idx) => ({
          ...cp,
          status: idx < activeIdx ? 'done' : idx === activeIdx ? 'active' : 'upcoming',
        }));
      }
      market.stravaTelemetry = {
        ...st,
        progressPct: nextPct,
        checkpoints: nextCheckpoints,
      };
      stravaChanged = true;
    }
  }

  return {metricChanged, likesChanged, vitalsChanged, stravaChanged};
}

function extractYouTubeVideoId(urlStr: string): string | null {
  try {
    const parsed = new URL(urlStr);
    if (parsed.hostname.includes('youtu.be')) {
      return parsed.pathname.split('/').filter(Boolean)[0] ?? null;
    }
    const vParam = parsed.searchParams.get('v');
    if (vParam) return vParam;
    const parts = parsed.pathname.split('/').filter(Boolean);
    const shortsIdx = parts.indexOf('shorts');
    if (shortsIdx !== -1 && parts[shortsIdx + 1]) return parts[shortsIdx + 1];
    const embedIdx = parts.indexOf('embed');
    if (embedIdx !== -1 && parts[embedIdx + 1]) return parts[embedIdx + 1];
    return null;
  } catch {
    return null;
  }
}

function extractTikTokVideoId(urlStr: string): string | null {
  try {
    const parsed = new URL(urlStr);
    const match = parsed.pathname.match(/\/video\/(\d+)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

function extractSpotifyArtistId(urlStr: string): string | null {
  try {
    const parsed = new URL(urlStr);
    const match = parsed.pathname.match(/\/artist\/([a-zA-Z0-9]+)/);
    return match ? match[1] : null;
  } catch {
    return null;
  }
}

async function fetchJsonWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs = 4000
): Promise<{ok: boolean; data: Record<string, unknown> | null}> {
  const safe = assertSafePublicHttpUrl(url);
  if (!safe) return {ok: false, data: null};
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(safe.toString(), {
      ...init,
      signal: controller.signal,
    });
    if (!res.ok) return {ok: false, data: null};
    const data = (await res.json()) as Record<string, unknown>;
    return {ok: true, data};
  } catch {
    return {ok: false, data: null};
  } finally {
    clearTimeout(timer);
  }
}

async function fetchRealProviderMetrics(
  market: AttentionMarket
): Promise<{
  verified: boolean;
  providerApiName?: string;
  currentMetricValue?: number;
  likesCount?: number;
  viewsCount?: number;
  sharesCount?: number;
}> {
  const postUrl = market.sourcePostUrl?.trim() || '';

  // 1. YouTube Data API v3
  if (market.socialSource === 'YouTube Shorts' && process.env.YOUTUBE_API_KEY?.trim() && postUrl) {
    const videoId = extractYouTubeVideoId(postUrl);
    if (videoId) {
      const ytUrl = `https://www.googleapis.com/youtube/v3/videos?part=statistics&id=${encodeURIComponent(videoId)}&key=${encodeURIComponent(process.env.YOUTUBE_API_KEY.trim())}`;
      const {ok, data} = await fetchJsonWithTimeout(ytUrl, {headers: {Accept: 'application/json'}});
      const items = Array.isArray(data?.items) ? (data.items as Array<Record<string, unknown>>) : [];
      const stats = items[0]?.statistics as Record<string, string> | undefined;
      if (ok && stats) {
        const viewCount = Number(stats.viewCount);
        const likeCount = Number(stats.likeCount);
        const commentCount = Number(stats.commentCount);
        const currentMetricValue =
          market.metricLabel === 'Likes' && Number.isFinite(likeCount)
            ? likeCount
            : market.metricLabel === 'Comments' && Number.isFinite(commentCount)
              ? commentCount
              : market.metricLabel === 'Views' && Number.isFinite(viewCount)
                ? viewCount
                : undefined;
        return {
          verified: typeof currentMetricValue === 'number',
          providerApiName: 'youtube_data_v3',
          ...(typeof currentMetricValue === 'number' ? {currentMetricValue} : {}),
          ...(Number.isFinite(likeCount) ? {likesCount: likeCount} : {}),
          ...(Number.isFinite(viewCount) ? {viewsCount: viewCount} : {}),
        };
      }
    }
  }

  // 2. TikTok Display / Open API v2
  const tiktokToken = process.env.TIKTOK_ACCESS_TOKEN?.trim();
  if (market.socialSource === 'TikTok' && tiktokToken && postUrl) {
    const videoId = extractTikTokVideoId(postUrl);
    if (videoId) {
      const {ok, data} = await fetchJsonWithTimeout(
        'https://open.tiktokapis.com/v2/video/query/?fields=id,like_count,comment_count,share_count,view_count',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${tiktokToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({filters: {video_ids: [videoId]}}),
        }
      );
      const videos = ((data?.data as Record<string, unknown> | undefined)?.videos ?? []) as Array<
        Record<string, number>
      >;
      const vid = videos[0];
      if (ok && vid) {
        const currentMetricValue =
          market.metricLabel === 'Likes'
            ? vid.like_count
            : market.metricLabel === 'Shares'
              ? vid.share_count
              : market.metricLabel === 'Comments'
                ? vid.comment_count
                : market.metricLabel === 'Views'
                  ? vid.view_count
                  : undefined;
        return {
          verified: typeof currentMetricValue === 'number',
          providerApiName: 'tiktok_open_v2',
          ...(typeof currentMetricValue === 'number' ? {currentMetricValue} : {}),
          ...(typeof vid.like_count === 'number' ? {likesCount: vid.like_count} : {}),
          ...(typeof vid.view_count === 'number' ? {viewsCount: vid.view_count} : {}),
          ...(typeof vid.share_count === 'number' ? {sharesCount: vid.share_count} : {}),
        };
      }
    }
  }

  // 3. Instagram Graph API (+ IG Media Insights / public reel counts when token is configured)
  const igToken =
    process.env.INSTAGRAM_ACCESS_TOKEN?.trim() || process.env.META_ACCESS_TOKEN?.trim();
  if (market.socialSource === 'IG Reels' && igToken && postUrl) {
    const oembedUrl = `https://graph.facebook.com/v21.0/instagram_oembed?url=${encodeURIComponent(postUrl)}&access_token=${encodeURIComponent(igToken)}`;
    const {ok, data} = await fetchJsonWithTimeout(oembedUrl, {headers: {Accept: 'application/json'}});

    // Also try Graph API /me/media for owned business Reels to read exact like_count & comments_count
    let igLikes: number | undefined;
    const shortcodeMatch = postUrl.match(/\/(?:reel|p)\/([a-zA-Z0-9_-]+)/);
    if (shortcodeMatch?.[1]) {
      const mediaListUrl = `https://graph.facebook.com/v21.0/me/media?fields=id,permalink,like_count,comments_count&limit=25&access_token=${encodeURIComponent(igToken)}`;
      const mediaRes = await fetchJsonWithTimeout(mediaListUrl, {headers: {Accept: 'application/json'}});
      const list = Array.isArray(mediaRes.data?.data)
        ? (mediaRes.data?.data as Array<Record<string, unknown>>)
        : [];
      const matched = list.find(
        (item) =>
          typeof item.permalink === 'string' &&
          item.permalink.includes(shortcodeMatch[1])
      );
      if (matched) {
        const likes = Number(matched.like_count);
        if (Number.isFinite(likes)) igLikes = likes;
      }
    }

    if (ok && data && typeof igLikes === 'number' && market.metricLabel === 'Likes') {
      return {
        verified: true,
        providerApiName: 'meta_instagram_graph',
        likesCount: igLikes,
        currentMetricValue: igLikes,
      };
    }
  }

  // 4. Snapchat Creator / Spotlight API Hook
  const snapToken = process.env.SNAPCHAT_ACCESS_TOKEN?.trim();
  if (market.socialSource === 'Snapchat' && snapToken && postUrl) {
    const profileSlug = market.handle.replace(/^@/, '');
    const snapUrl = `https://businessapi.snapchat.com/v1/public_profiles/${encodeURIComponent(profileSlug)}/stats`;
    const {ok, data} = await fetchJsonWithTimeout(snapUrl, {
      headers: {
        Authorization: `Bearer ${snapToken}`,
        Accept: 'application/json',
      },
    });
    const stats = (data?.stats ?? data?.data) as Record<string, number> | undefined;
    if (ok && stats) {
      const viewCount = Number(stats.views ?? stats.story_views ?? stats.spotlight_views);
      const likeCount = Number(stats.likes ?? stats.favorites);
      return {
        verified: true,
        providerApiName: 'snapchat_creator_api',
        ...(Number.isFinite(viewCount) ? {currentMetricValue: viewCount, viewsCount: viewCount} : {}),
        ...(Number.isFinite(likeCount) ? {likesCount: likeCount} : {}),
      };
    }
  }

  // 5. Spotify Web API (cached client credentials; exact public metric: artist followers)
  let spotifyToken = process.env.SPOTIFY_ACCESS_TOKEN?.trim();
  const runtime = getRuntime();
  if (
    market.socialSource === 'Spotify' &&
    !spotifyToken &&
    runtime.spotifyToken &&
    typeof runtime.spotifyTokenExpiresAt === 'number' &&
    runtime.spotifyTokenExpiresAt > Date.now()
  ) {
    spotifyToken = runtime.spotifyToken;
  }
  if (
    market.socialSource === 'Spotify' &&
    !spotifyToken &&
    process.env.SPOTIFY_CLIENT_ID?.trim() &&
    process.env.SPOTIFY_CLIENT_SECRET?.trim()
  ) {
    const creds = Buffer.from(
      `${process.env.SPOTIFY_CLIENT_ID.trim()}:${process.env.SPOTIFY_CLIENT_SECRET.trim()}`
    ).toString('base64');
    const tokenRes = await fetchJsonWithTimeout('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${creds}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });
    if (tokenRes.ok && typeof tokenRes.data?.access_token === 'string') {
      spotifyToken = tokenRes.data.access_token;
      const expiresInSec = Number(tokenRes.data.expires_in) || 3600;
      runtime.spotifyToken = spotifyToken;
      runtime.spotifyTokenExpiresAt = Date.now() + Math.max(60, expiresInSec - 60) * 1000;
    }
  }
  if (market.socialSource === 'Spotify' && spotifyToken && postUrl) {
    // Note: Spotify's public /v1/tracks API does not expose stream/listen counts, only popularity (0–100).
    // Do NOT mark Listens markets as verified from track popularity — keep them on manual resolution or partner feeds.
    const artistId = extractSpotifyArtistId(postUrl);
    if (artistId) {
      const {ok, data} = await fetchJsonWithTimeout(
        `https://api.spotify.com/v1/artists/${encodeURIComponent(artistId)}`,
        {
          headers: {
            Authorization: `Bearer ${spotifyToken}`,
            Accept: 'application/json',
          },
        }
      );
      if (ok && data) {
        const followersTotal = Number(
          (data.followers as Record<string, unknown> | undefined)?.total
        );
        if (Number.isFinite(followersTotal) && market.metricLabel === 'Subscribers') {
          return {
            verified: true,
            providerApiName: 'spotify_web_api',
            currentMetricValue: followersTotal,
          };
        }
      }
    }
  }

  // 6. Shopify Admin Orders Count API
  const shopDomain = (
    process.env.SHOPIFY_STORE_DOMAIN?.trim() || process.env.SHOPIFY_DOMAIN?.trim() || ''
  ).replace(/^https?:\/\//, '');
  const shopToken =
    process.env.SHOPIFY_ADMIN_TOKEN?.trim() || process.env.SHOPIFY_STOREFRONT_TOKEN?.trim();
  if (market.socialSource === 'Shopify' && shopDomain && shopToken) {
    const shopUrl = `https://${shopDomain}/admin/api/2025-01/orders/count.json?status=any`;
    const {ok, data} = await fetchJsonWithTimeout(shopUrl, {
      headers: {
        'X-Shopify-Access-Token': shopToken,
        Accept: 'application/json',
      },
    });
    const orderCount = Number(data?.count);
    if (ok && Number.isFinite(orderCount)) {
      return {
        verified: true,
        providerApiName: 'shopify_admin_api',
        currentMetricValue: orderCount,
      };
    }
  }

  // 7. Substack Post & Publication API Hook
  const substackKey = process.env.SUBSTACK_API_KEY?.trim();
  if (market.socialSource === 'Substack' && substackKey && postUrl) {
    try {
      const parsed = assertSafePublicHttpUrl(postUrl);
      const slugMatch = parsed?.pathname.match(/^\/p\/([^/?#]+)/i);
      if (parsed && slugMatch?.[1]) {
        const apiUrl = assertSafePublicHttpUrl(
          `https://${parsed.hostname}/api/v1/posts/${encodeURIComponent(slugMatch[1])}`
        );
        if (apiUrl) {
          const {ok, data} = await fetchJsonWithTimeout(apiUrl.toString(), {
            headers: {
              Authorization: `Bearer ${substackKey}`,
              Accept: 'application/json',
            },
          });
          if (ok && data) {
            const likesCount = Number(
              (data.reactions as Record<string, unknown> | undefined)?.['❤'] ??
                data.reaction_count
            );
            const restacks = Number(data.restacks);
            const viewsCount = Number(data.views ?? data.audience_count);
            const resolvedMetric =
              market.metricLabel === 'Restacks' && Number.isFinite(restacks)
                ? restacks
                : market.metricLabel === 'Likes' && Number.isFinite(likesCount)
                  ? likesCount
                  : Number.isFinite(viewsCount)
                    ? viewsCount
                    : undefined;
            return {
              verified: true,
              providerApiName: 'substack_post_api',
              ...(typeof resolvedMetric === 'number'
                ? {currentMetricValue: resolvedMetric}
                : {}),
              ...(Number.isFinite(likesCount) ? {likesCount} : {}),
              ...(Number.isFinite(restacks) ? {sharesCount: restacks} : {}),
              ...(Number.isFinite(viewsCount) ? {viewsCount} : {}),
            };
          }
        }
      }
    } catch {
      // Invalid or unreachable Substack URL
    }
  }

  // 8. StockX Catalog & Resale Market API v2 Hook
  const stockxKey = process.env.STOCKX_API_KEY?.trim();
  const stockxToken = process.env.STOCKX_ACCESS_TOKEN?.trim();
  if (market.socialSource === 'StockX' && stockxKey && stockxToken) {
    const querySlug = postUrl
      ? postUrl.split('/').filter(Boolean).pop()?.replace(/-/g, ' ')
      : market.handle.replace(/^@/, '').replace(/[._]/g, ' ');
    if (querySlug) {
      const searchUrl = `https://api.stockx.com/v2/catalog/search?query=${encodeURIComponent(querySlug)}&pageSize=1`;
      const {ok, data} = await fetchJsonWithTimeout(searchUrl, {
        headers: {
          'x-api-key': stockxKey,
          Authorization: `Bearer ${stockxToken}`,
          Accept: 'application/json',
        },
      });
      const products = Array.isArray(data?.products)
        ? (data.products as Array<Record<string, unknown>>)
        : undefined;
      const first = products?.[0];
      if (ok && first) {
        const marketData = first.market as Record<string, unknown> | undefined;
        const salesCount = Number(marketData?.salesLast72Hours);
        const lastSale = Number(marketData?.lastSale ?? first.retailPrice);
        const resolved =
          market.metricLabel === 'Last Sale' && Number.isFinite(lastSale)
            ? lastSale
            : Number.isFinite(salesCount)
              ? salesCount
              : undefined;
        return {
          verified: true,
          providerApiName: 'stockx_catalog_v2',
          ...(typeof resolved === 'number' ? {currentMetricValue: resolved} : {}),
        };
      }
    }
  }

  return {verified: false};
}

export async function syncSingleMarketFromController(
  market: AttentionMarket,
  options?: {allowDemoFallback?: boolean}
): Promise<{
  updated: boolean;
  verifiedFromApi: boolean;
  mode: FeedSourceMode;
  provider: AttentionMarket['socialSource'];
}> {
  const realFetch = await fetchRealProviderMetrics(market);
  if (realFetch.verified) {
    let changed = false;
    if (
      typeof realFetch.currentMetricValue === 'number' &&
      realFetch.currentMetricValue !== market.currentMetricValue
    ) {
      market.currentMetricValue = realFetch.currentMetricValue;
      changed = true;
    }
    if (typeof realFetch.likesCount === 'number' && realFetch.likesCount !== market.likesCount) {
      market.likesCount = realFetch.likesCount;
      changed = true;
    }
    if (typeof realFetch.viewsCount === 'number' && realFetch.viewsCount !== market.viewsCount) {
      market.viewsCount = realFetch.viewsCount;
      changed = true;
    }
    if (typeof realFetch.sharesCount === 'number' && realFetch.sharesCount !== market.sharesCount) {
      market.sharesCount = realFetch.sharesCount;
      changed = true;
    }
    market.verifiedApiSource = realFetch.providerApiName || 'provider_api';
    market.lastVerifiedAt = new Date().toISOString();
    markMarketSourceMode(market.id, 'provider_api');
    return {
      updated: changed,
      verifiedFromApi: true,
      mode: 'provider_api',
      provider: market.socialSource,
    };
  }

  // Optional live oEmbed reachability check when sourcePostUrl is present
  if (
    market.sourcePostUrl &&
    (market.socialSource === 'TikTok' ||
      market.socialSource === 'Spotify' ||
      market.socialSource === 'YouTube Shorts')
  ) {
    const oembedEndpoint =
      market.socialSource === 'TikTok'
        ? `https://www.tiktok.com/oembed?url=${encodeURIComponent(market.sourcePostUrl)}`
        : market.socialSource === 'Spotify'
          ? `https://open.spotify.com/oembed?url=${encodeURIComponent(market.sourcePostUrl)}`
          : `https://www.youtube.com/oembed?url=${encodeURIComponent(market.sourcePostUrl)}&format=json`;
    const safeUrl = assertSafePublicHttpUrl(oembedEndpoint);
    if (safeUrl) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const res = await fetch(safeUrl.toString(), {
          signal: controller.signal,
          headers: {Accept: 'application/json'},
        });
        clearTimeout(timer);
        if (res.ok) {
          markMarketSourceMode(market.id, 'oembed');
          if (options?.allowDemoFallback === false) {
            return {
              updated: false,
              verifiedFromApi: false,
              mode: 'oembed',
              provider: market.socialSource,
            };
          }
          const tick = advanceMarketTelemetry(market, 4);
          return {
            updated:
              tick.metricChanged ||
              tick.likesChanged ||
              tick.vitalsChanged ||
              tick.stravaChanged,
            verifiedFromApi: false,
            mode: 'oembed',
            provider: market.socialSource,
          };
        }
      } catch {
        // Fallback below
      }
    }
  }

  if (options?.allowDemoFallback === false) {
    return {
      updated: false,
      verifiedFromApi: false,
      mode: 'realtime_stream',
      provider: market.socialSource,
    };
  }

  const tick = advanceMarketTelemetry(market, 4);
  const mode: FeedSourceMode = 'realtime_stream';
  markMarketSourceMode(market.id, mode);
  return {
    updated:
      tick.metricChanged ||
      tick.likesChanged ||
      tick.vitalsChanged ||
      tick.stravaChanged,
    verifiedFromApi: false,
    mode,
    provider: market.socialSource,
  };
}

export function getFeedControllerSnapshot(
  markets: AttentionMarket[],
  filter?: {marketId?: string; provider?: string}
): FeedControllerSnapshot {
  const runtime = getRuntime();
  const nowIso = new Date().toISOString();

  const filtered = markets.filter((m) => {
    if (filter?.marketId && m.id !== filter.marketId) return false;
    if (
      filter?.provider &&
      m.socialSource.toLowerCase() !== filter.provider.toLowerCase()
    ) {
      return false;
    }
    return true;
  });

  const statistics: MarketTelemetryStats[] = filtered.map((m) => ({
    marketId: m.id,
    handle: m.handle,
    provider: m.socialSource,
    metricLabel: m.metricLabel,
    ...(m.metricPrefix ? {metricPrefix: m.metricPrefix} : {}),
    currentMetricValue: m.currentMetricValue,
    targetMetricValue: m.targetMetricValue,
    progressPct: Number(
      Math.min(
        100,
        Math.max(0, (m.currentMetricValue / Math.max(1, m.targetMetricValue)) * 100)
      ).toFixed(2)
    ),
    likesCount: m.likesCount,
    sharesCount:
      typeof m.sharesCount === 'number'
        ? m.sharesCount
        : Math.max(120, Math.round(m.likesCount * 0.14)),
    viewsCount:
      typeof m.viewsCount === 'number'
        ? m.viewsCount
        : m.metricLabel === 'Views'
          ? m.currentMetricValue
          : Math.max(2500, Math.round(m.likesCount * 9.5)),
    outboundClicks: typeof m.outboundClicks === 'number' ? m.outboundClicks : 0,
    closesInSeconds: m.closesInSeconds,
    status: m.status,
    sourceMode: runtime.sourceModes.get(m.id) ?? 'realtime_stream',
    lastUpdatedAt: runtime.lastUpdatedByMarket.get(m.id) ?? nowIso,
    ...(m.vitalsTelemetry ? {vitalsTelemetry: m.vitalsTelemetry} : {}),
    ...(m.stravaTelemetry ? {stravaTelemetry: m.stravaTelemetry} : {}),
  }));

  return {
    ok: true,
    status: 'online',
    lastSyncAt: runtime.lastSyncAt,
    syncCycleCount: runtime.syncCycleCount,
    liveMarketsCount: markets.filter((m) => m.status === 'LIVE').length,
    providers: getProviderCatalog(),
    statistics,
  };
}
