'use client';

import {useState} from 'react';
import {ArrowUpRight, CheckCircle2, LogIn, Sparkles} from 'lucide-react';
import type {
  AttentionMarket,
  BidSide,
  CoinType,
  PrivySession,
} from '@/lib/parimutuel';
import {
  calculateParimutuelQuote,
  formatCoinAmount,
  getSideDisplayLabel,
  MIN_LOCKIN_ATTN,
  STAKE_PRESET_AMOUNTS,
} from '@/lib/parimutuel';

interface BidSlipPanelProps {
  market: AttentionMarket;
  selectedSide: BidSide;
  onChangeSide: (side: BidSide) => void;
  attnBalance: number;
  privySession: PrivySession | null;
  hasPlayedMarket?: boolean;
  onOpenPrivyLogin: () => void;
  onPlaceBid: (
    marketId: string,
    side: BidSide,
    amount: number,
    coin: CoinType
  ) => Promise<{ok: boolean; message: string}>;
  onOpenDailyAttn: () => void;
}

export default function BidSlipPanel({
  market,
  selectedSide,
  onChangeSide,
  attnBalance,
  privySession,
  hasPlayedMarket = false,
  onOpenPrivyLogin,
  onPlaceBid,
  onOpenDailyAttn,
}: BidSlipPanelProps) {
  const [stakeInput, setStakeInput] = useState<string>(String(MIN_LOCKIN_ATTN));
  const [hasEditedStake, setHasEditedStake] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const roundedBalance = Math.max(0, Math.floor(attnBalance));
  const rawStake = Math.max(0, Math.round(Number(stakeInput) || 0));
  const autoAdjustedStake =
    privySession && !hasEditedStake && roundedBalance > 0 && rawStake > roundedBalance
      ? roundedBalance >= 500
        ? 500
        : roundedBalance >= 250
          ? 250
          : roundedBalance >= MIN_LOCKIN_ATTN
            ? MIN_LOCKIN_ATTN
            : roundedBalance
      : rawStake;
  const parsedStake = autoAdjustedStake;
  const displayStakeValue =
    privySession && !hasEditedStake && roundedBalance > 0 && rawStake > roundedBalance
      ? String(autoAdjustedStake)
      : stakeInput;

  const pool = market.pools.CC;
  const isSentimentVisible = hasPlayedMarket || market.status !== 'LIVE';

  const quote = calculateParimutuelQuote(
    pool.yes,
    pool.no,
    selectedSide,
    parsedStake
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!privySession) {
      onOpenPrivyLogin();
      return;
    }
    if (market.status === 'AWAITING_RESOLVE') {
      setFeedback({
        type: 'error',
        text: 'Market closed and awaiting outcome verification.',
      });
      return;
    }
    if (market.status === 'SETTLED') {
      setFeedback({type: 'error', text: 'This market has already settled.'});
      return;
    }
    if (parsedStake < MIN_LOCKIN_ATTN) {
      setFeedback({
        type: 'error',
        text: `Minimum lockIn is ${MIN_LOCKIN_ATTN} ATTN.`,
      });
      return;
    }
    if (parsedStake > roundedBalance) {
      setFeedback({
        type: 'error',
        text:
          roundedBalance > 0
            ? `${parsedStake.toLocaleString('en-US')} exceeds your ${roundedBalance.toLocaleString('en-US')} ATTN balance.`
            : 'Balance is 0 ATTN. Claim your free daily ATTN drop.',
      });
      return;
    }

    setSubmitting(true);
    const result = await onPlaceBid(market.id, selectedSide, parsedStake, 'CC');
    setSubmitting(false);
    setFeedback({
      type: result.ok ? 'success' : 'error',
      text: result.message,
    });
  };

  return (
    <div className="flex flex-col gap-2">
      {/* Binary Side Picker */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => onChangeSide('NO')}
          className={`flex min-h-[38px] items-center ${
            isSentimentVisible ? 'justify-between' : 'justify-center'
          } gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
            selectedSide === 'NO'
              ? 'border-[#FF3D96] bg-[#FF3D96]/15 text-[#FF4BA2]'
              : 'border-white/10 bg-[#100F12] text-zinc-300 hover:border-white/25'
          }`}
        >
          <span className="truncate">
            {market.rivalsMatchup?.leftLabel ?? 'NO'}
          </span>
          {isSentimentVisible && (
            <span className="font-mono tabular-nums shrink-0">
              {quote.currentNoMult.toFixed(2)}x
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => onChangeSide('YES')}
          className={`flex min-h-[38px] items-center ${
            isSentimentVisible ? 'justify-between' : 'justify-center'
          } gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-all cursor-pointer ${
            selectedSide === 'YES'
              ? 'border-[#FEC70A] bg-[#FEC70A]/15 text-[#FEC70A]'
              : 'border-white/10 bg-[#100F12] text-zinc-300 hover:border-white/25'
          }`}
        >
          <span className="truncate">
            {market.rivalsMatchup?.rightLabel ?? 'YES'}
          </span>
          {isSentimentVisible && (
            <span className="font-mono tabular-nums shrink-0">
              {quote.currentYesMult.toFixed(2)}x
            </span>
          )}
        </button>
      </div>

      {/* Amount & Quick Presets */}
      <form onSubmit={handleSubmit} noValidate className="space-y-2">
        <div>
          <div className="flex items-center justify-between gap-2 text-[11px] mb-1">
            <label
              htmlFor={`stake-input-${market.id}`}
              className="font-medium text-zinc-400"
            >
              Amount
            </label>
            <div className="flex items-center gap-2 font-mono tabular-nums">
              <span className="inline-flex items-center gap-1 text-[#FEC70A]">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                {privySession
                  ? formatCoinAmount(roundedBalance, 'CC')
                  : '25K ATTN free'}
              </span>
              {privySession && (
                <button
                  type="button"
                  onClick={onOpenDailyAttn}
                  className="font-sans font-semibold text-[#F7DBB0] hover:underline cursor-pointer"
                >
                  Daily
                </button>
              )}
            </div>
          </div>

          <div className="relative">
            <input
              id={`stake-input-${market.id}`}
              type="number"
              inputMode="numeric"
              min={MIN_LOCKIN_ATTN}
              step="1"
              value={displayStakeValue}
              onChange={(e) => {
                setHasEditedStake(true);
                setStakeInput(e.target.value);
                setFeedback(null);
              }}
              className="w-full min-h-[40px] rounded-xl border border-white/15 bg-[#100F12] px-3 pr-14 font-mono text-base md:text-sm font-bold tabular-nums text-[#FAF4EA] placeholder:text-zinc-500 focus:border-[#FEC70A] focus:outline-none"
            />
            <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-[11px] font-bold text-[#FEC70A]">
              ATTN
            </span>
          </div>

          <div className="mt-1.5 grid grid-cols-5 gap-1.5">
            {STAKE_PRESET_AMOUNTS.map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setHasEditedStake(true);
                  setStakeInput(String(preset));
                  setFeedback(null);
                }}
                className={`min-h-[30px] rounded-lg border text-xs font-mono font-semibold tabular-nums cursor-pointer transition-colors ${
                  parsedStake === preset
                    ? 'border-[#FEC70A]/65 bg-[#FEC70A]/15 text-[#FEC70A]'
                    : 'border-white/10 bg-[#100F12] text-zinc-300 hover:border-white/25 hover:text-white'
                }`}
              >
                {preset >= 1000 ? `${preset / 1000}K` : preset}
              </button>
            ))}
            <button
              type="button"
              disabled={!privySession || roundedBalance <= 0}
              onClick={() => {
                setHasEditedStake(true);
                setStakeInput(String(roundedBalance));
                setFeedback(null);
              }}
              className={`min-h-[30px] rounded-lg border text-xs font-mono font-semibold cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                privySession && roundedBalance > 0 && parsedStake === roundedBalance
                  ? 'border-[#FEC70A]/65 bg-[#FEC70A]/15 text-[#FEC70A]'
                  : 'border-white/10 bg-[#100F12] text-zinc-300 hover:border-white/25 hover:text-white'
              }`}
            >
              Max
            </button>
          </div>
        </div>

        {/* Streamlined Call Quote (Blind before play, Live Odds + Sentiment after play) */}
        {isSentimentVisible ? (
          <div className="rounded-xl border border-white/10 bg-[#100F12] px-3 py-2 space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-baseline gap-1.5">
                <span className="text-zinc-400">Odds</span>
                <span className="font-mono font-bold tabular-nums text-[#FEC70A]">
                  {quote.projectedMult.toFixed(2)}x
                </span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-zinc-400">Est. payout</span>
                <span className="font-mono font-bold tabular-nums text-[#F7DBB0]">
                  {formatCoinAmount(quote.projectedPayout, 'CC')}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 border-t border-white/5 pt-1 text-[10px] font-mono tabular-nums">
              <span className="text-zinc-400 font-sans">After play</span>
              <div className="flex items-center gap-2">
                <span className="text-[#FF4BA2]">
                  {market.rivalsMatchup?.leftLabel ?? 'NO'}{' '}
                  {quote.postNoPct.toFixed(1)}%
                </span>
                <span className="text-zinc-600">·</span>
                <span className="text-[#FEC70A]">
                  {market.rivalsMatchup?.rightLabel ?? 'YES'}{' '}
                  {quote.postYesPct.toFixed(1)}%
                </span>
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-xl border border-white/10 bg-[#100F12] px-3 py-2 text-[11px] flex items-center justify-between gap-2">
            <span className="text-zinc-400">
              Blind Call · Crowd split &amp; odds reveal after lockIn
            </span>
            <span className="font-mono font-semibold tabular-nums text-[#F7DBB0] shrink-0">
              {formatCoinAmount(quote.currentTotalPool, 'CC')}
            </span>
          </div>
        )}

        {feedback && (
          <div
            role="status"
            className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
              feedback.type === 'success'
                ? 'border-[#FEC70A]/40 bg-[#FEC70A]/10 text-[#FEC70A]'
                : 'border-[#ED0A2C]/45 bg-[#ED0A2C]/10 text-[#FF5E73]'
            }`}
          >
            <div className="flex items-start gap-2 min-w-0">
              <CheckCircle2
                className="h-3.5 w-3.5 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <span>{feedback.text}</span>
            </div>
            {feedback.type === 'error' &&
              privySession &&
              parsedStake > roundedBalance &&
              roundedBalance > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setHasEditedStake(true);
                    setStakeInput(String(roundedBalance));
                    setFeedback(null);
                  }}
                  className="font-bold text-[#FEC70A] underline cursor-pointer shrink-0"
                >
                  Use {roundedBalance.toLocaleString('en-US')} ATTN
                </button>
              )}
          </div>
        )}

        {!privySession ? (
          <button
            type="button"
            onClick={onOpenPrivyLogin}
            className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-[#FEC70A] px-4 py-2 text-sm font-bold text-black hover:bg-[#FFD646] active:scale-[0.98] transition-all cursor-pointer"
          >
            <LogIn className="h-4 w-4" aria-hidden="true" />
            <span>Sign in to lockIn</span>
          </button>
        ) : (
          <button
            type="submit"
            disabled={market.status !== 'LIVE' || submitting}
            className={`flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.98] ${
              selectedSide === 'YES'
                ? 'bg-[#FEC70A] text-black hover:bg-[#FFD646]'
                : 'bg-[#FF3D96] text-black hover:bg-[#FF63AB]'
            }`}
          >
            <span>
              {market.status === 'SETTLED'
                ? `Settled (${market.outcome})`
                : market.status === 'AWAITING_RESOLVE'
                  ? 'Closed · Awaiting Result'
                  : submitting
                    ? 'Locking in...'
                    : `lockIn ${parsedStake.toLocaleString('en-US')} ATTN on ${getSideDisplayLabel(
                        market,
                        selectedSide
                      )}`}
            </span>
            <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </form>

      {/* Settlement Rule */}
      <p className="border-t border-white/10 pt-2 text-[11px] leading-snug text-zinc-400 line-clamp-2">
        {market.resolutionCriteria}
      </p>
    </div>
  );
}
