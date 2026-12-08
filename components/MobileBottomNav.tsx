'use client';

import {Crown, Flame, LayoutGrid, Trophy} from 'lucide-react';
import type {AppView} from './TopHeader';

interface MobileBottomNavProps {
  activeView: AppView;
  onChangeView: (view: AppView) => void;
  onOpenLeaderboard: () => void;
}

export default function MobileBottomNav({
  activeView,
  onChangeView,
  onOpenLeaderboard,
}: MobileBottomNavProps) {
  return (
    <>
    {activeView === 'feed' && (
      <div
        aria-hidden="true"
        className="shrink-0 lg:hidden"
        style={{height: 'max(53px, calc(45px + max(2px, env(safe-area-inset-bottom) - 26px)))'}}
      />
    )}
    <nav
      aria-label="Mobile navigation"
      className={`fixed bottom-0 left-0 right-0 z-40 grid min-h-[52px] grid-cols-4 items-center border-t border-white/10 bg-black/95 pb-[max(2px,calc(env(safe-area-inset-bottom)-26px))] backdrop-blur-md lg:hidden`}
    >
      <button
        type="button"
        onClick={() => onChangeView('feed')}
        className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 ${
          activeView === 'feed' ? 'text-[#FEC70A]' : 'text-zinc-400'
        }`}
      >
        <Flame className="h-5 w-5" aria-hidden="true" />
        <span className="text-[10px] font-medium tracking-tight">For You</span>
      </button>

      <button
        type="button"
        onClick={() => onChangeView('markets')}
        className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 ${
          activeView === 'markets' ? 'text-[#FEC70A]' : 'text-zinc-400'
        }`}
      >
        <LayoutGrid className="h-5 w-5" aria-hidden="true" />
        <span className="text-[10px] font-medium tracking-tight">Markets</span>
      </button>

      <button
        type="button"
        onClick={() => onChangeView('my810s')}
        className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 ${
          activeView === 'my810s' ? 'text-[#FEC70A]' : 'text-zinc-400'
        }`}
      >
        <Trophy className="h-5 w-5" aria-hidden="true" />
        <span className="text-[10px] font-medium tracking-tight">My 810s</span>
      </button>

      <button
        type="button"
        onClick={onOpenLeaderboard}
        className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-zinc-400 hover:text-[#FEC70A]"
      >
        <Crown className="h-5 w-5" aria-hidden="true" />
        <span className="text-[10px] font-medium tracking-tight">
          Leaderboard
        </span>
      </button>
    </nav>
    </>
  );
}
