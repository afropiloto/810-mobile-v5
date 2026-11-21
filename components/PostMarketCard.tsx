'use client';

import {useEffect, useRef, useState} from 'react';
import Image from 'next/image';
import {
  Check,
  Clock,
  ExternalLink,
  Gift,
  Heart,
  MessageCircle,
  Play,
  Plus,
  Share2,
  TrendingUp,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  motion,
  useMotionValue,
  useTransform,
  type PanInfo,
} from 'motion/react';
import {MARKET_MEDIA} from '@/lib/market-media';
import type {AttentionMarket, BidSide, CoinType} from '@/lib/parimutuel';
import {
  calculateParimutuelQuote,
  formatCoinAmount,
  formatCompactCount,
  formatCountdown,
  formatMetricProgress,
} from '@/lib/parimutuel';
import CommentDrawer from './CommentDrawer';
import {HostSourceLogo} from './SocialBrandLogo';

function getCreatorSocialUrl(
  handle: string,
  source: AttentionMarket['socialSource']
): string {
  const clean = handle.replace(/^@/, '');
  if (source === 'YouTube Shorts') return `https://www.youtube.com/@${clean}`;
  if (source === 'IG Reels' || source === 'Shopify' || source === 'SNKRS') {
    return `https://www.instagram.com/${clean}/`;
  }
  if (source === 'Twitch Clip' || source === 'Live Stream') {
    return `https://www.twitch.tv/${clean}`;
  }
  if (source === 'Spotify' || source === 'Shazam') {
    return `https://open.spotify.com/search/${encodeURIComponent(clean)}`;
  }
  if (source === 'Netflix') {
    return `https://www.netflix.com/search?q=${encodeURIComponent(clean)}`;
  }
  if (source === 'Box Office') {
    return `https://www.imdb.com/find/?q=${encodeURIComponent(clean)}`;
  }
  if (source === 'Ticket Drop') {
    return `https://www.ticketmaster.com/search?q=${encodeURIComponent(clean)}`;
  }
  return `https://www.tiktok.com/@${clean}`;
}

interface PostMarketCardProps {
  market: AttentionMarket;
  activeCoin: CoinType;
  isActive: boolean;
  isLiked: boolean;
  isFollowing: boolean;
  isCommentsOpen: boolean;
  isVideoMuted: boolean;
  audioNeedsGesture: boolean;
  userHandle: string;
  onToggleLike: (marketId: string) => void;
  onToggleFollow: (handle: string) => void;
  onSelectBid: (
    marketId: string,
    side: BidSide,
    source?: 'tap' | 'swipe'
  ) => void;
  onOpenComments: (marketId: string) => void;
  onAddComment: (
    marketId: string,
    text: string,
    stance?: BidSide
  ) => Promise<void>;
  onOpenCreatorClaim: (marketId: string) => void;
  onOpenShare: (marketId: string) => void;
  onToggleVideoMute: () => void;
  onAudioNeedsGesture: () => void;
}

export default function PostMarketCard({
  market,
  activeCoin,
  isActive,
  isLiked,
  isFollowing,
  isCommentsOpen,
  isVideoMuted,
  audioNeedsGesture,
  userHandle,
  onToggleLike,
  onToggleFollow,
  onSelectBid,
  onOpenComments,
  onAddComment,
  onOpenCreatorClaim,
  onOpenShare,
  onToggleVideoMute,
  onAudioNeedsGesture,
}: PostMarketCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [remoteImgFailed, setRemoteImgFailed] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const isDraggingRef = useRef(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const effectiveMuted = isVideoMuted || audioNeedsGesture;

  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 0, 220], [-9, 0, 9]);
  const noStampOpacity = useTransform(x, [-110, -24, 0], [1, 0.25, 0]);
  const yesStampOpacity = useTransform(x, [0, 24, 110], [0, 0.25, 1]);
  const noGlowOpacity = useTransform(x, [-140, 0], [0.35, 0]);
  const yesGlowOpacity = useTransform(x, [0, 140], [0, 0.35]);

  const pool = market.pools[activeCoin];
  const quote = calculateParimutuelQuote(pool.yes, pool.no, 'YES', 0, pool);
  const mediaSrc = MARKET_MEDIA[market.mediaKey];
  const remoteSrc = market.mediaUrl;

  useEffect(() => {
    const vid = videoRef.current;
    if (!vid || !market.videoUrl) return;

    if (isActive) {
      vid.muted = effectiveMuted;
      const playPromise = vid.play();
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            setIsPaused(false);
            setAutoplayBlocked(false);
          })
          .catch(() => {
            if (!effectiveMuted) {
              vid.muted = true;
              onAudioNeedsGesture();
              vid
                .play()
                .then(() => {
                  setIsPaused(false);
                  setAutoplayBlocked(false);
                })
                .catch(() => {
                  setAutoplayBlocked(true);
                });
            } else {
              setAutoplayBlocked(true);
            }
          });
      }
    } else {
      vid.pause();
    }
  }, [isActive, market.videoUrl, effectiveMuted, onAudioNeedsGesture]);

  const handleToggleVideoPlay = () => {
    if (isDraggingRef.current) return;
    const vid = videoRef.current;
    if (!vid) return;

    if (vid.paused) {
      vid.muted = isVideoMuted;
      vid
        .play()
        .then(() => {
          setIsPaused(false);
          setAutoplayBlocked(false);
        })
        .catch(() => {
          vid.muted = true;
          onAudioNeedsGesture();
          vid.play().catch(() => {});
        });
    } else {
      vid.pause();
      setIsPaused(true);
    }
  };

  const handleToggleMute = () => {
    if (isDraggingRef.current) return;
    const vid = videoRef.current;
    const nextMuted = audioNeedsGesture ? false : !isVideoMuted;
    if (vid) {
      vid.muted = nextMuted;
      if (vid.paused) {
        vid
          .play()
          .then(() => {
            setIsPaused(false);
            setAutoplayBlocked(false);
          })
          .catch(() => {});
      }
    }
    onToggleVideoMute();
  };

  const metricPct = Math.min(
    100,
    Math.max(0, (market.currentMetricValue / market.targetMetricValue) * 100)
  );

  const handleShare = () => {
    if (isDraggingRef.current) return;
    onOpenShare(market.id);
  };

  const articleRef = useRef<HTMLElement>(null);

  // While a card is being swiped sideways, freeze the vertical feed so a diagonal
  // finger movement can't also scroll the card up or down.
  const setFeedScrollLocked = (locked: boolean) => {
    const feed = articleRef.current?.closest<HTMLElement>('[data-feed-scroll]');
    if (feed) feed.style.overflowY = locked ? 'hidden' : '';
  };

  const handleDragStart = () => {
    isDraggingRef.current = true;
  };

  const handleDragEnd = (
    _event: MouseEvent | TouchEvent | PointerEvent,
    info: PanInfo
  ) => {
    setTimeout(() => {
      isDraggingRef.current = false;
    }, 140);
    setFeedScrollLocked(false);

    if (market.status === 'SETTLED') return;

    // Swipe LEFT -> lockIn NO (neon pink left)
    if (info.offset.x <= -85 || info.velocity.x <= -420) {
      onSelectBid(market.id, 'NO', 'swipe');
      return;
    }

    // Swipe RIGHT -> lockIn YES (neon lime right)
    if (info.offset.x >= 85 || info.velocity.x >= 420) {
      onSelectBid(market.id, 'YES', 'swipe');
    }
  };

  return (
    <motion.article
      aria-label={`Market by ${market.handle}`}
      drag={market.status === 'LIVE' ? 'x' : false}
      ref={articleRef}
      dragDirectionLock
      onDirectionLock={(axis) => setFeedScrollLocked(axis === 'x')}
      dragConstraints={{left: 0, right: 0}}
      dragElastic={0.48}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      style={{x, rotate, touchAction: 'pan-y'}}
      className={`relative h-full w-full overflow-hidden rounded-none bg-zinc-900 select-none transition-opacity duration-200 cursor-grab active:cursor-grabbing ${
        isActive ? 'opacity-100' : 'opacity-80'
      }`}
    >
      {/* Fallback CSS Gradient Container */}
      <div
        className={`absolute inset-0 bg-gradient-to-br ${market.fallbackGradient} flex items-center justify-center`}
      >
        <TrendingUp className="h-10 w-10 text-zinc-700" aria-hidden="true" />
      </div>

      {/* Live markets: the real source image (video thumbnail) */}
      {remoteSrc && !remoteImgFailed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={remoteSrc}
          alt={market.question}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setRemoteImgFailed(true)}
          className="absolute inset-0 h-full w-full object-cover object-center pointer-events-none"
        />
      )}

      {/* Full-bleed 9:16 Social Post Visual (Video Reel, Imported Media, or Static Image) */}
      {market.externalMediaUrl && !imgFailed ? (
        <img
          src={market.externalMediaUrl}
          alt={market.question}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setImgFailed(true)}
          className="absolute inset-0 h-full w-full object-cover object-center pointer-events-none"
        />
      ) : (
        mediaSrc &&
        !imgFailed && (
          <Image
            src={mediaSrc}
            alt={market.question}
            fill
            sizes="(max-width: 1024px) 100vw, 440px"
            priority={isActive}
            referrerPolicy="no-referrer"
            draggable={false}
            onError={() => setImgFailed(true)}
            className={`object-cover ${
              market.mediaKey === 'rholdn_reunion_amanda'
                ? 'object-top'
                : 'object-center'
            } pointer-events-none`}
          />
        )
      )}

      {market.videoUrl && (
        <>
          <video
            ref={videoRef}
            src={market.videoUrl}
            poster={market.externalMediaUrl || mediaSrc?.src}
            autoPlay={isActive}
            loop
            muted={effectiveMuted}
            playsInline
            preload={isActive ? 'auto' : 'metadata'}
            onPlay={() => {
              setIsPaused(false);
              setAutoplayBlocked(false);
            }}
            onPause={() => {
              if (isActive) setIsPaused(true);
            }}
            className="absolute inset-0 h-full w-full object-cover object-center pointer-events-none"
          />

          <button
            type="button"
            onClick={handleToggleVideoPlay}
            aria-label={isPaused || autoplayBlocked ? 'Play video' : 'Pause video'}
            className="absolute inset-0 z-[5] flex items-center justify-center bg-transparent cursor-pointer focus-visible:outline-none"
          >
            {(isPaused || autoplayBlocked) && (
              <span className="flex h-16 w-16 items-center justify-center rounded-full border border-white/25 bg-zinc-950/75 backdrop-blur-md text-[#CCFF00] shadow-2xl transition-transform active:scale-95">
                <Play className="h-7 w-7 fill-[#CCFF00] ml-0.5" aria-hidden="true" />
              </span>
            )}
          </button>
        </>
      )}

      {/* Measured Contrast Scrims */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-zinc-950/85 via-zinc-950/35 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[50%] bg-gradient-to-t from-zinc-950 via-zinc-950/85 to-transparent"
      />

      {/* Tinder Swipe Edge Glows & Stamps (Left = NO neon pink, Right = YES neon lime) */}
      <motion.div
        aria-hidden="true"
        style={{opacity: noGlowOpacity}}
        className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-r from-[#FF2E93]/35 via-transparent to-transparent ring-2 ring-inset ring-[#FF2E93]"
      />
      <motion.div
        aria-hidden="true"
        style={{opacity: yesGlowOpacity}}
        className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-l from-[#CCFF00]/35 via-transparent to-transparent ring-2 ring-inset ring-[#CCFF00]"
      />

      <motion.div
        aria-hidden="true"
        style={{opacity: yesStampOpacity}}
        className="pointer-events-none absolute left-5 top-28 z-30 -rotate-12 rounded-2xl border-4 border-[#CCFF00] bg-zinc-950/85 px-4 py-2 font-display text-xl font-extrabold tracking-tight text-[#CCFF00] shadow-2xl"
      >
        lockIn {market.rivalsMatchup ? market.rivalsMatchup.rightLabel : 'YES'}
      </motion.div>

      <motion.div
        aria-hidden="true"
        style={{opacity: noStampOpacity}}
        className="pointer-events-none absolute right-5 top-28 z-30 rotate-12 rounded-2xl border-4 border-[#FF2E93] bg-zinc-950/85 px-4 py-2 font-display text-xl font-extrabold tracking-tight text-[#FF2E93] shadow-2xl"
      >
        lockIn {market.rivalsMatchup ? market.rivalsMatchup.leftLabel : 'NO'}
      </motion.div>

      {/* Live Attention Market Status Bar (Host Logo + Metric Progress + Countdown) */}
      <div className="relative z-10 px-3 sm:px-4 pt-2.5 sm:pt-3.5">
        <div className="rounded-xl border border-white/10 bg-zinc-950/75 backdrop-blur-md px-2.5 py-2">
          <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
            <div className="flex min-w-0 items-center gap-1.5 font-semibold text-zinc-100">
              <HostSourceLogo source={market.socialSource} />
              <span className="truncate">
                {market.status === 'SETTLED' ? 'FINAL · ' : ''}
                {formatMetricProgress(
                  market.currentMetricValue,
                  market.targetMetricValue,
                  market.metricLabel,
                  market.metricPrefix
                )}
              </span>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center gap-1 text-zinc-300">
                <Clock className="h-3 w-3 text-zinc-400" aria-hidden="true" />
                <span>
                  {market.status === 'SETTLED'
                    ? `Settled ${market.outcome}`
                    : formatCountdown(market.closesInSeconds)}
                </span>
              </span>
              <span className="font-bold text-[#CCFF00]">
                {metricPct.toFixed(0)}%
              </span>
            </div>
          </div>

          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              style={{width: `${metricPct}%`}}
              className="h-full bg-[#CCFF00] transition-all duration-300"
            />
          </div>
        </div>
      </div>

      {/* Right-Side TikTok Social, Live Comments & Creator Claim Rail */}
      <div className="absolute right-2.5 bottom-28 sm:bottom-32 z-20 flex flex-col items-center gap-2">
        {market.videoUrl && (
          <button
            type="button"
            data-video-mute-btn="true"
            onClick={handleToggleMute}
            aria-label={effectiveMuted ? 'Turn sound on' : 'Mute video'}
            aria-pressed={!effectiveMuted}
            className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-xl bg-zinc-950/60 backdrop-blur-sm px-1.5 py-1.5 text-zinc-100 hover:bg-zinc-950/85 active:scale-95 transition-transform cursor-pointer"
          >
            {effectiveMuted ? (
              <VolumeX
                className={`h-5 w-5 ${
                  audioNeedsGesture ? 'text-amber-300' : 'text-zinc-300'
                }`}
                aria-hidden="true"
              />
            ) : (
              <Volume2 className="h-5 w-5 text-[#CCFF00]" aria-hidden="true" />
            )}
            <span
              className={`mt-0.5 text-[10px] font-medium ${
                audioNeedsGesture ? 'text-amber-300' : ''
              }`}
            >
              {audioNeedsGesture
                ? 'Tap Sound'
                : effectiveMuted
                  ? 'Muted'
                  : 'Sound'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            if (!isDraggingRef.current) onToggleLike(market.id);
          }}
          aria-label={isLiked ? 'Unlike post' : 'Like post'}
          className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-xl bg-zinc-950/60 backdrop-blur-sm px-1.5 py-1.5 text-zinc-100 hover:bg-zinc-950/85 active:scale-95 transition-transform cursor-pointer"
        >
          <Heart
            className={`h-5 w-5 ${
              isLiked ? 'fill-[#EF4444] text-[#EF4444]' : 'text-zinc-100'
            }`}
            aria-hidden="true"
          />
          <span className="mt-0.5 text-xs font-mono tabular-nums">
            {formatCompactCount(market.likesCount)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!isDraggingRef.current) onOpenComments(market.id);
          }}
          aria-label={isCommentsOpen ? 'Close live chat' : 'Open live chat'}
          aria-pressed={isCommentsOpen}
          className={`flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-xl backdrop-blur-sm px-1.5 py-1.5 active:scale-95 transition-all cursor-pointer ${
            isCommentsOpen
              ? 'border border-[#CCFF00]/70 bg-zinc-950/90 text-[#CCFF00]'
              : 'bg-zinc-950/60 text-zinc-100 hover:bg-zinc-950/85'
          }`}
        >
          <MessageCircle className="h-5 w-5" aria-hidden="true" />
          <span className="mt-0.5 text-xs font-mono tabular-nums">
            {market.comments.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => {
            if (!isDraggingRef.current) onOpenCreatorClaim(market.id);
          }}
          aria-label="Creator pool claim link"
          className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-xl bg-zinc-950/60 backdrop-blur-sm px-1.5 py-1.5 text-zinc-100 hover:bg-zinc-950/85 active:scale-95 transition-transform cursor-pointer"
        >
          <Gift className="h-5 w-5 text-[#CCFF00]" aria-hidden="true" />
          <span className="mt-0.5 text-[11px] font-medium text-[#CCFF00]">
            Claim
          </span>
        </button>

        <button
          type="button"
          onClick={handleShare}
          aria-label="Share market to socials"
          className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-xl bg-zinc-950/60 backdrop-blur-sm px-1.5 py-1.5 text-zinc-100 hover:bg-zinc-950/85 active:scale-95 transition-transform cursor-pointer"
        >
          <Share2 className="h-5 w-5" aria-hidden="true" />
          <span className="mt-0.5 text-[10px] font-medium">Share</span>
        </button>
      </div>

      {/* Bottom Live Chat Pop-up, Post Question & Sentiment % Status Bar */}
      <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col gap-2 sm:gap-2.5 px-3.5 sm:px-4 pb-2.5 sm:pb-3.5">
        <CommentDrawer
          market={market}
          isOpen={isCommentsOpen}
          onClose={() => onOpenComments(market.id)}
          userHandle={userHandle}
          onAddComment={onAddComment}
        />

        <div className="pr-14">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-300">
            <a
              href={
                market.sourcePostUrl ||
                getCreatorSocialUrl(market.handle, market.socialSource)
              }
              target="_blank"
              rel="noopener noreferrer"
              onClick={(e) => e.stopPropagation()}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label={`Open ${market.handle} on ${market.socialSource}`}
              className="group inline-flex items-center gap-2 rounded-full py-0.5 text-left transition-opacity hover:opacity-90 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CCFF00]"
            >
              <span className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-white/50 bg-zinc-800">
                {market.externalMediaUrl && !imgFailed ? (
                  <img
                    src={market.externalMediaUrl}
                    alt={market.handle}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-top"
                  />
                ) : mediaSrc && !imgFailed ? (
                  <Image
                    src={mediaSrc}
                    alt={market.handle}
                    fill
                    sizes="28px"
                    referrerPolicy="no-referrer"
                    className="object-cover object-top"
                  />
                ) : (
                  <User
                    className="h-3.5 w-3.5 text-zinc-300"
                    aria-hidden="true"
                  />
                )}
              </span>

              <span className="inline-flex items-center gap-1 font-semibold text-white group-hover:underline">
                <span>{market.handle}</span>
                <ExternalLink
                  className="h-3 w-3 text-zinc-400 group-hover:text-[#CCFF00]"
                  aria-hidden="true"
                />
              </span>
            </a>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!isDraggingRef.current) onToggleFollow(market.handle);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              aria-label={
                isFollowing
                  ? `Unfollow ${market.handle}`
                  : `Follow ${market.handle}`
              }
              aria-pressed={isFollowing}
              className={`inline-flex min-h-[26px] items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold leading-none transition-colors active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CCFF00] ${
                isFollowing
                  ? 'border border-white/25 bg-zinc-900/90 text-zinc-200 hover:bg-zinc-800'
                  : 'bg-[#CCFF00] text-zinc-950 hover:bg-[#D9FF33]'
              }`}
            >
              {isFollowing ? (
                <Check className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
              ) : (
                <Plus className="h-3 w-3 stroke-[2.5]" aria-hidden="true" />
              )}
              <span>{isFollowing ? 'Following' : 'Follow'}</span>
            </button>
          </div>

          {market.rivalsMatchup && (
            <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[#CCFF00]">
              <span>810 Viral Rivals</span>
              <span aria-hidden="true" className="text-zinc-500">·</span>
              <span className="text-zinc-200">
                {market.rivalsMatchup.leftLabel} vs{' '}
                {market.rivalsMatchup.rightLabel}
              </span>
            </div>
          )}

          <h2 className="mt-1 font-display text-lg sm:text-xl font-bold leading-snug text-white [text-wrap:balance]">
            {market.question}
          </h2>
        </div>

        {/* Sentiment % Status Bar (NO/Left Neon Pink / YES/Right Lime) */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="font-bold text-[#FF2E93] truncate max-w-[34%]">
              {market.rivalsMatchup
                ? `${market.rivalsMatchup.leftLabel} ${quote.currentNoPct.toFixed(0)}%`
                : `NO ${quote.currentNoPct.toFixed(0)}%`}
            </span>
            <span className="text-zinc-300 shrink-0">
              Pool {formatCoinAmount(quote.currentTotalPool, activeCoin)}
            </span>
            <span className="font-bold text-[#CCFF00] truncate max-w-[34%] text-right">
              {market.rivalsMatchup
                ? `${market.rivalsMatchup.rightLabel} ${quote.currentYesPct.toFixed(0)}%`
                : `YES ${quote.currentYesPct.toFixed(0)}%`}
            </span>
          </div>

          <div
            aria-label={`Sentiment split: ${
              market.rivalsMatchup?.leftLabel ?? 'NO'
            } ${quote.currentNoPct.toFixed(0)} percent, ${
              market.rivalsMatchup?.rightLabel ?? 'YES'
            } ${quote.currentYesPct.toFixed(0)} percent`}
            className="flex h-2 w-full overflow-hidden rounded-full bg-zinc-800"
          >
            <div
              style={{width: `${quote.currentNoPct}%`}}
              className="h-full bg-[#FF2E93] transition-all duration-300"
            />
            <div
              style={{width: `${quote.currentYesPct}%`}}
              className="h-full bg-[#CCFF00] transition-all duration-300"
            />
          </div>
        </div>

        {/* Binary Action Buttons (NO/Left Neon Pink / YES/Right Lime) */}
        {market.status === 'SETTLED' ? (
          <div className="flex min-h-[48px] items-center justify-between rounded-xl border border-white/15 bg-zinc-900/90 px-4 py-2.5 text-sm">
            <span className="font-semibold text-zinc-200">
              Market Settled:{' '}
              {market.rivalsMatchup
                ? market.outcome === 'YES'
                  ? market.rivalsMatchup.rightLabel
                  : market.rivalsMatchup.leftLabel
                : market.outcome}
            </span>
            <span className="font-mono text-xs text-zinc-400">
              Pool {formatCoinAmount(quote.currentTotalPool, activeCoin)}
            </span>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                if (!isDraggingRef.current) onSelectBid(market.id, 'NO', 'tap');
              }}
              className="flex min-h-[48px] items-center justify-between gap-2 rounded-xl bg-[#FF2E93] px-3.5 py-2.5 text-zinc-950 hover:bg-[#FF5CA8] active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span className="text-sm font-bold tracking-tight truncate">
                {market.rivalsMatchup
                  ? market.rivalsMatchup.leftLabel
                  : 'lockIn NO'}
              </span>
              <span className="font-mono text-sm font-bold tabular-nums shrink-0">
                {quote.currentNoMult > 0 ? `${quote.currentNoMult.toFixed(2)}x` : '—'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!isDraggingRef.current) onSelectBid(market.id, 'YES', 'tap');
              }}
              className="flex min-h-[48px] items-center justify-between gap-2 rounded-xl bg-[#CCFF00] px-3.5 py-2.5 text-zinc-950 hover:bg-[#D9FF33] active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span className="text-sm font-bold tracking-tight truncate">
                {market.rivalsMatchup
                  ? market.rivalsMatchup.rightLabel
                  : 'lockIn YES'}
              </span>
              <span className="font-mono text-sm font-bold tabular-nums shrink-0">
                {quote.currentYesMult > 0 ? `${quote.currentYesMult.toFixed(2)}x` : '—'}
              </span>
            </button>
          </div>
        )}
      </div>
    </motion.article>
  );
}
