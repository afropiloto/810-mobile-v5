'use client';

import {useState} from 'react';
import {ArrowUpRight, CheckCircle2, LogIn} from 'lucide-react';
import {quoteFor} from '@/lib/view/quote';
import type {MarketView, MeView, Side} from '@/lib/view/types';

const PRESETS = ['10', '50', '100', '500'];

export type PlaceStake = (side: Side, amount: string) => Promise<{ok: boolean; message: string}>;

interface StakeFormProps {
  market: MarketView;
  side: Side;
  me: MeView;
  onSignIn: () => void;
  onPlaceStake: PlaceStake;
  /** Called after a successful stake (the mobile sheet closes itself). */
  onPlaced?: () => void;
  variant: 'panel' | 'sheet';
}

/** Amount entry, live quote and submit. Shared by the desktop slip and the mobile sheet. */
export default function StakeForm({market, side, me, onSignIn, onPlaceStake, onPlaced, variant}: StakeFormProps) {
  const [amount, setAmount] = useState('50');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ok: boolean; text: string} | null>(null);

  const quote = quoteFor(market, side, amount, me.signedIn ? BigInt(me.gemsMicro) : undefined);
  const isOpen = market.phase === 'OPEN';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me.signedIn) return onSignIn();
    if (!quote.valid) {
      setFeedback({ok: false, text: quote.error ?? 'Check the amount.'});
      return;
    }
    setSubmitting(true);
    const res = await onPlaceStake(side, amount.trim());
    setSubmitting(false);
    setFeedback({ok: res.ok, text: res.message});
    if (res.ok) onPlaced?.();
  };

  const sideClass =
    side === 'YES' ? 'bg-[#CCFF00] text-zinc-950 hover:bg-[#D9FF33]' : 'bg-[#EF4444] text-zinc-950 hover:bg-[#F87171]';

  return (
    <form onSubmit={submit} className="space-y-3">
      <div>
        {variant === 'panel' && (
          <label htmlFor={`stake-${market.id}`} className="block text-xs font-medium text-zinc-400 mb-1.5">
            lockIn stake (Gems)
          </label>
        )}
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <input
              id={`stake-${market.id}`}
              inputMode="decimal"
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setFeedback(null);
              }}
              aria-label="Amount in Gems"
              className="w-full min-h-[46px] rounded-xl border border-white/15 bg-zinc-900 px-3.5 pr-16 font-mono text-base font-bold tabular-nums text-zinc-50 focus:border-[#CCFF00] focus:outline-none"
            />
            <span className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 font-mono text-xs font-bold text-zinc-400">
              Gems
            </span>
          </div>
          {variant === 'sheet' && (
            <div className="text-right font-mono text-xs tabular-nums shrink-0">
              <div className="text-zinc-400">Bal {me.gemsDisplay}</div>
              <div className="font-bold text-[#CCFF00]">Est. {quote.estPayoutDisplay}</div>
            </div>
          )}
        </div>

        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => {
                setAmount(p);
                setFeedback(null);
              }}
              className={`min-h-[36px] rounded-lg border text-xs font-mono font-semibold tabular-nums transition-colors cursor-pointer ${
                amount === p
                  ? 'border-[#CCFF00]/60 bg-[#CCFF00]/15 text-[#CCFF00]'
                  : 'border-white/10 bg-zinc-900 text-zinc-300 hover:border-white/25 hover:text-white'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {variant === 'panel' && (
        <div className="space-y-2 rounded-xl border border-white/10 bg-zinc-900/70 p-3.5 text-xs">
          <Row label="Available" value={`${me.gemsDisplay} Gems`} />
          <Row label="Pool after your stake" value={`${quote.poolAfterDisplay} Gems`} />
          <Row label="Multiplier after fees" value={quote.multiplier ? `${quote.multiplier}x` : '—'} accent />
          <Row label="Fees if you win" value={`${quote.feesDisplay} Gems`} />
          <div className="border-t border-white/10 pt-2 flex items-center justify-between">
            <span className="font-medium text-zinc-300">Est. payout</span>
            <span className="font-mono text-sm font-bold tabular-nums text-white">{quote.estPayoutDisplay} Gems</span>
          </div>
          <p className="text-[11px] leading-relaxed text-zinc-500">
            {quote.awaitingCounterparty
              ? 'Nobody is on the other side yet. If that is still true at close, your stake is refunded in full.'
              : 'Estimate only: the payout moves with every stake until the market closes.'}
          </p>
        </div>
      )}

      {feedback && (
        <div
          role="status"
          className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium ${
            feedback.ok
              ? 'border-[#CCFF00]/40 bg-[#CCFF00]/10 text-[#CCFF00]'
              : 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#EF4444]'
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{feedback.text}</span>
        </div>
      )}

      {!me.signedIn ? (
        <button
          type="button"
          onClick={onSignIn}
          className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#CCFF00] px-4 py-3 text-sm font-bold text-zinc-950 hover:bg-[#D9FF33] active:scale-[0.98] transition-all cursor-pointer"
        >
          <LogIn className="h-4 w-4" aria-hidden="true" />
          <span>Sign in to lockIn</span>
        </button>
      ) : (
        <button
          type="submit"
          disabled={!isOpen || submitting}
          className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.98] ${sideClass}`}
        >
          <span>
            {!isOpen ? 'Market closed' : submitting ? 'Locking in...' : `lockIn ${quote.stakeDisplay} Gems on ${side}`}
          </span>
          <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </form>
  );
}

function Row({label, value, accent = false}: {label: string; value: string; accent?: boolean}) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-zinc-400">{label}</span>
      <span className={`font-mono font-semibold tabular-nums ${accent ? 'font-bold text-[#CCFF00]' : 'text-zinc-100'}`}>
        {value}
      </span>
    </div>
  );
}
