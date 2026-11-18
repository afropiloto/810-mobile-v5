'use client';

import {useState} from 'react';
import {ArrowUpRight, Clock, Search} from 'lucide-react';
import type {MarketView} from '@/lib/view/types';
import {MarketMedia, MetricBar, phaseLabel} from './MarketBits';
import {useNow} from './useNow';

interface MarketsDirectoryViewProps {
  markets: MarketView[];
  categories: string[];
  selectedCategory: string;
  onSelectCategory: (cat: string) => void;
  onOpenInFeed: (marketId: string) => void;
}

/** Searchable grid of every market. */
export default function MarketsDirectoryView({
  markets,
  categories,
  selectedCategory,
  onSelectCategory,
  onOpenInFeed,
}: MarketsDirectoryViewProps) {
  const now = useNow();
  const [query, setQuery] = useState('');
  const q = query.trim().toLowerCase();

  const filtered = markets.filter(
    (m) =>
      (selectedCategory === 'All' || m.category === selectedCategory) &&
      (!q ||
        m.question.toLowerCase().includes(q) ||
        m.creatorHandle.toLowerCase().includes(q) ||
        (m.category ?? '').toLowerCase().includes(q))
  );

  return (
    <section className="mx-auto w-full max-w-6xl px-4 py-6 pb-24 lg:pb-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/10 pb-5">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-zinc-50">810 Attention Markets</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Will the post hit the number? Every market resolves from the post&apos;s public count at close.
          </p>
        </div>
        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search creators, topics..."
            aria-label="Search markets"
            className="min-h-[44px] w-full rounded-xl border border-white/10 bg-zinc-900 pl-10 pr-3.5 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-[#CCFF00] focus:outline-none"
          />
        </div>
      </div>

      {categories.length > 1 && (
        <div className="mt-5 flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => onSelectCategory(cat)}
              className={`min-h-[40px] rounded-xl px-3.5 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[#CCFF00] text-zinc-950'
                  : 'bg-zinc-900 text-zinc-400 border border-white/10 hover:text-zinc-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-white/10 bg-zinc-900/50 p-10 text-center">
          <p className="text-sm text-zinc-400">
            {markets.length === 0 ? 'No markets are live yet. Check back soon.' : 'No markets match that search.'}
          </p>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((market) => (
            <article
              key={market.id}
              className="group flex flex-col justify-between overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/60 hover:border-white/25 transition-colors"
            >
              <div className="relative h-44 w-full overflow-hidden bg-zinc-900">
                <MarketMedia
                  market={market}
                  sizes="(max-width: 768px) 100vw, 33vw"
                  className="group-hover:scale-[1.03] transition-transform duration-300"
                />
                <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/40 to-transparent" />
                <div className="relative z-10 flex items-center justify-between px-4 pt-3 text-xs font-medium text-zinc-200">
                  <span>
                    {market.category ? `${market.category} · ` : ''}
                    {market.creatorHandle}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    <Clock className="h-3 w-3" aria-hidden="true" />
                    {phaseLabel(market, now)}
                  </span>
                </div>
              </div>

              <div className="flex flex-1 flex-col justify-between gap-4 p-4">
                <div className="space-y-3">
                  <h2 className="font-display text-base font-bold leading-snug text-zinc-50 [text-wrap:balance]">
                    {market.question}
                  </h2>
                  <MetricBar market={market} compact />
                </div>

                <div className="space-y-3 border-t border-white/10 pt-3">
                  <div className="flex items-center justify-between text-xs text-zinc-400 font-mono tabular-nums">
                    <span>Pool</span>
                    <span className="text-zinc-200">{market.pool.totalDisplay} Gems</span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-3 text-xs font-mono font-bold tabular-nums">
                      <span className="text-[#CCFF00]">YES {market.pool.yesPct}%</span>
                      <span className="text-[#EF4444]">NO {market.pool.noPct}%</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenInFeed(market.id)}
                      className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-zinc-100 px-3.5 text-xs font-bold text-zinc-950 hover:bg-[#CCFF00] transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>{market.phase === 'OPEN' ? 'lockIn' : 'View'}</span>
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
