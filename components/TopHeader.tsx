'use client';

import Image from 'next/image';
import {Sparkles} from 'lucide-react';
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
  onChangeView,
  attnBalance,
  privySession,
  onOpenLeaderboard,
  onOpenDailyDrop,
  onOpenPrivyLogin,
}: TopHeaderProps) {
  return (
    <header className="sticky top-0 z-30 pt-[env(safe-area-inset-top)] border-b border-white/10 bg-zinc-950/90 backdrop-blur-md">
      {/* Mobile Compact Header (48px height, inside 15% sticky budget) */}
      <div className="flex h-12 items-center justify-between gap-1.5 px-3 sm:px-4">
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
