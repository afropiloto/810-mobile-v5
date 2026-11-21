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
  getCoinTicker,
} from '@/lib/parimutuel';

interface QuickLockInDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  market: AttentionMarket | null;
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
  onOpenFreeAmoe: () => void;
}

const QUICK_AMOUNTS: Record<CoinType, number[]> = {
  SC: [1, 5, 10, 25],
  CC: [500, 2500, 5000, 10000],
};

export default function QuickLockInDrawer({
  isOpen,
  onClose,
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
  onOpenFreeAmoe,
}: QuickLockInDrawerProps) {
  const [stakeByCoin, setStakeByCoin] = useState<Record<CoinType, string>>({
    SC: '5',
    CC: '5000',
  });
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  if (!market) return null;

  const stakeInput = stakeByCoin[activeCoin];
  const setStakeInput = (val: string) => {
    setStakeByCoin((prev) => ({...prev, [activeCoin]: val}));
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

  const handleCoinSwitch = (coin: CoinType) => {
    onChangeCoin(coin);
    setErrorText(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!privySession) {
      onClose();
      onOpenPrivyLogin();
      return;
    }
    if (market.status === 'SETTLED') {
      setErrorText('This market is already settled.');
      return;
    }
    if (parsedStake <= 0) {
      setErrorText('Enter an amount above zero.');
      return;
    }
    if (parsedStake > availableBalance) {
      setErrorText(`Not enough ${getCoinTicker(activeCoin)}.`);
      return;
    }

    setSubmitting(true);
    setErrorText(null);
    const res = await onPlaceBid(
      market.id,
      selectedSide,
      parsedStake,
      activeCoin
    );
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
            className="w-full max-w-[480px] rounded-t-3xl pb-[env(safe-area-inset-bottom)] border-t border-x border-white/15 bg-zinc-950 px-4 pb-6 pt-2.5 shadow-2xl"
          >
            <div
              aria-hidden="true"
              className="mx-auto mb-3 h-1 w-10 rounded-full bg-zinc-700"
            />

            {/* Top Strip: Side Toggle + Coin Toggle + Close */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1 rounded-xl bg-zinc-900 p-0.5 border border-white/10">
                <button
                  type="button"
                  onClick={() => onChangeSide('NO')}
                  className={`min-h-[34px] rounded-lg px-2.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    selectedSide === 'NO'
                      ? 'bg-[#FF2E93] text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {market.rivalsMatchup?.leftLabel ?? 'NO'}{' '}
                  {quote.currentNoMult > 0 ? `${quote.currentNoMult.toFixed(2)}x` : '—'}
                </button>
                <button
                  type="button"
                  onClick={() => onChangeSide('YES')}
                  className={`min-h-[34px] rounded-lg px-2.5 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                    selectedSide === 'YES'
                      ? 'bg-[#CCFF00] text-zinc-950'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {market.rivalsMatchup?.rightLabel ?? 'YES'}{' '}
                  {quote.currentYesMult > 0 ? `${quote.currentYesMult.toFixed(2)}x` : '—'}
                </button>
              </div>

              <div className="flex items-center gap-1.5">
                <div className="flex items-center rounded-xl bg-zinc-900 p-0.5 border border-white/10">
                  <button
                    type="button"
                    onClick={() => handleCoinSwitch('SC')}
                    className={`min-h-[34px] rounded-lg px-2.5 text-xs font-mono font-bold transition-colors cursor-pointer ${
                      activeCoin === 'SC'
                        ? 'bg-[#CCFF00] text-zinc-950'
                        : 'text-zinc-400'
                    }`}
                  >
                    ATTN
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCoinSwitch('CC')}
                    className={`min-h-[34px] rounded-lg px-2.5 text-xs font-mono font-bold transition-colors cursor-pointer ${
                      activeCoin === 'CC'
                        ? 'bg-amber-400 text-zinc-950'
                        : 'text-zinc-400'
                    }`}
                  >
                    AURA
                  </button>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close amount drawer"
                  className="flex min-h-[36px] min-w-[36px] items-center justify-center rounded-xl border border-white/10 bg-zinc-900 text-zinc-300"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} noValidate className="mt-3.5 space-y-3">
              {/* Amount Presets + Custom Input */}
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <input
                    type="number"
                    inputMode={activeCoin === 'SC' ? 'decimal' : 'numeric'}
                    min="1"
                    step={activeCoin === 'SC' ? 'any' : '1'}
                    value={stakeInput}
                    onChange={(e) => {
                      setStakeInput(e.target.value);
                      setErrorText(null);
                    }}
                    aria-label={`Amount in ${getCoinTicker(activeCoin)}`}
                    className="w-full min-h-[44px] rounded-xl border border-white/15 bg-zinc-900 px-3.5 pr-16 font-mono text-base font-bold tabular-nums text-zinc-50 focus:border-[#CCFF00] focus:outline-none"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-zinc-400">
                    {getCoinTicker(activeCoin)}
                  </span>
                </div>

                <div className="text-right font-mono text-xs tabular-nums shrink-0">
                  <div className="text-zinc-400">
                    Bal {formatCoinAmount(availableBalance, activeCoin)}
                  </div>
                  <div className="font-bold text-[#CCFF00]">
                    Est. {formatCoinAmount(quote.projectedPayout, activeCoin)}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {QUICK_AMOUNTS[activeCoin].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => {
                      setStakeInput(String(preset));
                      setErrorText(null);
                    }}
                    className={`min-h-[36px] rounded-lg border text-xs font-mono font-bold tabular-nums transition-colors cursor-pointer ${
                      parsedStake === preset
                        ? 'border-[#CCFF00]/60 bg-[#CCFF00]/15 text-[#CCFF00]'
                        : 'border-white/10 bg-zinc-900 text-zinc-300 hover:border-white/25'
                    }`}
                  >
                    {preset >= 1000 ? `${preset / 1000}K` : preset}
                  </button>
                ))}
              </div>

              {errorText && (
                <div className="flex items-center justify-between text-xs font-medium text-[#EF4444]">
                  <span>{errorText}</span>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenFreeAmoe();
                    }}
                    className="font-bold text-[#CCFF00] underline cursor-pointer"
                  >
                    Daily &amp; Packs
                  </button>
                </div>
              )}

              {!privySession ? (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onOpenPrivyLogin();
                  }}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#CCFF00] px-4 text-sm font-bold text-zinc-950 active:scale-[0.98] transition-all cursor-pointer"
                >
                  <LogIn className="h-4 w-4" aria-hidden="true" />
                  <span>Sign in to lockIn</span>
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={market.status === 'SETTLED' || submitting}
                  className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-bold transition-all cursor-pointer disabled:opacity-45 active:scale-[0.98] ${
                    selectedSide === 'YES'
                      ? 'bg-[#CCFF00] text-zinc-950 hover:bg-[#D9FF33]'
                      : 'bg-[#FF2E93] text-zinc-950 hover:bg-[#FF5CA8]'
                  }`}
                >
                  <span>
                    {submitting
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
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
