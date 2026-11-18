'use client';

import {useState} from 'react';
import {ArrowRight, CheckCircle2, Clock, RotateCcw, Trophy, XCircle} from 'lucide-react';
import {formatTimeAgo} from '@/lib/view/format';
import type {PositionView} from '@/lib/view/types';
import {multiplierLabel} from './MarketBits';
import {useNow} from './useNow';

type Filter = 'all' | 'live' | 'won' | 'lost';

interface My810sViewProps {
  positions: PositionView[];
  signedIn: boolean;
  onSignIn: () => void;
  onJumpToMarket: (marketId: string) => void;
}

/** The signed-in user's stakes: live, won, lost, refunded. */
export default function My810sView({positions, signedIn, onSignIn, onJumpToMarket}: My810sViewProps) {
  const now = useNow(30_000);
  const [filter, setFilter] = useState<Filter>('all');

  const count = (s: PositionView['status']) => positions.filter((p) => p.status === s).length;
  const live = count('LIVE');
  const won = count('WON');
  const lost = count('LOST');

  const filtered = positions.filter((p) => {
    if (filter === 'live') return p.status === 'LIVE';
    if (filter === 'won') return p.status === 'WON';
    if (filter === 'lost') return p.status === 'LOST';
    return true;
  });

  return (
    <section className="mx-auto w-full max-w-4xl px-4 py-6 pb-24 lg:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-50">My 810s</h1>
          <p className="mt-1 text-sm text-zinc-400">Your live lockIns, wins and closed calls.</p>
        </div>
        <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
          <span><span className="text-zinc-500">Live </span><span className="font-bold text-zinc-100">{live}</span></span>
          <span aria-hidden="true" className="text-zinc-700">·</span>
          <span><span className="text-zinc-500">Won </span><span className="font-bold text-[#CCFF00]">{won}</span></span>
          <span aria-hidden="true" className="text-zinc-700">·</span>
          <span><span className="text-zinc-500">Lost </span><span className="font-bold text-[#EF4444]">{lost}</span></span>
        </div>
      </div>

      <div className="mt-5 inline-flex items-center gap-1 rounded-xl bg-zinc-900 p-1 border border-white/10">
        {(
          [
            {id: 'all', label: `All (${positions.length})`},
            {id: 'live', label: `Live (${live})`},
            {id: 'won', label: `Won (${won})`},
            {id: 'lost', label: `Lost (${lost})`},
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              filter === tab.id ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-white/10 bg-zinc-900/50 p-8 text-center">
          <Trophy className="mx-auto h-8 w-8 text-zinc-600" aria-hidden="true" />
          <h2 className="mt-3 font-display text-lg font-bold text-zinc-200">
            {signedIn ? `No ${filter === 'all' ? '' : filter} 810s yet` : 'Sign in to see your 810s'}
          </h2>
          {signedIn ? (
            <p className="mt-1 text-sm text-zinc-400">Swipe the For You feed and lockIn YES or NO on a live post.</p>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="mt-4 min-h-[44px] rounded-xl bg-[#CCFF00] px-4 text-xs font-bold text-zinc-950 cursor-pointer"
            >
              Sign in
            </button>
          )}
        </div>
      ) : (
        <div className="mt-5 divide-y divide-white/10 rounded-2xl border border-white/10 bg-zinc-900/50">
          {filtered.map((p) => (
            <div key={p.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                  <span className="font-semibold text-zinc-200">{p.creatorHandle}</span>
                  <span aria-hidden="true">·</span>
                  <span className={p.side === 'YES' ? 'font-bold text-[#CCFF00]' : 'font-bold text-[#EF4444]'}>{p.side}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">lockIn {p.stakeDisplay} Gems</span>
                  <span aria-hidden="true">·</span>
                  <span>{formatTimeAgo(p.placedAt, now)}</span>
                </div>
                <p className="font-display text-base font-semibold text-zinc-100">{p.question}</p>
              </div>

              <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                <div className="text-left sm:text-right font-mono tabular-nums">
                  {p.status === 'WON' && (
                    <div className="flex items-center gap-1.5 text-sm font-bold text-[#CCFF00]">
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      <span>Won {p.payoutDisplay} Gems</span>
                    </div>
                  )}
                  {p.status === 'LOST' && (
                    <div className="flex items-center gap-1.5 text-sm font-bold text-[#EF4444]">
                      <XCircle className="h-4 w-4" aria-hidden="true" />
                      <span>Lost</span>
                    </div>
                  )}
                  {p.status === 'REFUNDED' && (
                    <div className="flex items-center gap-1.5 text-sm font-bold text-zinc-300">
                      <RotateCcw className="h-4 w-4" aria-hidden="true" />
                      <span>Refunded {p.payoutDisplay} Gems</span>
                    </div>
                  )}
                  {p.status === 'LIVE' && (
                    <>
                      <div className="inline-flex items-center gap-1 text-xs text-zinc-400">
                        <Clock className="h-3 w-3" aria-hidden="true" />
                        <span>Live · {multiplierLabel(p.multiplier)}</span>
                      </div>
                      <div className="text-sm font-bold text-zinc-100">Est. {p.payoutDisplay ?? '—'} Gems</div>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onJumpToMarket(p.marketId)}
                  aria-label="Open market in feed"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/10 bg-zinc-900 text-zinc-300 hover:border-white/25 hover:text-white cursor-pointer"
                >
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
