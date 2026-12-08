'use client';

import {Crown, LogIn, Sparkles} from 'lucide-react';
import type {PrivySession} from '@/lib/parimutuel';
import {formatCompactCount} from '@/lib/parimutuel';
import BrandWordmark, {SpectrumRule} from './BrandWordmark';
import SocialBrandLogo from './SocialBrandLogo';

export type AppView = 'feed' | 'markets' | 'my810s';

interface TopHeaderProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  attnBalance: number;
  privySession: PrivySession | null;
  onOpenLeaderboard: () => void;
  onOpenDailyDrop: () => void;
  onOpenPrivyLogin: () => void;
}

export default function TopHeader({
  activeView,
  onChangeView,
  attnBalance,
  privySession,
  onOpenLeaderboard,
  onOpenDailyDrop,
  onOpenPrivyLogin,
}: TopHeaderProps) {
  return (
    <header className="sticky top-0 z-30 bg-black/95 pt-[env(safe-area-inset-top)] backdrop-blur-md">
      {/* Desktop 3-Zone Top Bar Contract */}
      <div className="mx-auto hidden h-16 max-w-[1440px] items-center justify-between gap-8 px-6 lg:flex">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => onChangeView('feed')}
          aria-label="810 home"
          className="flex items-center whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEC70A] rounded"
        >
          <BrandWordmark size="md" priority />
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav className="flex items-center gap-7 text-sm font-medium">
          <button
            type="button"
            onClick={() => onChangeView('feed')}
            className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEC70A] rounded ${
              activeView === 'feed'
                ? 'text-[#F7DBB0] underline decoration-[#FEC70A] decoration-2 underline-offset-8'
                : 'text-zinc-400 hover:text-[#FAF4EA]'
            }`}
          >
            For You
          </button>
          <button
            type="button"
            onClick={() => onChangeView('markets')}
            className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEC70A] rounded ${
              activeView === 'markets'
                ? 'text-[#F7DBB0] underline decoration-[#FEC70A] decoration-2 underline-offset-8'
                : 'text-zinc-400 hover:text-[#FAF4EA]'
            }`}
          >
            Markets
          </button>
          <button
            type="button"
            onClick={() => onChangeView('my810s')}
            className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEC70A] rounded ${
              activeView === 'my810s'
                ? 'text-[#F7DBB0] underline decoration-[#FEC70A] decoration-2 underline-offset-8'
                : 'text-zinc-400 hover:text-[#FAF4EA]'
            }`}
          >
            My 810s
          </button>
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="inline-flex items-center gap-1.5 py-1 text-zinc-400 hover:text-[#FAF4EA] whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEC70A] rounded"
          >
            <Crown className="h-4 w-4 text-[#FEC70A]" aria-hidden="true" />
            <span>Leaderboard</span>
          </button>
        </nav>

        {/* Zone 3: 1 primary action (Privy Social Login / Connected Social Profile) */}
        <div className="flex items-center shrink-0">
          {privySession ? (
            <button
              type="button"
              onClick={onOpenPrivyLogin}
              className="inline-flex min-h-[40px] items-center gap-2.5 rounded-xl border border-[#F7DBB0]/20 bg-[#100F12] px-3.5 py-1.5 text-xs font-bold text-[#FAF4EA] hover:border-[#FEC70A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SocialBrandLogo provider={privySession.provider} size="sm" />
              <span>{privySession.handle}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenPrivyLogin}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#FEC70A] px-4 py-2 text-xs font-bold text-black hover:bg-[#FFD646] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7DBB0]"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Sign in</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Compact Header (48px height, inside 15% sticky budget) */}
      <div className="flex h-12 items-center justify-between gap-2 px-3 sm:px-4 lg:hidden">
        <button
          type="button"
          onClick={() => onChangeView('feed')}
          aria-label="810 home"
          className="flex items-center whitespace-nowrap shrink-0 cursor-pointer"
        >
          <BrandWordmark size="sm" priority />
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={privySession ? onOpenDailyDrop : onOpenPrivyLogin}
            aria-label={
              privySession
                ? 'Open free daily ATTN balance'
                : 'Sign in for 25,000 free ATTN'
            }
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#FEC70A]/40 bg-[#100F12] px-2.5 text-[11px] font-mono font-bold tabular-nums text-[#FEC70A] whitespace-nowrap shrink-0 cursor-pointer hover:border-[#FEC70A]"
          >
            <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>
              {privySession
                ? `${formatCompactCount(Math.round(attnBalance))} ATTN`
                : 'View Only'}
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenPrivyLogin}
            className={`inline-flex min-h-[36px] max-w-[165px] sm:max-w-[200px] items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer ${
              privySession
                ? 'border border-[#F7DBB0]/20 bg-[#100F12] text-[#FAF4EA]'
                : 'bg-[#FEC70A] text-black'
            }`}
          >
            {privySession ? (
              <>
                <SocialBrandLogo provider={privySession.provider} size="sm" />
                <span className="truncate">{privySession.handle}</span>
              </>
            ) : (
              <span>Sign in</span>
            )}
          </button>
        </div>
      </div>

      <SpectrumRule />
    </header>
  );
}
