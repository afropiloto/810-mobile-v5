'use client';

import {useState} from 'react';
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  Coins,
  Gavel,
  LogIn,
  Sparkles,
  Users,
} from 'lucide-react';
import type {
  AttentionMarket,
  BidSide,
  CoinType,
  PrivySession,
} from '@/lib/parimutuel';
import {
  calculateParimutuelQuote,
  formatCoinAmount,
  formatMetricProgress,
  getCoinTicker,
} from '@/lib/parimutuel';

interface BidSlipPanelProps {
  market: AttentionMarket;
  selectedSide: BidSide;
  onChangeSide: (side: BidSide) => void;
  activeCoin: CoinType;
  onChangeCoin: (coin: CoinType) => void;
  scBalance: number;
  ccBalance: number;
  privySession: PrivySession | null;
  onOpenPrivyLogin: () => void;
  onPlaceBid: (
    marketId: string,
    side: BidSide,
    amount: number,
    coin: CoinType
  ) => Promise<{ok: boolean; message: string}>;
  onSettleMarket: (marketId: string, winningSide: BidSide) => Promise<void>;
  onOpenWallet: () => void;
  compactHeader?: boolean;
}

const PRESET_STAKES: Record<CoinType, number[]> = {
  SC: [1, 5, 10, 25],
  CC: [500, 2500, 5000, 10000],
};

export default function BidSlipPanel({
  market,
  selectedSide,
  onChangeSide,
  activeCoin,
  onChangeCoin,
  scBalance,
  ccBalance,
  privySession,
  onOpenPrivyLogin,
  onPlaceBid,
  onSettleMarket,
  onOpenWallet,
  compactHeader = false,
}: BidSlipPanelProps) {
  const [stakeByCoin, setStakeByCoin] = useState<Record<CoinType, string>>({
    SC: '5',
    CC: '5000',
  });
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const stakeInput = stakeByCoin[activeCoin];
  const setStakeInput = (val: string) => {
    setStakeByCoin((prev) => ({...prev, [activeCoin]: val}));
  };

  const handleCoinSwitch = (nextCoin: CoinType) => {
    onChangeCoin(nextCoin);
    setFeedback(null);
  };

  const parsedStake = Math.max(0, Number(stakeInput) || 0);
  const availableBalance = activeCoin === 'SC' ? scBalance : ccBalance;
  const pool = market.pools[activeCoin];

  const quote = calculateParimutuelQuote(
    pool.yes,
    pool.no,
    selectedSide,
    parsedStake,
    pool
  );

  const metricPct = Math.min(
    100,
    Math.max(0, (market.currentMetricValue / market.targetMetricValue) * 100)
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!privySession) {
      onOpenPrivyLogin();
      return;
    }
    if (market.status === 'SETTLED') {
      setFeedback({type: 'error', text: 'This market has already settled.'});
      return;
    }
    if (parsedStake <= 0) {
      setFeedback({type: 'error', text: 'Enter an amount above zero.'});
      return;
    }
    if (parsedStake > availableBalance) {
      setFeedback({
        type: 'error',
        text:
          activeCoin === 'SC'
            ? 'Not enough Bonus ATTN. Buy more AURA to get free bonus ATTN.'
            : 'Not enough AURA. Claim 500 daily AURA or buy a pack.',
      });
      return;
    }

    setSubmitting(true);
    const result = await onPlaceBid(
      market.id,
      selectedSide,
      parsedStake,
      activeCoin
    );
    setSubmitting(false);
    setFeedback({
      type: result.ok ? 'success' : 'error',
      text: result.message,
    });
  };

  return (
    <div className="flex flex-col gap-4">
      {!compactHeader && (
        <div className="border-b border-white/10 pb-3">
          <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
            <span>810 Parimutuel Slip</span>
            <span className="font-mono tabular-nums text-zinc-300">
              {market.handle}
            </span>
          </div>
          <h3 className="mt-1.5 font-display text-base font-bold leading-snug text-zinc-50 [text-wrap:balance]">
            {market.question}
          </h3>
        </div>
      )}

      {/* Market Status Bar (Sentiment % + Attention Metric Progress) */}
      <div className="rounded-xl border border-white/10 bg-zinc-900/70 p-3 space-y-2">
        <div className="flex items-center justify-between text-xs font-mono tabular-nums">
          <span className="inline-flex items-center gap-1.5 font-semibold text-zinc-200">
            <Activity className="h-3.5 w-3.5 text-[#CCFF00]" aria-hidden="true" />
            <span>
              {formatMetricProgress(
                market.currentMetricValue,
                market.targetMetricValue,
                market.metricLabel,
                market.metricPrefix
              )}
            </span>
          </span>
          <span className="font-bold text-[#CCFF00]">
            {metricPct.toFixed(0)}%
          </span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
          <div
            style={{width: `${metricPct}%`}}
            className="h-full bg-[#CCFF00] transition-all duration-300"
          />
        </div>
        <div className="flex items-center justify-between text-[11px] font-mono tabular-nums pt-0.5">
          <span className="font-bold text-[#FF2E93]">
            {market.rivalsMatchup?.leftLabel ?? 'NO'}{' '}
            {quote.currentNoPct.toFixed(0)}%
          </span>
          <span className="text-zinc-400">
            {market.rivalsMatchup ? 'Rivals Split' : 'Sentiment'}
          </span>
          <span className="font-bold text-[#CCFF00]">
            {market.rivalsMatchup?.rightLabel ?? 'YES'}{' '}
            {quote.currentYesPct.toFixed(0)}%
          </span>
        </div>
      </div>

      {/* Dual-Coin Mode Selector */}
      <div
        role="group"
        aria-label="Select bid currency"
        className="grid grid-cols-2 gap-1 rounded-xl bg-zinc-900 p-1 border border-white/10"
      >
        <button
          type="button"
          onClick={() => handleCoinSwitch('SC')}
          className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
            activeCoin === 'SC'
              ? 'bg-[#CCFF00] text-zinc-950'
              : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
          <span>ATTN</span>
        </button>
        <button
          type="button"
          onClick={() => handleCoinSwitch('CC')}
          className={`flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg px-3 text-xs font-bold whitespace-nowrap transition-colors cursor-pointer ${
            activeCoin === 'CC'
              ? 'bg-amber-400 text-zinc-950'
              : 'text-zinc-400 hover:text-zinc-100'
          }`}
        >
          <Coins className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Aura (AURA)</span>
        </button>
      </div>

      {/* Balance Bar */}
      <div className="flex items-center justify-between text-xs">
        <span className="text-zinc-400">Available balance</span>
        <div className="flex items-center gap-2">
          <span className="font-mono font-semibold tabular-nums text-zinc-100">
            {formatCoinAmount(availableBalance, activeCoin)}
          </span>
          <button
            type="button"
            onClick={onOpenWallet}
            className="text-xs font-semibold text-[#CCFF00] hover:underline whitespace-nowrap cursor-pointer"
          >
            Daily &amp; Packs
          </button>
        </div>
      </div>

      {/* Binary Side Picker */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onChangeSide('NO')}
          className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
            selectedSide === 'NO'
              ? 'border-[#FF2E93] bg-[#FF2E93]/15 text-[#FF2E93]'
              : 'border-white/10 bg-zinc-900 text-zinc-300 hover:border-white/25'
          }`}
        >
          <span className="truncate">
            {market.rivalsMatchup?.leftLabel ?? 'NO'}
          </span>
          <span className="font-mono tabular-nums shrink-0">
            {quote.currentNoMult.toFixed(2)}x
          </span>
        </button>

        <button
          type="button"
          onClick={() => onChangeSide('YES')}
          className={`flex min-h-[44px] items-center justify-between gap-2 rounded-xl border px-3.5 py-2 text-xs font-bold transition-all cursor-pointer ${
            selectedSide === 'YES'
              ? 'border-[#CCFF00] bg-[#CCFF00]/15 text-[#CCFF00]'
              : 'border-white/10 bg-zinc-900 text-zinc-300 hover:border-white/25'
          }`}
        >
          <span className="truncate">
            {market.rivalsMatchup?.rightLabel ?? 'YES'}
          </span>
          <span className="font-mono tabular-nums shrink-0">
            {quote.currentYesMult.toFixed(2)}x
          </span>
        </button>
      </div>

      {/* Stake Input & Quick Presets */}
      <form onSubmit={handleSubmit} noValidate className="space-y-3">
        <div>
          <label
            htmlFor={`stake-input-${market.id}`}
            className="block text-xs font-medium text-zinc-400 mb-1.5"
          >
            lockIn stake ({activeCoin === 'SC' ? '1 ATTN = $1' : 'Free Play AURA'})
          </label>
          <div className="relative">
            <input
              id={`stake-input-${market.id}`}
              type="number"
              inputMode={activeCoin === 'SC' ? 'decimal' : 'numeric'}
              min="1"
              step={activeCoin === 'SC' ? 'any' : '1'}
              value={stakeInput}
              onChange={(e) => {
                setStakeInput(e.target.value);
                setFeedback(null);
              }}
              className="w-full min-h-[46px] rounded-xl border border-white/15 bg-zinc-900 px-3.5 pr-16 font-mono text-base font-bold tabular-nums text-zinc-50 placeholder:text-zinc-500 focus:border-[#CCFF00] focus:outline-none"
            />
            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-zinc-400">
              {getCoinTicker(activeCoin)}
            </span>
          </div>

          <div className="mt-2 grid grid-cols-4 gap-1.5">
            {PRESET_STAKES[activeCoin].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setStakeInput(String(preset));
                  setFeedback(null);
                }}
                className={`min-h-[36px] rounded-lg border text-xs font-mono font-semibold tabular-nums cursor-pointer transition-colors ${
                  parsedStake === preset
                    ? 'border-[#CCFF00]/60 bg-[#CCFF00]/15 text-[#CCFF00]'
                    : 'border-white/10 bg-zinc-900 text-zinc-300 hover:border-white/25 hover:text-white'
                }`}
              >
                {preset >= 1000 ? `${preset / 1000}K` : preset}
              </button>
            ))}
          </div>
        </div>

        {/* Dynamic Parimutuel Quote */}
        <div className="space-y-2 rounded-xl border border-white/10 bg-zinc-900/70 p-3.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Total active pool</span>
            <span className="font-mono font-semibold tabular-nums text-zinc-100">
              {formatCoinAmount(quote.postTotalPool, activeCoin)}
            </span>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-zinc-400">Projected multiplier</span>
            <span className="font-mono font-bold tabular-nums text-[#CCFF00]">
              {quote.projectedMult.toFixed(2)}x
            </span>
          </div>

          <div className="border-t border-white/10 pt-2 flex items-center justify-between">
            <span className="font-medium text-zinc-300">Est. payout</span>
            <span className="font-mono text-sm font-bold tabular-nums text-white">
              {formatCoinAmount(quote.projectedPayout, activeCoin)}
            </span>
          </div>
        </div>

        {feedback && (
          <div
            role="status"
            className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium ${
              feedback.type === 'success'
                ? 'border-[#CCFF00]/40 bg-[#CCFF00]/10 text-[#CCFF00]'
                : 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#EF4444]'
            }`}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{feedback.text}</span>
          </div>
        )}

        {!privySession ? (
          <button
            type="button"
            onClick={onOpenPrivyLogin}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#CCFF00] px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-[#D9FF33] active:scale-[0.98] transition-all cursor-pointer"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Sign in to lockIn</span>
          </button>
        ) : (
          <button
            type="submit"
            disabled={market.status === 'SETTLED' || submitting}
            className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.98] ${
              selectedSide === 'YES'
                ? 'bg-[#CCFF00] text-zinc-950 hover:bg-[#D9FF33]'
                : 'bg-[#FF2E93] text-zinc-950 hover:bg-[#FF5CA8]'
            }`}
          >
            <span>
              {market.status === 'SETTLED'
                ? `Settled (${market.outcome})`
                : submitting
                  ? 'Locking in...'
                  : `lockIn ${parsedStake || 0} ${getCoinTicker(activeCoin)} on ${
                      market.rivalsMatchup
                        ? selectedSide === 'YES'
                          ? market.rivalsMatchup.rightLabel
                          : market.rivalsMatchup.leftLabel
                        : selectedSide
                    }`}
            </span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </form>

      {/* Resolution Criteria + Instant Settlement Tester */}
      <div className="border-t border-white/10 pt-3 space-y-2.5">
        <p className="text-xs leading-relaxed text-zinc-400">
          {market.resolutionCriteria}
        </p>

        {market.status === 'LIVE' && (
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-zinc-400">
              <Gavel className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Simulate close</span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onSettleMarket(market.id, 'NO')}
                className="min-h-[32px] rounded-lg border border-white/15 bg-zinc-900 px-2.5 text-[11px] font-bold text-[#FF2E93] hover:bg-zinc-800 cursor-pointer"
              >
                Resolve NO
              </button>
              <button
                type="button"
                onClick={() => onSettleMarket(market.id, 'YES')}
                className="min-h-[32px] rounded-lg border border-white/15 bg-zinc-900 px-2.5 text-[11px] font-bold text-[#CCFF00] hover:bg-zinc-800 cursor-pointer"
              >
                Resolve YES
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Live Crowd Tape */}
      <div className="border-t border-white/10 pt-3">
        <div className="flex items-center justify-between text-xs font-medium text-zinc-400 mb-2">
          <span className="inline-flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Recent pool flow</span>
          </span>
          <span className="font-mono tabular-nums">
            {market.recentActivity.length} lockIns
          </span>
        </div>

        <div className="divide-y divide-white/5">
          {market.recentActivity.slice(0, 4).map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between py-2 text-xs"
            >
              <div className="flex items-center gap-2 min-w-0">
                <span className="font-medium text-zinc-200 truncate">
                  {item.handle}
                </span>
                <span className="text-zinc-500">{item.timeAgo}</span>
              </div>
              <div className="flex items-center gap-2 font-mono tabular-nums shrink-0">
                <span
                  className={
                    item.side === 'YES'
                      ? 'font-bold text-[#CCFF00]'
                      : 'font-bold text-[#FF2E93]'
                  }
                >
                  {item.side}
                </span>
                <span className="text-zinc-300">
                  {formatCoinAmount(item.amount, item.coin)}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
