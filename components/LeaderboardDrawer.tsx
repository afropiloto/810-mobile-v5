'use client';

import {useEffect, useState} from 'react';
import Link from 'next/link';
import {
  Crown,
  Flame,
  Gift,
  LogIn,
  Medal,
  RefreshCw,
  ShieldCheck,
  Skull,
  Sparkles,
  TrendingDown,
  Trophy,
  X,
} from 'lucide-react';
import type {LeaderboardEntry, PrivySession} from '@/lib/parimutuel';
import {formatCoinAmount, formatCompactCount, getXpTier} from '@/lib/parimutuel';
import {SpectrumRule} from './BrandWordmark';
import PWAInstallButton from './PWAInstallButton';
import SocialBrandLogo from './SocialBrandLogo';

export type LeaderboardTab = 'leaderboard' | 'loserboard' | 'daily';

interface LeaderboardDrawerProps {
  isOpen: boolean;
  activeTab: LeaderboardTab;
  onChangeTab: (tab: LeaderboardTab) => void;
  onClose: () => void;
  attnBalance: number;
  xp: number;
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
  xp,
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
  }, [isOpen, privySession, attnBalance, xp]);

  if (!isOpen) return null;

  const xpTier = getXpTier(xp);
  const canRefill = privySession !== null && attnBalance < 2500;
  const topFirst = leaderboard[0];
  const topSecond = leaderboard[1];
  const topThird = leaderboard[2];
  const remainingLeaders = leaderboard.slice(3);

  const loserFirst = loserboard[0];
  const loserSecond = loserboard[1];
  const loserThird = loserboard[2];
  const remainingLosers = loserboard.length >= 3 ? loserboard.slice(3) : loserboard;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="810 Superfan Leaderboard and Daily ATTN"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border border-[#F7DBB0]/15 bg-[#09090B] shadow-2xl">
        <SpectrumRule />
        <div className="p-5 sm:p-6">
          <div
            aria-hidden="true"
            className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-zinc-700 sm:hidden"
          />

          {/* Header */}
          <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <h2 className="font-display text-xl font-extrabold text-[#F7DBB0]">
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
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/10 bg-[#100F12] text-zinc-300 hover:text-white cursor-pointer"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>

          {/* Social Account, XP Tier & Unified ATTN Balance Strip */}
          <div className="mt-4 rounded-2xl border border-white/10 bg-[#100F12] px-4 py-3 text-xs space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                {privySession ? (
                  <>
                    <SocialBrandLogo provider={privySession.provider} size="sm" />
                    <div>
                      <span className="font-bold text-[#FAF4EA]">
                        {privySession.handle}
                      </span>
                      <span className="ml-1.5 text-zinc-400">
                        · {xpTier.label}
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
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg bg-[#FEC70A] px-3 text-xs font-bold text-black cursor-pointer"
                  >
                    <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sign In · Earn XP</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {privySession && (
                  <div className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black px-2.5 py-1.5 font-mono font-bold tabular-nums text-[#F7DBB0]">
                    <span>{xp.toLocaleString('en-US')} XP</span>
                  </div>
                )}
                <div className="inline-flex items-center gap-1.5 rounded-lg border border-[#FEC70A]/35 bg-black px-3 py-1.5 font-mono font-bold tabular-nums text-[#FEC70A]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {privySession ? formatCoinAmount(attnBalance, 'CC') : 'View Only'}
                  </span>
                </div>
              </div>
            </div>

            {privySession && (
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10px] font-mono text-zinc-400">
                  <span>{xpTier.label}</span>
                  <span>
                    {xpTier.level < 6
                      ? `${xp.toLocaleString('en-US')} / ${xpTier.nextXp.toLocaleString('en-US')} XP`
                      : 'MAX TIER'}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
                  <div
                    style={{width: `${xpTier.progressPct}%`}}
                    className="h-full bg-gradient-to-r from-[#004ABA] via-[#D50385] to-[#FEC70A]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Interactive Tabs: Leaderboard | Loserboard | Daily ATTN */}
          <div className="mt-4 grid grid-cols-3 gap-1 rounded-xl bg-[#100F12] p-1 border border-white/10">
            <button
              type="button"
              onClick={() => onChangeTab('leaderboard')}
              className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'leaderboard'
                  ? 'bg-[#FEC70A] text-black'
                  : 'text-zinc-400 hover:text-[#FAF4EA]'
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
                  ? 'bg-[#ED0A2C] text-white'
                  : 'text-zinc-400 hover:text-[#FAF4EA]'
              }`}
            >
              <Skull className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Loserboard</span>
            </button>

            <button
              type="button"
              onClick={() => onChangeTab('daily')}
              className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
                activeTab === 'daily'
                  ? 'bg-[#F7DBB0] text-black'
                  : 'text-zinc-400 hover:text-[#FAF4EA]'
              }`}
            >
              <Gift className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Daily ATTN</span>
            </button>
          </div>

          {/* Tab 1: Top 3 Champions Podium + Superfan Leaderboard */}
          {activeTab === 'leaderboard' && (
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-zinc-400 px-1">
                <span className="inline-flex items-center gap-1.5">
                  <Trophy
                    className="h-3.5 w-3.5 text-[#FEC70A]"
                    aria-hidden="true"
                  />
                  <span>Champions Podium</span>
                </span>
                <span>Win Rate · Net ATTN</span>
              </div>

              {topFirst && topSecond && topThird && (
                <div
                  aria-label="Top 3 Superfan Podium"
                  className="grid grid-cols-3 gap-2 items-end pt-2"
                >
                  {/* #2 Left Silver Pedestal */}
                  <div
                    className={`flex flex-col items-center text-center rounded-2xl border px-2 py-3 bg-gradient-to-b from-[#F7DBB0]/12 via-[#100F12] to-black min-h-[146px] justify-between ${
                      topSecond.isCurrentUser
                        ? 'border-[#FEC70A]'
                        : 'border-[#F7DBB0]/25'
                    }`}
                  >
                    <div className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#F7DBB0]">
                      <Medal className="h-3.5 w-3.5 text-[#F7DBB0]" aria-hidden="true" />
                      <span>#2</span>
                    </div>
                    <div className="flex flex-col items-center gap-1.5 min-w-0 w-full">
                      <SocialBrandLogo provider={topSecond.provider} size="sm" />
                      <p className="w-full truncate text-xs font-bold text-[#FAF4EA]">
                        {topSecond.handle}
                      </p>
                    </div>
                    <div className="font-mono tabular-nums">
                      <div className="text-[11px] font-bold text-[#FEC70A]">
                        +{formatCoinAmount(topSecond.netCC, 'CC')}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        {formatCompactCount(topSecond.xp)} XP · {topSecond.winRatePct}%
                      </div>
                    </div>
                  </div>

                  {/* #1 Center Champion Pedestal (Tallest) */}
                  <div
                    className={`flex flex-col items-center text-center rounded-2xl border px-2.5 py-4 bg-gradient-to-b from-[#FEC70A]/22 via-[#100F12] to-black min-h-[172px] justify-between shadow-[0_0_24px_rgba(254,199,10,0.14)] ${
                      topFirst.isCurrentUser
                        ? 'border-[#FEC70A] ring-1 ring-[#FEC70A]/45'
                        : 'border-[#FEC70A]/60'
                    }`}
                  >
                    <div className="flex flex-col items-center gap-0.5">
                      <Crown
                        className="h-5 w-5 text-[#FEC70A]"
                        aria-hidden="true"
                      />
                      <span className="font-mono text-xs font-extrabold text-[#FEC70A]">
                        #1
                      </span>
                    </div>
                    <div className="flex flex-col items-center gap-1.5 min-w-0 w-full">
                      <SocialBrandLogo provider={topFirst.provider} size="md" />
                      <p className="w-full truncate text-xs font-extrabold text-[#FAF4EA]">
                        {topFirst.handle}
                        {topFirst.isCurrentUser ? ' (You)' : ''}
                      </p>
                    </div>
                    <div className="font-mono tabular-nums">
                      <div className="text-xs font-extrabold text-[#FEC70A]">
                        +{formatCoinAmount(topFirst.netCC, 'CC')}
                      </div>
                      <div className="inline-flex items-center gap-1 text-[10px] text-zinc-300">
                        <Flame
                          className="h-3 w-3 text-[#FC7705]"
                          aria-hidden="true"
                        />
                        <span>{formatCompactCount(topFirst.xp)} XP · {topFirst.winRatePct}%</span>
                      </div>
                    </div>
                  </div>

                  {/* #3 Right Bronze Pedestal */}
                  <div
                    className={`flex flex-col items-center text-center rounded-2xl border px-2 py-2.5 bg-gradient-to-b from-[#FC7705]/15 via-[#100F12] to-black min-h-[134px] justify-between ${
                      topThird.isCurrentUser
                        ? 'border-[#FEC70A]'
                        : 'border-[#FC7705]/35'
                    }`}
                  >
                    <div className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#FC7705]">
                      <Medal
                        className="h-3.5 w-3.5 text-[#FC7705]"
                        aria-hidden="true"
                      />
                      <span>#3</span>
                    </div>
                    <div className="flex flex-col items-center gap-1.5 min-w-0 w-full">
                      <SocialBrandLogo provider={topThird.provider} size="sm" />
                      <p className="w-full truncate text-xs font-bold text-[#FAF4EA]">
                        {topThird.handle}
                      </p>
                    </div>
                    <div className="font-mono tabular-nums">
                      <div className="text-[11px] font-bold text-[#FEC70A]">
                        +{formatCoinAmount(topThird.netCC, 'CC')}
                      </div>
                      <div className="text-[10px] text-zinc-400">
                        {formatCompactCount(topThird.xp)} XP · {topThird.winRatePct}%
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {remainingLeaders.length > 0 && (
                <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#100F12]">
                  {remainingLeaders.map((entry, idx) => (
                    <div
                      key={entry.id}
                      className={`flex items-center justify-between gap-3 px-4 py-3 ${
                        entry.isCurrentUser ? 'bg-[#FEC70A]/10' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-6 text-center font-mono text-xs font-bold tabular-nums text-zinc-400">
                          #{idx + 4}
                        </span>
                        <SocialBrandLogo provider={entry.provider} size="sm" />
                        <div className="min-w-0">
                          <p className="truncate text-sm font-bold text-[#FAF4EA]">
                            {entry.handle}{' '}
                            {entry.isCurrentUser && (
                              <span className="text-xs font-semibold text-[#FEC70A]">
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
                        <div className="text-xs font-bold text-[#FEC70A]">
                          +{formatCoinAmount(entry.netCC, 'CC')}
                        </div>
                        <div className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
                          <span className="text-[#F7DBB0]">
                            {formatCompactCount(entry.xp)} XP
                          </span>
                          <span>·</span>
                          <span>{entry.winRatePct}%</span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Tab 2: Top 3 Down Bad Podium + Superfan Loserboard */}
          {activeTab === 'loserboard' && (
            <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between text-xs text-zinc-400 px-1">
                <span className="inline-flex items-center gap-1.5">
                  <TrendingDown
                    className="h-3.5 w-3.5 text-[#FF5E73]"
                    aria-hidden="true"
                  />
                  <span>Down Bad Podium (Biggest Fades)</span>
                </span>
                <span>Win Rate · Net Loss</span>
              </div>

              {loserFirst && loserSecond && loserThird && (
                <div
                  aria-label="Top 3 Loserboard Podium"
                  className="grid grid-cols-3 gap-2 items-end pt-2"
                >
                  {/* L2 Left Pedestal */}
                  <div
                    className={`flex flex-col items-center text-center rounded-2xl border px-2 py-3 bg-gradient-to-b from-[#D50385]/20 via-[#100F12] to-black min-h-[146px] justify-between ${
                      loserSecond.isCurrentUser
                        ? 'border-[#FF4BA2]'
                        : 'border-[#D50385]/40'
                    }`}
                  >
                    <div className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#FF4BA2]">
                      <TrendingDown
                        className="h-3.5 w-3.5 text-[#FF4BA2]"
                        aria-hidden="true"
                      />
                      <span>L2</span>
                    </div>
                    <div className="flex flex-col items-center gap-1.5 min-w-0 w-full">
                      <SocialBrandLogo provider={loserSecond.provider} size="sm" />
                      <p className="w-full truncate text-xs font-bold text-[#FAF4EA]">
                        {loserSecond.handle}
                        {loserSecond.isCurrentUser ? ' (You)' : ''}
                      </p>
                    </div>
                    <div className="font-mono tabular-nums">
                      <div className="text-[11px] font-bold text-[#FF5E73]">
                        {formatCoinAmount(loserSecond.netCC, 'CC')}
                      </div>
                      <div className="text-[10px] text-[#F7DBB0]">
                        +{formatCompactCount(loserSecond.xp)} XP
                      </div>
                    </div>
                  </div>

                  {/* L1 Center Biggest Fade Pedestal (Tallest) */}
                  <div
                    className={`flex flex-col items-center text-center rounded-2xl border px-2.5 py-4 bg-gradient-to-b from-[#ED0A2C]/28 via-[#100F12] to-black min-h-[172px] justify-between shadow-[0_0_24px_rgba(237,10,44,0.18)] ${
                      loserFirst.isCurrentUser
                        ? 'border-[#ED0A2C] ring-1 ring-[#ED0A2C]/50'
                        : 'border-[#ED0A2C]/65'
                    }`}
                  >
                    <div className="flex flex-col items-center gap-0.5">
                      <Skull
                        className="h-5 w-5 text-[#FF5E73]"
                        aria-hidden="true"
                      />
                      <span className="font-mono text-xs font-extrabold text-[#FF5E73]">
                        L1
                      </span>
                    </div>
                    <div className="flex flex-col items-center gap-1.5 min-w-0 w-full">
                      <SocialBrandLogo provider={loserFirst.provider} size="md" />
                      <p className="w-full truncate text-xs font-extrabold text-[#FAF4EA]">
                        {loserFirst.handle}
                        {loserFirst.isCurrentUser ? ' (You)' : ''}
                      </p>
                    </div>
                    <div className="font-mono tabular-nums">
                      <div className="text-xs font-extrabold text-[#FF5E73]">
                        {formatCoinAmount(loserFirst.netCC, 'CC')}
                      </div>
                      <div className="inline-flex items-center gap-1 text-[10px] text-[#F7DBB0]">
                        <span>+{formatCompactCount(loserFirst.xp)} XP</span>
                        <span className="text-zinc-400">· {loserFirst.winRatePct}%</span>
                      </div>
                    </div>
                  </div>

                  {/* L3 Right Pedestal */}
                  <div
                    className={`flex flex-col items-center text-center rounded-2xl border px-2 py-2.5 bg-gradient-to-b from-[#FC7705]/18 via-[#100F12] to-black min-h-[134px] justify-between ${
                      loserThird.isCurrentUser
                        ? 'border-[#FF5E73]'
                        : 'border-[#FC7705]/40'
                    }`}
                  >
                    <div className="inline-flex items-center gap-1 font-mono text-[11px] font-bold text-[#FC7705]">
                      <TrendingDown
                        className="h-3.5 w-3.5 text-[#FC7705]"
                        aria-hidden="true"
                      />
                      <span>L3</span>
                    </div>
                    <div className="flex flex-col items-center gap-1.5 min-w-0 w-full">
                      <SocialBrandLogo provider={loserThird.provider} size="sm" />
                      <p className="w-full truncate text-xs font-bold text-[#FAF4EA]">
                        {loserThird.handle}
                        {loserThird.isCurrentUser ? ' (You)' : ''}
                      </p>
                    </div>
                    <div className="font-mono tabular-nums">
                      <div className="text-[11px] font-bold text-[#FF5E73]">
                        {formatCoinAmount(loserThird.netCC, 'CC')}
                      </div>
                      <div className="text-[10px] text-[#F7DBB0]">
                        +{formatCompactCount(loserThird.xp)} XP
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {remainingLosers.length > 0 && (
                <div className="divide-y divide-white/10 rounded-2xl border border-white/10 bg-[#100F12]">
                  {remainingLosers.map((entry, idx) => {
                    const rankNum = loserboard.length >= 3 ? idx + 4 : idx + 1;
                    return (
                      <div
                        key={entry.id}
                        className={`flex items-center justify-between gap-3 px-4 py-3 ${
                          entry.isCurrentUser ? 'bg-[#ED0A2C]/12' : ''
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="w-6 text-center font-mono text-xs font-bold tabular-nums text-zinc-500">
                            L{rankNum}
                          </span>
                          <SocialBrandLogo provider={entry.provider} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-[#FAF4EA]">
                              {entry.handle}{' '}
                              {entry.isCurrentUser && (
                                <span className="text-xs font-semibold text-[#FF5E73]">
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
                          <div className="text-xs font-bold text-[#FF5E73]">
                            {formatCoinAmount(entry.netCC, 'CC')}
                          </div>
                          <div className="text-[11px] text-[#F7DBB0]">
                            +{formatCompactCount(entry.xp)} XP · {entry.winRatePct}%
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#100F12] p-4">
                <div className="text-xs">
                  <p className="font-bold text-[#FAF4EA]">
                    Low on ATTN? Grab Your Free Drop
                  </p>
                  <p className="text-zinc-400">
                    Claim +500 ATTN free every day — zero buy-ins required.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onChangeTab('daily')}
                  className="min-h-[40px] shrink-0 rounded-xl bg-[#FEC70A] px-3.5 text-xs font-bold text-black cursor-pointer whitespace-nowrap"
                >
                  Daily ATTN
                </button>
              </div>
            </div>
          )}

          {/* Tab 3: 100% Free-to-Play ATTN Drops */}
          {activeTab === 'daily' && (
            <div className="mt-4 space-y-4">
              <div className="rounded-2xl border border-[#FEC70A]/35 bg-[#100F12] p-4">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#FEC70A]">
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    <span>Your ATTN Balance</span>
                  </span>
                  <span className="font-mono text-[10px] text-zinc-400">
                    Free-to-Play · Zero Buy-In
                  </span>
                </div>
                <div className="mt-2 font-mono text-3xl font-bold tabular-nums text-[#F7DBB0]">
                  {formatCoinAmount(attnBalance, 'CC')}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#100F12] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-[#FAF4EA]">
                      <Gift
                        className="h-4 w-4 text-[#FEC70A]"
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
                    className="min-h-[44px] shrink-0 rounded-xl bg-[#FEC70A] px-4 py-2 text-xs font-bold text-black hover:bg-[#FFD646] disabled:bg-zinc-800 disabled:text-zinc-500 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    {dailyClaimed ? 'Claimed Today' : 'Claim +500 ATTN'}
                  </button>
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#100F12] p-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="flex items-center gap-2 text-sm font-bold text-[#FAF4EA]">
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
                    className="min-h-[44px] shrink-0 rounded-xl border border-white/15 bg-black px-4 py-2 text-xs font-bold text-[#FAF4EA] hover:border-[#FEC70A] hover:text-[#FEC70A] disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    {canRefill ? '+2,500 ATTN' : 'Active'}
                  </button>
                </div>
              </div>

              <div className="flex items-start gap-2.5 rounded-2xl border border-white/10 bg-[#100F12]/70 p-3.5 text-[11px] leading-relaxed text-zinc-400">
                <ShieldCheck
                  className="h-4 w-4 shrink-0 text-[#FEC70A] mt-0.5"
                  aria-hidden="true"
                />
                <p>
                  ATTN is a single 100% free-to-play social prediction score with
                  no buy-ins, no in-app token purchases, and no cash value or
                  monetary redemptions.
                </p>
              </div>
            </div>
          )}

          {/* App Install & Store Compliance Footer */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4 text-[11px] text-zinc-500">
            <PWAInstallButton />
            <div className="flex items-center gap-3 ml-auto">
              <Link
                href="/privacy"
                onClick={onClose}
                className="hover:text-zinc-200 underline"
              >
                Privacy Policy
              </Link>
              <Link
                href="/terms"
                onClick={onClose}
                className="hover:text-zinc-200 underline"
              >
                Terms of Service
              </Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
