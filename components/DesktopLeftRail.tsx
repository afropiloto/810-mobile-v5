'use client';

import {ArrowUpDown, Crown, Flame, Sparkles} from 'lucide-react';
import {
  MARKET_CATEGORIES,
  MARKET_SORT_OPTIONS,
  type MarketSort,
} from '@/lib/market-filters';
import type {MarketCategory} from '@/lib/parimutuel';
import {SpectrumRule} from './BrandWordmark';
import CustomSelect from './CustomSelect';
import type {LeaderboardTab} from './LeaderboardView';

interface DesktopLeftRailProps {
  selectedCategory: MarketCategory;
  onSelectCategory: (cat: MarketCategory) => void;
  sortBy: MarketSort;
  onChangeSort: (sort: MarketSort) => void;
  ccBalance: number;
  onOpenLeaderboard: (tab: LeaderboardTab) => void;
}

export default function DesktopLeftRail({
  selectedCategory,
  onSelectCategory,
  sortBy,
  onChangeSort,
  ccBalance,
  onOpenLeaderboard,
}: DesktopLeftRailProps) {
  return (
    <aside className="hidden lg:flex [@media(max-height:540px)]:hidden flex-col h-full min-h-0 overflow-hidden z-30">
      <div className="shrink-0 border-b border-white/10 pb-3.5 pr-1">
        <h1 className="font-display text-2xl xl:text-[26px] font-extrabold leading-tight tracking-tight text-[#F7DBB0] [text-wrap:balance]">
          Let&apos;s predict anything viral
        </h1>
      </div>

      <div className="shrink-0 flex items-center justify-between gap-2 pt-3.5 pb-2 pr-1">
        <span className="text-xs font-semibold text-zinc-400">Channels</span>
        <CustomSelect
          ariaLabel="Sort markets"
          value={sortBy}
          options={MARKET_SORT_OPTIONS}
          prefix="Sort:"
          align="right"
          size="compact"
          onChange={onChangeSort}
          leadingIcon={
            <ArrowUpDown
              className="h-3 w-3 text-[#FEC70A]"
              aria-hidden="true"
            />
          }
        />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar pr-1 pb-2">
        <div className="flex flex-col gap-1">
          {MARKET_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => onSelectCategory(cat)}
              className={`flex min-h-[36px] items-center justify-between rounded-xl px-3.5 text-sm font-medium text-left transition-colors cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[#100F12] text-[#FEC70A] border border-[#FEC70A]/30 font-semibold'
                  : 'text-zinc-400 hover:bg-[#100F12]/70 hover:text-[#FAF4EA]'
              }`}
            >
              <span>{cat}</span>
              {(cat === 'Viral Rivals' ||
                cat === 'Off The Clock' ||
                cat === 'Trending Culture') && (
                <Flame className="h-3.5 w-3.5 text-[#FC7705]" aria-hidden="true" />
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="shrink-0 pt-3">
        <div className="overflow-hidden rounded-2xl border border-[#F7DBB0]/15 bg-[#100F12]">
          <SpectrumRule />
          <div className="p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <button
                type="button"
                onClick={() => onOpenLeaderboard('leaderboard')}
                className="inline-flex items-center gap-1.5 font-semibold text-zinc-200 hover:text-[#FEC70A] cursor-pointer"
              >
                <Crown className="h-3.5 w-3.5 text-[#FEC70A]" aria-hidden="true" />
                <span>Leaderboard</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenLeaderboard('daily')}
                className="font-semibold text-[#FEC70A] hover:underline cursor-pointer"
              >
                Daily ATTN
              </button>
            </div>

            <button
              type="button"
              onClick={() => onOpenLeaderboard('daily')}
              className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 border border-[#FEC70A]/45 bg-[#FEC70A]/10 text-[#FEC70A] text-xs font-mono tabular-nums cursor-pointer hover:bg-[#FEC70A]/15 transition-colors"
            >
              <span className="inline-flex items-center gap-1.5 font-sans font-semibold">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                ATTN Balance
              </span>
              <span className="font-bold">
                {Math.round(ccBalance).toLocaleString('en-US')} ATTN
              </span>
            </button>

            <div className="flex items-center justify-between gap-2 pt-0.5">
              <span className="text-[11px] text-zinc-400">
                Free-to-play · Zero buy-in
              </span>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
