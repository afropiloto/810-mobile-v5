'use client';

import {useEffect, useState} from 'react';
import {
  Coins,
  Crown,
  Flame,
  Gift,
  LogIn,
  ShieldCheck,
  Skull,
  Sparkles,
  TrendingDown,
  Trophy,
  X,
} from 'lucide-react';
import type {
  CoinType,
  LeaderboardEntry,
  PrivySession,
} from '@/lib/parimutuel';
import {formatCoinAmount} from '@/lib/parimutuel';
import SocialBrandLogo from './SocialBrandLogo';

export type LeaderboardTab = 'leaderboard' | 'loserboard' | 'amoe';

interface LeaderboardDrawerProps {
  isOpen: boolean;
  activeTab: LeaderboardTab;
  onChangeTab: (tab: LeaderboardTab) => void;
  onClose: () => void;
  scBalance: number;
  ccBalance: number;
  dailyClaimed: boolean;
  privySession: PrivySession | null;
  onOpenPrivyLogin: () => void;
  onClaimDailyDrop: () => void | Promise<void>;
  onClaimCreatorPack: (
    packName: string,
    ccGain: number,
    scBonus: number
  ) => void | Promise<void>;
  onSwitchActiveCoin: (coin: CoinType) => void;
}

export default function LeaderboardDrawer({
  isOpen,
  activeTab,
  onChangeTab,
  onClose,
  scBalance,
  ccBalance,
  dailyClaimed,
  privySession,
  onOpenPrivyLogin,
  onClaimDailyDrop,
  onClaimCreatorPack,
  onSwitchActiveCoin,
}: LeaderboardDrawerProps) {
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [loserboard, setLoserboard] = useState<LeaderboardEntry[]>([]);
  const [packNotice, setPackNotice] = useState<string | null>(null);
  const [redeemNotice, setRedeemNotice] = useState<string | null>(null);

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="810 Superfan Leaderboard and Loserboard"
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
              Top callers, biggest fades on the Loserboard & Coin Packs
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

        {/* Social Account & Dual-Coin Balance Strip */}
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

          <div className="flex items-center gap-2 font-mono font-bold tabular-nums">
            <button
              type="button"
              onClick={() => {
                onSwitchActiveCoin('SC');
                onClose();
              }}
              className="rounded-lg border border-[#CCFF00]/30 bg-zinc-950 px-2.5 py-1 text-[#CCFF00] cursor-pointer"
            >
              {formatCoinAmount(scBalance, 'SC')}
            </button>
            <button
              type="button"
              onClick={() => {
                onSwitchActiveCoin('CC');
                onClose();
              }}
              className="rounded-lg border border-amber-400/30 bg-zinc-950 px-2.5 py-1 text-amber-400 cursor-pointer"
            >
              {formatCoinAmount(ccBalance, 'CC')}
            </button>
          </div>
        </div>

        {/* Interactive Tabs: Leaderboard | Loserboard | Coins & Packs */}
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
            <span>Daily &amp; Packs</span>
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
                      +{formatCoinAmount(entry.netSC, 'SC')}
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
                      {formatCoinAmount(entry.netSC, 'SC')}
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
                  Out of Aura? Claim Free AURA
                </p>
                <p className="text-zinc-400">
                  Grab +500 daily AURA free or buy an AURA pack for bonus ATTN.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onChangeTab('amoe')}
                className="min-h-[40px] shrink-0 rounded-xl bg-[#CCFF00] px-3.5 text-xs font-bold text-zinc-950 cursor-pointer whitespace-nowrap"
              >
                Daily &amp; Packs
              </button>
            </div>
          </div>
        )}

        {/* Tab 3: Dual-Coin Daily CC Drop & CC Packs with Gifted Redeemable SC */}
        {activeTab === 'amoe' && (
          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => {
                  onSwitchActiveCoin('CC');
                  onClose();
                }}
                className="flex flex-col items-start rounded-2xl border border-amber-400/30 bg-zinc-900 p-4 text-left hover:border-amber-400 transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between w-full gap-1 text-xs font-semibold text-amber-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Coins className="h-4 w-4" aria-hidden="true" />
                    <span>Aura (AURA)</span>
                  </span>
                  <span className="font-mono text-[10px] text-zinc-400">
                    Buy &amp; Play
                  </span>
                </div>
                <span className="mt-2 font-mono text-2xl font-bold tabular-nums text-white">
                  {formatCoinAmount(ccBalance, 'CC')}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSwitchActiveCoin('SC');
                  onClose();
                }}
                className="flex flex-col items-start rounded-2xl border border-[#CCFF00]/30 bg-zinc-900 p-4 text-left hover:border-[#CCFF00] transition-colors cursor-pointer"
              >
                <div className="flex items-center justify-between w-full gap-1 text-xs font-semibold text-[#CCFF00]">
                  <span className="inline-flex items-center gap-1.5">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>Bonus ATTN</span>
                  </span>
                  <span className="font-mono text-[10px] text-zinc-400">
                    Redeem · $1
                  </span>
                </div>
                <span className="mt-2 font-mono text-2xl font-bold tabular-nums text-white">
                  {formatCoinAmount(scBalance, 'SC')}
                </span>
                <span className="mt-0.5 text-[10px] text-zinc-400">
                  Free bonus on AURA packs
                </span>
              </button>
            </div>

            {/* Daily Free Aura (500 AURA Only — Zero Purchase Required) */}
            <div className="rounded-2xl border border-white/10 bg-zinc-900/70 p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-zinc-100">
                    <Gift
                      className="h-4 w-4 text-amber-400"
                      aria-hidden="true"
                    />
                    <span>Daily Free Aura (500 AURA)</span>
                  </h3>
                  <p className="mt-1 text-xs text-zinc-400">
                    Free-to-play daily drop: claim +500 AURA every 24h with
                    zero purchase required (AURA only).
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClaimDailyDrop}
                  disabled={dailyClaimed}
                  className="min-h-[44px] shrink-0 rounded-xl bg-amber-400 px-4 py-2 text-xs font-bold text-zinc-950 hover:bg-amber-300 disabled:bg-zinc-800 disabled:text-zinc-500 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {dailyClaimed ? 'Claimed Today' : 'Claim +500 AURA'}
                </button>
              </div>
            </div>

            {/* Buy More Aura (AURA) + Free Bonus ATTN */}
            <div className="rounded-2xl border border-white/10 bg-zinc-900/70 p-4 space-y-3">
              <div>
                <h3 className="text-sm font-bold text-zinc-100">
                  Buy More Aura (AURA) + Free Bonus ATTN
                </h3>
                <p className="mt-0.5 text-xs text-zinc-400">
                  Buy AURA packs to play bigger stacks — you only get ATTN as a
                  free bonus when you buy more AURA (1 ATTN = $1).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    onClaimCreatorPack('Creator Drop ($5)', 50000, 5);
                    setPackNotice(
                      'Bought 50,000 AURA · Free Bonus +5.00 ATTN unlocked.'
                    );
                  }}
                  className="flex flex-col items-start rounded-xl border border-white/10 bg-zinc-950 p-3 text-left hover:border-amber-400/60 cursor-pointer"
                >
                  <div className="flex w-full items-center justify-between text-xs font-semibold text-zinc-300">
                    <span>Creator Drop</span>
                    <span className="font-mono text-zinc-400">$5</span>
                  </div>
                  <span className="mt-1 font-mono text-sm font-bold text-amber-400">
                    50,000 AURA
                  </span>
                  <span className="mt-0.5 font-mono text-[11px] text-[#CCFF00]">
                    +5.00 Free Bonus ATTN
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClaimCreatorPack('Viral Run ($20)', 200000, 20);
                    setPackNotice(
                      'Bought 200,000 AURA · Free Bonus +20.00 ATTN unlocked.'
                    );
                  }}
                  className="flex flex-col items-start rounded-xl border border-white/10 bg-zinc-950 p-3 text-left hover:border-amber-400/60 cursor-pointer"
                >
                  <div className="flex w-full items-center justify-between text-xs font-semibold text-zinc-300">
                    <span>Viral Run</span>
                    <span className="font-mono text-zinc-400">$20</span>
                  </div>
                  <span className="mt-1 font-mono text-sm font-bold text-amber-400">
                    200,000 AURA
                  </span>
                  <span className="mt-0.5 font-mono text-[11px] text-[#CCFF00]">
                    +20.00 Free Bonus ATTN
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClaimCreatorPack('Mainstage ($50)', 550000, 50);
                    setPackNotice(
                      'Bought 550,000 AURA · Free Bonus +50.00 ATTN unlocked.'
                    );
                  }}
                  className="flex flex-col items-start rounded-xl border border-[#CCFF00]/30 bg-zinc-950 p-3 text-left hover:border-[#CCFF00] cursor-pointer"
                >
                  <div className="flex w-full items-center justify-between text-xs font-semibold text-zinc-300">
                    <span>Mainstage</span>
                    <span className="font-mono text-zinc-400">$50</span>
                  </div>
                  <span className="mt-1 font-mono text-sm font-bold text-amber-400">
                    550,000 AURA
                  </span>
                  <span className="mt-0.5 font-mono text-[11px] text-[#CCFF00]">
                    +50.00 Free Bonus ATTN
                  </span>
                </button>
              </div>

              {packNotice && (
                <p className="text-xs font-medium text-[#CCFF00]">
                  {packNotice}
                </p>
              )}
            </div>

            {/* Redeem Bonus ATTN Strip */}
            <div className="rounded-2xl border border-white/10 bg-zinc-900/70 p-4 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-zinc-100">
                    Redeem Bonus ATTN
                  </h3>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {scBalance > 0
                      ? `Redeemable value: $${scBalance.toFixed(2)} USD (${scBalance.toFixed(2)} ATTN · 1:1)`
                      : 'Buy an AURA pack above to unlock free bonus redeemable ATTN.'}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={scBalance <= 0}
                  onClick={() =>
                    setRedeemNotice(
                      `Redemption preview ready for $${scBalance.toFixed(2)} USD (${scBalance.toFixed(2)} ATTN).`
                    )
                  }
                  className="min-h-[40px] shrink-0 rounded-xl bg-[#CCFF00] px-3.5 text-xs font-bold text-zinc-950 disabled:bg-zinc-800 disabled:text-zinc-500 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  Redeem ATTN
                </button>
              </div>
              {redeemNotice && (
                <p className="text-xs font-medium text-[#CCFF00]">
                  {redeemNotice}
                </p>
              )}
            </div>

            <div className="flex items-start gap-2.5 text-[11px] leading-relaxed text-zinc-500">
              <ShieldCheck
                className="h-4 w-4 shrink-0 text-zinc-400 mt-0.5"
                aria-hidden="true"
              />
              <p>
                Aura (AURA) is free-to-play (+500 daily free drop or bought in
                packs) with no cash value. Bonus ATTN cannot be bought
                standalone — you only get ATTN as a free bonus when buying AURA
                packs (1 ATTN = $1.00).
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
