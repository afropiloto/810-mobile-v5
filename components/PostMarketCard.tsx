'use client';

import {useEffect, useRef, useState} from 'react';
import Image from 'next/image';
import {
  Activity,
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
  if (
    source === 'IG Reels' ||
    source === 'Shopify' ||
    source === 'SNKRS' ||
    source === 'WHOOP Live'
  ) {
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
  if (source === 'Strava') {
    return `https://www.strava.com/clubs/${encodeURIComponent(clean)}`;
  }
  if (source === 'Higgsfield') {
    return `https://www.instagram.com/${clean}/`;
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
  const [vitalTick, setVitalTick] = useState(0);
  const isDraggingRef = useRef(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const effectiveMuted = isVideoMuted || audioNeedsGesture;

  useEffect(() => {
    if (!isActive || !market.vitalsTelemetry || market.status === 'SETTLED') {
      return;
    }
    const timer = setInterval(() => {
      setVitalTick((t) => (t + 1) % 4);
    }, 2000);
    return () => clearInterval(timer);
  }, [isActive, market.vitalsTelemetry, market.status]);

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
      className={`relative h-full w-full overflow-hidden rounded-none bg-[#0B0A0D] select-none transition-opacity duration-200 cursor-grab active:cursor-grabbing ${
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
              <span className="flex h-16 w-16 items-center justify-center rounded-full border border-[#F7DBB0]/30 bg-black/80 backdrop-blur-md text-[#FEC70A] shadow-2xl transition-transform active:scale-95">
                <Play className="h-7 w-7 fill-[#FEC70A] ml-0.5" aria-hidden="true" />
              </span>
            )}
          </button>
        </>
      )}

      {/* Measured Contrast Scrims */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/85 via-black/35 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[50%] bg-gradient-to-t from-black via-black/85 to-transparent"
      />

      {/* Tinder Swipe Edge Glows & Stamps (Left = NO magenta, Right = YES gold) */}
      <motion.div
        aria-hidden="true"
        style={{opacity: noGlowOpacity}}
        className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-r from-[#FF3D96]/35 via-transparent to-transparent ring-2 ring-inset ring-[#FF3D96]"
      />
      <motion.div
        aria-hidden="true"
        style={{opacity: yesGlowOpacity}}
        className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-l from-[#FEC70A]/35 via-transparent to-transparent ring-2 ring-inset ring-[#FEC70A]"
      />

      <motion.div
        aria-hidden="true"
        style={{opacity: yesStampOpacity}}
        className="pointer-events-none absolute left-5 top-28 z-30 -rotate-12 rounded-2xl border-4 border-[#FEC70A] bg-black/85 px-4 py-2 font-display text-xl font-extrabold tracking-tight text-[#FEC70A] shadow-2xl"
      >
        lockIn {market.rivalsMatchup ? market.rivalsMatchup.rightLabel : 'YES'}
      </motion.div>

      <motion.div
        aria-hidden="true"
        style={{opacity: noStampOpacity}}
        className="pointer-events-none absolute right-5 top-28 z-30 rotate-12 rounded-2xl border-4 border-[#FF3D96] bg-black/85 px-4 py-2 font-display text-xl font-extrabold tracking-tight text-[#FF3D96] shadow-2xl"
      >
        lockIn {market.rivalsMatchup ? market.rivalsMatchup.leftLabel : 'NO'}
      </motion.div>

      {/* Live Attention Market Status Bar (Host Logo + Metric Progress + Countdown) */}
      <div className="relative z-10 px-3 sm:px-4 pt-2.5 sm:pt-3.5">
        <div className="rounded-xl border border-[#F7DBB0]/15 bg-black/75 backdrop-blur-md px-2.5 py-2">
          <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
            <div className="flex min-w-0 items-center gap-1.5 font-semibold text-[#FAF4EA]">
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
              <span className="font-bold text-[#FEC70A]">
                {metricPct.toFixed(0)}%
              </span>
            </div>
          </div>

          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800/90">
            <div
              style={{width: `${metricPct}%`}}
              className="h-full bg-gradient-to-r from-[#004ABA] via-[#ED0A2C] to-[#FEC70A] transition-all duration-300"
            />
          </div>
        </div>

        {/* On-Screen Athlete Biometric Vitals HUD (WHOOP API Telemetry) */}
        {market.vitalsTelemetry && (
          <div
            aria-label="Live athlete biometric vitals"
            className="mt-2 rounded-xl border border-[#00F0B5]/25 bg-zinc-950/65 backdrop-blur-md px-2.5 py-2"
          >
            <div className="flex items-center justify-between gap-2 text-[10px] font-mono tracking-wide text-zinc-300">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#00F0B5]">
                <Activity
                  className={`h-3 w-3 transition-transform duration-300 ${
                    vitalTick % 2 === 1 ? 'scale-110' : 'scale-100'
                  }`}
                  aria-hidden="true"
                />
                <span>{market.vitalsTelemetry.sourceLabel}</span>
              </span>
              {market.vitalsTelemetry.extraMetric && (
                <span className="tabular-nums text-zinc-200">
                  {market.vitalsTelemetry.extraMetric.label}:{' '}
                  <strong className="text-white">
                    {market.vitalsTelemetry.extraMetric.value}
                  </strong>
                </span>
              )}
            </div>

            {market.vitalsTelemetry.rivalComparison ? (
              <div className="mt-1.5 grid grid-cols-2 gap-2 border-t border-white/10 pt-1.5 font-mono tabular-nums">
                <div className="min-w-0">
                  <div className="truncate text-[10px] font-bold text-[#FF4BA2]">
                    {market.vitalsTelemetry.rivalComparison.leftName}
                  </div>
                  <div className="mt-0.5 flex items-baseline gap-2 text-[11px] text-zinc-100">
                    <span className="font-bold">
                      {market.vitalsTelemetry.rivalComparison.leftBpm +
                        (vitalTick === 1 ? 1 : vitalTick === 3 ? -1 : 0)}{' '}
                      BPM
                    </span>
                    <span className="text-[10px] text-zinc-400">
                      {market.vitalsTelemetry.rivalComparison.leftStrain.toFixed(1)} Str ·{' '}
                      {market.vitalsTelemetry.rivalComparison.leftRecoveryPct}%
                    </span>
                  </div>
                </div>

                <div className="min-w-0 border-l border-white/10 pl-2 text-right">
                  <div className="truncate text-[10px] font-bold text-[#FEC70A]">
                    {market.vitalsTelemetry.rivalComparison.rightName}
                  </div>
                  <div className="mt-0.5 flex items-baseline justify-end gap-2 text-[11px] text-zinc-100">
                    <span className="text-[10px] text-zinc-400">
                      {market.vitalsTelemetry.rivalComparison.rightRecoveryPct}% ·{' '}
                      {market.vitalsTelemetry.rivalComparison.rightStrain.toFixed(1)} Str
                    </span>
                    <span className="font-bold">
                      {(market.metricLabel === 'BPM'
                        ? Math.round(market.currentMetricValue)
                        : market.vitalsTelemetry.rivalComparison.rightBpm) +
                        (vitalTick === 2 ? 1 : 0)}{' '}
                      BPM
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-1.5 grid grid-cols-4 divide-x divide-white/10 border-t border-white/10 pt-1.5 text-center font-mono tabular-nums">
                <div className="px-1">
                  <div className="text-[9px] text-zinc-400">Heart Rate</div>
                  <div className="text-xs font-bold text-[#FF4D6D]">
                    {(market.metricLabel === 'BPM'
                      ? Math.round(market.currentMetricValue)
                      : market.vitalsTelemetry.bpm) +
                      (vitalTick === 1 ? 1 : vitalTick === 3 ? -1 : 0)}{' '}
                    <span className="text-[9px] font-normal text-zinc-400">bpm</span>
                  </div>
                </div>

                <div className="px-1">
                  <div className="text-[9px] text-zinc-400">Strain</div>
                  <div className="text-xs font-bold text-[#38BDF8]">
                    {(market.metricLabel === 'Strain'
                      ? market.currentMetricValue
                      : market.vitalsTelemetry.strain
                    ).toFixed(1)}
                  </div>
                </div>

                <div className="px-1">
                  <div className="text-[9px] text-zinc-400">Recovery</div>
                  <div
                    className={`text-xs font-bold ${
                      market.vitalsTelemetry.recoveryPct >= 67
                        ? 'text-[#FEC70A]'
                        : 'text-[#FC7705]'
                    }`}
                  >
                    {market.vitalsTelemetry.recoveryPct}%
                  </div>
                </div>

                <div className="px-1">
                  <div className="text-[9px] text-zinc-400">HRV</div>
                  <div className="text-xs font-bold text-[#FAF4EA]">
                    {market.vitalsTelemetry.hrvMs}{' '}
                    <span className="text-[9px] font-normal text-zinc-400">ms</span>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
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
              <Volume2 className="h-5 w-5 text-[#FEC70A]" aria-hidden="true" />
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
          className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-xl bg-black/60 backdrop-blur-sm px-1.5 py-1.5 text-zinc-100 hover:bg-black/85 active:scale-95 transition-transform cursor-pointer"
        >
          <Heart
            className={`h-5 w-5 ${
              isLiked ? 'fill-[#ED0A2C] text-[#ED0A2C]' : 'text-zinc-100'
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
              ? 'border border-[#FEC70A]/75 bg-black/90 text-[#FEC70A]'
              : 'bg-black/60 text-zinc-100 hover:bg-black/85'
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
          className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-xl bg-black/60 backdrop-blur-sm px-1.5 py-1.5 text-zinc-100 hover:bg-black/85 active:scale-95 transition-transform cursor-pointer"
        >
          <Gift className="h-5 w-5 text-[#FEC70A]" aria-hidden="true" />
          <span className="mt-0.5 text-[11px] font-medium text-[#FEC70A]">
            Claim
          </span>
        </button>

        <button
          type="button"
          onClick={handleShare}
          aria-label="Share market to socials"
          className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-xl bg-black/60 backdrop-blur-sm px-1.5 py-1.5 text-zinc-100 hover:bg-black/85 active:scale-95 transition-transform cursor-pointer"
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
              className="group inline-flex items-center gap-2 rounded-full py-0.5 text-left transition-opacity hover:opacity-90 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEC70A]"
            >
              <span className="relative flex h-7 w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#F7DBB0]/55 bg-zinc-900">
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

              <span className="inline-flex items-center gap-1 font-semibold text-[#FAF4EA] group-hover:underline">
                <span>{market.handle}</span>
                <ExternalLink
                  className="h-3 w-3 text-zinc-400 group-hover:text-[#FEC70A]"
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
              className={`inline-flex min-h-[26px] items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold leading-none transition-colors active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEC70A] ${
                isFollowing
                  ? 'border border-[#F7DBB0]/25 bg-black/85 text-zinc-200 hover:bg-zinc-900'
                  : 'bg-[#F7DBB0] text-black hover:bg-[#FFE6BF]'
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
            <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[#FEC70A]">
              <span>810 Viral Rivals</span>
              <span aria-hidden="true" className="text-zinc-500">·</span>
              <span className="text-[#FAF4EA]">
                {market.rivalsMatchup.leftLabel} vs{' '}
                {market.rivalsMatchup.rightLabel}
              </span>
            </div>
          )}

          <h2 className="mt-1 font-display text-lg sm:text-xl font-bold leading-snug text-[#FAF4EA] [text-wrap:balance]">
            {market.question}
          </h2>
        </div>

        {/* Sentiment % Status Bar (NO/Left Racing Magenta / YES/Right Broadcast Gold) */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="font-bold text-[#FF4BA2] truncate max-w-[34%]">
              {market.rivalsMatchup
                ? `${market.rivalsMatchup.leftLabel} ${quote.currentNoPct.toFixed(0)}%`
                : `NO ${quote.currentNoPct.toFixed(0)}%`}
            </span>
            <span className="text-zinc-300 shrink-0">
              Pool {formatCoinAmount(quote.currentTotalPool, activeCoin)}
            </span>
            <span className="font-bold text-[#FEC70A] truncate max-w-[34%] text-right">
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
            className="flex h-2 w-full overflow-hidden rounded-full bg-zinc-800/90"
          >
            <div
              style={{width: `${quote.currentNoPct}%`}}
              className="h-full bg-[#FF3D96] transition-all duration-300"
            />
            <div
              style={{width: `${quote.currentYesPct}%`}}
              className="h-full bg-[#FEC70A] transition-all duration-300"
            />
          </div>
        </div>

        {/* Binary Action Buttons (NO/Left Racing Magenta / YES/Right Broadcast Gold) */}
        {market.status === 'SETTLED' ? (
          <div className="flex min-h-[48px] items-center justify-between rounded-xl border border-white/15 bg-[#100F12]/90 px-4 py-2.5 text-sm">
            <span className="font-semibold text-[#FAF4EA]">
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
              className="flex min-h-[48px] items-center justify-between gap-2 rounded-xl bg-[#FF3D96] px-3.5 py-2.5 text-black hover:bg-[#FF63AB] active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7DBB0]"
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
              className="flex min-h-[48px] items-center justify-between gap-2 rounded-xl bg-[#FEC70A] px-3.5 py-2.5 text-black hover:bg-[#FFD646] active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7DBB0]"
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
