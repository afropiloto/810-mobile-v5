'use client';

import {useState} from 'react';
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
import BrandWordmark, {SpectrumRule} from './BrandWordmark';
import CustomSelect, {type SelectOption} from './CustomSelect';

const DONATION_CAUSES = [
  'NIL Youth Sports Fund',
  'Girls Flag Football Foundation',
  'Community Wellness & Recovery Access',
  'Independent Creators Microgrant',
];

const CAUSE_OPTIONS: SelectOption[] = DONATION_CAUSES.map((cause) => ({
  value: cause,
  label: cause,
}));

interface CreatorClaimPageClientProps {
  initialMarket: AttentionMarket;
  claimToken?: string;
}

export default function CreatorClaimPageClient({
  initialMarket,
  claimToken,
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
          ...(claimToken ? {claimToken} : {}),
          recipientHandle: recipientHandle.trim() || market.handle,
          donatedCause: selectedCause,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (res.status === 401) {
          setErrorText(
            'Sign in with your social account on 810 first, then return to claim or donate this creator pool.'
          );
        } else {
          setErrorText(data.error || 'Could not process creator pool action.');
        }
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
    ccAmount,
    donatedCause,
    recipientHandle: claimedTo,
  } = market.creatorPool;

  return (
    <main className="min-h-dvh bg-black text-[#FAF4EA] px-4 py-8 flex flex-col items-center justify-center">
      <div className="w-full max-w-lg space-y-6">
        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-2 text-sm font-medium text-zinc-400 hover:text-[#F7DBB0]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to 810</span>
          </Link>
          <BrandWordmark size="sm" priority />
        </div>

        <section className="relative overflow-hidden rounded-3xl border border-[#F7DBB0]/15 bg-[#09090B] p-6 space-y-5 shadow-2xl">
          <SpectrumRule className="absolute inset-x-0 top-0 opacity-85" />
          <div className="space-y-1.5 border-b border-white/10 pb-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Creator Pool Claim</span>
              <span className="font-mono text-zinc-300">{market.handle}</span>
            </div>
            <h1 className="font-display text-2xl font-bold text-[#F7DBB0] [text-wrap:balance]">
              {market.creatorName}’s Attention Pool
            </h1>
            <p className="text-xs leading-relaxed text-zinc-400">
              {market.question}
            </p>
          </div>

          <div className="rounded-2xl border border-[#FEC70A]/30 bg-[#100F12] p-5">
            <span className="text-xs font-medium text-zinc-400">
              Available Creator Pool
            </span>
            <div className="mt-2 font-mono tabular-nums">
              <span className="text-3xl font-bold text-[#FEC70A]">
                {formatCoinAmount(ccAmount, 'CC')}
              </span>
            </div>
          </div>

          {claimStatus !== 'UNCLAIMED' ? (
            <div className="rounded-2xl border border-[#FEC70A]/40 bg-[#FEC70A]/10 p-4 space-y-2">
              <div className="flex items-center gap-2 text-sm font-bold text-[#FEC70A]">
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
                  className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#100F12] px-3.5 text-sm text-[#FAF4EA] focus:border-[#FEC70A] focus:outline-none"
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleAction('claim')}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#FEC70A] px-4 text-sm font-bold text-black hover:bg-[#FFD646] disabled:opacity-50 cursor-pointer"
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
                <CustomSelect
                  id="donation-cause"
                  ariaLabel="Donate creator pool to a cause"
                  value={selectedCause}
                  options={CAUSE_OPTIONS}
                  onChange={setSelectedCause}
                  size="lg"
                  fullWidth
                />
                <button
                  type="button"
                  disabled={submitting}
                  onClick={() => handleAction('donate')}
                  className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#100F12] px-4 text-sm font-bold text-[#FAF4EA] hover:border-[#FF3D96] hover:text-[#FF4BA2] disabled:opacity-50 cursor-pointer"
                >
                  <HeartHandshake className="h-4 w-4" aria-hidden="true" />
                  <span>Donate Creator Pool</span>
                </button>
              </div>
            </div>
          )}

          {errorText && (
            <p className="text-xs font-medium text-[#FF5E73]">{errorText}</p>
          )}

          <div className="flex items-center gap-2 border-t border-white/10 pt-3 text-[11px] text-zinc-500">
            <Gift className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {claimToken
                ? 'Verified private creator pool claim link'
                : 'Public creator pool summary · Claiming requires the creator’s private link or admin verification'}
            </span>
          </div>
        </section>
      </div>
    </main>
  );
}
