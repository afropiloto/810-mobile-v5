import fs from 'node:fs';
import path from 'node:path';
import {NextRequest, NextResponse} from 'next/server';
import {withLive} from '@/lib/live/route';
import {saveMedia} from '@/lib/live/media';
import type {AttentionMarket} from '@/lib/parimutuel';
import {createImportedMarket} from '@/lib/server-store';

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
  if (h.includes('twitch.tv')) return 'Twitch Clip';
  if (h.includes('spotify.com')) return 'Spotify';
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

async function POSTHandler(req: NextRequest) {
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
      'twitch.tv',
      'spotify.com',
    ];
    if (!allowedHosts.some((d) => host === d || host.endsWith(`.${d}`))) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Paste an Instagram Reel, TikTok, YouTube Shorts, or Twitch URL.',
        },
        {status: 400}
      );
    }

    const socialSource = detectSocialSource(host);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 5500);

    let html = '';
    try {
      const res = await fetch(parsedUrl.toString(), {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
          Accept: 'text/html,application/xhtml+xml',
        },
        redirect: 'follow',
        signal: controller.signal,
      });
      if (res.ok) {
        html = await res.text();
      }
    } catch {
      // Fall back gracefully if social site rate-limits
    } finally {
      clearTimeout(timeoutId);
    }

    const ogImage =
      extractMetaTag(html, 'og:image') || extractMetaTag(html, 'twitter:image');
    const ogVideo =
      extractMetaTag(html, 'og:video:secure_url') ||
      extractMetaTag(html, 'og:video');
    const title =
      extractMetaTag(html, 'twitter:title') || extractMetaTag(html, 'og:title');
    const keywords = extractMetaTag(html, 'keywords');

    const handle = extractHandleFromMeta(title, parsedUrl, socialSource);
    const slug = `soc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    let externalMediaUrl: string | undefined;
    if (ogImage && /^https?:\/\//i.test(ogImage)) {
      try {
        const imgController = new AbortController();
        const imgTimer = setTimeout(() => imgController.abort(), 4500);
        const imgRes = await fetch(ogImage, {
          headers: {'User-Agent': 'Mozilla/5.0'},
          signal: imgController.signal,
        });
        clearTimeout(imgTimer);
        if (imgRes.ok) {
          const arrayBuf = await imgRes.arrayBuffer();
          if (arrayBuf.byteLength > 0 && arrayBuf.byteLength <= 4_000_000) {
            const fileName = `${slug}.jpg`;
            const blobUrl = await saveMedia(fileName, Buffer.from(arrayBuf), 'image/jpeg');
            if (blobUrl) {
              externalMediaUrl = blobUrl;
            } else {
              if (!fs.existsSync(MEDIA_CACHE_DIR)) {
                fs.mkdirSync(MEDIA_CACHE_DIR, {recursive: true});
              }
              fs.writeFileSync(
                path.join(MEDIA_CACHE_DIR, fileName),
                Buffer.from(arrayBuf)
              );
              externalMediaUrl = `/api/media/${fileName}`;
            }
          }
        }
      } catch {
        // Fallback to gradient / built-in cover
      }
    }

    // Extract & cache progressive MP4 video when available (e.g. Instagram Reels)
    let videoUrl: string | undefined;
    const rawMp4Matches = html.match(/https?:[^"'\s<>]+\.mp4[^"'\s<>]*/gi) || [];
    const cleanedMp4s = rawMp4Matches
      .map((raw) =>
        decodeHtmlEntities(raw.replace(/\\\//g, '/').replace(/\\u0025/g, '%'))
          .split('\\u003c')[0]
          .split('<')[0]
      )
      .filter((u) => /^https?:\/\//i.test(u));

    const progressiveVideoCandidate =
      cleanedMp4s.find((u) => u.includes('_nc_vs=')) ||
      (ogVideo && /\.mp4/i.test(ogVideo) ? ogVideo : undefined) ||
      cleanedMp4s.find((u) => !u.includes('audio'));

    if (progressiveVideoCandidate) {
      try {
        const vidController = new AbortController();
        const vidTimer = setTimeout(() => vidController.abort(), 9000);
        const vidRes = await fetch(progressiveVideoCandidate, {
          headers: {'User-Agent': 'Mozilla/5.0'},
          signal: vidController.signal,
        });
        clearTimeout(vidTimer);
        if (vidRes.ok) {
          const vidBuf = await vidRes.arrayBuffer();
          if (vidBuf.byteLength > 0 && vidBuf.byteLength <= 25_000_000) {
            const videoFileName = `${slug}.mp4`;
            const blobUrl = await saveMedia(videoFileName, Buffer.from(vidBuf), 'video/mp4');
            if (blobUrl) {
              videoUrl = blobUrl;
            } else {
              if (!fs.existsSync(MEDIA_CACHE_DIR)) {
                fs.mkdirSync(MEDIA_CACHE_DIR, {recursive: true});
              }
              fs.writeFileSync(
                path.join(MEDIA_CACHE_DIR, videoFileName),
                Buffer.from(vidBuf)
              );
              videoUrl = `/api/media/${videoFileName}`;
            }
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
      handle.replace(/^@/, '') + ` · ${socialSource}`;
    const generatedQuestion =
      customQuestion ||
      `Will ${handle}’s ${socialSource} post${topicSnippet ? ` (${topicSnippet})` : ''} pass ${(targetViews / 1_000_000).toFixed(1).replace(/\.0$/, '')}M views in 48h?`;

    const market: AttentionMarket = {
      id: `mkt-${slug}`,
      handle,
      creatorName: cleanCreatorName,
      creatorRole: `Trending Culture · ${socialSource} Import`,
      category: 'Trending Culture',
      subCategory: 'Creators',
      isOffTheClock: false,
      socialSource,
      sourcePostUrl: parsedUrl.toString(),
      question: generatedQuestion,
      resolutionCriteria: `Settles YES if ${handle}’s pulled ${socialSource} post reaches ${targetViews.toLocaleString('en-US')} views before market close.`,
      metricLabel: 'Views',
      currentMetricValue: Math.round(targetViews * 0.42),
      targetMetricValue: targetViews,
      closesInSeconds: 21600,
      opensAt: new Date().toISOString(),
      closesAt: new Date(Date.now() + 21600 * 1000).toISOString(),
      startMetricValue: Math.round(targetViews * 0.42),
      simulated: true,
      status: 'LIVE',
      likesCount: 124000,
      mediaKey: 'viral_bodega_shoot',
      externalMediaUrl,
      videoUrl,
      fallbackGradient: 'from-purple-950 via-zinc-900 to-black',
      pools: {
        SC: {yes: 1000, no: 1000},
        CC: {yes: 500000, no: 500000},
      },
      creatorPool: {
        scAmount: 50,
        ccAmount: 50000,
        claimStatus: 'UNCLAIMED',
        claimToken: `claim-${slug}`,
        notified: false,
      },
      recentActivity: [],
      comments: [],
    };

    const saved = createImportedMarket(market);
    return NextResponse.json(saved);
  } catch {
    return NextResponse.json(
      {ok: false, error: 'Failed to pull social media post.'},
      {status: 500}
    );
  }
}

// Pulling a post downloads its media; allow time for that.
export const maxDuration = 60;

// Live demo: the imported market is saved to the shared database like any other change.
export const POST = withLive(POSTHandler);
