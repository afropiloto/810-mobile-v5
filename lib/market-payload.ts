import crypto from 'node:crypto';
import {assertSafePublicHttpUrl} from '@/lib/feed-controller';
import type {AttentionMarket, ResolutionMode} from '@/lib/parimutuel';

export function buildAdminMarketPayload(
  raw: Record<string, unknown>
): {ok: true; market: AttentionMarket} | {ok: false; error: string} {
  const rawHandle = String(raw.handle || '').trim();
  const question = String(raw.question || '').trim();
  if (!rawHandle || !question) {
    return {
      ok: false,
      error: 'Market handle and question are required.',
    };
  }

  const handle = rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`;
  const slug = `adm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const id = String(raw.id || '').trim() || `mkt-${slug}`;

  const rawSourceUrl =
    typeof raw.sourcePostUrl === 'string' ? raw.sourcePostUrl.trim() : '';
  const safeSourceUrl = rawSourceUrl
    ? assertSafePublicHttpUrl(rawSourceUrl)?.toString()
    : undefined;
  if (rawSourceUrl && !safeSourceUrl) {
    return {ok: false, error: 'Invalid or private sourcePostUrl.'};
  }

  const rawExtMedia =
    typeof raw.externalMediaUrl === 'string'
      ? raw.externalMediaUrl.trim()
      : '';
  const safeExtMedia = rawExtMedia
    ? rawExtMedia.startsWith('/api/media/')
      ? rawExtMedia
      : assertSafePublicHttpUrl(rawExtMedia)?.toString()
    : undefined;
  if (rawExtMedia && !safeExtMedia) {
    return {ok: false, error: 'Invalid externalMediaUrl.'};
  }

  const rawVideoUrl =
    typeof raw.videoUrl === 'string' ? raw.videoUrl.trim() : '';
  const safeVideoUrl = rawVideoUrl
    ? rawVideoUrl.startsWith('/api/media/')
      ? rawVideoUrl
      : assertSafePublicHttpUrl(rawVideoUrl)?.toString()
    : undefined;
  if (rawVideoUrl && !safeVideoUrl) {
    return {ok: false, error: 'Invalid videoUrl.'};
  }

  const rawPools = raw.pools as {CC?: {yes?: unknown; no?: unknown}} | undefined;
  const yesPool = Math.max(
    1000,
    Math.round(
      Number(rawPools?.CC?.yes ?? raw.initialPoolYes) || 25_000
    )
  );
  const noPool = Math.max(
    1000,
    Math.round(
      Number(rawPools?.CC?.no ?? raw.initialPoolNo) || 25_000
    )
  );

  const metricLabel =
    (raw.metricLabel as AttentionMarket['metricLabel']) || 'Views';
  const targetMetricValue = Math.max(
    1,
    Number(raw.targetMetricValue) || 1_000_000
  );
  const currentMetricValue = Math.max(
    0,
    Number(raw.currentMetricValue) || Math.round(targetMetricValue * 0.35)
  );
  const likesCount = Math.max(0, Math.round(Number(raw.likesCount) || 25_000));
  const rawCreatorPool = raw.creatorPool as
    | Partial<AttentionMarket['creatorPool']>
    | undefined;

  const market: AttentionMarket = {
    id,
    handle,
    creatorName:
      String(raw.creatorName || '').trim() || handle.replace(/^@/, ''),
    creatorRole:
      String(raw.creatorRole || '').trim() ||
      `${String(raw.category || 'Trending Culture')} · Featured`,
    category:
      (raw.category as AttentionMarket['category']) || 'Trending Culture',
    subCategory: String(raw.subCategory || '').trim() || 'Creators',
    isOffTheClock: Boolean(raw.isOffTheClock),
    socialSource:
      (raw.socialSource as AttentionMarket['socialSource']) || 'IG Reels',
    ...(safeSourceUrl ? {sourcePostUrl: safeSourceUrl} : {}),
    question,
    resolutionCriteria:
      String(raw.resolutionCriteria || '').trim() ||
      `Settles YES if ${handle} reaches ${targetMetricValue.toLocaleString('en-US')} ${metricLabel.toLowerCase()} before market close.`,
    metricLabel,
    ...(raw.metricPrefix === '$' ? {metricPrefix: '$' as const} : {}),
    currentMetricValue,
    targetMetricValue,
    closesInSeconds: Math.max(
      60,
      Math.round(Number(raw.closesInSeconds) || 21_600)
    ),
    status: 'LIVE',
    ...(raw.resolutionMode === 'MANUAL' ||
    raw.resolutionMode === 'API_AUTO' ||
    raw.resolutionMode === 'DEMO_SIM'
      ? {resolutionMode: raw.resolutionMode as ResolutionMode}
      : {}),
    likesCount,
    ...(typeof raw.sharesCount === 'number'
      ? {sharesCount: Math.max(0, Math.round(raw.sharesCount))}
      : {}),
    ...(typeof raw.viewsCount === 'number'
      ? {viewsCount: Math.max(0, Math.round(raw.viewsCount))}
      : {}),
    outboundClicks: 0,
    mediaKey: String(raw.mediaKey || '').trim() || 'viral_bodega_shoot',
    ...(safeExtMedia ? {externalMediaUrl: safeExtMedia} : {}),
    ...(safeVideoUrl ? {videoUrl: safeVideoUrl} : {}),
    ...(raw.mediaLayout === 'landscape' || raw.mediaLayout === 'portrait'
      ? {mediaLayout: raw.mediaLayout as 'portrait' | 'landscape'}
      : {}),
    fallbackGradient:
      String(raw.fallbackGradient || '').trim() ||
      'from-zinc-900 via-black to-black',
    pools: {
      CC: {yes: yesPool, no: noPool},
    },
    creatorPool: {
      ccAmount: Math.max(
        1000,
        Math.round(
          Number(rawCreatorPool?.ccAmount ?? raw.creatorPoolCc) ||
            Math.round((yesPool + noPool) * 0.05)
        )
      ),
      claimStatus: 'UNCLAIMED',
      claimToken:
        String(rawCreatorPool?.claimToken || '').trim() ||
        `claim-${crypto.randomBytes(16).toString('base64url')}`,
      notified: Boolean(rawCreatorPool?.notified),
    },
    recentActivity: Array.isArray(raw.recentActivity)
      ? (raw.recentActivity as AttentionMarket['recentActivity'])
      : [],
    comments: Array.isArray(raw.comments)
      ? (raw.comments as AttentionMarket['comments'])
      : [],
  };

  return {ok: true, market};
}
