'use client';

import {useEffect, useRef, useState} from 'react';
import Image from 'next/image';
import {
  Check,
  Clock,
  ExternalLink,
  Gift,
  Heart,
  Maximize2,
  MessageCircle,
  Minimize2,
  Play,
  Plus,
  Share2,
  TrendingUp,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {getCreatorSocialUrl} from '@/lib/market-filters';
import {MARKET_MEDIA} from '@/lib/market-media';
import type {AttentionMarket, BidSide, CoinType} from '@/lib/parimutuel';
import {
  calculateParimutuelQuote,
  formatCoinAmount,
  formatCompactCount,
  formatMetricProgress,
} from '@/lib/parimutuel';
import CommentDrawer from './CommentDrawer';
import CountdownDisplay from './CountdownDisplay';
import {HostSourceLogo} from './SocialBrandLogo';
import StravaCourseHud from './StravaCourseHud';
import VitalsTelemetryHud from './VitalsTelemetryHud';

interface PostMarketCardProps {
  market: AttentionMarket;
  activeCoin: CoinType;
  isActive: boolean;
  shouldPrioritize?: boolean;
  hideCardTelemetryOnStage?: boolean;
  hasPlayedMarket?: boolean;
  isLiked: boolean;
  isFollowing: boolean;
  isCommentsOpen: boolean;
  isVideoMuted: boolean;
  audioNeedsGesture: boolean;
  userHandle: string;
  isSignedIn: boolean;
  onRequireSignIn: () => void;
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
  onOriginalPostClick?: (marketId: string) => void;
  onDetectedMediaLayout?: (
    marketId: string,
    layout: 'portrait' | 'landscape'
  ) => void;
}

function getYouTubeEmbedId(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl);
    const host = parsed.hostname.toLowerCase();
    let candidate = '';
    if (host === 'youtu.be' || host.endsWith('.youtu.be')) {
      candidate = parsed.pathname.split('/').filter(Boolean)[0] || '';
    } else if (host === 'youtube.com' || host.endsWith('.youtube.com')) {
      if (parsed.pathname === '/watch') {
        candidate = parsed.searchParams.get('v') || '';
      } else {
        const parts = parsed.pathname.split('/').filter(Boolean);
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
  } catch {
    return null;
  }
}

const PORTRAIT_FOCAL_CLASS: Record<string, string> = {
  rholdn_reunion_amanda: 'object-top',
  boardroom_35v_tunnel: 'object-[34%_36%]',
};

const AVATAR_FOCAL_CLASS: Record<string, string> = {
  boardroom_35v_tunnel: 'object-[34%_36%]',
};

export default function PostMarketCard({
  market,
  activeCoin,
  isActive,
  shouldPrioritize = false,
  hideCardTelemetryOnStage = false,
  hasPlayedMarket = false,
  isLiked,
  isFollowing,
  isCommentsOpen,
  isVideoMuted,
  audioNeedsGesture,
  userHandle,
  isSignedIn,
  onRequireSignIn,
  onToggleLike,
  onToggleFollow,
  onSelectBid,
  onOpenComments,
  onAddComment,
  onOpenCreatorClaim,
  onOpenShare,
  onToggleVideoMute,
  onAudioNeedsGesture,
  onOriginalPostClick,
  onDetectedMediaLayout,
}: PostMarketCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [autoplayBlocked, setAutoplayBlocked] = useState(false);
  const [isCinemaFill, setIsCinemaFill] = useState(false);
  const [landscapeMediaKey, setLandscapeMediaKey] = useState<string | null>(
    null
  );
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);

  const effectiveMuted = isVideoMuted || audioNeedsGesture;
  const youtubeEmbedId = !market.videoUrl
    ? getYouTubeEmbedId(market.sourcePostUrl)
    : null;
  const hasPlayableMedia = Boolean(market.videoUrl || youtubeEmbedId);
  const pool = market.pools[activeCoin];
  const isSentimentVisible = hasPlayedMarket || market.status !== 'LIVE';
  const quote = calculateParimutuelQuote(pool.yes, pool.no, 'YES', 0);
  const mediaSrc = MARKET_MEDIA[market.mediaKey];
  const activeMediaKey =
    market.videoUrl || market.externalMediaUrl || mediaSrc?.src || market.id;
  const isLandscape =
    market.mediaLayout === 'landscape' || landscapeMediaKey === activeMediaKey;

  const sendYouTubeCommand = (
    func: 'playVideo' | 'pauseVideo' | 'mute' | 'unMute'
  ) => {
    const win = ytIframeRef.current?.contentWindow;
    if (!win) return;
    win.postMessage(
      JSON.stringify({event: 'command', func, args: []}),
      'https://www.youtube.com'
    );
  };

  useEffect(() => {
    if (!youtubeEmbedId) return;
    if (isActive) {
      sendYouTubeCommand(effectiveMuted ? 'mute' : 'unMute');
      if (!isPaused) {
        sendYouTubeCommand('playVideo');
      }
    }
  }, [isActive, youtubeEmbedId, effectiveMuted, isPaused]);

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
    if (youtubeEmbedId) {
      const nextPaused = !isPaused;
      setIsPaused(nextPaused);
      setAutoplayBlocked(false);
      sendYouTubeCommand(nextPaused ? 'pauseVideo' : 'playVideo');
      if (!nextPaused) {
        sendYouTubeCommand(effectiveMuted ? 'mute' : 'unMute');
      }
      return;
    }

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
    const nextMuted = audioNeedsGesture ? false : !isVideoMuted;
    if (youtubeEmbedId) {
      setIsPaused(false);
      setAutoplayBlocked(false);
      sendYouTubeCommand(nextMuted ? 'mute' : 'unMute');
      sendYouTubeCommand('playVideo');
      onToggleVideoMute();
      return;
    }

    const vid = videoRef.current;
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
    onOpenShare(market.id);
  };

  const shareCountFormatted = formatCompactCount(
    market.sharesCount ?? Math.max(120, Math.round(market.likesCount * 0.14))
  );

  const renderMetricHeader = () => (
    <div className="rounded-xl bg-black/45 md:border md:border-[#F7DBB0]/15 md:bg-black/75 backdrop-blur-sm md:backdrop-blur-md px-2.5 py-1.5 md:py-2">
      <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
        <div className="flex min-w-0 items-center gap-1.5 font-semibold text-[#FAF4EA]">
          <HostSourceLogo source={market.socialSource} />
          <span className="truncate">
            {market.status === 'SETTLED'
              ? 'FINAL · '
              : market.status === 'AWAITING_RESOLVE'
                ? 'CLOSED · '
                : ''}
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
            <CountdownDisplay
              status={market.status}
              outcome={market.outcome}
              closesInSeconds={market.closesInSeconds}
            />
          </span>
          <span className="font-bold text-[#FEC70A]">
            {metricPct.toFixed(0)}%
          </span>
        </div>
      </div>

      <div className="mt-1 md:mt-1.5 h-1 md:h-1.5 w-full overflow-hidden rounded-full bg-zinc-800/80">
        <div
          style={{width: `${metricPct.toFixed(2)}%`}}
          className="h-full bg-gradient-to-r from-[#004ABA] via-[#ED0A2C] to-[#FEC70A] transition-all duration-300"
        />
      </div>
    </div>
  );

  const renderTelemetryBlock = (extraClassName = '') => {
    if (!market.vitalsTelemetry && !market.stravaTelemetry) return null;
    const visibilityClass = hideCardTelemetryOnStage
      ? `md:hidden ${extraClassName}`
      : extraClassName;

    return (
      <div className={visibilityClass}>
        {market.vitalsTelemetry && (
          <VitalsTelemetryHud
            vitals={market.vitalsTelemetry}
            metricLabel={market.metricLabel}
            currentMetricValue={market.currentMetricValue}
            isActive={isActive}
            isLive={market.status === 'LIVE'}
          />
        )}
        {market.stravaTelemetry && (
          <StravaCourseHud
            telemetry={market.stravaTelemetry}
            isActive={isActive}
          />
        )}
      </div>
    );
  };

  const renderCreatorHandleRow = () => (
    <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-zinc-300">
      <a
        href={
          market.sourcePostUrl ||
          getCreatorSocialUrl(market.handle, market.socialSource)
        }
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          e.stopPropagation();
          onOriginalPostClick?.(market.id);
        }}
        onPointerDown={(e) => e.stopPropagation()}
        aria-label={`Open ${market.handle} on ${market.socialSource}`}
        className="group inline-flex items-center gap-1.5 md:gap-2 rounded-full py-0.5 text-left transition-opacity hover:opacity-90 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEC70A]"
      >
        <span className="relative flex h-6 w-6 md:h-7 md:w-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#F7DBB0]/45 bg-zinc-900">
          {market.externalMediaUrl && !imgFailed ? (
            // eslint-disable-next-line @next/next/no-img-element -- dynamic runtime-imported media URL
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
              className={`object-cover ${
                AVATAR_FOCAL_CLASS[market.mediaKey] ?? 'object-top'
              }`}
            />
          ) : (
            <User className="h-3.5 w-3.5 text-zinc-300" aria-hidden="true" />
          )}
        </span>

        <span className="inline-flex items-center gap-1 font-semibold text-[#FAF4EA] group-hover:underline">
          <span>{market.handle}</span>
          <ExternalLink
            className="hidden md:inline-block h-3 w-3 text-zinc-400 group-hover:text-[#FEC70A]"
            aria-hidden="true"
          />
        </span>
      </a>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleFollow(market.handle);
        }}
        onPointerDown={(e) => e.stopPropagation()}
        aria-label={
          isFollowing
            ? `Unfollow ${market.handle}`
            : `Follow ${market.handle}`
        }
        aria-pressed={isFollowing}
        className={`inline-flex min-h-[24px] md:min-h-[26px] items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold leading-none transition-colors active:scale-95 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEC70A] ${
          isFollowing
            ? 'border border-[#F7DBB0]/25 bg-black/80 text-zinc-200 hover:bg-zinc-900'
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
  );

  const renderSentimentAndCtas = (hideCtaRowOnDesktop = false) => (
    <>
      {isSentimentVisible ? (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="font-bold text-[#FF4BA2] truncate max-w-[36%]">
              {market.rivalsMatchup
                ? `${market.rivalsMatchup.leftLabel} ${quote.currentNoPct.toFixed(1)}%`
                : `NO ${quote.currentNoPct.toFixed(1)}%`}
            </span>
            <span className="text-zinc-300 shrink-0">
              Pool {formatCoinAmount(quote.currentTotalPool, activeCoin)}
            </span>
            <span className="font-bold text-[#FEC70A] truncate max-w-[36%] text-right">
              {market.rivalsMatchup
                ? `${market.rivalsMatchup.rightLabel} ${quote.currentYesPct.toFixed(1)}%`
                : `YES ${quote.currentYesPct.toFixed(1)}%`}
            </span>
          </div>

          <div
            aria-label={`Sentiment split: ${
              market.rivalsMatchup?.leftLabel ?? 'NO'
            } ${quote.currentNoPct.toFixed(0)} percent, ${
              market.rivalsMatchup?.rightLabel ?? 'YES'
            } ${quote.currentYesPct.toFixed(0)} percent`}
            className="flex h-1.5 md:h-2 w-full overflow-hidden rounded-full bg-zinc-800/90"
          >
            <div
              style={{width: `${quote.currentNoPct.toFixed(2)}%`}}
              className="h-full bg-[#FF3D96] transition-all duration-300"
            />
            <div
              style={{width: `${quote.currentYesPct.toFixed(2)}%`}}
              className="h-full bg-[#FEC70A] transition-all duration-300"
            />
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-400">
          <span>
            Pool {formatCoinAmount(quote.currentTotalPool, activeCoin)}
          </span>
          <span>Blind Call · Reveals after lockIn</span>
        </div>
      )}

      {market.status === 'SETTLED' ? (
        <div
          className={`${hideCtaRowOnDesktop ? 'md:hidden [@media(max-height:540px)]:flex ' : ''}flex min-h-[44px] md:min-h-[48px] items-center justify-between rounded-xl border border-white/15 bg-[#100F12]/90 px-4 py-2 text-sm`}
        >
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
      ) : market.status === 'AWAITING_RESOLVE' ? (
        <div
          className={`${hideCtaRowOnDesktop ? 'md:hidden [@media(max-height:540px)]:flex ' : ''}flex min-h-[44px] md:min-h-[48px] items-center justify-between rounded-xl border border-[#FEC70A]/30 bg-[#100F12]/90 px-4 py-2 text-sm`}
        >
          <span className="font-semibold text-[#FEC70A]">
            Closed · Awaiting Outcome Verification
          </span>
          <span className="font-mono text-xs text-zinc-400">
            Pool {formatCoinAmount(quote.currentTotalPool, activeCoin)}
          </span>
        </div>
      ) : (
        <div
          className={`${hideCtaRowOnDesktop ? 'md:hidden [@media(max-height:540px)]:grid ' : ''}grid grid-cols-2 gap-2.5`}
        >
          <button
            type="button"
            onClick={() => onSelectBid(market.id, 'NO', 'tap')}
            className={`flex min-h-[44px] md:min-h-[48px] items-center gap-2 rounded-xl bg-[#FF3D96] px-3.5 py-2 text-black hover:bg-[#FF63AB] active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7DBB0] ${
              isSentimentVisible ? 'justify-between' : 'justify-center'
            }`}
          >
            <span className="text-sm font-bold tracking-tight truncate">
              {market.rivalsMatchup
                ? market.rivalsMatchup.leftLabel
                : 'lockIn NO'}
            </span>
            {isSentimentVisible && (
              <span className="font-mono text-sm font-bold tabular-nums shrink-0">
                {quote.currentNoMult.toFixed(2)}x
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => onSelectBid(market.id, 'YES', 'tap')}
            className={`flex min-h-[44px] md:min-h-[48px] items-center gap-2 rounded-xl bg-[#FEC70A] px-3.5 py-2 text-black hover:bg-[#FFD646] active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7DBB0] ${
              isSentimentVisible ? 'justify-between' : 'justify-center'
            }`}
          >
            <span className="text-sm font-bold tracking-tight truncate">
              {market.rivalsMatchup
                ? market.rivalsMatchup.rightLabel
                : 'lockIn YES'}
            </span>
            {isSentimentVisible && (
              <span className="font-mono text-sm font-bold tabular-nums shrink-0">
                {quote.currentYesMult.toFixed(2)}x
              </span>
            )}
          </button>
        </div>
      )}
    </>
  );

  const handleImgLoadLayout = (img: HTMLImageElement) => {
    if (
      img.naturalWidth > 0 &&
      img.naturalHeight > 0 &&
      img.naturalWidth > img.naturalHeight * 1.1
    ) {
      setLandscapeMediaKey(activeMediaKey);
      onDetectedMediaLayout?.(market.id, 'landscape');
    }
  };

  const handleVideoMetadataLayout = (v: HTMLVideoElement) => {
    if (
      v.videoWidth > 0 &&
      v.videoHeight > 0 &&
      v.videoWidth > v.videoHeight * 1.1
    ) {
      setLandscapeMediaKey(activeMediaKey);
      onDetectedMediaLayout?.(market.id, 'landscape');
    }
  };

  if (isLandscape) {
    return (
      <article
        aria-label={`Landscape stream market by ${market.handle}`}
        onDoubleClick={(e) => {
          const target = e.target as HTMLElement | null;
          if (
            target?.closest(
              'button:not([data-video-canvas="true"]), a, input, textarea, [data-feed-scrollable="true"]'
            )
          ) {
            return;
          }
          if (!isLiked) {
            onToggleLike(market.id);
          }
        }}
        className={`relative flex h-full w-full flex-col overflow-hidden rounded-none md:rounded-3xl md:border md:border-[#F7DBB0]/15 [@media(max-height:540px)]:rounded-none [@media(max-height:540px)]:border-0 bg-[#09080B] select-none transition-opacity duration-200 ${
          !isCinemaFill
            ? '[@media(max-height:540px)]:grid [@media(max-height:540px)]:grid-cols-[minmax(0,1fr)_272px] sm:[@media(max-height:540px)]:grid-cols-[minmax(0,1fr)_310px]'
            : 'justify-between'
        } ${isActive ? 'opacity-100' : 'opacity-80'}`}
      >
        {/* Full-Height Vertical Fill Mode (only when user explicitly taps Full on mobile portrait) */}
        {isCinemaFill ? (
          <>
            <div className="absolute inset-0 z-[1] overflow-hidden bg-black">
              {market.externalMediaUrl && !imgFailed ? (
                // eslint-disable-next-line @next/next/no-img-element -- dynamic runtime-imported media URL
                <img
                  src={market.externalMediaUrl}
                  alt={market.question}
                  referrerPolicy="no-referrer"
                  draggable={false}
                  onLoad={(e) => handleImgLoadLayout(e.currentTarget)}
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
                    sizes="100vw"
                    priority={isActive || shouldPrioritize}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    onLoad={(e) => handleImgLoadLayout(e.currentTarget)}
                    onError={() => setImgFailed(true)}
                    className="object-cover object-center pointer-events-none"
                  />
                )
              )}

              {market.videoUrl ? (
                <video
                  ref={videoRef}
                  src={market.videoUrl}
                  poster={market.externalMediaUrl || mediaSrc?.src}
                  autoPlay={isActive}
                  loop
                  muted={effectiveMuted}
                  playsInline
                  preload={isActive || shouldPrioritize ? 'auto' : 'metadata'}
                  onLoadedMetadata={(e) =>
                    handleVideoMetadataLayout(e.currentTarget)
                  }
                  onPlay={() => {
                    setIsPaused(false);
                    setAutoplayBlocked(false);
                  }}
                  onPause={() => {
                    if (isActive) setIsPaused(true);
                  }}
                  className="absolute inset-0 z-[2] h-full w-full object-cover object-center pointer-events-none"
                />
              ) : (
                youtubeEmbedId &&
                isActive && (
                  <div className="absolute inset-0 z-[2] flex items-center justify-center overflow-hidden">
                    <iframe
                      ref={ytIframeRef}
                      src={`https://www.youtube.com/embed/${youtubeEmbedId}?autoplay=1&mute=1&playsinline=1&loop=1&playlist=${youtubeEmbedId}&controls=0&rel=0&modestbranding=1&iv_load_policy=3&enablejsapi=1`}
                      title={market.question}
                      allow="autoplay; encrypted-media; picture-in-picture"
                      referrerPolicy="strict-origin-when-cross-origin"
                      onLoad={() => {
                        sendYouTubeCommand(effectiveMuted ? 'mute' : 'unMute');
                        sendYouTubeCommand('playVideo');
                      }}
                      className="h-full aspect-video min-w-full border-0 pointer-events-none"
                    />
                  </div>
                )
              )}

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 z-[3] h-28 bg-gradient-to-b from-black/80 via-black/30 to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 z-[3] h-[50%] bg-gradient-to-t from-black/95 via-black/65 to-transparent"
              />

              {hasPlayableMedia && (
                <button
                  type="button"
                  data-video-canvas="true"
                  onClick={handleToggleVideoPlay}
                  aria-label={
                    isPaused || autoplayBlocked ? 'Play video' : 'Pause video'
                  }
                  className="absolute inset-0 z-[5] flex items-center justify-center bg-transparent cursor-pointer focus-visible:outline-none"
                >
                  {(isPaused || autoplayBlocked) && (
                    <span className="flex h-16 w-16 items-center justify-center rounded-full border border-[#F7DBB0]/30 bg-black/80 backdrop-blur-md text-[#FEC70A] shadow-2xl transition-transform active:scale-95">
                      <Play
                        className="h-7 w-7 fill-[#FEC70A] ml-0.5"
                        aria-hidden="true"
                      />
                    </span>
                  )}
                </button>
              )}
            </div>

            <div className="relative z-20 shrink-0 px-3 sm:px-4 pt-[calc(env(safe-area-inset-top)+3.25rem)] md:pt-3 pb-2">
              {renderMetricHeader()}
              {renderTelemetryBlock('mt-1.5')}
            </div>

            <div className="relative z-10 flex-1 min-h-0 pointer-events-none">
              <div className="pointer-events-auto absolute right-2.5 bottom-3 z-[6] flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setIsCinemaFill(false);
                  }}
                  aria-label="Fit 16:9 widescreen"
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg border border-white/15 bg-black/80 backdrop-blur-md px-2.5 py-1 text-[11px] font-semibold text-zinc-100 hover:bg-black/95 cursor-pointer"
                >
                  <Minimize2
                    className="h-3.5 w-3.5 text-[#FEC70A]"
                    aria-hidden="true"
                  />
                  <span>16:9 Fit</span>
                </button>

                {hasPlayableMedia && (
                  <button
                    type="button"
                    data-video-mute-btn="true"
                    onClick={handleToggleMute}
                    aria-label={effectiveMuted ? 'Turn sound on' : 'Mute stream'}
                    aria-pressed={!effectiveMuted}
                    className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/15 bg-black/80 backdrop-blur-md px-2.5 py-1 text-[11px] font-semibold text-zinc-100 hover:bg-black/95 cursor-pointer"
                  >
                    {effectiveMuted ? (
                      <VolumeX
                        className={`h-3.5 w-3.5 ${
                          audioNeedsGesture ? 'text-amber-300' : 'text-zinc-300'
                        }`}
                        aria-hidden="true"
                      />
                    ) : (
                      <Volume2
                        className="h-3.5 w-3.5 text-[#FEC70A]"
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      {audioNeedsGesture
                        ? 'Tap Sound'
                        : effectiveMuted
                          ? 'Muted'
                          : 'Sound'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className="relative z-20 shrink-0 flex flex-col gap-1.5 md:gap-2 px-3.5 sm:px-4 pt-2 pb-[calc(max(0.25rem,env(safe-area-inset-bottom))+3.5rem)] md:pb-3 bg-gradient-to-t from-black/95 via-black/75 to-transparent">
              <CommentDrawer
                market={market}
                isOpen={isCommentsOpen}
                onClose={() => onOpenComments(market.id)}
                userHandle={userHandle}
                isSignedIn={isSignedIn}
                onRequireSignIn={onRequireSignIn}
                onAddComment={onAddComment}
              />

              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">{renderCreatorHandleRow()}</div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggleLike(market.id)}
                    aria-label={isLiked ? 'Unlike post' : 'Like post'}
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white/5 px-2 py-1 text-[11px] font-mono tabular-nums text-zinc-200 hover:bg-white/10 cursor-pointer"
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${
                        isLiked ? 'fill-[#ED0A2C] text-[#ED0A2C]' : 'text-zinc-200'
                      }`}
                      aria-hidden="true"
                    />
                    <span>{formatCompactCount(market.likesCount)}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenComments(market.id)}
                    aria-label={
                      isCommentsOpen ? 'Close live chat' : 'Open live chat'
                    }
                    aria-pressed={isCommentsOpen}
                    className={`inline-flex min-h-[34px] items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-mono tabular-nums cursor-pointer ${
                      isCommentsOpen
                        ? 'border border-[#FEC70A]/75 bg-black/90 text-[#FEC70A]'
                        : 'bg-white/5 text-zinc-200 hover:bg-white/10'
                    }`}
                  >
                    <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{market.comments.length}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onOpenCreatorClaim(market.id)}
                    aria-label="Creator pool claim link"
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white/5 px-2 py-1 text-[11px] font-medium text-[#FEC70A] hover:bg-white/10 cursor-pointer"
                  >
                    <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">Claim</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleShare}
                    aria-label="Share market to socials"
                    className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-white/5 px-2 py-1 text-[11px] font-mono tabular-nums text-zinc-200 hover:bg-white/10 cursor-pointer"
                  >
                    <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span className="hidden sm:inline">{shareCountFormatted}</span>
                  </button>
                </div>
              </div>

              <h2 className="font-display text-base sm:text-lg font-bold leading-snug text-[#FAF4EA] [text-wrap:balance]">
                {market.question}
              </h2>

              {renderSentimentAndCtas(hideCardTelemetryOnStage)}
            </div>
          </>
        ) : (
          <>
            {/* Video Stage Column/Row (Unobstructed 16:9 cinema — never has question text embedded over video) */}
            <div className="relative flex min-w-0 flex-col bg-[#09080B] md:flex-1 md:min-h-0 [@media(max-height:540px)]:h-full [@media(max-height:540px)]:min-h-0">
              {/* Top Metric Bar for Mobile Portrait & Desktop (hidden on rotated mobile where it lives in side panel) */}
              <div className="relative z-20 shrink-0 px-3 sm:px-4 pt-[calc(env(safe-area-inset-top)+3.25rem)] md:pt-2.5 pb-2 [@media(max-height:540px)]:hidden">
                {renderMetricHeader()}
                {renderTelemetryBlock('mt-1.5')}
              </div>

              {/* Clean 16:9 Video Frame: native aspect-video on mobile portrait, container-fitted 16:9 on desktop & rotated phones */}
              <div className="relative w-full aspect-video shrink-0 md:aspect-auto md:flex-1 md:min-h-0 [@media(max-height:540px)]:aspect-auto [@media(max-height:540px)]:flex-1 [@media(max-height:540px)]:min-h-0 bg-black overflow-hidden">
                <div
                  style={{containerType: 'size'}}
                  className="absolute inset-0 flex items-center justify-center md:px-2 md:py-1 [@media(max-height:540px)]:px-0 [@media(max-height:540px)]:py-0"
                >
                  <div
                    style={{
                      width: 'min(100cqw, calc(100cqh * 16 / 9))',
                      height: 'min(100cqh, calc(100cqw * 9 / 16))',
                    }}
                    className="relative flex items-center justify-center overflow-hidden border-y border-white/15 md:rounded-2xl md:border md:border-[#F7DBB0]/20 [@media(max-height:540px)]:rounded-none [@media(max-height:540px)]:border-0 bg-black shadow-[0_12px_36px_rgba(0,0,0,0.75)]"
                  >
                    <div
                      className={`absolute inset-0 bg-gradient-to-br ${market.fallbackGradient} flex items-center justify-center`}
                    >
                      <TrendingUp
                        className="h-10 w-10 text-zinc-700"
                        aria-hidden="true"
                      />
                    </div>

                    {market.externalMediaUrl && !imgFailed ? (
                      // eslint-disable-next-line @next/next/no-img-element -- dynamic runtime-imported media URL
                      <img
                        src={market.externalMediaUrl}
                        alt={market.question}
                        referrerPolicy="no-referrer"
                        draggable={false}
                        onLoad={(e) => handleImgLoadLayout(e.currentTarget)}
                        onError={() => setImgFailed(true)}
                        className="relative z-[1] h-full w-full object-cover pointer-events-none"
                      />
                    ) : (
                      mediaSrc &&
                      !imgFailed && (
                        <Image
                          src={mediaSrc}
                          alt={market.question}
                          fill
                          sizes="(max-width: 1024px) 100vw, 1080px"
                          priority={isActive || shouldPrioritize}
                          referrerPolicy="no-referrer"
                          draggable={false}
                          onLoad={(e) => handleImgLoadLayout(e.currentTarget)}
                          onError={() => setImgFailed(true)}
                          className="z-[1] object-cover pointer-events-none"
                        />
                      )
                    )}

                    {market.videoUrl ? (
                      <>
                        <video
                          ref={videoRef}
                          src={market.videoUrl}
                          poster={market.externalMediaUrl || mediaSrc?.src}
                          autoPlay={isActive}
                          loop
                          muted={effectiveMuted}
                          playsInline
                          preload={
                            isActive || shouldPrioritize ? 'auto' : 'metadata'
                          }
                          onLoadedMetadata={(e) =>
                            handleVideoMetadataLayout(e.currentTarget)
                          }
                          onPlay={() => {
                            setIsPaused(false);
                            setAutoplayBlocked(false);
                          }}
                          onPause={() => {
                            if (isActive) setIsPaused(true);
                          }}
                          className="relative z-[2] h-full w-full object-cover pointer-events-none"
                        />

                        <button
                          type="button"
                          data-video-canvas="true"
                          onClick={handleToggleVideoPlay}
                          aria-label={
                            isPaused || autoplayBlocked
                              ? 'Play stream'
                              : 'Pause stream'
                          }
                          className="absolute inset-0 z-[5] flex items-center justify-center bg-transparent cursor-pointer focus-visible:outline-none"
                        >
                          {(isPaused || autoplayBlocked) && (
                            <span className="flex h-14 w-14 items-center justify-center rounded-full border border-[#F7DBB0]/30 bg-black/80 backdrop-blur-md text-[#FEC70A] shadow-2xl transition-transform active:scale-95">
                              <Play
                                className="h-6 w-6 fill-[#FEC70A] ml-0.5"
                                aria-hidden="true"
                              />
                            </span>
                          )}
                        </button>
                      </>
                    ) : (
                      youtubeEmbedId &&
                      isActive && (
                        <>
                          <iframe
                            ref={ytIframeRef}
                            src={`https://www.youtube.com/embed/${youtubeEmbedId}?autoplay=1&mute=1&playsinline=1&loop=1&playlist=${youtubeEmbedId}&controls=0&rel=0&modestbranding=1&iv_load_policy=3&enablejsapi=1`}
                            title={market.question}
                            allow="autoplay; encrypted-media; picture-in-picture"
                            referrerPolicy="strict-origin-when-cross-origin"
                            onLoad={() => {
                              sendYouTubeCommand(
                                effectiveMuted ? 'mute' : 'unMute'
                              );
                              sendYouTubeCommand('playVideo');
                            }}
                            className="relative z-[2] h-full w-full border-0 pointer-events-none"
                          />

                          <button
                            type="button"
                            data-video-canvas="true"
                            onClick={handleToggleVideoPlay}
                            aria-label={isPaused ? 'Play video' : 'Pause video'}
                            className="absolute inset-0 z-[5] flex items-center justify-center bg-transparent cursor-pointer focus-visible:outline-none"
                          >
                            {isPaused && (
                              <span className="flex h-14 w-14 items-center justify-center rounded-full border border-[#F7DBB0]/30 bg-black/80 backdrop-blur-md text-[#FEC70A] shadow-2xl transition-transform active:scale-95">
                                <Play
                                  className="h-6 w-6 fill-[#FEC70A] ml-0.5"
                                  aria-hidden="true"
                                />
                              </span>
                            )}
                          </button>
                        </>
                      )
                    )}

                    {/* Bottom-Right Video Controls: Sound + optional Full crop on mobile portrait */}
                    <div className="absolute right-2.5 bottom-2.5 z-[6] flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setIsCinemaFill(true);
                        }}
                        aria-label="Fill vertical screen"
                        className="md:hidden [@media(max-height:540px)]:hidden inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-white/15 bg-black/75 backdrop-blur-md px-2 py-1 text-[11px] font-semibold text-zinc-100 hover:bg-black/90 cursor-pointer"
                      >
                        <Maximize2
                          className="h-3 w-3 text-[#FEC70A]"
                          aria-hidden="true"
                        />
                        <span>Full</span>
                      </button>

                      {hasPlayableMedia && (
                        <button
                          type="button"
                          data-video-mute-btn="true"
                          onClick={handleToggleMute}
                          aria-label={
                            effectiveMuted ? 'Turn sound on' : 'Mute stream'
                          }
                          aria-pressed={!effectiveMuted}
                          className="inline-flex min-h-[30px] items-center gap-1.5 rounded-lg border border-white/15 bg-black/75 backdrop-blur-md px-2.5 py-1 text-[11px] font-semibold text-zinc-100 hover:bg-black/90 cursor-pointer"
                        >
                          {effectiveMuted ? (
                            <VolumeX
                              className={`h-3.5 w-3.5 ${
                                audioNeedsGesture
                                  ? 'text-amber-300'
                                  : 'text-zinc-300'
                              }`}
                              aria-hidden="true"
                            />
                          ) : (
                            <Volume2
                              className="h-3.5 w-3.5 text-[#FEC70A]"
                              aria-hidden="true"
                            />
                          )}
                          <span>
                            {audioNeedsGesture
                              ? 'Tap Sound'
                              : effectiveMuted
                                ? 'Muted'
                                : 'Sound'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Dedicated Market Question, Metadata & Binary Controls Panel (below video on portrait/desktop, beside video on rotated mobile) */}
            <div className="relative z-20 flex-1 min-h-0 md:flex-none md:shrink-0 [@media(max-height:540px)]:h-full [@media(max-height:540px)]:min-h-0 flex flex-col justify-between gap-2 md:gap-2 border-t border-white/10 [@media(max-height:540px)]:border-t-0 [@media(max-height:540px)]:border-l bg-[#0B0A0D] px-3.5 sm:px-4 pt-2.5 md:pt-2.5 pb-[calc(max(0.25rem,env(safe-area-inset-bottom))+3.5rem)] md:pb-3 [@media(max-height:540px)]:p-2.5 [@media(max-height:540px)]:pb-2.5 overflow-y-auto no-scrollbar">
              {/* Rotated Mobile Top Progress Header inside right panel */}
              <div className="hidden [@media(max-height:540px)]:block shrink-0">
                {renderMetricHeader()}
                {renderTelemetryBlock('mt-1')}
              </div>

              <CommentDrawer
                market={market}
                isOpen={isCommentsOpen}
                onClose={() => onOpenComments(market.id)}
                userHandle={userHandle}
                isSignedIn={isSignedIn}
                onRequireSignIn={onRequireSignIn}
                onAddComment={onAddComment}
              />

              <div className="flex flex-col gap-2 min-h-0">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">{renderCreatorHandleRow()}</div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => onToggleLike(market.id)}
                      aria-label={isLiked ? 'Unlike post' : 'Like post'}
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-white/5 px-2 py-1 text-[11px] font-mono tabular-nums text-zinc-200 hover:bg-white/10 cursor-pointer"
                    >
                      <Heart
                        className={`h-3.5 w-3.5 ${
                          isLiked
                            ? 'fill-[#ED0A2C] text-[#ED0A2C]'
                            : 'text-zinc-200'
                        }`}
                        aria-hidden="true"
                      />
                      <span>{formatCompactCount(market.likesCount)}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenComments(market.id)}
                      aria-label={
                        isCommentsOpen ? 'Close live chat' : 'Open live chat'
                      }
                      aria-pressed={isCommentsOpen}
                      className={`inline-flex min-h-[32px] items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-mono tabular-nums cursor-pointer ${
                        isCommentsOpen
                          ? 'border border-[#FEC70A]/75 bg-black/90 text-[#FEC70A]'
                          : 'bg-white/5 text-zinc-200 hover:bg-white/10'
                      }`}
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{market.comments.length}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onOpenCreatorClaim(market.id)}
                      aria-label="Creator pool claim link"
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-white/5 px-2 py-1 text-[11px] font-medium text-[#FEC70A] hover:bg-white/10 cursor-pointer"
                    >
                      <Gift className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline [@media(max-height:540px)]:hidden">
                        Claim
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleShare}
                      aria-label="Share market to socials"
                      className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-white/5 px-2 py-1 text-[11px] font-mono tabular-nums text-zinc-200 hover:bg-white/10 cursor-pointer"
                    >
                      <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline [@media(max-height:540px)]:hidden">
                        {shareCountFormatted}
                      </span>
                    </button>
                  </div>
                </div>

                {market.rivalsMatchup && (
                  <div className="flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[#FEC70A]">
                    <span>810 Viral Rivals</span>
                    <span aria-hidden="true" className="text-zinc-500">
                      ·
                    </span>
                    <span className="text-[#FAF4EA]">
                      {market.rivalsMatchup.leftLabel} vs{' '}
                      {market.rivalsMatchup.rightLabel}
                    </span>
                  </div>
                )}

                <h2 className="font-display text-base sm:text-lg [@media(max-height:540px)]:text-xs [@media(max-height:540px)]:sm:text-sm font-bold leading-snug text-[#FAF4EA] [text-wrap:balance]">
                  {market.question}
                </h2>

                {/* Concise Settlement Context on Mobile Portrait so the panel below the 16:9 video feels balanced & informative */}
                <p className="md:hidden [@media(max-height:540px)]:hidden text-xs leading-relaxed text-zinc-400 line-clamp-2">
                  {market.resolutionCriteria}
                </p>
              </div>

              <div className="shrink-0 space-y-1.5">
                {renderSentimentAndCtas(hideCardTelemetryOnStage)}
              </div>
            </div>
          </>
        )}
      </article>
    );
  }

  return (
    <article
      aria-label={`Market by ${market.handle}`}
      onDoubleClick={(e) => {
        const target = e.target as HTMLElement | null;
        if (
          target?.closest(
            'button:not([data-video-canvas="true"]), a, input, textarea, [data-feed-scrollable="true"]'
          )
        ) {
          return;
        }
        if (!isLiked) {
          onToggleLike(market.id);
        }
      }}
      className={`relative h-full w-full overflow-hidden rounded-none md:rounded-3xl md:border md:border-[#F7DBB0]/15 [@media(max-height:540px)]:grid [@media(max-height:540px)]:grid-cols-[minmax(0,1fr)_272px] sm:[@media(max-height:540px)]:grid-cols-[minmax(0,1fr)_310px] [@media(max-height:540px)]:rounded-none [@media(max-height:540px)]:border-0 bg-[#0B0A0D] select-none transition-opacity duration-200 ${
        isActive ? 'opacity-100' : 'opacity-80'
      }`}
    >
      <div className="absolute inset-0 [@media(max-height:540px)]:relative [@media(max-height:540px)]:h-full [@media(max-height:540px)]:w-full overflow-hidden">
        {/* Fallback CSS Gradient Container */}
        <div
          className={`absolute inset-0 bg-gradient-to-br ${market.fallbackGradient} flex items-center justify-center`}
        >
        <TrendingUp className="h-10 w-10 text-zinc-700" aria-hidden="true" />
      </div>

      {/* Full-bleed 9:16 Social Post Visual (Video Reel, Imported Media, or Static Image) */}
      {market.externalMediaUrl && !imgFailed ? (
        // eslint-disable-next-line @next/next/no-img-element -- dynamic runtime-imported media URL
        <img
          src={market.externalMediaUrl}
          alt={market.question}
          referrerPolicy="no-referrer"
          draggable={false}
          onLoad={(e) => handleImgLoadLayout(e.currentTarget)}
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
            priority={isActive || shouldPrioritize}
            referrerPolicy="no-referrer"
            draggable={false}
            onLoad={(e) => handleImgLoadLayout(e.currentTarget)}
            onError={() => setImgFailed(true)}
            className={`object-cover ${
              PORTRAIT_FOCAL_CLASS[market.mediaKey] ?? 'object-center'
            } pointer-events-none`}
          />
        )
      )}

      {market.videoUrl ? (
        <>
          <video
            ref={videoRef}
            src={market.videoUrl}
            poster={market.externalMediaUrl || mediaSrc?.src}
            autoPlay={isActive}
            loop
            muted={effectiveMuted}
            playsInline
            preload={isActive || shouldPrioritize ? 'auto' : 'metadata'}
            onLoadedMetadata={(e) => handleVideoMetadataLayout(e.currentTarget)}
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
            data-video-canvas="true"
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
      ) : (
        youtubeEmbedId &&
        isActive && (
          <>
            <iframe
              ref={ytIframeRef}
              src={`https://www.youtube.com/embed/${youtubeEmbedId}?autoplay=1&mute=1&playsinline=1&loop=1&playlist=${youtubeEmbedId}&controls=0&rel=0&modestbranding=1&iv_load_policy=3&enablejsapi=1`}
              title={market.question}
              allow="autoplay; encrypted-media; picture-in-picture"
              referrerPolicy="strict-origin-when-cross-origin"
              onLoad={() => {
                sendYouTubeCommand(effectiveMuted ? 'mute' : 'unMute');
                sendYouTubeCommand('playVideo');
              }}
              className="absolute inset-0 z-[2] h-full w-full border-0 pointer-events-none"
            />

            <button
              type="button"
              data-video-canvas="true"
              onClick={handleToggleVideoPlay}
              aria-label={isPaused ? 'Play video' : 'Pause video'}
              className="absolute inset-0 z-[5] flex items-center justify-center bg-transparent cursor-pointer focus-visible:outline-none"
            >
              {isPaused && (
                <span className="flex h-16 w-16 items-center justify-center rounded-full border border-[#F7DBB0]/30 bg-black/80 backdrop-blur-md text-[#FEC70A] shadow-2xl transition-transform active:scale-95">
                  <Play className="h-7 w-7 fill-[#FEC70A] ml-0.5" aria-hidden="true" />
                </span>
              )}
            </button>
          </>
        )
      )}

      {/* Measured Contrast Scrims */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-24 md:h-28 bg-gradient-to-b from-black/80 via-black/30 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[46%] md:h-[50%] bg-gradient-to-t from-black/95 via-black/65 to-transparent"
      />

      {/* Live Attention Market Status Bar (Host Logo + Metric Progress + Countdown) */}
      <div className="relative z-10 px-3 sm:px-4 pt-[calc(env(safe-area-inset-top)+3.35rem)] md:pt-3.5 [@media(max-height:540px)]:hidden">
        {renderMetricHeader()}
        {renderTelemetryBlock()}
      </div>

      {/* Right-Side Social, Live Comments & Creator Claim Rail */}
      <div className="absolute right-2.5 bottom-36 md:bottom-32 [@media(max-height:540px)]:bottom-3 z-20 flex flex-col items-center gap-1.5 md:gap-2">
        {hasPlayableMedia && (
          <button
            type="button"
            data-video-mute-btn="true"
            onClick={handleToggleMute}
            aria-label={effectiveMuted ? 'Turn sound on' : 'Mute video'}
            aria-pressed={!effectiveMuted}
            className="flex min-h-[40px] min-w-[40px] md:min-h-[44px] md:min-w-[44px] flex-col items-center justify-center rounded-xl bg-black/35 md:bg-zinc-950/60 backdrop-blur-sm px-1.5 py-1 md:py-1.5 text-zinc-100 hover:bg-zinc-950/85 active:scale-95 transition-transform cursor-pointer"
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
          onClick={() => onToggleLike(market.id)}
          aria-label={isLiked ? 'Unlike post' : 'Like post'}
          className="flex min-h-[40px] min-w-[40px] md:min-h-[44px] md:min-w-[44px] flex-col items-center justify-center rounded-xl bg-black/35 md:bg-black/60 backdrop-blur-sm px-1.5 py-1 md:py-1.5 text-zinc-100 hover:bg-black/85 active:scale-95 transition-transform cursor-pointer"
        >
          <Heart
            className={`h-5 w-5 ${
              isLiked ? 'fill-[#ED0A2C] text-[#ED0A2C]' : 'text-zinc-100'
            }`}
            aria-hidden="true"
          />
          <span className="mt-0.5 text-[11px] font-mono tabular-nums">
            {formatCompactCount(market.likesCount)}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenComments(market.id)}
          aria-label={isCommentsOpen ? 'Close live chat' : 'Open live chat'}
          aria-pressed={isCommentsOpen}
          className={`flex min-h-[40px] min-w-[40px] md:min-h-[44px] md:min-w-[44px] flex-col items-center justify-center rounded-xl backdrop-blur-sm px-1.5 py-1 md:py-1.5 active:scale-95 transition-all cursor-pointer ${
            isCommentsOpen
              ? 'border border-[#FEC70A]/75 bg-black/90 text-[#FEC70A]'
              : 'bg-black/35 md:bg-black/60 text-zinc-100 hover:bg-black/85'
          }`}
        >
          <MessageCircle className="h-5 w-5" aria-hidden="true" />
          <span className="mt-0.5 text-[11px] font-mono tabular-nums">
            {market.comments.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onOpenCreatorClaim(market.id)}
          aria-label="Creator pool claim link"
          className="flex min-h-[40px] min-w-[40px] md:min-h-[44px] md:min-w-[44px] flex-col items-center justify-center rounded-xl bg-black/35 md:bg-black/60 backdrop-blur-sm px-1.5 py-1 md:py-1.5 text-zinc-100 hover:bg-black/85 active:scale-95 transition-transform cursor-pointer"
        >
          <Gift className="h-5 w-5 text-[#FEC70A]" aria-hidden="true" />
          <span className="mt-0.5 text-[10px] font-medium text-[#FEC70A]">
            Claim
          </span>
        </button>

        <button
          type="button"
          onClick={handleShare}
          aria-label="Share market to socials"
          className="flex min-h-[40px] min-w-[40px] md:min-h-[44px] md:min-w-[44px] flex-col items-center justify-center rounded-xl bg-black/35 md:bg-black/60 backdrop-blur-sm px-1.5 py-1 md:py-1.5 text-zinc-100 hover:bg-black/85 active:scale-95 transition-transform cursor-pointer"
        >
          <Share2 className="h-5 w-5" aria-hidden="true" />
          <span className="mt-0.5 text-[11px] font-mono tabular-nums">
            {shareCountFormatted}
          </span>
        </button>
      </div>
      </div>

      {/* Bottom Live Chat Pop-up, Post Question & Sentiment % Status Bar */}
      <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col gap-1.5 md:gap-2.5 px-3.5 sm:px-4 pb-[calc(max(0.25rem,env(safe-area-inset-bottom))+3.5rem)] md:pb-3.5 [@media(max-height:540px)]:static [@media(max-height:540px)]:h-full [@media(max-height:540px)]:min-h-0 [@media(max-height:540px)]:justify-between [@media(max-height:540px)]:border-l [@media(max-height:540px)]:border-white/10 [@media(max-height:540px)]:bg-[#0B0A0D] [@media(max-height:540px)]:p-2.5 [@media(max-height:540px)]:pb-2.5 [@media(max-height:540px)]:overflow-y-auto no-scrollbar">
        <div className="hidden [@media(max-height:540px)]:block shrink-0">
          {renderMetricHeader()}
          {renderTelemetryBlock('mt-1')}
        </div>

        <CommentDrawer
          market={market}
          isOpen={isCommentsOpen}
          onClose={() => onOpenComments(market.id)}
          userHandle={userHandle}
          isSignedIn={isSignedIn}
          onRequireSignIn={onRequireSignIn}
          onAddComment={onAddComment}
        />

        <div className="pr-14 [@media(max-height:540px)]:pr-0">
          {renderCreatorHandleRow()}

          {market.rivalsMatchup && (
            <div className="mt-1 flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-[#FEC70A]">
              <span>810 Viral Rivals</span>
              <span aria-hidden="true" className="text-zinc-500">
                ·
              </span>
              <span className="text-[#FAF4EA]">
                {market.rivalsMatchup.leftLabel} vs{' '}
                {market.rivalsMatchup.rightLabel}
              </span>
            </div>
          )}

          <h2 className="mt-1 font-display text-lg sm:text-xl [@media(max-height:540px)]:text-xs [@media(max-height:540px)]:sm:text-sm font-bold leading-snug text-[#FAF4EA] [text-wrap:balance]">
            {market.question}
          </h2>
        </div>

        {renderSentimentAndCtas()}
      </div>
    </article>
  );
}
