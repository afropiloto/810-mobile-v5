'use client';

import {useEffect, useState, useSyncExternalStore} from 'react';
import Link from 'next/link';
import {
  BellRing,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Gift,
  Heart,
  HeartHandshake,
  Lock,
  LogIn,
  Share2,
  Sparkles,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {getCreatorSocialUrl, safeExternalUrl} from '@/lib/market-filters';
import type {AttentionMarket} from '@/lib/parimutuel';
import {
  AMPLIFY_REWARD_ATTN,
  AMPLIFY_REWARD_XP,
  FOLLOW_REWARD_XP,
  formatCoinAmount,
  LIKE_REWARD_XP,
  POST_CLICK_REWARD_XP,
  SHARE_REWARD_XP,
} from '@/lib/parimutuel';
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

type ClaimTab = 'share' | 'claim' | 'donate';

export interface CreatorActionResult {
  ok: boolean;
  error?: string;
  xpEarned?: number;
  attnEarned?: number;
  alreadyAmplified?: boolean;
  amplifierCount?: number;
}

interface CreatorClaimModalProps {
  market: AttentionMarket | null;
  isOpen: boolean;
  onClose: () => void;
  sessionHandle?: string | null;
  sessionToken?: string | null;
  isSignedIn?: boolean;
  isLiked?: boolean;
  isFollowing?: boolean;
  onRequireSignIn?: (message?: string) => void;
  onToggleLike?: (marketId: string) => void | Promise<void>;
  onToggleFollow?: (handle: string) => void | Promise<void>;
  onOriginalPostClick?: (marketId: string) => void;
  onShared?: (marketId: string, label: string) => void;
  onCreatorAction: (
    marketId: string,
    action: 'notify' | 'claim' | 'donate',
    options?: {recipientHandle?: string; donatedCause?: string}
  ) => Promise<CreatorActionResult>;
}

const emptySubscribe = () => () => {};

function normalizeHandle(raw?: string | null): string {
  return (raw ?? '').trim().replace(/^@+/, '').toLowerCase();
}

export default function CreatorClaimModal({
  market,
  isOpen,
  onClose,
  sessionHandle = null,
  sessionToken = null,
  isSignedIn = false,
  isLiked = false,
  isFollowing = false,
  onRequireSignIn,
  onToggleLike,
  onToggleFollow,
  onOriginalPostClick,
  onShared,
  onCreatorAction,
}: CreatorClaimModalProps) {
  const [selectedTab, setSelectedTab] = useState<ClaimTab | null>(null);
  const [selectedCause, setSelectedCause] = useState(DONATION_CAUSES[0]);
  const [customCause, setCustomCause] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedTag, setCopiedTag] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const [amplifiedMap, setAmplifiedMap] = useState<Record<string, boolean>>({});
  const [serverCanClaimMap, setServerCanClaimMap] = useState<
    Record<string, boolean>
  >({});

  const origin = useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => ''
  );

  const marketId = market?.id ?? '';

  useEffect(() => {
    if (!isOpen || !marketId) return;
    let cancelled = false;
    const headers: Record<string, string> = sessionToken
      ? {Authorization: `Bearer ${sessionToken}`}
      : {};
    fetch(`/api/creator-claim?id=${encodeURIComponent(marketId)}`, {headers})
      .then((res) => res.json())
      .then((data) => {
        if (cancelled || !data?.ok) return;
        if (typeof data.hasAmplified === 'boolean') {
          setAmplifiedMap((prev) => ({
            ...prev,
            [marketId]: data.hasAmplified,
          }));
        }
        if (typeof data.canClaim === 'boolean') {
          setServerCanClaimMap((prev) => ({
            ...prev,
            [marketId]: data.canClaim,
          }));
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [isOpen, marketId, sessionToken]);

  if (!market) return null;

  const isHandleMatch = Boolean(
    isSignedIn &&
      sessionHandle &&
      normalizeHandle(sessionHandle) === normalizeHandle(market.handle)
  );
  const serverCanClaim = serverCanClaimMap[market.id] === true;
  const isPostOwner = isHandleMatch && serverCanClaim;
  const activeTab: ClaimTab = selectedTab ?? (isPostOwner ? 'claim' : 'share');

  const hasAmplified = amplifiedMap[market.id] === true;

  // Public URL only in modal to avoid leaking private claim tokens.
  const claimPath = `/claim/${market.id}`;
  const fullClaimUrl = origin ? `${origin}${claimPath}` : claimPath;
  const externalSourceUrl =
    safeExternalUrl(market.sourcePostUrl) ||
    safeExternalUrl(getCreatorSocialUrl(market.handle, market.socialSource));

  const effectiveCause = customCause.trim() || selectedCause;
  const {claimStatus, ccAmount, donatedCause, recipientHandle: claimedTo} =
    market.creatorPool;

  const amplifyMessage = `${market.handle} your post has a ${formatCoinAmount(ccAmount, 'CC')} creator pool waiting on 810. Back the live market & claim it here: ${fullClaimUrl}`;

  const handleClose = () => {
    setSelectedTab(null);
    setErrorText(null);
    setStatusNotice(null);
    onClose();
  };

  const handleCopyLink = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(fullClaimUrl).catch(() => {});
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const handleCopyTagMessage = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(amplifyMessage).catch(() => {});
    }
    setCopiedTag(true);
    setTimeout(() => setCopiedTag(false), 1800);
    setStatusNotice(`Copied tag message for ${market.handle}`);
    onShared?.(market.id, `Copied creator tag message for ${market.handle}`);
  };

  const runAction = async (action: 'notify' | 'claim' | 'donate') => {
    setSubmitting(true);
    setErrorText(null);
    setStatusNotice(null);
    const res = await onCreatorAction(market.id, action, {
      recipientHandle: market.handle,
      donatedCause: effectiveCause,
    });
    setSubmitting(false);
    if (!res.ok) {
      setErrorText(res.error || 'Could not update creator pool.');
      return;
    }

    if (action === 'notify') {
      setAmplifiedMap((prev) => ({...prev, [market.id]: true}));
      if (res.alreadyAmplified) {
        setStatusNotice(
          `Already amplified ${market.handle}. Share externally to boost reach.`
        );
      } else {
        setStatusNotice(
          `Amplified ${market.handle} · +${res.xpEarned ?? AMPLIFY_REWARD_XP} XP · +${res.attnEarned ?? AMPLIFY_REWARD_ATTN} ATTN`
        );
      }
    } else if (action === 'claim') {
      setStatusNotice(`Claimed ${formatCoinAmount(ccAmount, 'CC')} as ${market.handle}.`);
    } else {
      setStatusNotice(`Donated ${formatCoinAmount(ccAmount, 'CC')} to ${effectiveCause}.`);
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
          onClick={handleClose}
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
                </div>
              </div>

              <button
                type="button"
                onClick={handleClose}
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
                        : 'text-[#00F0B5]'
                  }`}
                >
                  {claimStatus}
                </span>
              </div>
              <div className="mt-1 flex items-baseline justify-between gap-2">
                <span className="font-mono text-xl font-bold tabular-nums text-[#FEC70A]">
                  {formatCoinAmount(ccAmount, 'CC')}
                </span>
                <span className="font-mono text-[11px] tabular-nums text-[#00F0B5]">
                  Amplify: +{AMPLIFY_REWARD_XP} XP · +{AMPLIFY_REWARD_ATTN} ATTN
                </span>
              </div>
            </div>

            {/* Already Claimed / Donated State */}
            {claimStatus !== 'UNCLAIMED' ? (
              <div className="mt-3.5 space-y-3">
                <div className="rounded-2xl border border-[#FEC70A]/35 bg-[#FEC70A]/10 p-4 space-y-1.5">
                  <div className="flex items-center gap-2 text-sm font-bold text-[#FEC70A]">
                    <CheckCircle2
                      className="h-4 w-4 shrink-0"
                      aria-hidden="true"
                    />
                    <span>
                      {claimStatus === 'CLAIMED'
                        ? `Claimed by ${claimedTo || market.handle}`
                        : `Donated to ${donatedCause}`}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-300">
                    {claimStatus === 'CLAIMED'
                      ? 'Creator pool rewards have been credited to the verified post owner.'
                      : '100% of this creator pool has been directed to the selected community cause.'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleCopyLink}
                    className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#100F12] px-3 text-xs font-bold text-[#FAF4EA] hover:border-[#FEC70A] cursor-pointer whitespace-nowrap"
                  >
                    {copiedLink ? (
                      <>
                        <Check
                          className="h-3.5 w-3.5 text-[#FEC70A]"
                          aria-hidden="true"
                        />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Copy Receipt</span>
                      </>
                    )}
                  </button>

                  <Link
                    href={claimPath}
                    onClick={handleClose}
                    className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#FEC70A] px-3 text-xs font-bold text-black hover:bg-[#FFD646] whitespace-nowrap"
                  >
                    <span>Full Page</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            ) : (
              <>
                {/* Segmented Action Tabs: Amplify | Claim | Donate */}
                <div className="mt-3.5 grid grid-cols-3 gap-1 rounded-xl bg-[#100F12] p-1 border border-white/10">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTab('share');
                      setErrorText(null);
                    }}
                    className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      activeTab === 'share'
                        ? 'bg-[#FEC70A] text-black'
                        : 'text-zinc-400 hover:text-[#FAF4EA]'
                    }`}
                  >
                    <BellRing className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Amplify</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTab('claim');
                      setErrorText(null);
                    }}
                    className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      activeTab === 'claim'
                        ? 'bg-[#F7DBB0] text-black'
                        : 'text-zinc-400 hover:text-[#FAF4EA]'
                    }`}
                  >
                    {isPostOwner ? (
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Lock className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>Claim</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedTab('donate');
                      setErrorText(null);
                    }}
                    className={`flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                      activeTab === 'donate'
                        ? 'bg-[#FF3D96] text-black'
                        : 'text-zinc-400 hover:text-[#FAF4EA]'
                    }`}
                  >
                    {isPostOwner ? (
                      <HeartHandshake
                        className="h-3.5 w-3.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <Lock className="h-3 w-3" aria-hidden="true" />
                    )}
                    <span>Donate</span>
                  </button>
                </div>

                {/* Tab 1: Community Amplify & Cross-Drive Growth */}
                {activeTab === 'share' && (
                  <div className="mt-3.5 space-y-3">
                    <button
                      type="button"
                      disabled={hasAmplified || submitting}
                      onClick={() => void runAction('notify')}
                      className={`flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl px-4 text-xs sm:text-sm font-bold transition-all cursor-pointer ${
                        hasAmplified
                          ? 'border border-[#00F0B5]/35 bg-[#00F0B5]/10 text-[#00F0B5] cursor-default'
                          : 'bg-[#FEC70A] text-black hover:bg-[#FFD646] active:scale-[0.98] disabled:opacity-50'
                      }`}
                    >
                      {hasAmplified ? (
                        <>
                          <CheckCircle2
                            className="h-4 w-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            Amplified · +{AMPLIFY_REWARD_XP} XP &amp; +
                            {AMPLIFY_REWARD_ATTN} ATTN
                          </span>
                        </>
                      ) : (
                        <>
                          <BellRing
                            className="h-4 w-4 shrink-0"
                            aria-hidden="true"
                          />
                          <span>
                            {submitting
                              ? 'Amplifying...'
                              : `Ping & Amplify ${market.handle}`}
                          </span>
                        </>
                      )}
                    </button>

                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={handleCopyTagMessage}
                        className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#100F12] px-3 text-xs font-bold text-[#FAF4EA] hover:border-[#FEC70A] cursor-pointer whitespace-nowrap"
                      >
                        {copiedTag ? (
                          <>
                            <Check
                              className="h-3.5 w-3.5 text-[#00F0B5]"
                              aria-hidden="true"
                            />
                            <span>Copied Tag</span>
                          </>
                        ) : (
                          <>
                            <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Tag (+{SHARE_REWARD_XP} XP)</span>
                          </>
                        )}
                      </button>

                      <Link
                        href={claimPath}
                        onClick={handleClose}
                        className="flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#100F12] px-3 text-xs font-bold text-[#FAF4EA] hover:border-[#F7DBB0]/35 whitespace-nowrap"
                      >
                        <span>Full Page</span>
                        <ExternalLink
                          className="h-3.5 w-3.5"
                          aria-hidden="true"
                        />
                      </Link>
                    </div>

                    {/* Cross-Drive Compact Row */}
                    <div className="grid grid-cols-3 gap-1.5 border-t border-white/10 pt-3">
                      {externalSourceUrl && (
                        <a
                          href={externalSourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => onOriginalPostClick?.(market.id)}
                          className="flex flex-col items-center justify-center gap-0.5 rounded-xl border border-white/10 bg-[#100F12] py-2 px-1.5 text-[11px] font-semibold text-zinc-200 hover:border-[#FEC70A] hover:text-[#FEC70A]"
                        >
                          <ExternalLink
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Post</span>
                          <span className="font-mono text-[10px] text-[#FEC70A]">
                            +{POST_CLICK_REWARD_XP} XP
                          </span>
                        </a>
                      )}

                      <button
                        type="button"
                        onClick={() => void onToggleLike?.(market.id)}
                        className={`flex flex-col items-center justify-center gap-0.5 rounded-xl border py-2 px-1.5 text-[11px] font-semibold cursor-pointer ${
                          isLiked
                            ? 'border-[#FF3D96]/40 bg-[#FF3D96]/10 text-[#FF3D96]'
                            : 'border-white/10 bg-[#100F12] text-zinc-200 hover:border-[#FF3D96]/60'
                        }`}
                      >
                        <Heart
                          className={`h-3.5 w-3.5 ${isLiked ? 'fill-current' : ''}`}
                          aria-hidden="true"
                        />
                        <span>{isLiked ? 'Liked' : 'Like'}</span>
                        <span className="font-mono text-[10px] text-[#FEC70A]">
                          {isLiked ? 'Done' : `+${LIKE_REWARD_XP} XP`}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => void onToggleFollow?.(market.handle)}
                        className={`flex flex-col items-center justify-center gap-0.5 rounded-xl border py-2 px-1.5 text-[11px] font-semibold cursor-pointer ${
                          isFollowing
                            ? 'border-[#00F0B5]/40 bg-[#00F0B5]/10 text-[#00F0B5]'
                            : 'border-white/10 bg-[#100F12] text-zinc-200 hover:border-[#00F0B5]/60'
                        }`}
                      >
                        {isFollowing ? (
                          <UserCheck
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        ) : (
                          <UserPlus
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                        )}
                        <span>{isFollowing ? 'Following' : 'Follow'}</span>
                        <span className="font-mono text-[10px] text-[#FEC70A]">
                          {isFollowing ? 'Done' : `+${FOLLOW_REWARD_XP} XP`}
                        </span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Tab 2: Claim (Owner Only) */}
                {activeTab === 'claim' &&
                  (isPostOwner ? (
                    <div className="mt-3.5 space-y-3">
                      <div>
                        <label
                          htmlFor="modal-claim-handle"
                          className="block text-[11px] font-medium text-zinc-400 mb-1"
                        >
                          Verified post owner handle
                        </label>
                        <input
                          id="modal-claim-handle"
                          type="text"
                          readOnly
                          value={market.handle}
                          className="min-h-[42px] w-full rounded-xl border border-white/15 bg-[#100F12] px-3.5 text-base md:text-sm text-zinc-200 focus:outline-none"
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
                            : `Claim ${formatCoinAmount(ccAmount, 'CC')} as ${market.handle}`}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3.5 space-y-3">
                      <div className="flex items-start gap-2.5 border-b border-white/10 pb-3">
                        <Lock
                          className="h-4 w-4 shrink-0 text-[#FEC70A] mt-0.5"
                          aria-hidden="true"
                        />
                        <p className="text-xs leading-relaxed text-zinc-300">
                          {isHandleMatch
                            ? `Open ${market.handle}’s private creator claim link or sign in with verified social OAuth to claim.`
                            : `Only the signed-in post owner (${market.handle}) can claim this creator pool.`}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedTab('share')}
                          className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#FEC70A] px-3 text-xs font-bold text-black hover:bg-[#FFD646] cursor-pointer whitespace-nowrap"
                        >
                          <BellRing
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Amplify Instead</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            handleClose();
                            onRequireSignIn?.(
                              `Sign in as ${market.handle} to claim this creator pool`
                            );
                          }}
                          className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#100F12] px-3 text-xs font-bold text-[#FAF4EA] hover:border-[#FEC70A] cursor-pointer whitespace-nowrap"
                        >
                          <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{isSignedIn ? 'Switch Account' : 'Sign in'}</span>
                        </button>
                      </div>
                    </div>
                  ))}

                {/* Tab 3: Donate (Owner Only) */}
                {activeTab === 'donate' &&
                  (isPostOwner ? (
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
                        <HeartHandshake
                          className="h-4 w-4"
                          aria-hidden="true"
                        />
                        <span className="truncate">
                          {submitting
                            ? 'Donating Pool...'
                            : `Donate to ${effectiveCause}`}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="mt-3.5 space-y-3">
                      <div className="flex items-start gap-2.5 border-b border-white/10 pb-3">
                        <Lock
                          className="h-4 w-4 shrink-0 text-[#FEC70A] mt-0.5"
                          aria-hidden="true"
                        />
                        <p className="text-xs leading-relaxed text-zinc-300">
                          {isHandleMatch
                            ? `Open ${market.handle}’s private creator claim link or sign in with verified social OAuth to donate.`
                            : `Only the signed-in post owner (${market.handle}) can donate this creator pool.`}
                        </p>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedTab('share')}
                          className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl bg-[#FEC70A] px-3 text-xs font-bold text-black hover:bg-[#FFD646] cursor-pointer whitespace-nowrap"
                        >
                          <BellRing
                            className="h-3.5 w-3.5"
                            aria-hidden="true"
                          />
                          <span>Amplify Instead</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            handleClose();
                            onRequireSignIn?.(
                              `Sign in as ${market.handle} to donate this creator pool`
                            );
                          }}
                          className="flex min-h-[42px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#100F12] px-3 text-xs font-bold text-[#FAF4EA] hover:border-[#FEC70A] cursor-pointer whitespace-nowrap"
                        >
                          <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{isSignedIn ? 'Switch Account' : 'Sign in'}</span>
                        </button>
                      </div>
                    </div>
                  ))}

                {statusNotice && (
                  <p
                    role="status"
                    className="mt-2.5 text-xs font-semibold text-[#00F0B5]"
                  >
                    {statusNotice}
                  </p>
                )}

                {errorText && (
                  <p
                    role="alert"
                    className="mt-2.5 text-xs font-medium text-[#FF5E73]"
                  >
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
