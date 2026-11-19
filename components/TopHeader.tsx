'use client';

import Image from 'next/image';
import {Crown} from 'lucide-react';
import type {CoinType, PrivySession} from '@/lib/parimutuel';
import {formatCompactCount} from '@/lib/parimutuel';
import SocialBrandLogo from './SocialBrandLogo';

export type AppView = 'feed' | 'markets' | 'my810s';

interface TopHeaderProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  activeCoin: CoinType;
  onToggleCoin: (coin: CoinType) => void;
  scBalance: number;
  ccBalance: number;
  privySession: PrivySession | null;
  onOpenLeaderboard: () => void;
  onOpenPrivyLogin: () => void;
}

export default function TopHeader({
  onChangeView,
  activeCoin,
  onToggleCoin,
  scBalance,
  ccBalance,
  privySession,
  onOpenLeaderboard,
  onOpenPrivyLogin,
}: TopHeaderProps) {
  return (
    <header className="sticky top-0 z-30 pt-[env(safe-area-inset-top)] border-b border-white/10 bg-zinc-950/90 backdrop-blur-md">
      {/* Mobile Compact Header (48px height, inside 15% sticky budget) */}
      <div className="flex h-12 items-center justify-between gap-2 px-4">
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
            className="h-[26px] sm:h-7 w-auto object-contain mix-blend-lighten"
          />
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
                  ? 'bg-[#CCFF00] text-zinc-950'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {scBalance % 1 === 0
                ? scBalance.toFixed(0)
                : scBalance.toFixed(2)}{' '}
              ATTN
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
              {formatCompactCount(Math.round(ccBalance))} AURA
            </button>
          </div>

          <button
            type="button"
            onClick={onOpenLeaderboard}
            aria-label="Open Leaderboard"
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-zinc-900 border border-white/10 text-[#CCFF00]"
          >
            <Crown className="h-4 w-4" aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={onOpenPrivyLogin}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-bold whitespace-nowrap shrink-0 ${
              privySession
                ? 'border border-white/15 bg-zinc-900 text-zinc-100'
                : 'bg-[#CCFF00] text-zinc-950'
            }`}
          >
            {privySession ? (
              <>
                <SocialBrandLogo provider={privySession.provider} size="sm" />
                <span>{privySession.handle}</span>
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
