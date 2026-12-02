'use client';

import {useState} from 'react';
import Image from 'next/image';
import {
  ArrowUpDown,
  ArrowUpRight,
  Clock,
  Link2,
  Search,
} from 'lucide-react';
import {MARKET_MEDIA} from '@/lib/market-media';
import type {
  AttentionMarket,
  CoinType,
  MarketCategory,
} from '@/lib/parimutuel';
import {
  calculateParimutuelQuote,
  formatCoinAmount,
  formatCountdown,
  formatMetricProgress,
} from '@/lib/parimutuel';
import CustomSelect, {type SelectOption} from './CustomSelect';
import {HostSourceLogo} from './SocialBrandLogo';

type DirectorySort = 'hot' | 'ending' | 'pool' | 'progress';

const DIRECTORY_SORT_OPTIONS: SelectOption<DirectorySort>[] = [
  {value: 'hot', label: 'Hot'},
  {value: 'ending', label: 'Ending Soon'},
  {value: 'pool', label: 'Top Pool'},
  {value: 'progress', label: 'Near Goal'},
];

const CATEGORIES: MarketCategory[] = [
  'All',
  'Viral Rivals',
  'Trending Culture',
  'Off The Clock',
  'Wellness',
  'Flag Football',
  'Athletes',
  'NIL',
  'Creators',
  'Events',
  'Brands',
];

interface MarketsDirectoryViewProps {
  markets: AttentionMarket[];
  activeCoin: CoinType;
  selectedCategory: MarketCategory;
  onSelectCategory: (cat: MarketCategory) => void;
  onOpenInFeed: (marketId: string) => void;
  onOpenImportPost: () => void;
}

export default function MarketsDirectoryView({
  markets,
  activeCoin,
  selectedCategory,
  onSelectCategory,
  onOpenInFeed,
  onOpenImportPost,
}: MarketsDirectoryViewProps) {
  const [query, setQuery] = useState('');
  const [sortBy, setSortBy] = useState<DirectorySort>('hot');

  const filtered = markets
    .filter((m) => {
      const matchesCategory =
        selectedCategory === 'All' ||
        m.category === selectedCategory ||
        m.subCategory === selectedCategory ||
        (selectedCategory === 'Off The Clock' && m.isOffTheClock);

      const q = query.trim().toLowerCase();
      const matchesSearch =
        !q ||
        m.question.toLowerCase().includes(q) ||
        m.handle.toLowerCase().includes(q) ||
        m.creatorName.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q) ||
        m.subCategory.toLowerCase().includes(q) ||
        Boolean(
          m.rivalsMatchup?.leftLabel.toLowerCase().includes(q) ||
            m.rivalsMatchup?.rightLabel.toLowerCase().includes(q)
        );

      return matchesCategory && matchesSearch;
    })
    .sort((a, b) => {
      if (sortBy === 'ending') {
        if (a.status !== b.status) return a.status === 'LIVE' ? -1 : 1;
        return a.closesInSeconds - b.closesInSeconds;
      }
      if (sortBy === 'pool') {
        const poolA = a.pools[activeCoin].yes + a.pools[activeCoin].no;
        const poolB = b.pools[activeCoin].yes + b.pools[activeCoin].no;
        return poolB - poolA;
      }
      if (sortBy === 'progress') {
        const pctA = a.currentMetricValue / Math.max(1, a.targetMetricValue);
        const pctB = b.currentMetricValue / Math.max(1, b.targetMetricValue);
        return pctB - pctA;
      }
      return 0;
    });

  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-6 pb-24 lg:pb-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-[#F7DBB0]">
            810 Attention Markets
          </h1>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto">
          <div className="relative w-full sm:w-64">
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
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#100F12] pl-10 pr-3.5 text-sm text-[#FAF4EA] placeholder:text-zinc-500 focus:border-[#FEC70A] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={onOpenImportPost}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#FEC70A] px-4 text-xs font-bold text-black hover:bg-[#FFD646] active:scale-[0.98] transition-all cursor-pointer whitespace-nowrap"
          >
            <Link2 className="h-4 w-4" aria-hidden="true" />
            <span>Pull Social Post</span>
          </button>
        </div>
      </div>

      {/* Interactive Sort + Category Filter Bar */}
      <div className="relative z-20 mt-5 flex items-center gap-2 pb-1">
        <CustomSelect
          ariaLabel="Sort directory markets"
          value={sortBy}
          options={DIRECTORY_SORT_OPTIONS}
          prefix="Sort:"
          size="md"
          accent="gold"
          onChange={setSortBy}
          leadingIcon={
            <ArrowUpDown
              className="h-3.5 w-3.5 text-[#FEC70A]"
              aria-hidden="true"
            />
          }
        />

        <div className="h-5 w-px bg-white/10 shrink-0" aria-hidden="true" />

        <div className="flex flex-1 items-center gap-1.5 overflow-x-auto no-scrollbar">
          {CATEGORIES.map((cat) => (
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
        <div className="mt-8 rounded-2xl border border-white/10 bg-[#100F12] p-10 text-center">
          <p className="text-sm text-zinc-400">
            No markets match that search yet. Try switching channels.
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((market) => {
            const pool = market.pools[activeCoin];
            const quote = calculateParimutuelQuote(pool.yes, pool.no, 'YES', 0);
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
                      {market.status === 'SETTLED'
                        ? market.outcome
                        : formatCountdown(market.closesInSeconds)}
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
                          style={{width: `${metricPct}%`}}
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
                      <div className="flex items-center gap-3 text-xs font-mono font-bold tabular-nums min-w-0">
                        <span className="text-[#FF4BA2] truncate">
                          {market.rivalsMatchup?.leftLabel ?? 'NO'}{' '}
                          {quote.currentNoPct.toFixed(0)}%
                        </span>
                        <span className="text-[#FEC70A] truncate">
                          {market.rivalsMatchup?.rightLabel ?? 'YES'}{' '}
                          {quote.currentYesPct.toFixed(0)}%
                        </span>
                      </div>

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
    </section>
  );
}
