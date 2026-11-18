'use client';

import {useEffect, useRef, useState} from 'react';
import Image from 'next/image';
import {
  Check,
  Clock,
  Gift,
  Heart,
  MessageCircle,
  Share2,
  TrendingUp,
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
} from '@/lib/parimutuel';
import CommentDrawer from './CommentDrawer';
import {HostSourceLogo} from './SocialBrandLogo';

interface PostMarketCardProps {
  market: AttentionMarket;
  activeCoin: CoinType;
  isActive: boolean;
  isLiked: boolean;
  isCommentsOpen: boolean;
  userHandle: string;
  onToggleLike: (marketId: string) => void;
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
}

// Sound preference shared by every card: once the viewer taps unmute, the next videos
// try to play with sound too (phones only allow sound after a tap).
let soundPreference = false;

function sendPlayerCommand(frame: HTMLIFrameElement | null, func: string, args: unknown[] = []) {
  frame?.contentWindow?.postMessage(JSON.stringify({event: 'command', func, args}), '*');
}

export default function PostMarketCard({
  market,
  activeCoin,
  isActive,
  isLiked,
  isCommentsOpen,
  userHandle,
  onToggleLike,
  onSelectBid,
  onOpenComments,
  onAddComment,
  onOpenCreatorClaim,
}: PostMarketCardProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [remoteImgFailed, setRemoteImgFailed] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [soundOn, setSoundOn] = useState(soundPreference);
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [copied, setCopied] = useState(false);
  const isDraggingRef = useRef(false);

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
  const playVideo = Boolean(market.youtubeVideoId) && isActive;

  // Fade the video in only once it has started, and stop it when the card leaves view.
  useEffect(() => {
    if (!playVideo) {
      setVideoReady(false);
      return;
    }
    const t = setTimeout(() => {
      setVideoReady(true);
      setSoundOn(soundPreference);
      if (soundPreference) {
        sendPlayerCommand(frameRef.current, 'unMute');
        sendPlayerCommand(frameRef.current, 'setVolume', [100]);
      }
    }, 2200);
    return () => clearTimeout(t);
  }, [playVideo]);

  const toggleSound = () => {
    const next = !soundOn;
    soundPreference = next;
    setSoundOn(next);
    if (next) {
      sendPlayerCommand(frameRef.current, 'unMute');
      sendPlayerCommand(frameRef.current, 'setVolume', [100]);
    } else {
      sendPlayerCommand(frameRef.current, 'mute');
    }
  };

  const metricPct = Math.min(
    100,
    Math.max(0, (market.currentMetricValue / market.targetMetricValue) * 100)
  );

  const handleShare = () => {
    if (isDraggingRef.current) return;
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      const url = `${window.location.origin}/?market=${market.id}`;
      navigator.clipboard.writeText(url).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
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
      dragDirectionLock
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

      {/* Live markets: the real video, muted + looping, only on the card in view */}
      {playVideo && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-700 ${
            videoReady ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <iframe
            ref={frameRef}
            title={`Video for ${market.question}`}
            src={`https://www.youtube-nocookie.com/embed/${market.youtubeVideoId}?autoplay=1&mute=1&controls=0&loop=1&playlist=${market.youtubeVideoId}&playsinline=1&modestbranding=1&rel=0&disablekb=1&iv_load_policy=3&fs=0&enablejsapi=1`}
            allow="autoplay; encrypted-media"
            tabIndex={-1}
            className="absolute left-1/2 top-1/2 h-full -translate-x-1/2 -translate-y-1/2 border-0"
            style={{aspectRatio: '16 / 9'}}
          />
        </div>
      )}

      {/* Tap to hear the real video (phones need a tap before sound can play) */}
      {playVideo && videoReady && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            toggleSound();
          }}
          onPointerDown={(e) => e.stopPropagation()}
          aria-label={soundOn ? 'Mute video' : 'Unmute video'}
          className="absolute right-3 top-[84px] z-20 flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-zinc-950/70 text-white backdrop-blur-md"
        >
          {soundOn ? (
            <Volume2 className="h-5 w-5" aria-hidden="true" />
          ) : (
            <VolumeX className="h-5 w-5" aria-hidden="true" />
          )}
        </button>
      )}

      {/* Full-bleed 9:16 Social Post Visual */}
      {mediaSrc && !imgFailed && (
        <Image
          src={mediaSrc}
          alt={market.question}
          fill
          sizes="(max-width: 1024px) 100vw, 440px"
          priority={isActive}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setImgFailed(true)}
          className="object-cover object-center pointer-events-none"
        />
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
        lockIn YES
      </motion.div>

      <motion.div
        aria-hidden="true"
        style={{opacity: noStampOpacity}}
        className="pointer-events-none absolute right-5 top-28 z-30 rotate-12 rounded-2xl border-4 border-[#FF2E93] bg-zinc-950/85 px-4 py-2 font-display text-xl font-extrabold tracking-tight text-[#FF2E93] shadow-2xl"
      >
        lockIn NO
      </motion.div>

      {/* Live Attention Market Status Bar (Host Logo + Metric Progress + Countdown) */}
      <div className="relative z-10 px-3 sm:px-4 pt-2.5 sm:pt-3.5">
        <div className="rounded-xl border border-white/10 bg-zinc-950/75 backdrop-blur-md px-2.5 py-2">
          <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
            <div className="flex min-w-0 items-center gap-1.5 font-semibold text-zinc-100">
              <HostSourceLogo source={market.socialSource} />
              <span className="truncate">
                {market.status === 'SETTLED' ? 'FINAL · ' : ''}
                {formatCompactCount(market.currentMetricValue)} /{' '}
                {formatCompactCount(market.targetMetricValue)}{' '}
                {market.metricLabel}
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
          <span className="mt-0.5 text-[11px] font-mono tabular-nums">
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
          <span className="mt-0.5 text-[11px] font-mono tabular-nums">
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
          <span className="mt-0.5 text-[10px] font-medium text-[#CCFF00]">
            Claim
          </span>
        </button>

        <button
          type="button"
          onClick={handleShare}
          aria-label="Share market"
          className="flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-xl bg-zinc-950/60 backdrop-blur-sm px-1.5 py-1.5 text-zinc-100 hover:bg-zinc-950/85 active:scale-95 transition-transform cursor-pointer"
        >
          {copied ? (
            <Check className="h-5 w-5 text-[#CCFF00]" aria-hidden="true" />
          ) : (
            <Share2 className="h-5 w-5" aria-hidden="true" />
          )}
          <span className="mt-0.5 text-[10px] font-medium">
            {copied ? 'Copied' : 'Share'}
          </span>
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
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-300">
            <span className="font-semibold text-white">{market.handle}</span>
          </div>

          <h2 className="mt-1 font-display text-lg sm:text-xl font-bold leading-snug text-white [text-wrap:balance]">
            {market.question}
          </h2>
        </div>

        {/* Sentiment % Status Bar (NO Left Neon Pink / YES Right Lime) */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="font-bold text-[#FF2E93]">
              NO {quote.currentNoPct.toFixed(0)}%
            </span>
            <span className="text-zinc-300">
              Pool {formatCoinAmount(quote.currentTotalPool, activeCoin)}
            </span>
            <span className="font-bold text-[#CCFF00]">
              YES {quote.currentYesPct.toFixed(0)}%
            </span>
          </div>

          <div
            aria-label={`Sentiment split: NO ${quote.currentNoPct.toFixed(
              0
            )} percent, YES ${quote.currentYesPct.toFixed(0)} percent`}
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

        {/* Binary Action Buttons (NO Left Neon Pink / YES Right Lime) */}
        {market.status === 'SETTLED' ? (
          <div className="flex min-h-[48px] items-center justify-between rounded-xl border border-white/15 bg-zinc-900/90 px-4 py-2.5 text-sm">
            <span className="font-semibold text-zinc-200">
              Market Settled: {market.outcome}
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
              className="flex min-h-[48px] items-center justify-between rounded-xl bg-[#FF2E93] px-3.5 py-2.5 text-zinc-950 hover:bg-[#FF5CA8] active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span className="text-sm font-bold tracking-tight whitespace-nowrap">
                lockIn NO
              </span>
              <span className="font-mono text-sm font-bold tabular-nums">
                {quote.currentNoMult > 0 ? `${quote.currentNoMult.toFixed(2)}x` : '—'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (!isDraggingRef.current) onSelectBid(market.id, 'YES', 'tap');
              }}
              className="flex min-h-[48px] items-center justify-between rounded-xl bg-[#CCFF00] px-3.5 py-2.5 text-zinc-950 hover:bg-[#D9FF33] active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span className="text-sm font-bold tracking-tight whitespace-nowrap">
                lockIn YES
              </span>
              <span className="font-mono text-sm font-bold tabular-nums">
                {quote.currentYesMult > 0 ? `${quote.currentYesMult.toFixed(2)}x` : '—'}
              </span>
            </button>
          </div>
        )}
      </div>
    </motion.article>
  );
}
