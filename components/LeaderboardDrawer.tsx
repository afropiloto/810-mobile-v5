'use client';

import {Crown, Flame, Gem, LogIn, Skull, TrendingDown, Trophy, X} from 'lucide-react';
import type {LeaderboardEntryView, LeaderboardView, MeView} from '@/lib/view/types';

export type LeaderboardTab = 'leaderboard' | 'loserboard' | 'daily';

interface LeaderboardDrawerProps {
  isOpen: boolean;
  activeTab: LeaderboardTab;
  onChangeTab: (tab: LeaderboardTab) => void;
  onClose: () => void;
  board: LeaderboardView;
  me: MeView;
  onSignIn: () => void;
  onClaimDaily: () => void | Promise<void>;
}

/** Leaderboard, Loserboard and the daily free Gems claim. */
export default function LeaderboardDrawer({
  isOpen,
  activeTab,
  onChangeTab,
  onClose,
  board,
  me,
  onSignIn,
  onClaimDaily,
}: LeaderboardDrawerProps) {
  if (!isOpen) return null;

  const tabs: Array<{id: LeaderboardTab; label: string; icon: typeof Crown; active: string}> = [
    {id: 'leaderboard', label: 'Leaderboard', icon: Crown, active: 'bg-[#CCFF00] text-zinc-950'},
    {id: 'loserboard', label: 'Loserboard', icon: Skull, active: 'bg-[#EF4444] text-zinc-950'},
    {id: 'daily', label: 'Daily Gems', icon: Gem, active: 'bg-zinc-100 text-zinc-950'},
  ];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="810 Leaderboard"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-white/10 bg-zinc-950 p-5 sm:p-6 shadow-2xl"
      >
        <div aria-hidden="true" className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-zinc-700 sm:hidden" />

        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-zinc-50">Superfan Leaderboard</h2>
            <p className="mt-0.5 text-xs text-zinc-400">Top callers, biggest fades, and your free daily Gems</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close leaderboard"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/10 bg-zinc-900 text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-zinc-900/70 px-4 py-3 text-xs">
          {me.signedIn ? (
            <span className="font-bold text-zinc-100">@{me.handle}</span>
          ) : (
            <button
              type="button"
              onClick={() => {
                onClose();
                onSignIn();
              }}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#CCFF00] px-3 text-xs font-bold text-zinc-950 cursor-pointer"
            >
              <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sign in</span>
            </button>
          )}
          <span className="inline-flex items-center gap-1.5 font-mono font-bold tabular-nums text-[#CCFF00]">
            <Gem className="h-3.5 w-3.5" aria-hidden="true" />
            {me.gemsDisplay} Gems
          </span>
        </div>

        <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-zinc-900 p-1 border border-white/10">
          {tabs.map(({id, label, icon: Icon, active}) => (
            <button
              key={id}
              type="button"
              onClick={() => onChangeTab(id)}
              className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === id ? active : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        {activeTab === 'leaderboard' && (
          <Board
            entries={board.top}
            heading={<><Trophy className="h-3.5 w-3.5 text-[#CCFF00]" aria-hidden="true" /><span>Top callers</span></>}
            right="Net Gems · Win rate"
            accent="text-[#CCFF00]"
            youBg="bg-[#CCFF00]/10"
          />
        )}

        {activeTab === 'loserboard' && (
          <Board
            entries={board.bottom}
            heading={<><TrendingDown className="h-3.5 w-3.5 text-[#EF4444]" aria-hidden="true" /><span>Down bad hall of fame</span></>}
            right="Net Gems"
            accent="text-[#EF4444]"
            youBg="bg-[#EF4444]/10"
          />
        )}

        {activeTab === 'daily' && (
          <div className="mt-4 space-y-4 rounded-2xl border border-white/10 bg-zinc-900/50 p-5 text-center">
            <Gem className="mx-auto h-8 w-8 text-[#CCFF00]" aria-hidden="true" />
            <div>
              <p className="font-display text-lg font-bold text-zinc-100">Free Gems every day</p>
              <p className="mt-1 text-xs text-zinc-400">
                Gems are play money for the beta. They have no cash value and cannot be bought, sold or withdrawn. 18+.{' '}
                <a href="/legal/terms" className="underline hover:text-zinc-300">Terms</a> ·{' '}
                <a href="/legal/privacy" className="underline hover:text-zinc-300">Privacy</a>
              </p>
            </div>
            <div className="inline-flex items-center gap-1.5 text-xs font-mono font-bold tabular-nums text-amber-400">
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{me.daily.streak}-day streak</span>
            </div>
            {!me.signedIn ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onSignIn();
                }}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#CCFF00] text-sm font-bold text-zinc-950 cursor-pointer"
              >
                Sign in to claim
              </button>
            ) : (
              <button
                type="button"
                disabled={!me.daily.available}
                onClick={onClaimDaily}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#CCFF00] text-sm font-bold text-zinc-950 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
              >
                {me.daily.available ? `Claim ${me.daily.nextAmountDisplay} Gems` : 'Claimed today · back tomorrow'}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function Board({
  entries,
  heading,
  right,
  accent,
  youBg,
}: {
  entries: LeaderboardEntryView[];
  heading: React.ReactNode;
  right: string;
  accent: string;
  youBg: string;
}) {
  return (
    <div className="mt-4 space-y-2.5">
      <div className="flex items-center justify-between text-xs text-zinc-400 px-1">
        <span className="inline-flex items-center gap-1.5">{heading}</span>
        <span>{right}</span>
      </div>
      {entries.length === 0 ? (
        <p className="rounded-2xl border border-white/10 bg-zinc-900/50 p-6 text-center text-sm text-zinc-400">
          No settled markets yet. Rankings appear after the first results.
        </p>
      ) : (
        <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-zinc-900/50">
          {entries.map((e) => (
            <div key={`${e.rank}-${e.handle}`} className={`flex items-center justify-between gap-3 px-4 py-3 ${e.isYou ? youBg : ''}`}>
              <div className="flex items-center gap-3 min-w-0">
                <span className={`w-7 text-center font-mono text-xs font-bold tabular-nums ${e.rank === 1 ? accent : 'text-zinc-500'}`}>
                  #{e.rank}
                </span>
                <p className="truncate text-sm font-bold text-zinc-100">
                  {e.handle} {e.isYou && <span className={`text-xs font-semibold ${accent}`}>(You)</span>}
                </p>
              </div>
              <div className="text-right font-mono tabular-nums shrink-0">
                <div className={`text-xs font-bold ${accent}`}>{e.netDisplay}</div>
                <div className="text-[11px] text-zinc-400">{e.winRatePct}% wins</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
