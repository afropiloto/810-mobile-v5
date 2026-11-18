'use client';

import {useState} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Gift,
  HeartHandshake,
  Sparkles,
} from 'lucide-react';
import type {AttentionMarket} from '@/lib/parimutuel';
import {formatCoinAmount} from '@/lib/parimutuel';

const DONATION_CAUSES = [
  'NIL Youth Sports Fund',
  'Girls Flag Football Foundation',
  'Community Wellness & Recovery Access',
  'Independent Creators Microgrant',
];

interface CreatorClaimPageClientProps {
  initialMarket: AttentionMarket;
}

export default function CreatorClaimPageClient({
  initialMarket,
}: CreatorClaimPageClientProps) {
  const [market, setMarket] = useState<AttentionMarket>(initialMarket);
  const [recipientHandle, setRecipientHandle] = useState(initialMarket.handle);
  const [selectedCause, setSelectedCause] = useState(DONATION_CAUSES[0]);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const handleAction = async (action: 'claim' | 'donate') => {
    setSubmitting(true);
    setErrorText(null);
    try {
      const res = await fetch('/api/creator-claim', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          marketId: market.id,
          action,
          recipientHandle: recipientHandle.trim() || market.handle,
          donatedCause: selectedCause,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        setErrorText(data.error || 'Could not process creator pool action.');
      } else {
        setMarket(data.market);
      }
    } catch {
      setErrorText('Network error while connecting to 810.');
    } finally {
      setSubmitting(false);
    }
  };

  const {
    claimStatus,
    scAmount,
    ccAmount,
    donatedCause,
    recipientHandle: claimedTo,
  } = market.creatorPool;

  return (
    <main className="min-h-dvh bg-zinc-950 text-zinc-50 px-4 py-8 flex flex-col items-center justify-center">
      <div className="w-full max-w-lg space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-2 text-sm font-medium text-zinc-400 hover:text-zinc-100"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to 810</span>
          </Link>
          <Image
            src="/assets/aistudio/Screenshot_2026-11-18_at_16.44.04_3701c22c.png"
            alt="810"
            width={688}
            height={274}
            referrerPolicy="no-referrer"
            className="h-6 w-auto object-contain mix-blend-lighten"
          />
        </div>

        <section className="rounded-3xl border border-white/10 bg-zinc-900/60 p-6 space-y-5">
          <div className="space-y-1.5 border-b border-white/10 pb-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Creator Pool Claim</span>
              <span className="font-mono text-zinc-300">{market.handle}</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-zinc-50 [text-wrap:balance]">
              {market.creatorName}’s Attention Pool
            </h1>
            <p className="text-xs leading-relaxed text-zinc-400">
              {market.question}
            </p>
          </div>

          <div className="rounded-2xl border border-[#CCFF00]/30 bg-zinc-950 p-5">
            <span className="text-xs font-medium text-zinc-400">
              Available Creator Pool
            </span>
            <div className="mt-2 flex flex-wrap items-baseline gap-3 font-mono tabular-nums">
              <span className="text-3xl font-bold text-[#CCFF00]">
                {formatCoinAmount(scAmount, 'SC')}
              </span>
              <span className="text-base font-bold text-amber-400">
                + {formatCoinAmount(ccAmount, 'CC')}
              </span>
            </div>
          </div>

          {claimStatus !== 'UNCLAIMED' ? (
            <div className="rounded-2xl border border-[#CCFF00]/40 bg-[#CCFF00]/10 p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#CCFF00]">
                <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                <span>
                  {claimStatus === 'CLAIMED'
                    ? `Claimed by ${claimedTo || market.handle}`
                    : `Donated to ${donatedCause}`}
                </span>
              </div>
              <p className="text-xs text-zinc-300">
                {claimStatus === 'CLAIMED'
                  ? 'Creator pool credited to the verified 810 social account.'
                  : '100% of the creator pool has been directed to the selected cause.'}
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {/* Option 1: Claim to 810 Social Account */}
              <div className="space-y-2.5">
                <label
                  htmlFor="claim-handle"
                  className="block text-xs font-medium text-zinc-400"
                >
                  Verify creator social handle
                </label>
                <input
                  id="claim-handle"
                  type="text"
                  value={recipientHandle}
                  onChange={(e) => setRecipientHandle(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-zinc-950 px-3.5 text-sm text-zinc-100 focus:border-[#CCFF00] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleAction('claim')}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#CCFF00] px-4 text-sm font-bold text-zinc-950 hover:bg-[#D9FF33] disabled:opacity-50 cursor-pointer"
                >
                  <Sparkles className="h-4 w-4" aria-hidden="true" />
                  <span>Claim Pool to 810 Account</span>
                </button>
              </div>

              <div className="relative flex items-center">
                <div className="flex-grow border-t border-white/10" />
                <span className="mx-3 text-xs text-zinc-500">or donate</span>
                <div className="flex-grow border-t border-white/10" />
              </div>

              {/* Option 2: Donate Creator Pool */}
              <div className="space-y-2.5">
                <label
                  htmlFor="donation-cause"
                  className="block text-xs font-medium text-zinc-400"
                >
                  Donate creator pool to a cause
                </label>
                <select
                  id="donation-cause"
                  value={selectedCause}
                  onChange={(e) => setSelectedCause(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-zinc-950 px-3 text-sm text-zinc-100 focus:border-[#CCFF00] focus:outline-none"
                >
                  {DONATION_CAUSES.map((cause) => (
                    <option key={cause} value={cause}>
                      {cause}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleAction('donate')}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-zinc-950 px-4 text-sm font-bold text-zinc-100 hover:border-[#CCFF00] hover:text-[#CCFF00] disabled:opacity-50 cursor-pointer"
                >
                  <HeartHandshake className="h-4 w-4" aria-hidden="true" />
                  <span>Donate Creator Pool</span>
                </button>
              </div>
            </div>
          )}

          {errorText && (
            <p className="text-xs font-medium text-[#EF4444]">{errorText}</p>
          )}

          <div className="flex items-center gap-2 border-t border-white/10 pt-3 text-[11px] text-zinc-500">
            <Gift className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              810 Creator Pool Claim Link · Token {market.creatorPool.claimToken}
            </span>
          </div>
        </section>
      </div>
    </main>
  );
}
