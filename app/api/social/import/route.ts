import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {NextRequest, NextResponse} from 'next/server';
import {assertSafePublicHttpUrl} from '@/lib/feed-controller';
import type {AttentionMarket} from '@/lib/parimutuel';
import {createImportedMarket, ensureStoreHydrated} from '@/lib/server-store';
import {
  checkRateLimit,
  getVerifiedPlayerId,
  isAdminAuthorized,
  isSameOriginPost,
} from '@/lib/session-auth';

const MEDIA_CACHE_DIR = path.join('/tmp', '810-imported-media');

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#064;/g, '@')
    .replace(/&#x2022;/g, '•')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'");
}

function detectSocialSource(
  hostname: string
): AttentionMarket['socialSource'] {
  const h = hostname.toLowerCase();
  if (h.includes('instagram.com')) return 'IG Reels';
  if (h.includes('youtube.com') || h.includes('youtu.be'))
    return 'YouTube Shorts';
  if (h.includes('snapchat.com')) return 'Snapchat';
  if (h.includes('substack.com')) return 'Substack';
  if (h.includes('twitch.tv')) return 'Twitch Clip';
  if (h.includes('spotify.com')) return 'Spotify';
  if (h.includes('myshopify.com') || h.includes('shopify.com')) return 'Shopify';
  if (h.includes('stockx.com')) return 'StockX';
  return 'TikTok';
}

function extractMetaTag(html: string, nameOrProp: string): string | null {
  const escaped = nameOrProp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re1 = new RegExp(
    `<meta[^>]+(?:property|name)=["']${escaped}["'][^>]+content=["']([^"']+)["']`,
    'i'
  );
  const re2 = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+(?:property|name)=["']${escaped}["']`,
    'i'
  );
  const match = html.match(re1) || html.match(re2);
  return match ? decodeHtmlEntities(match[1]) : null;
}

function extractHandleFromMeta(
  title: string | null,
  url: URL,
  source: AttentionMarket['socialSource']
): string {
  if (title) {
    const parenAtMatch = title.match(/\(@([a-zA-Z0-9._]{2,32})\)/);
    if (parenAtMatch) return `@${parenAtMatch[1]}`;
    const atMatch = title.match(/@([a-zA-Z0-9._]{2,32})/);
    if (atMatch) return `@${atMatch[1]}`;
  }
  const pathParts = url.pathname.split('/').filter(Boolean);
  for (const part of pathParts) {
    if (part.startsWith('@')) return part;
  }
  if (source === 'IG Reels' && pathParts.length >= 3 && pathParts[1] === 'reel') {
    return `@${pathParts[0]}`;
  }
  return `@creator.${Math.random().toString(36).slice(2, 5)}`;
}

function getYouTubeVideoId(url: URL): string | null {
  const host = url.hostname.toLowerCase();
  let candidate = '';
  if (host === 'youtu.be' || host.endsWith('.youtu.be')) {
    candidate = url.pathname.split('/').filter(Boolean)[0] || '';
  } else if (host === 'youtube.com' || host.endsWith('.youtube.com')) {
    if (url.pathname === '/watch') {
      candidate = url.searchParams.get('v') || '';
    } else {
      const parts = url.pathname.split('/').filter(Boolean);
      if (
        parts[0] === 'shorts' ||
        parts[0] === 'embed' ||
        parts[0] === 'live'
      ) {
        candidate = parts[1] || '';
      }
    }
  }
  return /^[a-zA-Z0-9_-]{11}$/.test(candidate) ? candidate : null;
}

async function safeFetchPublicUrl(
  initialUrl: URL,
  init: RequestInit,
  timeoutMs: number,
  maxRedirects = 3
): Promise<{res: Response | null; finalUrl: string}> {
  let currentUrl = initialUrl;
  for (let hop = 0; hop <= maxRedirects; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const res = await fetch(currentUrl.toString(), {
        ...init,
        redirect: 'manual',
        signal: controller.signal,
      });
      if (
        res.status >= 300 &&
        res.status < 400 &&
        hop < maxRedirects
      ) {
        const location = res.headers.get('location');
        if (!location) {
          return {res: null, finalUrl: currentUrl.toString()};
        }
        const resolved = new URL(location, currentUrl);
        const safeNext = assertSafePublicHttpUrl(resolved.toString());
        if (!safeNext) {
          return {res: null, finalUrl: currentUrl.toString()};
        }
        currentUrl = safeNext;
        continue;
      }
      return {res, finalUrl: currentUrl.toString()};
    } catch {
      return {res: null, finalUrl: currentUrl.toString()};
    } finally {
      clearTimeout(timer);
    }
  }
  return {res: null, finalUrl: currentUrl.toString()};
}

export async function POST(req: NextRequest) {
  if (!isSameOriginPost(req)) {
    return NextResponse.json(
      {ok: false, error: 'Invalid request origin.'},
      {status: 403}
    );
  }
  await ensureStoreHydrated();

  if (!isAdminAuthorized(req)) {
    return NextResponse.json(
      {ok: false, error: 'Market creation is restricted to authorized operators.'},
      {status: 401}
    );
  }

  const playerId = getVerifiedPlayerId(req) ?? 'admin';

  if (!checkRateLimit(`import:${playerId}`, 30, 60_000)) {
    return NextResponse.json(
      {ok: false, error: 'Too many post imports. Try again shortly.'},
      {status: 429}
    );
  }

  try {
    const body = await req.json();
    const rawUrl = String(body.url || '').trim();
    const customQuestion = String(body.question || '').trim();
    const targetViews = Number(body.targetMetricValue) || 5000000;

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(rawUrl);
    } catch {
      return NextResponse.json(
        {ok: false, error: 'Enter a valid social post URL (https://...).'},
        {status: 400}
      );
    }

    if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
      return NextResponse.json(
        {ok: false, error: 'Only http/https social URLs are supported.'},
        {status: 400}
      );
    }

    const host = parsedUrl.hostname.toLowerCase();
    const allowedHosts = [
      'instagram.com',
      'tiktok.com',
      'youtube.com',
      'youtu.be',
      'snapchat.com',
      'substack.com',
      'twitch.tv',
      'spotify.com',
      'myshopify.com',
      'shopify.com',
      'stockx.com',
    ];
    if (!allowedHosts.some((d) => host === d || host.endsWith(`.${d}`))) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Paste an Instagram, TikTok, YouTube, Snapchat, Substack, Twitch, Spotify, Shopify, or StockX URL.',
        },
        {status: 400}
      );
    }

    const safeInitialUrl = assertSafePublicHttpUrl(parsedUrl.toString());
    if (!safeInitialUrl) {
      return NextResponse.json(
        {ok: false, error: 'Unsupported or private social host.'},
        {status: 400}
      );
    }

    const socialSource = detectSocialSource(host);
    const fetchPageHtml = async (
      userAgent: string
    ): Promise<{html: string; finalUrl: string}> => {
      const {res, finalUrl} = await safeFetchPublicUrl(
        safeInitialUrl,
        {
          headers: {
            'User-Agent': userAgent,
            Accept: 'text/html,application/xhtml+xml',
          },
        },
        6000
      );
      if (!res || !res.ok) {
        return {html: '', finalUrl};
      }
      try {
        return {html: await res.text(), finalUrl};
      } catch {
        return {html: '', finalUrl};
      }
    };

    const initialFetch = await fetchPageHtml(
      'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1'
    );
    let html = initialFetch.html;
    let finalUrl = initialFetch.finalUrl;

    const extractMp4Candidates = (rawHtml: string) => {
      const unescaped = rawHtml
        .replace(/\\\//g, '/')
        .replace(/\\u0025/g, '%')
        .replace(/\\u0026/g, '&');
      const rawMatches =
        unescaped.match(/https?:\/\/[^"'\s<>\\]+\.mp4[^"'\s<>\\]*/gi) || [];
      return rawMatches
        .map((raw) =>
          decodeHtmlEntities(raw).split('\\u003c')[0].split('<')[0]
        )
        .filter((u) => /^https?:\/\//i.test(u));
    };

    let cleanedMp4s = extractMp4Candidates(html);
    if (socialSource === 'IG Reels' && cleanedMp4s.length === 0) {
      const botFetch = await fetchPageHtml(
        'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)'
      );
      if (botFetch.html) {
        if (!html) html = botFetch.html;
        if (botFetch.finalUrl) finalUrl = botFetch.finalUrl;
        cleanedMp4s = extractMp4Candidates(botFetch.html);
      }
    }

    let resolvedParsedUrl = parsedUrl;
    try {
      const maybeResolved = new URL(finalUrl);
      if (assertSafePublicHttpUrl(maybeResolved.toString())) {
        resolvedParsedUrl = maybeResolved;
      }
    } catch {
      // Keep original parsedUrl
    }

    const youtubeId =
      socialSource === 'YouTube Shorts'
        ? getYouTubeVideoId(resolvedParsedUrl)
        : null;
    let ytAuthorName: string | null = null;
    let ytOembedTitle: string | null = null;
    let ytOembedThumb: string | null = null;

    if (youtubeId) {
      try {
        const oembedController = new AbortController();
        const oembedTimer = setTimeout(() => oembedController.abort(), 3500);
        const oembedRes = await fetch(
          `https://www.youtube.com/oembed?url=${encodeURIComponent(`https://www.youtube.com/watch?v=${youtubeId}`)}&format=json`,
          {signal: oembedController.signal}
        );
        clearTimeout(oembedTimer);
        if (oembedRes.ok) {
          const data = (await oembedRes.json()) as {
            title?: string;
            author_name?: string;
            thumbnail_url?: string;
          };
          ytAuthorName = data.author_name?.trim() || null;
          ytOembedTitle = data.title?.trim() || null;
          ytOembedThumb = data.thumbnail_url?.trim() || null;
        }
      } catch {
        // Ignore oEmbed failure and rely on HTML meta tags
      }
    }

    const ogImage =
      extractMetaTag(html, 'og:image') ||
      extractMetaTag(html, 'twitter:image') ||
      (youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/maxresdefault.jpg` : null) ||
      ytOembedThumb;
    const ogVideo =
      extractMetaTag(html, 'og:video:secure_url') ||
      extractMetaTag(html, 'og:video');
    const title =
      extractMetaTag(html, 'twitter:title') ||
      extractMetaTag(html, 'og:title') ||
      ytOembedTitle;
    const ogDescription =
      extractMetaTag(html, 'og:description') || extractMetaTag(html, 'description');
    const keywords = extractMetaTag(html, 'keywords');

    let parsedLikesCount = 0;
    if (ogDescription) {
      const likesMatch = ogDescription.match(/([\d,.]+)\s*([KMB])?\s+likes?/i);
      if (likesMatch) {
        const base = Number(likesMatch[1].replace(/,/g, ''));
        const suffix = (likesMatch[2] || '').toUpperCase();
        const mult =
          suffix === 'B' ? 1e9 : suffix === 'M' ? 1e6 : suffix === 'K' ? 1e3 : 1;
        if (Number.isFinite(base) && base > 0) {
          parsedLikesCount = Math.round(base * mult);
        }
      }
    }

    let handle = extractHandleFromMeta(title, resolvedParsedUrl, socialSource);
    if (ytAuthorName && handle.startsWith('@creator.')) {
      const cleanAuthor = ytAuthorName.replace(/[^a-zA-Z0-9._-]/g, '').toLowerCase();
      if (cleanAuthor.length >= 2) {
        handle = `@${cleanAuthor.slice(0, 28)}`;
      }
    }
    const slug = `soc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    let externalMediaUrl: string | undefined;
    const safeOgImageUrl = ogImage ? assertSafePublicHttpUrl(ogImage) : null;
    if (safeOgImageUrl) {
      try {
        const {res: imgRes} = await safeFetchPublicUrl(
          safeOgImageUrl,
          {headers: {'User-Agent': 'Mozilla/5.0'}},
          4500
        );
        const contentType = imgRes?.headers.get('content-type') || '';
        if (imgRes?.ok && /^image\//i.test(contentType)) {
          const arrayBuf = await imgRes.arrayBuffer();
          if (arrayBuf.byteLength > 0 && arrayBuf.byteLength <= 4_000_000) {
            if (!fs.existsSync(MEDIA_CACHE_DIR)) {
              fs.mkdirSync(MEDIA_CACHE_DIR, {recursive: true});
            }
            const fileName = `${slug}.jpg`;
            fs.writeFileSync(
              path.join(MEDIA_CACHE_DIR, fileName),
              Buffer.from(arrayBuf)
            );
            externalMediaUrl = `/api/media/${fileName}`;
          }
        }
      } catch {
        // Fallback to gradient / built-in cover
      }
    }

    // Extract & cache progressive MP4 video when available (e.g. Instagram Reels/Posts)
    let videoUrl: string | undefined;
    const progressiveVideoCandidate =
      cleanedMp4s.find((u) => u.includes('_nc_vs=')) ||
      (ogVideo && /\.mp4/i.test(ogVideo) ? ogVideo : undefined) ||
      cleanedMp4s.find((u) => !u.includes('audio'));

    const safeVideoCandidateUrl = progressiveVideoCandidate
      ? assertSafePublicHttpUrl(progressiveVideoCandidate)
      : null;

    if (safeVideoCandidateUrl) {
      try {
        const {res: vidRes} = await safeFetchPublicUrl(
          safeVideoCandidateUrl,
          {headers: {'User-Agent': 'Mozilla/5.0'}},
          9000
        );
        const contentType = vidRes?.headers.get('content-type') || '';
        if (
          vidRes?.ok &&
          (/^(video\/|application\/octet-stream)/i.test(contentType) || !contentType)
        ) {
          const vidBuf = await vidRes.arrayBuffer();
          if (vidBuf.byteLength > 0 && vidBuf.byteLength <= 25_000_000) {
            if (!fs.existsSync(MEDIA_CACHE_DIR)) {
              fs.mkdirSync(MEDIA_CACHE_DIR, {recursive: true});
            }
            const videoFileName = `${slug}.mp4`;
            fs.writeFileSync(
              path.join(MEDIA_CACHE_DIR, videoFileName),
              Buffer.from(vidBuf)
            );
            videoUrl = `/api/media/${videoFileName}`;
          }
        }
      } catch {
        // Keep cached poster fallback if video stream download times out
      }
    }

    const topicSnippet = keywords
      ? keywords
          .split(',')
          .slice(0, 3)
          .map((s) => s.trim())
          .filter(Boolean)
          .join(' · ')
      : '';

    const cleanCreatorName =
      ytAuthorName || handle.replace(/^@/, '') + ` · ${socialSource}`;
    const generatedQuestion =
      customQuestion ||
      `Will ${handle}’s ${socialSource} post${topicSnippet ? ` (${topicSnippet})` : ''} pass ${(targetViews / 1_000_000).toFixed(1).replace(/\.0$/, '')}M views in 48h?`;
    const isYoutubeLandscape =
      Boolean(youtubeId) && !resolvedParsedUrl.pathname.toLowerCase().includes('/shorts/');

    const market: AttentionMarket = {
      id: `mkt-${slug}`,
      handle,
      creatorName: cleanCreatorName,
      creatorRole: `Trending Culture · ${socialSource} Import`,
      category: 'Trending Culture',
      subCategory: 'Creators',
      isOffTheClock: false,
      socialSource,
      sourcePostUrl: resolvedParsedUrl.toString(),
      question: generatedQuestion,
      resolutionCriteria: `Settles YES if ${handle}’s pulled ${socialSource} post reaches ${targetViews.toLocaleString('en-US')} views before market close.`,
      metricLabel: 'Views',
      currentMetricValue: Math.round(targetViews * 0.42),
      targetMetricValue: targetViews,
      closesInSeconds: 21600,
      status: 'LIVE',
      likesCount: parsedLikesCount,
      mediaKey: 'viral_bodega_shoot',
      ...(isYoutubeLandscape ? {mediaLayout: 'landscape' as const} : {}),
      externalMediaUrl,
      videoUrl,
      fallbackGradient: 'from-purple-950 via-zinc-900 to-black',
      pools: {
        CC: {yes: 25000, no: 25000},
      },
      creatorPool: {
        ccAmount: 2500,
        claimStatus: 'UNCLAIMED',
        claimToken: `claim-${crypto.randomBytes(16).toString('base64url')}`,
        notified: false,
      },
      recentActivity: [],
      comments: [],
    };

    const saved = createImportedMarket(market, playerId);
    return NextResponse.json(saved);
  } catch {
    return NextResponse.json(
      {ok: false, error: 'Failed to pull social media post.'},
      {status: 500}
    );
  }
}
