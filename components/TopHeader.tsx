'use client';

import Image from 'next/image';
import {Crown, LogIn, Sparkles} from 'lucide-react';
import type {PrivySession} from '@/lib/parimutuel';
import {formatCompactCount} from '@/lib/parimutuel';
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
    <header className="sticky top-0 z-30 border-b border-white/10 bg-zinc-950/90 backdrop-blur-md">
      {/* Desktop 3-Zone Top Bar Contract */}
      <div className="mx-auto hidden h-16 max-w-[1440px] items-center justify-between gap-8 px-6 lg:flex">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => onChangeView('feed')}
          aria-label="810 home"
          className="flex items-center whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CCFF00] rounded"
        >
          <Image
            src="/assets/aistudio/Screenshot_2026-11-18_at_16.44.04_3701c22c.png"
            alt="810"
            width={688}
            height={274}
            priority
            referrerPolicy="no-referrer"
            className="h-9 w-auto object-contain mix-blend-lighten"
          />
        </button>

        {/* Zone 2: Clean single-line text navigation links */}
        <nav className="flex items-center gap-7 text-sm font-medium">
          <button
            type="button"
            onClick={() => onChangeView('feed')}
            className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CCFF00] rounded ${
              activeView === 'feed'
                ? 'text-zinc-50 underline decoration-[#CCFF00] decoration-2 underline-offset-8'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            For You
          </button>
          <button
            type="button"
            onClick={() => onChangeView('markets')}
            className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CCFF00] rounded ${
              activeView === 'markets'
                ? 'text-zinc-50 underline decoration-[#CCFF00] decoration-2 underline-offset-8'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Markets
          </button>
          <button
            type="button"
            onClick={() => onChangeView('my810s')}
            className={`relative py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CCFF00] rounded ${
              activeView === 'my810s'
                ? 'text-zinc-50 underline decoration-[#CCFF00] decoration-2 underline-offset-8'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            My 810s
          </button>
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="inline-flex items-center gap-1.5 py-1 text-zinc-400 hover:text-zinc-100 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CCFF00] rounded"
          >
            <Crown className="h-4 w-4 text-[#CCFF00]" aria-hidden="true" />
            <span>Leaderboard</span>
          </button>
        </nav>

        {/* Zone 3: 1 primary action (Privy Social Login / Connected Social Profile) */}
        <div className="flex items-center shrink-0">
          {privySession ? (
            <button
              type="button"
              onClick={onOpenPrivyLogin}
              className="inline-flex min-h-[40px] items-center gap-2.5 rounded-xl border border-white/15 bg-zinc-900 px-3.5 py-1.5 text-xs font-bold text-zinc-100 hover:border-[#CCFF00] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SocialBrandLogo provider={privySession.provider} size="sm" />
              <span>{privySession.handle}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenPrivyLogin}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#CCFF00] px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-[#D9FF33] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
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
          <Image
            src="/assets/aistudio/Screenshot_2026-11-18_at_16.44.04_3701c22c.png"
            alt="810"
            width={688}
            height={274}
            priority
            referrerPolicy="no-referrer"
            className="h-6 sm:h-7 w-auto object-contain mix-blend-lighten"
          />
        </button>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={onOpenDailyDrop}
            aria-label="Open free daily ATTN balance"
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#CCFF00]/35 bg-zinc-900 px-2.5 text-[11px] font-mono font-bold tabular-nums text-[#CCFF00] whitespace-nowrap shrink-0 cursor-pointer hover:border-[#CCFF00]"
          >
            <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{formatCompactCount(Math.round(attnBalance))} ATTN</span>
          </button>

          <button
            type="button"
            onClick={onOpenPrivyLogin}
            className={`inline-flex min-h-[36px] max-w-[175px] sm:max-w-[210px] items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold whitespace-nowrap shrink-0 ${
              privySession
                ? 'border border-white/15 bg-zinc-900 text-zinc-100'
                : 'bg-[#CCFF00] text-zinc-950'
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
    </header>
  );
}
