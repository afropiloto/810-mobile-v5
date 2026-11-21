'use client';

import {useEffect, useState} from 'react';
import {
  Crown,
  Flame,
  Gift,
  LogIn,
  RefreshCw,
  ShieldCheck,
  Skull,
  Sparkles,
  TrendingDown,
  Trophy,
  X,
} from 'lucide-react';
import type {LeaderboardEntry, PrivySession} from '@/lib/parimutuel';
import {formatCoinAmount} from '@/lib/parimutuel';
import SocialBrandLogo from './SocialBrandLogo';

export type LeaderboardTab = 'leaderboard' | 'loserboard' | 'amoe';

interface LeaderboardDrawerProps {
  isOpen: boolean;
  activeTab: LeaderboardTab;
  onChangeTab: (tab: LeaderboardTab) => void;
  onClose: () => void;
  attnBalance: number;
  dailyClaimed: boolean;
  privySession: PrivySession | null;
  onOpenPrivyLogin: () => void;
  onClaimDailyDrop: () => void | Promise<void>;
  onClaimFreeRefill: () => void | Promise<void>;
}

export default function LeaderboardDrawer({
  isOpen,
  activeTab,
  onChangeTab,
  onClose,
  attnBalance,
  dailyClaimed,
  privySession,
  onOpenPrivyLogin,
  onClaimDailyDrop,
  onClaimFreeRefill,
}: LeaderboardDrawerProps) {
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loserboard, setLoserboard] = useState<LeaderboardEntry[]>([]);

  useEffect(() => {
    if (!isOpen) return;
    const params = new URLSearchParams();
    if (privySession?.handle) params.set('handle', privySession.handle);
    if (privySession?.provider) params.set('provider', privySession.provider);

    fetch(`/api/leaderboard?${params.toString()}`)
      .then((res) => res.json())
      .then((data) => {
        if (Array.isArray(data.leaderboard)) setLeaderboard(data.leaderboard);
        if (Array.isArray(data.loserboard)) setLoserboard(data.loserboard);
      })
      .catch(() => {});
  }, [isOpen, privySession]);

  if (!isOpen) return null;

  const canRefill = attnBalance < 2500;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="810 Superfan Leaderboard and Daily ATTN"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-white/10 bg-zinc-950 p-5 sm:p-6 shadow-2xl">
        <div
          aria-hidden="true"
          className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-zinc-700 sm:hidden"
        />

        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 className="font-display text-xl font-bold text-zinc-50">
              Superfan Leaderboard
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Top callers, biggest fades &amp; free daily ATTN drops
            </p>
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

        {/* Social Account & Unified ATTN Balance Strip */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-zinc-900/70 px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5">
            {privySession ? (
              <>
                <SocialBrandLogo provider={privySession.provider} size="sm" />
                <div>
                  <span className="font-bold text-zinc-100">
                    {privySession.handle}
                  </span>
                  <span className="ml-1.5 text-zinc-400">
                    · {privySession.provider}
                  </span>
                </div>
              </>
            ) : (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenPrivyLogin();
                }}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#CCFF00] px-3 text-xs font-bold text-zinc-950 cursor-pointer"
              >
                <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Social Login</span>
              </button>
            )}
          </div>

          <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#CCFF00]/30 bg-zinc-950 px-3 py-1.5 font-mono font-bold tabular-nums text-[#CCFF00]">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{formatCoinAmount(attnBalance, 'CC')}</span>
          </div>
        </div>

        {/* Interactive Tabs: Leaderboard | Loserboard | Daily ATTN */}
        <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-zinc-900 p-1 border border-white/10">
          <button
            type="button"
            onClick={() => onChangeTab('leaderboard')}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'leaderboard'
                ? 'bg-[#CCFF00] text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Crown className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Leaderboard</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('loserboard')}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'loserboard'
                ? 'bg-[#EF4444] text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Skull className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Loserboard</span>
          </button>

          <button
            type="button"
            onClick={() => onChangeTab('amoe')}
            className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
              activeTab === 'amoe'
                ? 'bg-zinc-100 text-zinc-950'
                : 'text-zinc-400 hover:text-zinc-100'
            }`}
          >
            <Gift className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Daily ATTN</span>
          </button>
        </div>

        {/* Tab 1: Superfan Leaderboard */}
        {activeTab === 'leaderboard' && (
          <div className="mt-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-zinc-400 px-1">
              <span className="inline-flex items-center gap-1.5">
                <Trophy className="h-3.5 w-3.5 text-[#CCFF00]" aria-hidden="true" />
                <span>Top Superfan Callers</span>
              </span>
              <span>Win Rate · Net ATTN</span>
            </div>

            <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-zinc-900/50">
              {leaderboard.map((entry, idx) => (
                <div
                  key={entry.id}
                  className={`flex items-center justify-between gap-3 px-4 py-3 ${
                    entry.isCurrentUser ? 'bg-[#CCFF00]/10' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-6 text-center font-mono text-xs font-bold tabular-nums ${
                        idx === 0
                          ? 'text-[#CCFF00]'
                          : idx < 3
                            ? 'text-amber-400'
                            : 'text-zinc-500'
                      }`}
                    >
                      #{idx + 1}
                    </span>
                    <SocialBrandLogo provider={entry.provider} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-zinc-100">
                        {entry.handle}{' '}
                        {entry.isCurrentUser && (
                          <span className="text-xs font-semibold text-[#CCFF00]">
                            (You)
                          </span>
                        )}
                      </p>
                      <p className="truncate text-[11px] text-zinc-400">
                        {entry.superfanTag}
                      </p>
                    </div>
                  </div>

                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-xs font-bold text-[#CCFF00]">
                      +{formatCoinAmount(entry.netCC, 'CC')}
                    </div>
                    <div className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                      <Flame
                        className="h-3 w-3 text-amber-400"
                        aria-hidden="true"
                      />
                      <span>{entry.winRatePct}%</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Tab 2: Superfan Loserboard */}
        {activeTab === 'loserboard' && (
          <div className="mt-4 space-y-3">
            <div className="flex items-center justify-between text-xs text-zinc-400 px-1">
              <span className="inline-flex items-center gap-1.5">
                <TrendingDown
                  className="h-3.5 w-3.5 text-[#EF4444]"
                  aria-hidden="true"
                />
                <span>Down Bad Hall of Fame (Biggest Fades)</span>
              </span>
              <span>Net Loss</span>
            </div>

            <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-zinc-900/50">
              {loserboard.map((entry, idx) => (
                <div
                  key={entry.id}
                  className={`flex items-center justify-between gap-3 px-4 py-3 ${
                    entry.isCurrentUser ? 'bg-[#EF4444]/10' : ''
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-6 text-center font-mono text-xs font-bold tabular-nums ${
                        idx === 0 ? 'text-[#EF4444]' : 'text-zinc-500'
                      }`}
                    >
                      L{idx + 1}
                    </span>
                    <SocialBrandLogo provider={entry.provider} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-zinc-100">
                        {entry.handle}{' '}
                        {entry.isCurrentUser && (
                          <span className="text-xs font-semibold text-[#EF4444]">
                            (You)
                          </span>
                        )}
                      </p>
                      <p className="truncate text-[11px] text-zinc-400">
                        {entry.superfanTag}
                      </p>
                    </div>
                  </div>

                  <div className="text-right font-mono tabular-nums shrink-0">
                    <div className="text-xs font-bold text-[#EF4444]">
                      {formatCoinAmount(entry.netCC, 'CC')}
                    </div>
                    <div className="text-[11px] text-zinc-500">
                      {entry.winRatePct}% win rate
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-zinc-900/70 p-4">
              <div className="text-xs">
                <p className="font-bold text-zinc-100">
                  Low on ATTN? Grab Your Free Drop
                </p>
                <p className="text-zinc-400">
                  Claim +500 ATTN free every day — zero buy-ins required.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onChangeTab('amoe')}
                className="min-h-[40px] shrink-0 rounded-xl bg-[#CCFF00] px-3.5 text-xs font-bold text-zinc-950 cursor-pointer whitespace-nowrap"
              >
                Daily ATTN
              </button>
            </div>
          </div>
        )}

        {/* Tab 3: 100% Free-to-Play ATTN Drops (Zero Buy-Ins, Store Compliant) */}
        {activeTab === 'amoe' && (
          <div className="mt-4 space-y-4">
            <div className="rounded-2xl border border-[#CCFF00]/30 bg-zinc-900/70 p-4">
              <div className="flex items-center justify-between text-xs text-zinc-400">
                <span className="inline-flex items-center gap-1.5 font-semibold text-[#CCFF00]">
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Your ATTN Balance</span>
                </span>
                <span className="font-mono text-[10px] text-zinc-400">
                  Free-to-Play · Zero Buy-In
                </span>
              </div>
              <div className="mt-2 font-mono text-3xl font-bold tabular-nums text-white">
                {formatCoinAmount(attnBalance, 'CC')}
              </div>
            </div>

            {/* Daily Free ATTN Drop */}
            <div className="rounded-2xl border border-white/10 bg-zinc-900/70 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-100">
                    <Gift
                      className="h-4 w-4 text-[#CCFF00]"
                      aria-hidden="true"
                    />
                    <span>Daily Free Drop (+500 ATTN)</span>
                  </h3>
                  <p className="mt-1 text-xs text-zinc-400">
                    Claim +500 ATTN free every 24 hours to climb the Superfan
                    Leaderboard.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClaimDailyDrop}
                  disabled={dailyClaimed}
                  className="min-h-[44px] shrink-0 rounded-xl bg-[#CCFF00] px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-[#D9FF33] disabled:bg-zinc-800 disabled:text-zinc-500 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {dailyClaimed ? 'Claimed Today' : 'Claim +500 ATTN'}
                </button>
              </div>
            </div>

            {/* Free Low-Balance Top-Up */}
            <div className="rounded-2xl border border-white/10 bg-zinc-900/70 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-100">
                    <RefreshCw
                      className="h-4 w-4 text-zinc-300"
                      aria-hidden="true"
                    />
                    <span>Free Low-Balance Refill (+2,500 ATTN)</span>
                  </h3>
                  <p className="mt-1 text-xs text-zinc-400">
                    {canRefill
                      ? 'Balance is under 2,500 ATTN — grab a free social refill anytime.'
                      : 'Automatically unlocks whenever your balance drops below 2,500 ATTN.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClaimFreeRefill}
                  disabled={!canRefill}
                  className="min-h-[44px] shrink-0 rounded-xl border border-white/15 bg-zinc-950 px-4 py-2 text-xs font-bold text-zinc-100 hover:border-[#CCFF00] hover:text-[#CCFF00] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {canRefill ? '+2,500 ATTN' : 'Active'}
                </button>
              </div>
            </div>

            <div className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-zinc-900/40 p-3.5 text-[11px] leading-relaxed text-zinc-400">
              <ShieldCheck
                className="h-4 w-4 shrink-0 text-[#CCFF00] mt-0.5"
                aria-hidden="true"
              />
              <p>
                ATTN is a single 100% free-to-play social prediction score with
                no buy-ins, no in-app token purchases, no second currency, and no
                monetary value or cash redemptions.
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
