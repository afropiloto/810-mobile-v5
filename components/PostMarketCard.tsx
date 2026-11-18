'use client';

import {useRef, useState} from 'react';
import {Check, Clock, ExternalLink, MessageCircle, Share2} from 'lucide-react';
import {motion, useMotionValue, useTransform, type PanInfo} from 'motion/react';
import type {MarketView, Side} from '@/lib/view/types';
import {MarketMedia, MetricBar, SentimentBar, multiplierLabel, phaseLabel} from './MarketBits';
import {useNow} from './useNow';

interface PostMarketCardProps {
  market: MarketView;
  isActive: boolean;
  onSelectSide: (marketId: string, side: Side, source: 'tap' | 'swipe') => void;
  /** Omit to hide the comments button. */
  onOpenComments?: (marketId: string) => void;
}

/** Full-bleed 9:16 feed card. Swipe left = YES, right = NO. */
export default function PostMarketCard({market, isActive, onSelectSide, onOpenComments}: PostMarketCardProps) {
  const now = useNow();
  const [copied, setCopied] = useState(false);
  const isDraggingRef = useRef(false);
  const isOpen = market.phase === 'OPEN';

  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 0, 220], [-9, 0, 9]);
  const yesStampOpacity = useTransform(x, [-110, -24, 0], [1, 0.25, 0]);
  const noStampOpacity = useTransform(x, [0, 24, 110], [0, 0.25, 1]);
  const yesGlowOpacity = useTransform(x, [-140, 0], [0.35, 0]);
  const noGlowOpacity = useTransform(x, [0, 140], [0, 0.35]);

  const tap = (fn: () => void) => () => {
    if (!isDraggingRef.current) fn();
  };

  const handleShare = async () => {
    if (isDraggingRef.current) return;
    const url = `${window.location.origin}/?market=${market.id}`;
    try {
      if (navigator.share) await navigator.share({title: market.question, url});
      else await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // user cancelled the share sheet
    }
  };

  const handleDragEnd = (_e: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    setTimeout(() => {
      isDraggingRef.current = false;
    }, 140);
    if (!isOpen) return;
    if (info.offset.x <= -85 || info.velocity.x <= -420) onSelectSide(market.id, 'YES', 'swipe');
    else if (info.offset.x >= 85 || info.velocity.x >= 420) onSelectSide(market.id, 'NO', 'swipe');
  };

  const railButton =
    'flex min-h-[44px] min-w-[44px] flex-col items-center justify-center rounded-xl bg-zinc-950/60 backdrop-blur-sm px-1.5 py-1.5 text-zinc-100 hover:bg-zinc-950/85 active:scale-95 transition-transform cursor-pointer';

  return (
    <motion.article
      aria-label={`Market on ${market.creatorHandle}`}
      drag={isOpen ? 'x' : false}
      dragDirectionLock
      dragConstraints={{left: 0, right: 0}}
      dragElastic={0.48}
      onDragStart={() => {
        isDraggingRef.current = true;
      }}
      onDragEnd={handleDragEnd}
      style={{x, rotate, touchAction: 'pan-y'}}
      className={`relative h-full w-full overflow-hidden rounded-2xl lg:rounded-3xl bg-zinc-900 select-none transition-opacity duration-200 cursor-grab active:cursor-grabbing ${
        isActive ? 'opacity-100' : 'opacity-80'
      }`}
    >
      <MarketMedia market={market} sizes="(max-width: 1024px) 100vw, 440px" priority={isActive} />

      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-36 bg-gradient-to-b from-zinc-950/90 via-zinc-950/50 to-transparent" />
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] bg-gradient-to-t from-zinc-950 via-zinc-950/85 to-transparent" />

      <motion.div aria-hidden="true" style={{opacity: yesGlowOpacity}} className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-r from-[#CCFF00]/35 via-transparent to-transparent ring-2 ring-inset ring-[#CCFF00]" />
      <motion.div aria-hidden="true" style={{opacity: noGlowOpacity}} className="pointer-events-none absolute inset-0 z-20 bg-gradient-to-l from-[#EF4444]/35 via-transparent to-transparent ring-2 ring-inset ring-[#EF4444]" />
      <motion.div aria-hidden="true" style={{opacity: yesStampOpacity}} className="pointer-events-none absolute left-5 top-28 z-30 -rotate-12 rounded-2xl border-4 border-[#CCFF00] bg-zinc-950/85 px-4 py-2 font-display text-xl font-extrabold tracking-tight text-[#CCFF00] shadow-2xl">
        lockIn YES
      </motion.div>
      <motion.div aria-hidden="true" style={{opacity: noStampOpacity}} className="pointer-events-none absolute right-5 top-28 z-30 rotate-12 rounded-2xl border-4 border-[#EF4444] bg-zinc-950/85 px-4 py-2 font-display text-xl font-extrabold tracking-tight text-[#EF4444] shadow-2xl">
        lockIn NO
      </motion.div>

      <div className="relative z-10 space-y-2 px-4 pt-3.5">
        <div className="flex items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-medium text-zinc-200">
            {market.category && (
              <>
                <span>{market.category}</span>
                <span aria-hidden="true" className="text-zinc-500">·</span>
              </>
            )}
            <span className="text-zinc-300">{market.platformLabel}</span>
          </div>
          <div className="flex items-center gap-1.5 text-xs font-mono font-semibold tabular-nums text-zinc-100 whitespace-nowrap shrink-0">
            <Clock className="h-3.5 w-3.5 text-zinc-300" aria-hidden="true" />
            <span>{phaseLabel(market, now)}</span>
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-zinc-950/70 backdrop-blur-md px-3 py-2">
          <MetricBar market={market} />
        </div>
      </div>

      <div className="absolute right-2.5 bottom-44 z-20 flex flex-col items-center gap-2.5">
        {onOpenComments && (
          <button type="button" onClick={tap(() => onOpenComments(market.id))} aria-label="Open comments" className={railButton}>
            <MessageCircle className="h-5 w-5" aria-hidden="true" />
            <span className="mt-0.5 text-[10px] font-medium">Chat</span>
          </button>
        )}
        <a href={market.sourceUrl} target="_blank" rel="noopener noreferrer" aria-label={`Open the post on ${market.platformLabel}`} className={railButton}>
          <ExternalLink className="h-5 w-5" aria-hidden="true" />
          <span className="mt-0.5 text-[10px] font-medium">Post</span>
        </a>
        <button type="button" onClick={handleShare} aria-label="Share market" className={railButton}>
          {copied ? <Check className="h-5 w-5 text-[#CCFF00]" aria-hidden="true" /> : <Share2 className="h-5 w-5" aria-hidden="true" />}
          <span className="mt-0.5 text-[10px] font-medium">{copied ? 'Shared' : 'Share'}</span>
        </button>
      </div>

      <div className="absolute inset-x-0 bottom-0 z-10 flex flex-col gap-3 px-4 pb-4">
        <div className="pr-14">
          <div className="text-xs font-semibold text-white">{market.creatorHandle}</div>
          <h2 className="mt-1.5 font-display text-lg sm:text-xl font-bold leading-snug text-white [text-wrap:balance]">
            {market.question}
          </h2>
        </div>

        <SentimentBar market={market} />

        {isOpen ? (
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={tap(() => onSelectSide(market.id, 'YES', 'tap'))}
              className="flex min-h-[48px] items-center justify-between rounded-xl bg-[#CCFF00] px-3.5 py-2.5 text-zinc-950 hover:bg-[#D9FF33] active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span className="text-sm font-bold tracking-tight whitespace-nowrap">lockIn YES</span>
              <span className="font-mono text-sm font-bold tabular-nums">{multiplierLabel(market.pool.yesMultiplier)}</span>
            </button>
            <button
              type="button"
              onClick={tap(() => onSelectSide(market.id, 'NO', 'tap'))}
              className="flex min-h-[48px] items-center justify-between rounded-xl bg-[#EF4444] px-3.5 py-2.5 text-zinc-950 hover:bg-[#F87171] active:scale-[0.98] transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <span className="text-sm font-bold tracking-tight whitespace-nowrap">lockIn NO</span>
              <span className="font-mono text-sm font-bold tabular-nums">{multiplierLabel(market.pool.noMultiplier)}</span>
            </button>
          </div>
        ) : (
          <div className="flex min-h-[48px] items-center justify-between rounded-xl border border-white/15 bg-zinc-900/90 px-4 py-2.5 text-sm">
            <span className="font-semibold text-zinc-200">{phaseLabel(market, now)}</span>
            <span className="font-mono text-xs text-zinc-400">Pool {market.pool.totalDisplay} Gems</span>
          </div>
        )}
      </div>
    </motion.article>
  );
}
