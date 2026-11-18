'use client';

import {ExternalLink} from 'lucide-react';
import type {MarketView, MeView, Side} from '@/lib/view/types';
import {MetricBar, multiplierLabel, phaseLabel} from './MarketBits';
import StakeForm, {type PlaceStake} from './StakeForm';
import {useNow} from './useNow';

interface BidSlipPanelProps {
  market: MarketView;
  selectedSide: Side;
  onChangeSide: (side: Side) => void;
  me: MeView;
  onSignIn: () => void;
  onPlaceStake: PlaceStake;
}

/** Desktop right-rail stake slip for the market in view. */
export default function BidSlipPanel({market, selectedSide, onChangeSide, me, onSignIn, onPlaceStake}: BidSlipPanelProps) {
  const now = useNow();
  const {pool} = market;

  return (
    <div className="flex flex-col gap-4">
      <div className="border-b border-white/10 pb-3">
        <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
          <span>810 Pool Slip</span>
          <span className="font-mono tabular-nums text-zinc-300">{phaseLabel(market, now)}</span>
        </div>
        <h3 className="mt-1.5 font-display text-base font-bold leading-snug text-zinc-50 [text-wrap:balance]">
          {market.question}
        </h3>
      </div>

      <div className="rounded-xl border border-white/10 bg-zinc-900/70 p-3 space-y-2">
        <MetricBar market={market} compact />
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums pt-0.5">
          <span className="font-bold text-[#CCFF00]">YES {pool.yesPct}%</span>
          <span className="text-zinc-400">{pool.stakeCount} lockIns</span>
          <span className="font-bold text-[#EF4444]">NO {pool.noPct}%</span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {(['YES', 'NO'] as const).map((s) => {
          const active = selectedSide === s;
          const color =
            s === 'YES' ? 'border-[#CCFF00] bg-[#CCFF00]/15 text-[#CCFF00]' : 'border-[#EF4444] bg-[#EF4444]/15 text-[#EF4444]';
          return (
            <button
              key={s}
              type="button"
              onClick={() => onChangeSide(s)}
              className={`flex min-h-[44px] items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                active ? color : 'border-white/10 bg-zinc-900 text-zinc-300 hover:border-white/25'
              }`}
            >
              <span>{s}</span>
              <span className="font-mono tabular-nums">
                {multiplierLabel(s === 'YES' ? pool.yesMultiplier : pool.noMultiplier)}
              </span>
            </button>
          );
        })}
      </div>

      <StakeForm
        key={`${market.id}-${selectedSide}`}
        market={market}
        side={selectedSide}
        me={me}
        onSignIn={onSignIn}
        onPlaceStake={onPlaceStake}
        variant="panel"
      />

      <div className="border-t border-white/10 pt-3 space-y-2">
        <p className="text-xs leading-relaxed text-zinc-400">{market.criteria}</p>
        <a
          href={market.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#CCFF00] hover:underline"
        >
          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
          View the post on {market.platformLabel}
        </a>
      </div>
    </div>
  );
}
