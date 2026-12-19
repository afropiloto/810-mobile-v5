'use client';

import {useState, useSyncExternalStore} from 'react';
import Link from 'next/link';
import {
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Gift,
  HeartHandshake,
  Sparkles,
  X,
} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import type {AttentionMarket} from '@/lib/parimutuel';
import {formatCoinAmount} from '@/lib/parimutuel';
import {SpectrumRule} from './BrandWordmark';
import CustomSelect, {type SelectOption} from './CustomSelect';

const DONATION_CAUSES = [
  'NIL Youth Sports Fund',
  'Girls Flag Football Foundation',
  'Community Wellness & Recovery Access',
  'Independent Creators Microgrant',
  'Local Youth Athletics & Scholarships',
];

const CAUSE_OPTIONS: SelectOption[] = DONATION_CAUSES.map((cause) => ({
  value: cause,
  label: cause,
}));

type ClaimTab = 'claim' | 'donate' | 'share';

interface CreatorClaimModalProps {
  market: AttentionMarket | null;
  isOpen: boolean;
  onClose: () => void;
  onCreatorAction: (
    marketId: string,
    action: 'notify' | 'claim' | 'donate',
    options?: {recipientHandle?: string; donatedCause?: string}
  ) => Promise<{ok: boolean; error?: string}>;
}

const emptySubscribe = () => () => {};

export default function CreatorClaimModal({
  market,
  isOpen,
  onClose,
  onCreatorAction,
}: CreatorClaimModalProps) {
  const [activeTab, setActiveTab] = useState<ClaimTab>('claim');
  const [recipientHandle, setRecipientHandle] = useState('');
  const [selectedCause, setSelectedCause] = useState(DONATION_CAUSES[0]);
  const [customCause, setCustomCause] = useState('');
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const origin = useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => ''
  );

  if (!market) return null;

  const hasPrivateToken = Boolean(market.creatorPool.claimToken);
  const claimPath = hasPrivateToken
    ? `/claim/${market.creatorPool.claimToken}`
    : `/claim/${market.id}`;
  const fullClaimUrl = origin ? `${origin}${claimPath}` : claimPath;

  const effectiveHandle = recipientHandle.trim() || market.handle;
  const effectiveCause = customCause.trim() || selectedCause;

  const handleCopy = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(fullClaimUrl).catch(() => {});
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const runAction = async (action: 'notify' | 'claim' | 'donate') => {
    setSubmitting(true);
    setErrorText(null);
    const res = await onCreatorAction(market.id, action, {
      recipientHandle: effectiveHandle,
      donatedCause: effectiveCause,
    });
    setSubmitting(false);
    if (!res.ok) {
      setErrorText(res.error || 'Could not update creator pool.');
    }
  };

  const {claimStatus, ccAmount, donatedCause, recipientHandle: claimedTo} =
    market.creatorPool;

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          initial={{opacity: 0}}
          animate={{opacity: 1}}
          exit={{opacity: 0}}
          transition={{duration: 0.14}}
          onClick={onClose}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px] p-0 sm:p-4"
        >
          <motion.div
            initial={{y: '100%'}}
            animate={{y: 0}}
            exit={{y: '100%'}}
            transition={{type: 'spring', damping: 32, stiffness: 380}}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label={`Creator pool for ${market.handle}`}
            className="relative w-full sm:max-w-md overflow-hidden rounded-t-3xl sm:rounded-3xl border-t sm:border border-[#F7DBB0]/15 bg-[#09090B]/95 backdrop-blur-xl px-4 pb-6 pt-2.5 sm:p-5 shadow-2xl"
          >
            <SpectrumRule className="absolute inset-x-0 top-0 opacity-85" />
            <div
              aria-hidden="true"
              className="mx-auto mb-3 mt-1 h-1 w-10 rounded-full bg-zinc-700 sm:hidden"
            />

            {/* Header */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#FEC70A]/15 text-[#FEC70A]">
                  <Gift className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="font-display text-sm font-bold text-[#F7DBB0] truncate">
                    {market.creatorName} Pool
                  </h2>
                  <p className="text-[11px] text-zinc-400 truncate">
                    {market.handle} · 5% creator pool
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close creator pool drawer"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#100F12] text-zinc-300 hover:border-[#F7DBB0]/30 hover:text-[#FAF4EA] cursor-pointer"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            {/* Pool Balance Banner */}
            <div className="mt-3.5 rounded-2xl border border-[#FEC70A]/25 bg-[#100F12] px-4 py-3">
              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span>Accrued Creator Pool</span>
                <span
                  className={`font-mono font-bold ${
                    claimStatus === 'UNCLAIMED'
                      ? 'text-[#FEC70A]'
                      : claimStatus === 'DONATED'
                        ? 'text-[#FF4BA2]'
                        : 'text-[#F7DBB0]'
                  }`}
                >
                  {claimStatus}
                </span>
              </div>
              <div className="mt-1 font-mono tabular-nums">
                <span className="text-xl font-bold text-[#FEC70A]">
                  {formatCoinAmount(ccAmount, 'CC')}
                </span>
              </div>
            </div>

            {/* Already Claimed / Donated State */}
            {claimStatus !== 'UNCLAIMED' ? (
              <div className="mt-3.5 space-y-3">
                <div className="rounded-2xl border border-[#FEC70A]/35 bg-[#FEC70A]/10 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#FEC70A]">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {claimStatus === 'CLAIMED'
                        ? `Claimed by ${claimedTo || market.handle}`
                        : `Donated to ${donatedCause}`}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300">
                    {claimStatus === 'CLAIMED'
                      ? 'Creator pool rewards have been credited to the verified 810 account.'
                      : '100% of this creator pool has been directed to the selected community cause.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#100F12] px-3.5 text-xs font-bold text-[#FAF4EA] hover:border-[#FEC70A] cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="h-4 w-4 text-[#FEC70A]" aria-hidden="true" />
                      <span>Copied Receipt Link</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" aria-hidden="true" />
                      <span>Copy Creator Receipt Link</span>
                    </>
                  )}
                </button>
              </div>
            ) : (
              <>
                {/* Segmented Action Tabs: Claim | Donate | Link & Notify */}
                <div className="mt-3.5 grid grid-cols-3 gap-1 rounded-xl bg-[#100F12] p-1 border border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('claim');
                      setErrorText(null);
                    }}
                    className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold transition-colors cursor-pointer ${
                      activeTab === 'claim'
                        ? 'bg-[#FEC70A] text-black'
                        : 'text-zinc-400 hover:text-[#FAF4EA]'
                    }`}
                  >
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Claim</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('donate');
                      setErrorText(null);
                    }}
                    className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold transition-colors cursor-pointer ${
                      activeTab === 'donate'
                        ? 'bg-[#FF3D96] text-black'
                        : 'text-zinc-400 hover:text-[#FAF4EA]'
                    }`}
                  >
                    <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Donate</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setActiveTab('share');
                      setErrorText(null);
                    }}
                    className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold transition-colors cursor-pointer ${
                      activeTab === 'share'
                        ? 'bg-[#F7DBB0] text-black'
                        : 'text-zinc-400 hover:text-[#FAF4EA]'
                    }`}
                  >
                    <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Notify</span>
                  </button>
                </div>

                {/* Tab 1: Claim Directly to Creator Handle */}
                {activeTab === 'claim' && (
                  <div className="mt-3.5 space-y-3">
                    <div>
                      <label
                        htmlFor="modal-claim-handle"
                        className="block text-[11px] font-medium text-zinc-400 mb-1"
                      >
                        Creator social handle
                      </label>
                      <input
                        id="modal-claim-handle"
                        type="text"
                        value={recipientHandle}
                        onChange={(e) => setRecipientHandle(e.target.value)}
                        placeholder={market.handle}
                        className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#100F12] px-3.5 text-base md:text-sm text-[#FAF4EA] placeholder:text-zinc-500 focus:border-[#FEC70A] focus:outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void runAction('claim')}
                      className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#FEC70A] px-4 text-sm font-bold text-black hover:bg-[#FFD646] active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer"
                    >
                      <Sparkles className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {submitting
                          ? 'Claiming Pool...'
                          : `Claim Pool as ${effectiveHandle}`}
                      </span>
                    </button>
                  </div>
                )}

                {/* Tab 2: Donate Pool to Cause */}
                {activeTab === 'donate' && (
                  <div className="mt-3.5 space-y-3">
                    <div>
                      <span className="block text-[11px] font-medium text-zinc-400 mb-1">
                        Select cause or foundation
                      </span>
                      <CustomSelect
                        ariaLabel="Select donation cause"
                        value={selectedCause}
                        options={CAUSE_OPTIONS}
                        onChange={(val) => {
                          setSelectedCause(val);
                          setCustomCause('');
                        }}
                        size="md"
                        fullWidth
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="modal-custom-cause"
                        className="block text-[11px] font-medium text-zinc-400 mb-1"
                      >
                        Or enter custom charity / community fund (optional)
                      </label>
                      <input
                        id="modal-custom-cause"
                        type="text"
                        value={customCause}
                        onChange={(e) => setCustomCause(e.target.value)}
                        placeholder="e.g. Local Youth Track Club"
                        className="min-h-[40px] w-full rounded-xl border border-white/15 bg-[#100F12] px-3.5 text-base md:text-xs text-[#FAF4EA] placeholder:text-zinc-500 focus:border-[#FF3D96] focus:outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => void runAction('donate')}
                      className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#FF3D96] px-4 text-sm font-bold text-black hover:bg-[#FF63AB] active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer"
                    >
                      <HeartHandshake className="h-4 w-4" aria-hidden="true" />
                      <span className="truncate">
                        {submitting
                          ? 'Donating Pool...'
                          : `Donate to ${effectiveCause}`}
                      </span>
                    </button>
                  </div>
                )}

                {/* Tab 3: Copy Link & Notify Creator */}
                {activeTab === 'share' && (
                  <div className="mt-3.5 space-y-3">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        readOnly
                        value={fullClaimUrl}
                        aria-label="Creator claim URL"
                        className="min-h-[42px] flex-1 rounded-xl border border-white/15 bg-[#100F12] px-3 font-mono text-xs text-zinc-200 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleCopy}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#100F12] px-3.5 text-xs font-bold text-[#FAF4EA] hover:border-[#FEC70A] cursor-pointer whitespace-nowrap"
                      >
                        {copied ? (
                          <>
                            <Check
                              className="h-4 w-4 text-[#FEC70A]"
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

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        disabled={market.creatorPool.notified || submitting}
                        onClick={() => void runAction('notify')}
                        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#FEC70A] px-3 text-xs font-bold text-black hover:bg-[#FFD646] disabled:opacity-50 cursor-pointer"
                      >
                        <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          {market.creatorPool.notified
                            ? 'Notified'
                            : 'Ping Creator'}
                        </span>
                      </button>

                      <Link
                        href={claimPath}
                        onClick={onClose}
                        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#100F12] px-3 text-xs font-bold text-[#FAF4EA] hover:border-[#F7DBB0]/35 whitespace-nowrap"
                      >
                        <span>Full Page</span>
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                )}

                {errorText && (
                  <p className="mt-2.5 text-xs font-medium text-[#FF5E73]">
                    {errorText}
                  </p>
                )}
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
