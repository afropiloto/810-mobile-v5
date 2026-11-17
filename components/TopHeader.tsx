'use client';

import {Crown, LogIn} from 'lucide-react';
import type {CoinType, PrivySession} from '@/lib/parimutuel';
import SocialBrandLogo from './SocialBrandLogo';

export type AppView = 'feed' | 'markets' | 'my810s';

interface TopHeaderProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  activeCoin: CoinType;
  onToggleCoin: (coin: CoinType) => void;
  scBalance: number;
  ccBalance: number;
  liveBidsCount: number;
  privySession: PrivySession | null;
  onOpenLeaderboard: () => void;
  onOpenPrivyLogin: () => void;
}

export default function TopHeader({
  activeView,
  onChangeView,
  activeCoin,
  onToggleCoin,
  scBalance,
  ccBalance,
  liveBidsCount,
  privySession,
  onOpenLeaderboard,
  onOpenPrivyLogin,
}: TopHeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-zinc-950/90 backdrop-blur-md">
      {/* Desktop 3-Zone Top Bar Contract */}
      <div className="mx-auto hidden h-16 max-w-[1440px] items-center justify-between gap-8 px-6 lg:flex">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => onChangeView('feed')}
          className="font-display text-2xl font-bold tracking-tight text-zinc-50 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B4F53C] rounded"
        >
          810
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav className="flex items-center gap-7 text-sm font-medium">
          <button
            type="button"
            onClick={() => onChangeView('feed')}
            className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B4F53C] rounded ${
              activeView === 'feed'
                ? 'text-zinc-50 underline decoration-[#B4F53C] decoration-2 underline-offset-8'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            For You
          </button>
          <button
            type="button"
            onClick={() => onChangeView('markets')}
            className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B4F53C] rounded ${
              activeView === 'markets'
                ? 'text-zinc-50 underline decoration-[#B4F53C] decoration-2 underline-offset-8'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Markets
          </button>
          <button
            type="button"
            onClick={() => onChangeView('my810s')}
            className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B4F53C] rounded ${
              activeView === 'my810s'
                ? 'text-zinc-50 underline decoration-[#B4F53C] decoration-2 underline-offset-8'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            {liveBidsCount > 0 ? `My 810s (${liveBidsCount})` : 'My 810s'}
          </button>
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="inline-flex items-center gap-1.5 py-1 text-zinc-400 hover:text-zinc-100 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#B4F53C] rounded"
          >
            <Crown className="h-4 w-4 text-[#B4F53C]" aria-hidden="true" />
            <span>Leaderboard</span>
          </button>
        </nav>

        {/* Zone 3: 1 primary action (Privy Social Login / Connected Social Profile) */}
        <div className="flex items-center shrink-0">
          {privySession ? (
            <button
              type="button"
              onClick={onOpenPrivyLogin}
              className="inline-flex min-h-[40px] items-center gap-2.5 rounded-xl border border-white/15 bg-zinc-900 px-3.5 py-1.5 text-xs font-bold text-zinc-100 hover:border-[#B4F53C] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SocialBrandLogo provider={privySession.provider} size="sm" />
              <span>{privySession.handle}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenPrivyLogin}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#B4F53C] px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-[#c5fa5c] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Privy Login</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Compact Header (48px height, inside 15% sticky budget) */}
      <div className="flex h-12 items-center justify-between gap-2 px-4 lg:hidden">
        <button
          type="button"
          onClick={() => onChangeView('feed')}
          className="font-display text-xl font-bold tracking-tight text-zinc-50 whitespace-nowrap shrink-0"
        >
          810
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <div
            role="group"
            aria-label="Active currency"
            className="flex items-center rounded-lg bg-zinc-900 p-0.5 border border-white/10"
          >
            <button
              type="button"
              onClick={() => onToggleCoin('SC')}
              className={`min-h-[32px] px-2 text-[11px] font-mono font-bold tabular-nums rounded-md whitespace-nowrap shrink-0 transition-colors ${
                activeCoin === 'SC'
                  ? 'bg-[#B4F53C] text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {scBalance.toFixed(0)} SC
            </button>
            <button
              type="button"
              onClick={() => onToggleCoin('CC')}
              className={`min-h-[32px] px-2 text-[11px] font-mono font-bold tabular-nums rounded-md whitespace-nowrap shrink-0 transition-colors ${
                activeCoin === 'CC'
                  ? 'bg-amber-400 text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {Math.round(ccBalance).toLocaleString()} CC
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            aria-label="Open Leaderboard"
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-zinc-900 border border-white/10 text-[#B4F53C]"
          >
            <Crown className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenPrivyLogin}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold whitespace-nowrap shrink-0 ${
              privySession
                ? 'border border-white/15 bg-zinc-900 text-zinc-100'
                : 'bg-[#B4F53C] text-zinc-950'
            }`}
          >
            {privySession ? (
              <>
                <SocialBrandLogo provider={privySession.provider} size="sm" />
                <span>{privySession.handle}</span>
              </>
            ) : (
              <span>Privy</span>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
