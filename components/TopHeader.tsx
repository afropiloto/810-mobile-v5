'use client';

import {Crown, LayoutPanelLeft, LogIn, Smartphone, Sparkles} from 'lucide-react';
import type {PrivySession} from '@/lib/parimutuel';
import {formatCompactCount} from '@/lib/parimutuel';
import BrandWordmark, {SpectrumRule} from './BrandWordmark';
import SocialBrandLogo from './SocialBrandLogo';

export type AppView = 'feed' | 'markets' | 'my810s' | 'leaderboard';
export type DesktopStageMode = 'stage' | 'reel';

interface TopHeaderProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  attnBalance: number;
  privySession: PrivySession | null;
  desktopStageMode?: DesktopStageMode;
  onChangeDesktopStageMode?: (mode: DesktopStageMode) => void;
  onOpenLeaderboard: () => void;
  onOpenDailyDrop: () => void;
  onOpenPrivyLogin: () => void;
}

export default function TopHeader({
  activeView,
  onChangeView,
  attnBalance,
  privySession,
  desktopStageMode = 'stage',
  onChangeDesktopStageMode,
  onOpenLeaderboard,
  onOpenDailyDrop,
  onOpenPrivyLogin,
}: TopHeaderProps) {
  const isMobileFullBleedFeed = activeView === 'feed';

  return (
    <header
      className={
        isMobileFullBleedFeed
          ? 'fixed inset-x-0 top-0 z-30 bg-gradient-to-b from-black/80 via-black/35 to-transparent pt-[env(safe-area-inset-top)] md:relative md:shrink-0 md:bg-black/95 md:backdrop-blur-md md:pt-0'
          : 'sticky top-0 z-30 border-b border-white/10 bg-black/85 backdrop-blur-md pt-[env(safe-area-inset-top)] md:border-b-0 md:bg-black/95 md:pt-0'
      }
    >
      {/* Wide / Whop / Desktop 3-Zone Top Bar (md: 768px+) */}
      <div className="mx-auto hidden h-14 lg:h-16 max-w-[1680px] items-center gap-3 lg:gap-6 px-4 xl:px-5 2xl:px-6 md:grid md:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
        {/* Zone 1: Single-element Brand Wordmark */}
        <button
          type="button"
          onClick={() => onChangeView('feed')}
          aria-label="810 home"
          className="justify-self-start flex items-center whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEC70A] rounded"
        >
          <BrandWordmark size="md" priority />
        </button>

        {/* Zone 2: Stationary centered single-line text navigation links */}
        <nav className="justify-self-center flex items-center gap-3.5 lg:gap-7 text-[13px] lg:text-sm font-medium">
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
            className={`relative inline-flex items-center gap-1.5 py-1 whitespace-nowrap shrink-0 cursor-pointer transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEC70A] rounded ${
              activeView === 'leaderboard'
                ? 'text-[#F7DBB0] underline decoration-[#FEC70A] decoration-2 underline-offset-8'
                : 'text-zinc-400 hover:text-[#FAF4EA]'
            }`}
          >
            <Crown className="h-4 w-4 text-[#FEC70A]" aria-hidden="true" />
            <span>Leaderboard</span>
          </button>
        </nav>

        {/* Zone 3: Stage/Reel Toggle (Whop + Desktop Feed) + Primary Sign-In */}
        <div className="justify-self-end flex items-center gap-2 lg:gap-2.5 shrink-0">
          {activeView === 'feed' && onChangeDesktopStageMode && (
            <div
              role="group"
              aria-label="Feed layout style"
              className="inline-flex items-center rounded-xl border border-white/10 bg-[#100F12] p-0.5"
            >
              <button
                type="button"
                onClick={() => onChangeDesktopStageMode('stage')}
                aria-pressed={desktopStageMode === 'stage'}
                title="Twitch / Kick multi-pane stage"
                className={`inline-flex min-h-[32px] lg:min-h-[34px] items-center gap-1 lg:gap-1.5 rounded-lg px-2 lg:px-2.5 text-[11px] lg:text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  desktopStageMode === 'stage'
                    ? 'bg-[#FEC70A] text-black'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <LayoutPanelLeft className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Stage</span>
              </button>
              <button
                type="button"
                onClick={() => onChangeDesktopStageMode('reel')}
                aria-pressed={desktopStageMode === 'reel'}
                title="Mobile-style centered reel"
                className={`inline-flex min-h-[32px] lg:min-h-[34px] items-center gap-1 lg:gap-1.5 rounded-lg px-2 lg:px-2.5 text-[11px] lg:text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  desktopStageMode === 'reel'
                    ? 'bg-[#FEC70A] text-black'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Reel</span>
              </button>
            </div>
          )}

          {privySession ? (
            <button
              type="button"
              onClick={onOpenPrivyLogin}
              className="inline-flex min-h-[38px] lg:min-h-[40px] max-w-[116px] lg:max-w-[180px] items-center gap-2 rounded-xl border border-[#F7DBB0]/20 bg-[#100F12] px-2.5 lg:px-3.5 py-1.5 text-xs font-bold text-[#FAF4EA] hover:border-[#FEC70A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <SocialBrandLogo provider={privySession.provider} size="sm" />
              <span className="truncate">{privySession.handle}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenPrivyLogin}
              className="inline-flex min-h-[38px] lg:min-h-[40px] items-center gap-1.5 lg:gap-2 rounded-xl bg-[#FEC70A] px-3 lg:px-4 py-2 text-xs font-bold text-black hover:bg-[#FFD646] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7DBB0]"
            >
              <LogIn className="h-4 w-4" aria-hidden="true" />
              <span>Sign in</span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Compact Header (< 768px; translucent overlay on mobile hero feed so zero top seam) */}
      <div className="flex h-12 items-center justify-between gap-2 px-3 sm:px-4 md:hidden">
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
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#FEC70A]/40 bg-black/75 backdrop-blur-md px-2.5 text-[11px] font-mono font-bold tabular-nums text-[#FEC70A] whitespace-nowrap shrink-0 cursor-pointer hover:border-[#FEC70A]"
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
                ? 'border border-[#F7DBB0]/20 bg-black/75 backdrop-blur-md text-[#FAF4EA]'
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

      <div className="hidden md:block">
        <SpectrumRule />
      </div>
    </header>
  );
}
