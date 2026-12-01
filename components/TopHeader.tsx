'use client';

import {Sparkles} from 'lucide-react';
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
  onChangeView,
  attnBalance,
  privySession,
  onOpenLeaderboard,
  onOpenDailyDrop,
  onOpenPrivyLogin,
}: TopHeaderProps) {
  return (
    <header className="sticky top-0 z-30 pt-[env(safe-area-inset-top)] bg-black/95 backdrop-blur-md">
      {/* Mobile Compact Header (48px height, inside 15% sticky budget) */}
      <div className="flex h-12 items-center justify-between gap-1.5 px-3 sm:px-4">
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
            onClick={onOpenDailyDrop}
            aria-label="Open free daily ATTN balance"
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#FEC70A]/40 bg-[#100F12] px-2.5 text-[11px] font-mono font-bold tabular-nums text-[#FEC70A] whitespace-nowrap shrink-0 cursor-pointer hover:border-[#FEC70A]"
          >
            <Sparkles className="h-3 w-3 shrink-0" aria-hidden="true" />
            <span>{formatCompactCount(Math.round(attnBalance))} ATTN</span>
          </button>

          <button
            type="button"
            onClick={onOpenPrivyLogin}
            className={`inline-flex min-h-[36px] max-w-[165px] sm:max-w-[200px] items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold whitespace-nowrap shrink-0 ${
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
