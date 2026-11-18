'use client';

import {useState} from 'react';
import Image from 'next/image';
import {Activity, TrendingUp} from 'lucide-react';
import {formatCountdown} from '@/lib/view/format';
import type {MarketView} from '@/lib/view/types';

/** Cover image for a market, with a gradient fallback when there is none or it fails. */
export function MarketMedia({
  market,
  sizes,
  priority = false,
  className = '',
}: {
  market: MarketView;
  sizes: string;
  priority?: boolean;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  return (
    <>
      <div className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-zinc-800 via-zinc-900 to-zinc-950">
        <TrendingUp className="h-10 w-10 text-zinc-700" aria-hidden="true" />
      </div>
      {market.mediaUrl && !failed && (
        <Image
          src={market.mediaUrl}
          alt=""
          fill
          unoptimized
          sizes={sizes}
          priority={priority}
          referrerPolicy="no-referrer"
          draggable={false}
          onError={() => setFailed(true)}
          className={`object-cover object-center pointer-events-none ${className}`}
        />
      )}
    </>
  );
}

/** "3h 04m" while open, otherwise the market's final state. */
export function phaseLabel(market: MarketView, now: number): string {
  switch (market.phase) {
    case 'OPEN':
      return formatCountdown(market.closeAt, now);
    case 'LOCKED':
      return 'Awaiting result';
    case 'SETTLED':
      return `Settled ${market.outcome}`;
    case 'VOIDED':
      return 'Voided · refunded';
  }
}

/** Live attention metric vs the target line. */
export function MetricBar({market, compact = false}: {market: MarketView; compact?: boolean}) {
  const {metric} = market;
  const final = market.phase === 'SETTLED' || market.phase === 'VOIDED';
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
        <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-200">
          <Activity className="h-3.5 w-3.5 text-[#CCFF00]" aria-hidden="true" />
          <span>
            {!compact && (final ? 'FINAL · ' : 'LIVE · ')}
            {metric.currentDisplay} / {metric.targetDisplay} {metric.label}
          </span>
        </span>
        <span className="font-bold text-[#CCFF00]">{metric.progressPct}%</span>
      </div>
      <div className={`${compact ? 'h-1' : 'h-1.5'} w-full overflow-hidden rounded-full bg-zinc-800`}>
        <div
          style={{width: `${metric.progressPct}%`}}
          className="h-full bg-[#CCFF00] transition-all duration-300"
        />
      </div>
    </div>
  );
}

/** YES/NO split of stakes. */
export function SentimentBar({market}: {market: MarketView}) {
  const {pool} = market;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs font-mono tabular-nums">
        <span className="font-bold text-[#CCFF00]">YES {pool.yesPct}%</span>
        <span className="text-zinc-300">Pool {pool.totalDisplay} Gems</span>
        <span className="font-bold text-[#EF4444]">NO {pool.noPct}%</span>
      </div>
      <div
        aria-label={`Split: YES ${pool.yesPct} percent, NO ${pool.noPct} percent`}
        className="flex h-2 w-full overflow-hidden rounded-full bg-zinc-800"
      >
        <div style={{width: `${pool.yesPct}%`}} className="h-full bg-[#CCFF00] transition-all duration-300" />
        <div style={{width: `${pool.noPct}%`}} className="h-full bg-[#EF4444] transition-all duration-300" />
      </div>
    </div>
  );
}

/** "1.85x", or "New" when nobody is on that side yet. */
export function multiplierLabel(m: string | null): string {
  return m ? `${m}x` : 'New';
}
