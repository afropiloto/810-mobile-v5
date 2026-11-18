'use client';

import {useState} from 'react';
import Link from 'next/link';
import {
  BellRing,
  Check,
  Copy,
  ExternalLink,
  Gift,
  HeartHandshake,
  X,
} from 'lucide-react';
import type {AttentionMarket} from '@/lib/parimutuel';
import {formatCoinAmount} from '@/lib/parimutuel';

interface CreatorClaimModalProps {
  market: AttentionMarket | null;
  isOpen: boolean;
  onClose: () => void;
  onNotifyCreator: (marketId: string) => Promise<void>;
}

export default function CreatorClaimModal({
  market,
  isOpen,
  onClose,
  onNotifyCreator,
}: CreatorClaimModalProps) {
  const [copied, setCopied] = useState(false);
  const [notifying, setNotifying] = useState(false);

  if (!isOpen || !market) return null;

  const claimPath = `/claim/${market.creatorPool.claimToken}`;
  const fullClaimUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${claimPath}`
      : claimPath;

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(fullClaimUrl).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleNotify = async () => {
    setNotifying(true);
    await onNotifyCreator(market.id);
    setNotifying(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Creator pool claim link for ${market.handle}`}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 backdrop-blur-sm p-0 sm:p-4"
    >
      <div className="w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl border border-white/10 bg-zinc-950 p-5 sm:p-6 shadow-2xl">
        <div
          aria-hidden="true"
          className="mx-auto mb-4 h-1.5 w-10 rounded-full bg-zinc-700 sm:hidden"
        />

        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 className="font-display text-lg font-bold text-zinc-50">
              Creator Pool Claim Link
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Notify {market.handle} to claim or donate their pool
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close creator claim modal"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-white/10 bg-zinc-900 text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          {/* Creator Pool Summary */}
          <div className="rounded-2xl border border-white/10 bg-zinc-900/70 p-4">
            <div className="flex items-center justify-between text-xs text-zinc-400">
              <span>Accrued for {market.handle}</span>
              <span className="font-semibold text-[#CCFF00]">
                {market.creatorPool.claimStatus}
              </span>
            </div>
            <div className="mt-2 flex items-baseline gap-3 font-mono tabular-nums">
              <span className="text-2xl font-bold text-white">
                {formatCoinAmount(market.creatorPool.scAmount, 'SC')}
              </span>
              <span className="text-sm font-semibold text-amber-400">
                + {formatCoinAmount(market.creatorPool.ccAmount, 'CC')}
              </span>
            </div>
            {market.creatorPool.donatedCause && (
              <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-zinc-300">
                <HeartHandshake
                  className="h-3.5 w-3.5 text-[#CCFF00]"
                  aria-hidden="true"
                />
                <span>Donated to {market.creatorPool.donatedCause}</span>
              </p>
            )}
          </div>

          {/* Copyable Claim Link */}
          <div>
            <span className="block text-xs font-medium text-zinc-400 mb-1.5">
              Shareable claim link
            </span>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                value={fullClaimUrl}
                aria-label="Creator claim URL"
                className="min-h-[44px] flex-1 rounded-xl border border-white/15 bg-zinc-900 px-3 font-mono text-xs text-zinc-200 focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-white/15 bg-zinc-900 px-3.5 text-xs font-bold text-zinc-100 hover:border-[#CCFF00] cursor-pointer whitespace-nowrap"
              >
                {copied ? (
                  <>
                    <Check
                      className="h-4 w-4 text-[#CCFF00]"
                      aria-hidden="true"
                    />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Actions: Notify Creator + Open Claim Page */}
          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              onClick={handleNotify}
              disabled={market.creatorPool.notified || notifying}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-zinc-900 px-3 text-xs font-bold text-zinc-100 hover:border-[#CCFF00] disabled:opacity-60 cursor-pointer"
            >
              <BellRing className="h-4 w-4 text-[#CCFF00]" aria-hidden="true" />
              <span>
                {market.creatorPool.notified
                  ? 'Notified'
                  : notifying
                    ? 'Sending...'
                    : 'Notify Creator'}
              </span>
            </button>

            <Link
              href={claimPath}
              onClick={onClose}
              className="flex min-h-[46px] items-center justify-center gap-2 rounded-xl bg-[#CCFF00] px-3 text-xs font-bold text-zinc-950 hover:bg-[#D9FF33] transition-colors whitespace-nowrap"
            >
              <Gift className="h-4 w-4" aria-hidden="true" />
              <span>Open Claim Link</span>
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
