'use client';

import {useState} from 'react';
import {ArrowUpRight, LogIn, X} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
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
  STARTING_ATTN_BALANCE,
} from '@/lib/parimutuel';

interface QuickLockInDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  market: AttentionMarket | null;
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

export default function QuickLockInDrawer({
  isOpen,
  onClose,
  market,
  selectedSide,
  onChangeSide,
  attnBalance,
  privySession,
  hasPlayedMarket = false,
  onOpenPrivyLogin,
  onPlaceBid,
  onOpenDailyAttn,
}: QuickLockInDrawerProps) {
  const [stakeInput, setStakeInput] = useState<string>(String(MIN_LOCKIN_ATTN));
  const [hasEditedStake, setHasEditedStake] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  if (!market) return null;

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
      onClose();
      onOpenPrivyLogin();
      return;
    }
    if (market.status === 'AWAITING_RESOLVE') {
      setErrorText('Market closed and awaiting outcome verification.');
      return;
    }
    if (market.status === 'SETTLED') {
      setErrorText('This market is already settled.');
      return;
    }
    if (parsedStake < MIN_LOCKIN_ATTN) {
      setErrorText(`Minimum lockIn is ${MIN_LOCKIN_ATTN} ATTN.`);
      return;
    }
    if (parsedStake > roundedBalance) {
      setErrorText(
        roundedBalance > 0
          ? `${parsedStake.toLocaleString('en-US')} exceeds your ${roundedBalance.toLocaleString('en-US')} ATTN balance.`
          : 'Balance is 0 ATTN. Claim your free daily ATTN drop.'
      );
      return;
    }

    setSubmitting(true);
    setErrorText(null);
    const res = await onPlaceBid(market.id, selectedSide, parsedStake, 'CC');
    setSubmitting(false);

    if (res.ok) {
      onClose();
    } else {
      setErrorText(res.message);
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.14}}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-[2px]"
        >
          <motion.div
            initial={{y: '100%'}}
            animate={{y: 0}}
            exit={{y: '100%'}}
            transition={{type: 'spring', damping: 32, stiffness: 360}}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Quick lockIn amount"
            className="w-full max-w-[440px] rounded-t-3xl border-t border-x border-[#F7DBB0]/15 bg-[#09090B] px-4 pb-6 pt-2.5 shadow-2xl"
          >
            <div
              aria-hidden="true"
              className="mx-auto mb-3 h-1 w-10 rounded-full bg-zinc-700"
            />

            {/* Top Strip: Side Toggle + Free-Play Badge + Close */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-xl bg-[#100F12] p-0.5 border border-white/10">
                <button
                  type="button"
                  onClick={() => onChangeSide('NO')}
                  className={`min-h-[34px] rounded-lg px-2.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    selectedSide === 'NO'
                      ? 'bg-[#FF3D96] text-black'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {market.rivalsMatchup?.leftLabel ?? 'NO'}
                  {isSentimentVisible ? ` ${quote.currentNoMult.toFixed(2)}x` : ''}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSide('YES')}
                  className={`min-h-[34px] rounded-lg px-2.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    selectedSide === 'YES'
                      ? 'bg-[#FEC70A] text-black'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {market.rivalsMatchup?.rightLabel ?? 'YES'}
                  {isSentimentVisible ? ` ${quote.currentYesMult.toFixed(2)}x` : ''}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="rounded-lg border border-[#FEC70A]/35 bg-[#FEC70A]/10 px-2 py-1 font-mono text-[10px] font-bold text-[#FEC70A]">
                  FREE TO PLAY
                </span>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close amount drawer"
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border border-white/10 bg-[#100F12] text-zinc-300"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <form
              onSubmit={handleSubmit}
              noValidate
              className="mt-3.5 space-y-3"
            >
              {/* Amount Presets + Custom Input */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type="number"
                    inputMode="numeric"
                    min={MIN_LOCKIN_ATTN}
                    step="1"
                    value={displayStakeValue}
                    onChange={(e) => {
                      setHasEditedStake(true);
                      setStakeInput(e.target.value);
                      setErrorText(null);
                    }}
                    aria-label="Amount in ATTN"
                    className="w-full min-h-[44px] rounded-xl border border-white/15 bg-[#100F12] px-3.5 pr-16 font-mono text-base font-bold tabular-nums text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-[#FEC70A]">
                    ATTN
                  </span>
                </div>

                <div className="text-right font-mono text-xs tabular-nums shrink-0">
                  <div className="text-zinc-400">
                    Balance {formatCoinAmount(roundedBalance, 'CC')}
                  </div>
                  {isSentimentVisible ? (
                    <div className="font-bold text-[#FEC70A]">
                      {quote.projectedMult.toFixed(2)}x ·{' '}
                      {formatCoinAmount(quote.projectedPayout, 'CC')}
                    </div>
                  ) : (
                    <div className="font-bold text-[#F7DBB0]">
                      Pool {formatCoinAmount(quote.currentTotalPool, 'CC')}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-5 gap-1.5">
                {STAKE_PRESET_AMOUNTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setHasEditedStake(true);
                      setStakeInput(String(preset));
                      setErrorText(null);
                    }}
                    className={`min-h-[36px] rounded-lg border text-xs font-mono font-bold tabular-nums transition-colors cursor-pointer ${
                      parsedStake === preset
                        ? 'border-[#FEC70A]/65 bg-[#FEC70A]/15 text-[#FEC70A]'
                        : 'border-white/10 bg-[#100F12] text-zinc-300 hover:border-white/25'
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
                    setErrorText(null);
                  }}
                  className={`min-h-[36px] rounded-lg border text-xs font-mono font-bold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    privySession && roundedBalance > 0 && parsedStake === roundedBalance
                      ? 'border-[#FEC70A]/65 bg-[#FEC70A]/15 text-[#FEC70A]'
                      : 'border-white/10 bg-[#100F12] text-zinc-300 hover:border-white/25'
                  }`}
                >
                  Max
                </button>
              </div>

              {isSentimentVisible ? (
                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#100F12] px-3 py-1.5 text-[11px] font-mono tabular-nums">
                  <span className="font-sans text-zinc-400">After play</span>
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
              ) : (
                <div className="flex items-center justify-between rounded-xl border border-white/10 bg-[#100F12] px-3 py-1.5 text-[11px] text-zinc-400">
                  <span>Blind Call · Crowd split &amp; odds reveal after lockIn</span>
                </div>
              )}

              {errorText && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#FF5E73]">
                  <span>{errorText}</span>
                  {privySession && parsedStake > roundedBalance && roundedBalance > 0 ? (
                    <button
                      type="button"
                      onClick={() => {
                        setHasEditedStake(true);
                        setStakeInput(String(roundedBalance));
                        setErrorText(null);
                      }}
                      className="font-bold text-[#FEC70A] underline cursor-pointer shrink-0"
                    >
                      Use {roundedBalance.toLocaleString('en-US')} ATTN
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenDailyAttn();
                      }}
                      className="font-bold text-[#FEC70A] underline cursor-pointer shrink-0"
                    >
                      Claim Daily ATTN
                    </button>
                  )}
                </div>
              )}

              {!privySession ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPrivyLogin();
                  }}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#FEC70A] px-4 text-sm font-bold text-black active:scale-[0.98] transition-all cursor-pointer"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>
                    Sign in with social to lockIn (+
                    {STARTING_ATTN_BALANCE.toLocaleString('en-US')} ATTN)
                  </span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={market.status !== 'LIVE' || submitting}
                  className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-all cursor-pointer disabled:opacity-45 active:scale-[0.98] ${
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
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
