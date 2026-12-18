'use client';

import {useState} from 'react';
import Image from 'next/image';
import {
  ArrowUpDown,
  ArrowUpRight,
  Clock,
  Search,
} from 'lucide-react';
import {
  filterAndSortMarkets,
  MARKET_CATEGORIES,
  MARKET_SORT_OPTIONS,
  type MarketSort,
} from '@/lib/market-filters';
import {MARKET_MEDIA} from '@/lib/market-media';
import type {
  AttentionMarket,
  CoinType,
  MarketCategory,
} from '@/lib/parimutuel';
import {
  calculateParimutuelQuote,
  formatCoinAmount,
  formatMetricProgress,
} from '@/lib/parimutuel';
import CountdownDisplay from './CountdownDisplay';
import CustomSelect from './CustomSelect';
import DesktopLeftRail from './DesktopLeftRail';
import type {LeaderboardTab} from './LeaderboardView';
import {HostSourceLogo} from './SocialBrandLogo';

interface MarketsDirectoryViewProps {
  markets: AttentionMarket[];
  activeCoin: CoinType;
  selectedCategory: MarketCategory;
  onSelectCategory: (cat: MarketCategory) => void;
  sortBy: MarketSort;
  onChangeSort: (sort: MarketSort) => void;
  attnBalance: number;
  playedMarketIds?: Record<string, boolean>;
  onOpenLeaderboard: (tab: LeaderboardTab) => void;
  onOpenInFeed: (marketId: string) => void;
}

export default function MarketsDirectoryView({
  markets,
  activeCoin,
  selectedCategory,
  onSelectCategory,
  sortBy,
  onChangeSort,
  attnBalance,
  playedMarketIds = {},
  onOpenLeaderboard,
  onOpenInFeed,
}: MarketsDirectoryViewProps) {
  const [query, setQuery] = useState('');

  const filtered = filterAndSortMarkets(markets, {
    category: selectedCategory,
    sortBy,
    query,
    activeCoin,
  });

  return (
    <section className="mx-auto w-full max-w-[1680px] px-4 py-4 pb-24 md:pb-12 xl:px-5 2xl:px-6">
      <div className="lg:grid lg:grid-cols-[198px_minmax(0,1fr)] lg:gap-4 xl:grid-cols-[204px_minmax(0,1fr)] xl:gap-3.5 2xl:grid-cols-[224px_minmax(0,1fr)] 2xl:gap-5">
        {/* Shared Desktop Left Rail (matches For You Stage & Reel) */}
        <div className="hidden lg:block lg:sticky lg:top-[5rem] lg:h-[calc(100dvh-6rem)]">
          <DesktopLeftRail
            selectedCategory={selectedCategory}
            onSelectCategory={onSelectCategory}
            sortBy={sortBy}
            onChangeSort={onChangeSort}
            ccBalance={attnBalance}
            onOpenLeaderboard={onOpenLeaderboard}
          />
        </div>

        <div className="min-w-0">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-5">
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F7DBB0]">
                810 Attention Markets
              </h1>
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
              <div className="relative w-full sm:w-72">
                <Search
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search creators, brands, topics..."
                  aria-label="Search markets"
                  className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#100F12] pl-10 pr-3.5 text-base md:text-sm text-[#FAF4EA] placeholder:text-zinc-500 focus:border-[#FEC70A] focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Mobile & Tablet (< lg) Sort + Channel Filter Bar */}
          <div className="relative z-20 mt-4 flex items-center gap-2 pb-1 lg:hidden">
            <CustomSelect
              ariaLabel="Sort directory markets"
              value={sortBy}
              options={MARKET_SORT_OPTIONS}
              prefix="Sort:"
              size="md"
              accent="gold"
              onChange={onChangeSort}
              leadingIcon={
                <ArrowUpDown
                  className="h-3.5 w-3.5 text-[#FEC70A]"
                  aria-hidden="true"
                />
              }
            />

            <div className="h-5 w-px bg-white/10 shrink-0" aria-hidden="true" />

            <div className="flex flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar">
              {MARKET_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onSelectCategory(cat)}
                  className={`min-h-[40px] rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    selectedCategory === cat
                      ? 'bg-[#FEC70A] text-black font-bold'
                      : 'bg-[#100F12] text-zinc-400 border border-white/10 hover:text-[#FAF4EA]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          </div>

          {/* Markets Grid */}
          {filtered.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-white/10 bg-[#100F12] p-10 text-center">
              <p className="text-sm text-zinc-400">
                No markets match that search yet. Try switching channels.
              </p>
            </div>
          ) : (
            <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
              {filtered.map((market) => {
                const pool = market.pools[activeCoin];
                const isSentimentVisible =
                  Boolean(playedMarketIds[market.id]) ||
                  market.status !== 'LIVE';
                const quote = calculateParimutuelQuote(
                  pool.yes,
                  pool.no,
                  'YES',
                  0
                );
                const media = MARKET_MEDIA[market.mediaKey];
                const metricPct = Math.min(
                  100,
                  Math.max(
                    0,
                    (market.currentMetricValue / market.targetMetricValue) * 100
                  )
                );

                return (
                  <article
                    key={market.id}
                    className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-[#F7DBB0]/12 bg-[#100F12] hover:border-[#FEC70A]/40 transition-colors"
                  >
                    <div className="relative h-44 w-full overflow-hidden bg-black">
                      <div
                        className={`absolute inset-0 bg-gradient-to-br ${market.fallbackGradient}`}
                      />
                      {market.externalMediaUrl ? (
                        // eslint-disable-next-line @next/next/no-img-element -- dynamic runtime-imported media URL
                        <img
                          src={market.externalMediaUrl}
                          alt={market.question}
                          referrerPolicy="no-referrer"
                          className="absolute inset-0 h-full w-full object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
                        />
                      ) : (
                        media && (
                          <Image
                            src={media}
                            alt={market.question}
                            fill
                            sizes="(max-width: 768px) 100vw, 33vw"
                            referrerPolicy="no-referrer"
                            className="object-cover object-center group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        )
                      )}
                      <div
                        aria-hidden="true"
                        className="absolute inset-0 bg-gradient-to-t from-[#100F12] via-black/40 to-transparent"
                      />
                      <div className="relative z-10 flex items-center justify-between px-4 pt-3 text-xs font-medium text-zinc-200">
                        <span>
                          {market.category} · {market.handle}
                        </span>
                        <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                          <Clock className="h-3 w-3" aria-hidden="true" />
                          <CountdownDisplay
                            status={market.status}
                            outcome={market.outcome}
                            closesInSeconds={market.closesInSeconds}
                            settledPrefix=""
                          />
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-1 flex-col justify-between gap-4 p-4">
                      <div>
                        <h2 className="font-display text-base font-bold leading-snug text-[#FAF4EA] [text-wrap:balance]">
                          {market.question}
                        </h2>

                        {/* Card Market Status Bar */}
                        <div className="mt-3 space-y-1.5">
                          <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-zinc-300">
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <HostSourceLogo source={market.socialSource} />
                              <span className="truncate">
                                {formatMetricProgress(
                                  market.currentMetricValue,
                                  market.targetMetricValue,
                                  market.metricLabel,
                                  market.metricPrefix
                                )}
                              </span>
                            </span>
                            <span className="shrink-0 text-[#FEC70A] font-bold">
                              {metricPct.toFixed(0)}%
                            </span>
                          </div>
                          <div className="h-1 w-full overflow-hidden rounded-full bg-zinc-800/90">
                            <div
                              style={{width: `${metricPct.toFixed(2)}%`}}
                              className="h-full bg-gradient-to-r from-[#004ABA] via-[#ED0A2C] to-[#FEC70A]"
                            />
                          </div>
                        </div>
                      </div>

                      <div className="space-y-3 border-t border-white/10 pt-3">
                        <div className="flex items-center justify-between text-xs text-zinc-400 font-mono tabular-nums">
                          <span>Pool</span>
                          <span className="text-zinc-200">
                            {formatCoinAmount(quote.currentTotalPool, activeCoin)}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          {isSentimentVisible ? (
                            <div className="flex items-center gap-3 text-xs font-mono font-bold tabular-nums min-w-0">
                              <span className="text-[#FF4BA2] truncate">
                                {market.rivalsMatchup?.leftLabel ?? 'NO'}{' '}
                                {quote.currentNoPct.toFixed(1)}%
                              </span>
                              <span className="text-[#FEC70A] truncate">
                                {market.rivalsMatchup?.rightLabel ?? 'YES'}{' '}
                                {quote.currentYesPct.toFixed(1)}%
                              </span>
                            </div>
                          ) : (
                            <span className="text-xs font-mono text-zinc-400 truncate">
                              Blind Call · Tap to pick
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => onOpenInFeed(market.id)}
                            className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#F7DBB0] px-3.5 text-xs font-bold text-black hover:bg-[#FEC70A] transition-colors cursor-pointer whitespace-nowrap"
                          >
                            <span>lockIn</span>
                            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
