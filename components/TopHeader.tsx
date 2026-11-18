'use client';

import {Crown, Gem, LogIn} from 'lucide-react';
import type {MeView} from '@/lib/view/types';

export type AppView = 'feed' | 'markets' | 'my810s';

interface TopHeaderProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  me: MeView;
  onOpenLeaderboard: () => void;
  onOpenWallet: () => void;
  onSignIn: () => void;
  onOpenAccount: () => void;
}

const NAV: Array<{id: AppView; label: string}> = [
  {id: 'feed', label: 'For You'},
  {id: 'markets', label: 'Markets'},
  {id: 'my810s', label: 'My 810s'},
];

export default function TopHeader({
  activeView,
  onChangeView,
  me,
  onOpenLeaderboard,
  onOpenWallet,
  onSignIn,
  onOpenAccount,
}: TopHeaderProps) {
  const gems = (
    <button
      type="button"
      onClick={onOpenWallet}
      aria-label={`${me.gemsDisplay} Gems. Open daily Gems`}
      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#CCFF00]/30 bg-zinc-900 px-2.5 text-xs font-mono font-bold tabular-nums text-[#CCFF00] whitespace-nowrap cursor-pointer"
    >
      <Gem className="h-3.5 w-3.5" aria-hidden="true" />
      <span>{me.gemsDisplay}</span>
      {me.daily.available && <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-[#CCFF00]" />}
    </button>
  );

  const account = me.signedIn ? (
    <button
      type="button"
      onClick={onOpenAccount}
      aria-label="Open account"
      className="inline-flex min-h-[36px] max-w-[9rem] items-center rounded-lg border border-white/15 bg-zinc-900 px-2.5 text-xs font-bold text-zinc-100 whitespace-nowrap cursor-pointer"
    >
      <span className="truncate">@{me.handle}</span>
    </button>
  ) : (
    <button
      type="button"
      onClick={onSignIn}
      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#CCFF00] px-3 text-xs font-bold text-zinc-950 hover:bg-[#D9FF33] whitespace-nowrap cursor-pointer"
    >
      <LogIn className="h-4 w-4" aria-hidden="true" />
      <span>Sign in</span>
    </button>
  );

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-zinc-950/90 backdrop-blur-md">
      <div className="mx-auto hidden h-16 max-w-[1440px] items-center justify-between gap-8 px-6 lg:flex">
        <button
          type="button"
          onClick={() => onChangeView('feed')}
          className="font-display text-2xl font-bold tracking-tight text-zinc-50 whitespace-nowrap shrink-0 cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CCFF00]"
        >
          810
        </button>
        <nav className="flex items-center gap-7 text-sm font-medium">
          {NAV.map((n) => (
            <button
              key={n.id}
              type="button"
              onClick={() => onChangeView(n.id)}
              className={`relative py-1 whitespace-nowrap cursor-pointer transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CCFF00] ${
                activeView === n.id
                  ? 'text-zinc-50 underline decoration-[#CCFF00] decoration-2 underline-offset-8'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {n.label}
            </button>
          ))}
          <button
            type="button"
            onClick={onOpenLeaderboard}
            className="inline-flex items-center gap-1.5 py-1 text-zinc-400 hover:text-zinc-100 whitespace-nowrap cursor-pointer transition-colors rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#CCFF00]"
          >
            <Crown className="h-4 w-4 text-[#CCFF00]" aria-hidden="true" />
            <span>Leaderboard</span>
          </button>
        </nav>
        <div className="flex items-center gap-2 shrink-0">
          {gems}
          {account}
        </div>
      </div>

      <div className="flex h-12 items-center justify-between gap-2 px-4 lg:hidden">
        <button
          type="button"
          onClick={() => onChangeView('feed')}
          className="font-display text-xl font-bold tracking-tight text-zinc-50 whitespace-nowrap shrink-0"
        >
          810
        </button>
        <div className="flex items-center gap-1.5 shrink-0">
          {gems}
          <button
            type="button"
            onClick={onOpenLeaderboard}
            aria-label="Open leaderboard"
            className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-lg bg-zinc-900 border border-white/10 text-[#CCFF00]"
          >
            <Crown className="h-4 w-4" aria-hidden="true" />
          </button>
          {account}
        </div>
      </div>
    </header>
  );
}
