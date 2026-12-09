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
    <nav
      aria-label="Mobile navigation"
      className={`${
        activeView === 'feed'
          ? 'fixed bottom-0 left-0 right-0 bg-gradient-to-t from-black/95 via-black/80 to-transparent pt-2 sm:static sm:shrink-0 sm:border-t sm:border-white/10 sm:bg-black/95 sm:pt-0 sm:backdrop-blur-md'
          : 'fixed bottom-0 left-0 right-0 border-t border-white/10 bg-black/95 backdrop-blur-md'
      } z-40 grid min-h-[50px] grid-cols-4 items-center pb-[max(0.25rem,env(safe-area-inset-bottom))] md:hidden`}
    >
      <button
        type="button"
        onClick={() => onChangeView('feed')}
        className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 cursor-pointer ${
          activeView === 'feed' ? 'text-[#FEC70A]' : 'text-zinc-300'
        }`}
      >
        <Flame className="h-5 w-5" aria-hidden="true" />
        <span className="text-[10px] font-medium tracking-tight">For You</span>
      </button>

      <button
        type="button"
        onClick={() => onChangeView('markets')}
        className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 cursor-pointer ${
          activeView === 'markets' ? 'text-[#FEC70A]' : 'text-zinc-300'
        }`}
      >
        <LayoutGrid className="h-5 w-5" aria-hidden="true" />
        <span className="text-[10px] font-medium tracking-tight">Markets</span>
      </button>

      <button
        type="button"
        onClick={() => onChangeView('my810s')}
        className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 cursor-pointer ${
          activeView === 'my810s' ? 'text-[#FEC70A]' : 'text-zinc-300'
        }`}
      >
        <Trophy className="h-5 w-5" aria-hidden="true" />
        <span className="text-[10px] font-medium tracking-tight">My 810s</span>
      </button>

      <button
        type="button"
        onClick={onOpenLeaderboard}
        className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 cursor-pointer ${
          activeView === 'leaderboard'
            ? 'text-[#FEC70A]'
            : 'text-zinc-300 hover:text-[#FEC70A]'
        }`}
      >
        <Crown className="h-5 w-5" aria-hidden="true" />
        <span className="text-[10px] font-medium tracking-tight">
          Leaderboard
        </span>
      </button>
    </nav>
  );
}
