'use client';

import {useState} from 'react';
import {ArrowRight, CheckCircle2, Clock, LogIn, Trophy, XCircle} from 'lucide-react';
import type {AttentionMarket, UserBid} from '@/lib/parimutuel';
import {
  calculateParimutuelQuote,
  formatCoinAmount,
  STARTING_ATTN_BALANCE,
} from '@/lib/parimutuel';

type My810sFilter = 'all' | 'live' | 'won' | 'lost';

interface My810sViewProps {
  bids: UserBid[];
  markets: AttentionMarket[];
  isSignedIn: boolean;
  onOpenSignIn: () => void;
  onJumpToMarket: (marketId: string) => void;
}

export default function My810sView({
  bids,
  markets,
  isSignedIn,
  onOpenSignIn,
  onJumpToMarket,
}: My810sViewProps) {
  const [filter, setFilter] = useState<My810sFilter>('all');

  const liveCount = bids.filter((b) => !b.settled).length;
  const wonCount = bids.filter((b) => b.settled && b.won).length;
  const lostCount = bids.filter((b) => b.settled && !b.won).length;

  const filtered = bids.filter((b) => {
    if (filter === 'live') return !b.settled;
    if (filter === 'won') return b.settled && Boolean(b.won);
    if (filter === 'lost') return b.settled && !b.won;
    return true;
  });

  if (!isSignedIn) {
    return (
      <section className="mx-auto w-full max-w-4xl px-4 py-10 pb-24 md:pb-12">
        <div className="rounded-3xl border border-[#F7DBB0]/15 bg-[#100F12] p-8 text-center">
          <Trophy className="mx-auto h-10 w-10 text-[#FEC70A]" aria-hidden="true" />
          <h1 className="mt-4 font-display text-2xl font-extrabold text-[#F7DBB0]">
            My 810s
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm text-zinc-400">
            Sign in with social or email to grab{' '}
            {STARTING_ATTN_BALANCE.toLocaleString('en-US')} free ATTN, make your
            calls, and climb the Leaderboard.
          </p>
          <button
            type="button"
            onClick={onOpenSignIn}
            className="mt-6 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl bg-[#FEC70A] px-6 text-sm font-bold text-black hover:bg-[#FFD646] active:scale-[0.98] transition-all cursor-pointer"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Sign in with Social</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto w-full max-w-4xl px-4 py-6 pb-24 md:pb-12">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F7DBB0]">
            My 810s
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            All your open calls, wins, and past picks in one place.
          </p>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
          <div>
            <span className="text-zinc-500">Live </span>
            <span className="font-bold text-[#FAF4EA]">{liveCount}</span>
          </div>
          <span aria-hidden="true" className="text-zinc-700">
            ·
          </span>
          <div>
            <span className="text-zinc-500">Won </span>
            <span className="font-bold text-[#FEC70A]">{wonCount}</span>
          </div>
          <span aria-hidden="true" className="text-zinc-700">
            ·
          </span>
          <div>
            <span className="text-zinc-500">Lost </span>
            <span className="font-bold text-[#ED0A2C]">{lostCount}</span>
          </div>
        </div>
      </div>

      {/* Interactive Filter Tabs: All / Live / Won / Lost */}
      <div className="mt-5 inline-flex items-center gap-1 rounded-xl bg-[#100F12] p-1 border border-white/10">
        {(
          [
            {id: 'all', label: `All (${bids.length})`},
            {id: 'live', label: `Live (${liveCount})`},
            {id: 'won', label: `Won (${wonCount})`},
            {id: 'lost', label: `Lost (${lostCount})`},
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`min-h-[38px] rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
              filter === tab.id
                ? 'bg-[#F7DBB0] text-black font-bold'
                : 'text-zinc-400 hover:text-[#FAF4EA]'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-white/10 bg-[#100F12] p-8 text-center">
          <Trophy className="mx-auto h-8 w-8 text-zinc-600" aria-hidden="true" />
          <h2 className="mt-3 font-display text-lg font-bold text-[#FAF4EA]">
            No {filter === 'all' ? '' : filter} 810s yet
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            Scroll the For You feed and lockIn YES or NO on any live social post.
          </p>
        </div>
      ) : (
        <div className="mt-5 divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#100F12]">
          {filtered.map((bid) => {
            const market = markets.find((m) => m.id === bid.marketId);
            const livePool = market?.pools[bid.coin];
            const liveQuote =
              market && livePool
                ? calculateParimutuelQuote(
                    livePool.yes,
                    livePool.no,
                    bid.side,
                    0
                  )
                : null;

            const currentMult =
              liveQuote && !bid.settled
                ? bid.side === 'YES'
                  ? liveQuote.currentYesMult
                  : liveQuote.currentNoMult
                : bid.entryMultiplier;

            const estReturn = bid.settled
              ? bid.payout ?? 0
              : bid.amount * currentMult;

            return (
              <div
                key={bid.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                    <span className="font-semibold text-zinc-200">
                      {bid.creatorHandle}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        bid.side === 'YES'
                          ? 'font-bold text-[#FEC70A]'
                          : 'font-bold text-[#FF4BA2]'
                      }
                    >
                      {bid.side}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      lockIn {formatCoinAmount(bid.amount, bid.coin)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{bid.createdAt}</span>
                  </div>

                  <p className="font-display text-base font-semibold text-[#FAF4EA]">
                    {bid.marketQuestion}
                  </p>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                  <div className="text-left sm:text-right font-mono tabular-nums">
                    {bid.settled ? (
                      bid.won ? (
                        <div className="flex items-center gap-1.5 text-sm font-bold text-[#FEC70A]">
                          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                          <span>
                            Won +{formatCoinAmount(estReturn, bid.coin)}
                          </span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-1.5 text-sm font-bold text-[#FF5E73]">
                          <XCircle className="h-4 w-4" aria-hidden="true" />
                          <span>Lost</span>
                        </div>
                      )
                    ) : (
                      <>
                        <div className="inline-flex items-center gap-1 text-xs text-zinc-400">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          <span>Live · {currentMult.toFixed(2)}x</span>
                        </div>
                        <div className="text-sm font-bold text-[#FAF4EA]">
                          Est. {formatCoinAmount(estReturn, bid.coin)}
                        </div>
                      </>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => onJumpToMarket(bid.marketId)}
                    aria-label="Open market in feed"
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/10 bg-black text-zinc-300 hover:border-[#FEC70A]/45 hover:text-[#FEC70A] cursor-pointer"
                  >
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
