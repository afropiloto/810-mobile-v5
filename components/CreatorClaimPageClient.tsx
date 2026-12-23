'use client';

import {useCallback, useEffect, useRef, useState, useSyncExternalStore} from 'react';
import Image from 'next/image';
import Link from 'next/link';
import {
  ArrowLeft,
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
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {getCreatorSocialUrl, safeExternalUrl} from '@/lib/market-filters';
import {MARKET_MEDIA} from '@/lib/market-media';
import {
  AMPLIFY_REWARD_ATTN,
  AMPLIFY_REWARD_XP,
  type AttentionMarket,
  FOLLOW_REWARD_XP,
  formatCoinAmount,
  formatCompactCount,
  formatMetricProgress,
  LIKE_REWARD_XP,
  POST_CLICK_REWARD_XP,
  type PrivySession,
  SHARE_REWARD_XP,
  type UserBid,
} from '@/lib/parimutuel';
import BrandWordmark, {SpectrumRule} from './BrandWordmark';
import CustomSelect, {type SelectOption} from './CustomSelect';
import PrivyLoginModal from './PrivyLoginModal';
import SocialBrandLogo, {HostSourceLogo} from './SocialBrandLogo';

const SESSION_TOKEN_STORAGE_KEY = '810_session_token';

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

type ClaimTab = 'claim' | 'donate';

interface CreatorClaimPageClientProps {
  initialMarket: AttentionMarket;
  claimToken?: string;
  isAdmin?: boolean;
}

const emptySubscribe = () => () => {};

function normalizeHandle(raw?: string | null): string {
  return (raw ?? '').trim().replace(/^@+/, '').toLowerCase();
}

function formatUtcClaimDate(iso?: string): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(parsed);
}

export default function CreatorClaimPageClient({
  initialMarket,
  claimToken,
  isAdmin = false,
}: CreatorClaimPageClientProps) {
  const [market, setMarket] = useState<AttentionMarket>(initialMarket);
  const [activeTab, setActiveTab] = useState<ClaimTab>('claim');
  const [recipientHandle, setRecipientHandle] = useState(initialMarket.handle);
  const [selectedCause, setSelectedCause] = useState(DONATION_CAUSES[0]);
  const [customCause, setCustomCause] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [socialBusy, setSocialBusy] = useState<string | null>(null);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedTag, setCopiedTag] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const [previewMuted, setPreviewMuted] = useState(true);

  const [privySession, setPrivySession] = useState<PrivySession | null>(null);
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const sessionTokenRef = useRef<string | null>(null);
  const [ccBalance, setCcBalance] = useState<number>(0);
  const [xp, setXp] = useState<number>(0);
  const [likedMarketIds, setLikedMarketIds] = useState<string[]>([]);
  const [followedHandles, setFollowedHandles] = useState<string[]>([]);
  const [privyModalOpen, setPrivyModalOpen] = useState<boolean>(false);

  const [serverCanClaim, setServerCanClaim] = useState<boolean>(isAdmin);
  const [serverIsPostOwner, setServerIsPostOwner] = useState<boolean>(false);
  const [hasAmplified, setHasAmplified] = useState<boolean>(false);
  const [amplifierCount, setAmplifierCount] = useState<number>(
    initialMarket.creatorPool.amplifierCount ??
      (initialMarket.creatorPool.notified ? 1 : 0)
  );

  const origin = useSyncExternalStore(
    emptySubscribe,
    () => window.location.origin,
    () => ''
  );

  const authHeaders = useCallback(
    (extra?: Record<string, string>): Record<string, string> => {
      const token = sessionTokenRef.current;
      return {
        ...(extra ?? {}),
        ...(token ? {Authorization: `Bearer ${token}`} : {}),
      };
    },
    []
  );

  const lookupKey = claimToken || initialMarket.id;

  const refreshPoolState = useCallback(async () => {
    try {
      const res = await fetch(
        `/api/creator-claim?id=${encodeURIComponent(lookupKey)}`,
        {
          headers: authHeaders(),
        }
      );
      const data = await res.json();
      if (!res.ok || !data?.ok) return;
      if (data.market) {
        setMarket(data.market);
      }
      if (typeof data.canClaim === 'boolean') {
        setServerCanClaim(data.canClaim);
      }
      if (typeof data.isPostOwner === 'boolean') {
        setServerIsPostOwner(data.isPostOwner);
      }
      if (typeof data.hasAmplified === 'boolean') {
        setHasAmplified(data.hasAmplified);
      }
      if (typeof data.amplifierCount === 'number') {
        setAmplifierCount(data.amplifierCount);
      }
    } catch {
      // ignore transient network errors on background hydration
    }
  }, [authHeaders, lookupKey]);

  useEffect(() => {
    let savedToken: string | null = null;
    try {
      savedToken = window.localStorage.getItem(SESSION_TOKEN_STORAGE_KEY);
    } catch {
      savedToken = null;
    }
    if (savedToken) {
      sessionTokenRef.current = savedToken;
    }

    const headers: Record<string, string> = savedToken
      ? {Authorization: `Bearer ${savedToken}`}
      : {};

    Promise.all([
      fetch('/api/auth/session', {headers}).then((r) => r.json()),
      fetch(`/api/creator-claim?id=${encodeURIComponent(lookupKey)}`, {
        headers,
      }).then((r) => r.json()),
    ])
      .then(([authData, poolData]) => {
        if (authData?.ok) {
          if (authData.session) {
            if (savedToken) {
              setSessionToken(savedToken);
            }
            setPrivySession(authData.session);
            if (authData.account) {
              if (typeof authData.account.ccBalance === 'number') {
                setCcBalance(authData.account.ccBalance);
              }
              if (typeof authData.account.xp === 'number') {
                setXp(authData.account.xp);
              }
            }
            if (Array.isArray(authData.likedMarketIds)) {
              setLikedMarketIds(authData.likedMarketIds);
            }
            if (Array.isArray(authData.followedHandles)) {
              setFollowedHandles(authData.followedHandles);
            }
          } else if (savedToken) {
            sessionTokenRef.current = null;
            setSessionToken(null);
            try {
              window.localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
            } catch {
              // ignore
            }
          }
        }

        if (poolData?.ok) {
          if (poolData.market) {
            setMarket(poolData.market);
          }
          if (typeof poolData.canClaim === 'boolean') {
            setServerCanClaim(poolData.canClaim);
          }
          if (typeof poolData.isPostOwner === 'boolean') {
            setServerIsPostOwner(poolData.isPostOwner);
          }
          if (typeof poolData.hasAmplified === 'boolean') {
            setHasAmplified(poolData.hasAmplified);
          }
          if (typeof poolData.amplifierCount === 'number') {
            setAmplifierCount(poolData.amplifierCount);
          }
        }
      })
      .catch(() => {});
  }, [lookupKey]);

  const {
    claimStatus,
    ccAmount,
    donatedCause,
    recipientHandle: claimedTo,
    claimedAt,
  } = market.creatorPool;

  const isHandleMatch =
    serverIsPostOwner ||
    Boolean(
      privySession &&
        normalizeHandle(privySession.handle) === normalizeHandle(market.handle)
    );
  const canClaimOrDonate = isAdmin || serverCanClaim;
  const totalMarketPool = market.pools.CC.yes + market.pools.CC.no;
  const effectiveHandle = isAdmin
    ? recipientHandle.trim() || market.handle
    : market.handle;
  const effectiveCause = customCause.trim() || selectedCause;

  // Never expose private claim tokens to community members in copy/share links.
  const publicClaimPath = `/claim/${market.id}`;
  const fullPublicClaimUrl = origin
    ? `${origin}${publicClaimPath}`
    : publicClaimPath;
  const copyableClaimPath =
    isAdmin && market.creatorPool.claimToken
      ? `/claim/${market.creatorPool.claimToken}`
      : isHandleMatch && claimToken
        ? `/claim/${claimToken}`
        : publicClaimPath;
  const fullCopyableUrl = origin
    ? `${origin}${copyableClaimPath}`
    : copyableClaimPath;

  const externalSourceUrl =
    safeExternalUrl(market.sourcePostUrl) ||
    safeExternalUrl(getCreatorSocialUrl(market.handle, market.socialSource));

  const isLiked = likedMarketIds.includes(market.id);
  const isFollowing = followedHandles.some(
    (h) => normalizeHandle(h) === normalizeHandle(market.handle)
  );

  const mediaSrc = MARKET_MEDIA[market.mediaKey];
  const progressPct =
    market.targetMetricValue > 0
      ? Math.min(100, (market.currentMetricValue / market.targetMetricValue) * 100)
      : 0;
  const statusLabel =
    market.status === 'LIVE'
      ? 'Live Market'
      : market.status === 'AWAITING_RESOLVE'
        ? 'Awaiting Result'
        : `Settled ${market.outcome ?? ''}`.trim();
  const formattedClaimedDate = formatUtcClaimDate(claimedAt);

  const amplifyMessage = `${market.handle} your post has a ${formatCoinAmount(ccAmount, 'CC')} creator pool waiting on 810. Back the live market & claim it here: ${fullPublicClaimUrl}`;
  const xShareUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(amplifyMessage)}`;
  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(amplifyMessage)}`;

  const handleCopyLink = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(fullCopyableUrl).catch(() => {});
    }
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const trackShareMetric = async (notice: string) => {
    setSocialBusy('share');
    setErrorText(null);
    try {
      const res = await fetch('/api/social/metrics', {
        method: 'POST',
        headers: authHeaders({'Content-Type': 'application/json'}),
        body: JSON.stringify({marketId: market.id, action: 'share'}),
      });
      const data = await res.json();
      if (res.ok && data?.ok) {
        if (data.market) setMarket(data.market);
        if (data.account && typeof data.account.xp === 'number') {
          setXp(data.account.xp);
        }
        const earned =
          typeof data.xpEarned === 'number' && data.xpEarned > 0
            ? ` · +${data.xpEarned} XP`
            : '';
        setStatusNotice(`${notice}${earned}`);
      } else {
        setStatusNotice(notice);
      }
    } catch {
      setStatusNotice(notice);
    } finally {
      setSocialBusy(null);
    }
  };

  const handleCopyTagAndShare = () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
      navigator.clipboard.writeText(amplifyMessage).catch(() => {});
    }
    setCopiedTag(true);
    setTimeout(() => setCopiedTag(false), 1800);
    void trackShareMetric(`Copied creator tag message for ${market.handle}`);
  };

  const handleExternalPostClick = () => {
    fetch('/api/social/metrics', {
      method: 'POST',
      headers: authHeaders({'Content-Type': 'application/json'}),
      body: JSON.stringify({marketId: market.id, action: 'post_click'}),
    })
      .then((res) => res.json())
      .then((data) => {
        if (!data?.ok) return;
        if (data.market) setMarket(data.market);
        if (data.account && typeof data.account.xp === 'number') {
          setXp(data.account.xp);
        }
        if (typeof data.xpEarned === 'number' && data.xpEarned > 0) {
          setStatusNotice(
            `Opened ${market.socialSource} post · +${data.xpEarned} XP`
          );
        }
      })
      .catch(() => {});
  };

  const handleToggleLike = async () => {
    if (!privySession) {
      setErrorText('Sign in to like this market and earn XP.');
      setPrivyModalOpen(true);
      return;
    }
    const nextLiked = !isLiked;
    setSocialBusy('like');
    setErrorText(null);
    try {
      const res = await fetch('/api/social/metrics', {
        method: 'POST',
        headers: authHeaders({'Content-Type': 'application/json'}),
        body: JSON.stringify({
          marketId: market.id,
          action: 'like',
          liked: nextLiked,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        if (res.status === 401) {
          setPrivyModalOpen(true);
        }
        setErrorText(data?.error || 'Could not update like.');
        return;
      }
      if (data.market) setMarket(data.market);
      if (Array.isArray(data.likedMarketIds)) {
        setLikedMarketIds(data.likedMarketIds);
      } else {
        setLikedMarketIds((prev) =>
          nextLiked
            ? Array.from(new Set([...prev, market.id]))
            : prev.filter((id) => id !== market.id)
        );
      }
      if (data.account && typeof data.account.xp === 'number') {
        setXp(data.account.xp);
      }
      const earned =
        typeof data.xpEarned === 'number' && data.xpEarned > 0
          ? ` · +${data.xpEarned} XP`
          : '';
      setStatusNotice(
        nextLiked
          ? `Liked ${market.handle} on 810${earned}`
          : `Removed like on 810`
      );
    } catch {
      setErrorText('Network error while updating like.');
    } finally {
      setSocialBusy(null);
    }
  };

  const handleToggleFollow = async () => {
    if (!privySession) {
      setErrorText(`Sign in to follow ${market.handle} and earn XP.`);
      setPrivyModalOpen(true);
      return;
    }
    const nextFollowing = !isFollowing;
    setSocialBusy('follow');
    setErrorText(null);
    try {
      const res = await fetch('/api/social/metrics', {
        method: 'POST',
        headers: authHeaders({'Content-Type': 'application/json'}),
        body: JSON.stringify({
          action: 'follow',
          handle: market.handle,
          following: nextFollowing,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        if (res.status === 401) {
          setPrivyModalOpen(true);
        }
        setErrorText(data?.error || 'Could not update follow.');
        return;
      }
      if (Array.isArray(data.followedHandles)) {
        setFollowedHandles(data.followedHandles);
      } else {
        setFollowedHandles((prev) =>
          nextFollowing
            ? Array.from(new Set([...prev, market.handle]))
            : prev.filter(
                (h) => normalizeHandle(h) !== normalizeHandle(market.handle)
              )
        );
      }
      if (data.account && typeof data.account.xp === 'number') {
        setXp(data.account.xp);
      }
      const earned =
        typeof data.xpEarned === 'number' && data.xpEarned > 0
          ? ` · +${data.xpEarned} XP`
          : '';
      setStatusNotice(
        nextFollowing
          ? `Following ${market.handle} on 810${earned}`
          : `Unfollowed ${market.handle}`
      );
    } catch {
      setErrorText('Network error while updating follow.');
    } finally {
      setSocialBusy(null);
    }
  };

  const handleAction = async (action: 'claim' | 'donate' | 'notify') => {
    if (!privySession && !isAdmin) {
      setErrorText(
        action === 'notify'
          ? `Sign in to amplify ${market.handle} and earn +${AMPLIFY_REWARD_XP} XP & +${AMPLIFY_REWARD_ATTN} ATTN.`
          : `Sign in as ${market.handle} to ${action} this creator pool.`
      );
      setPrivyModalOpen(true);
      return;
    }

    setSubmitting(true);
    setErrorText(null);
    setStatusNotice(null);

    try {
      const res = await fetch('/api/creator-claim', {
        method: 'POST',
        headers: authHeaders({'Content-Type': 'application/json'}),
        body: JSON.stringify({
          marketId: market.id,
          action,
          ...(claimToken ? {claimToken} : {}),
          recipientHandle: effectiveHandle,
          donatedCause: effectiveCause,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (res.status === 401) {
          setErrorText('Sign in with your social account or email to continue.');
          setPrivyModalOpen(true);
        } else {
          setErrorText(data.error || 'Could not process creator pool action.');
        }
      } else {
        if (data.market) {
          setMarket(data.market);
        }
        if (data.account) {
          if (typeof data.account.ccBalance === 'number') {
            setCcBalance(data.account.ccBalance);
          }
          if (typeof data.account.xp === 'number') {
            setXp(data.account.xp);
          }
        }
        if (typeof data.amplifierCount === 'number') {
          setAmplifierCount(data.amplifierCount);
        }

        if (action === 'claim') {
          setStatusNotice(
            `Credited ${formatCoinAmount(ccAmount, 'CC')} to ${effectiveHandle}.`
          );
        } else if (action === 'donate') {
          setStatusNotice(
            `Directed ${formatCoinAmount(ccAmount, 'CC')} to ${effectiveCause}.`
          );
        } else {
          setHasAmplified(true);
          if (data.alreadyAmplified) {
            setStatusNotice(
              `Already amplified ${market.handle}. Share externally to boost reach and views.`
            );
          } else {
            const earnedXp =
              typeof data.xpEarned === 'number'
                ? data.xpEarned
                : AMPLIFY_REWARD_XP;
            const earnedAttn =
              typeof data.attnEarned === 'number'
                ? data.attnEarned
                : AMPLIFY_REWARD_ATTN;
            setStatusNotice(
              `Amplified ${market.handle} · Earned +${earnedXp} XP & +${earnedAttn} ATTN.`
            );
          }
        }
      }
    } catch {
      setErrorText('Network error while connecting to 810.');
    } finally {
      setSubmitting(false);
    }
  };

  const crossDriveChecklist = (
    <div className="space-y-2.5 border-t border-white/10 pt-5">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold text-zinc-200">
          Boost Views, Likes &amp; Follows
        </h3>
        <span className="font-mono text-[11px] tabular-nums text-zinc-400">
          On &amp; off 810
        </span>
      </div>

      <div className="divide-y divide-white/10 border-y border-white/10">
        {externalSourceUrl && (
          <a
            href={externalSourceUrl}
            target="_blank"
            rel="noopener noreferrer"
            onClick={handleExternalPostClick}
            className="flex min-h-[48px] items-center justify-between gap-3 py-2.5 text-left transition-colors hover:text-[#FEC70A] group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <ExternalLink
                className="h-4 w-4 shrink-0 text-zinc-400 group-hover:text-[#FEC70A]"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-[#FAF4EA] group-hover:text-[#FEC70A] truncate">
                  Open {market.socialSource} Post
                </span>
                <span className="block text-[11px] text-zinc-400 truncate">
                  Drive external views &amp; engagement ·{' '}
                  {formatCompactCount(market.outboundClicks ?? 0)} clicks
                </span>
              </div>
            </div>
            <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-[#FEC70A]">
              +{POST_CLICK_REWARD_XP} XP
            </span>
          </a>
        )}

        <button
          type="button"
          disabled={socialBusy === 'like'}
          onClick={() => void handleToggleLike()}
          className="flex min-h-[48px] w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:text-[#FEC70A] disabled:opacity-60 cursor-pointer group"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Heart
              className={`h-4 w-4 shrink-0 ${
                isLiked
                  ? 'fill-[#FF3D96] text-[#FF3D96]'
                  : 'text-zinc-400 group-hover:text-[#FF3D96]'
              }`}
              aria-hidden="true"
            />
            <div className="min-w-0">
              <span className="block text-xs font-semibold text-[#FAF4EA] truncate">
                {isLiked ? 'Liked on 810' : 'Like on 810'}
              </span>
              <span className="block text-[11px] font-mono tabular-nums text-zinc-400 truncate">
                {formatCompactCount(market.likesCount)} likes
              </span>
            </div>
          </div>
          <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-[#FEC70A]">
            {isLiked ? 'Done' : `+${LIKE_REWARD_XP} XP`}
          </span>
        </button>

        <button
          type="button"
          disabled={socialBusy === 'follow'}
          onClick={() => void handleToggleFollow()}
          className="flex min-h-[48px] w-full items-center justify-between gap-3 py-2.5 text-left transition-colors hover:text-[#FEC70A] disabled:opacity-60 cursor-pointer group"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {isFollowing ? (
              <UserCheck
                className="h-4 w-4 shrink-0 text-[#00F0B5]"
                aria-hidden="true"
              />
            ) : (
              <UserPlus
                className="h-4 w-4 shrink-0 text-zinc-400 group-hover:text-[#00F0B5]"
                aria-hidden="true"
              />
            )}
            <div className="min-w-0">
              <span className="block text-xs font-semibold text-[#FAF4EA] truncate">
                {isFollowing
                  ? `Following ${market.handle}`
                  : `Follow ${market.handle}`}
              </span>
              <span className="block text-[11px] text-zinc-400 truncate">
                Get alerts for future creator drops
              </span>
            </div>
          </div>
          <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-[#FEC70A]">
            {isFollowing ? 'Done' : `+${FOLLOW_REWARD_XP} XP`}
          </span>
        </button>

        <div className="py-2.5 space-y-2.5">
          <button
            type="button"
            disabled={socialBusy === 'share'}
            onClick={handleCopyTagAndShare}
            className="flex min-h-[38px] w-full items-center justify-between gap-3 text-left transition-colors hover:text-[#FEC70A] disabled:opacity-60 cursor-pointer group"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              {copiedTag ? (
                <Check
                  className="h-4 w-4 shrink-0 text-[#00F0B5]"
                  aria-hidden="true"
                />
              ) : (
                <Share2
                  className="h-4 w-4 shrink-0 text-zinc-400 group-hover:text-[#FEC70A]"
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0">
                <span className="block text-xs font-semibold text-[#FAF4EA] truncate">
                  {copiedTag
                    ? `Copied tag message for ${market.handle}`
                    : `Copy tag & share message`}
                </span>
                <span className="block text-[11px] font-mono tabular-nums text-zinc-400 truncate">
                  Paste in comments or DMs ·{' '}
                  {formatCompactCount(market.sharesCount ?? 0)} shares
                </span>
              </div>
            </div>
            <span className="shrink-0 font-mono text-[11px] font-bold tabular-nums text-[#FEC70A]">
              +{SHARE_REWARD_XP} XP
            </span>
          </button>

          <div className="flex items-center gap-2 pl-6">
            <a
              href={xShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => void trackShareMetric('Opened X share composer')}
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#100F12] px-3 text-[11px] font-semibold text-zinc-200 hover:border-[#FEC70A] hover:text-[#FEC70A] whitespace-nowrap"
            >
              <span>Post on X</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
            <a
              href={whatsappShareUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() =>
                void trackShareMetric('Opened WhatsApp share composer')
              }
              className="inline-flex min-h-[32px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#100F12] px-3 text-[11px] font-semibold text-zinc-200 hover:border-[#00F0B5] hover:text-[#00F0B5] whitespace-nowrap"
            >
              <span>WhatsApp</span>
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-dvh bg-black text-[#FAF4EA] flex flex-col">
      {/* 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-black/95 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1160px] items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 lg:px-8">
          <Link
            href="/"
            aria-label="810 home"
            className="flex items-center whitespace-nowrap shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEC70A]"
          >
            <BrandWordmark size="sm" priority />
          </Link>

          <nav
            aria-label="Claim navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400"
          >
            <Link
              href="/"
              className="whitespace-nowrap shrink-0 hover:text-[#FAF4EA] transition-colors"
            >
              For You
            </Link>
            <Link
              href={`/?market=${encodeURIComponent(market.id)}`}
              className="whitespace-nowrap shrink-0 hover:text-[#FAF4EA] transition-colors"
            >
              Open Market
            </Link>
            <span className="whitespace-nowrap shrink-0 text-[#F7DBB0] underline decoration-[#FEC70A] decoration-2 underline-offset-8">
              Creator Pool
            </span>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href={`/?market=${encodeURIComponent(market.id)}`}
              className="md:hidden inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#100F12] px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#F7DBB0]/35 whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Market</span>
            </Link>

            {privySession ? (
              <button
                type="button"
                onClick={() => setPrivyModalOpen(true)}
                className="inline-flex min-h-[40px] max-w-[230px] items-center gap-2 rounded-xl border border-[#F7DBB0]/20 bg-[#100F12] px-3 py-1.5 text-xs font-bold text-[#FAF4EA] hover:border-[#FEC70A] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <SocialBrandLogo provider={privySession.provider} size="sm" />
                <span className="truncate">{privySession.handle}</span>
                <span className="hidden sm:inline font-mono tabular-nums text-[#FEC70A]">
                  {formatCompactCount(Math.round(ccBalance))}
                </span>
                <span className="hidden md:inline font-mono tabular-nums text-zinc-400">
                  {formatCompactCount(Math.round(xp))} XP
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setPrivyModalOpen(true)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#FEC70A] px-4 py-2 text-xs font-bold text-black hover:bg-[#FFD646] active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F7DBB0]"
              >
                <LogIn className="h-4 w-4" aria-hidden="true" />
                <span>Sign in</span>
              </button>
            )}
          </div>
        </div>
        <SpectrumRule />
      </header>

      {/* Structured 2-Column Workspace */}
      <main className="mx-auto w-full max-w-[1160px] flex-1 px-4 sm:px-6 lg:px-8 py-6 sm:py-8 lg:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)] gap-6 lg:gap-10 items-start">
          {/* Left Column: Market Context, Media Preview & Pool Ledger */}
          <div className="space-y-6 min-w-0">
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                <HostSourceLogo source={market.socialSource} />
                <span className="text-zinc-200 font-medium">
                  {market.socialSource}
                </span>
                <span aria-hidden="true">·</span>
                <span>{market.category}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-zinc-200">{market.handle}</span>
                <span aria-hidden="true">·</span>
                <span>{statusLabel}</span>
              </div>

              <h1 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight tracking-tight text-[#F7DBB0] [text-wrap:balance]">
                {claimStatus === 'UNCLAIMED'
                  ? `Are you ${market.handle}? ${formatCoinAmount(ccAmount, 'CC')} is waiting.`
                  : `${market.creatorName}’s Attention Pool`}
              </h1>

              <p className="text-sm sm:text-base leading-relaxed text-zinc-200 max-w-2xl">
                {market.question}
              </p>
            </div>

            {/* Post Media Preview */}
            <div className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-white/10 bg-[#09090B]">
              <div
                aria-hidden="true"
                className={`absolute inset-0 bg-gradient-to-br ${market.fallbackGradient}`}
              />

              {market.externalMediaUrl && !imgFailed ? (
                // eslint-disable-next-line @next/next/no-img-element -- dynamic runtime-imported media URL
                <img
                  src={market.externalMediaUrl}
                  alt={market.question}
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="absolute inset-0 h-full w-full object-cover object-center"
                />
              ) : (
                mediaSrc &&
                !imgFailed && (
                  <Image
                    src={mediaSrc}
                    alt={market.question}
                    fill
                    priority={!market.videoUrl}
                    sizes="(max-width: 1024px) 100vw, 600px"
                    referrerPolicy="no-referrer"
                    onError={() => setImgFailed(true)}
                    className="object-cover object-center"
                  />
                )
              )}

              {market.videoUrl && (
                <>
                  <video
                    suppressHydrationWarning
                    src={market.videoUrl}
                    poster={market.externalMediaUrl || mediaSrc?.src}
                    autoPlay
                    loop
                    muted={previewMuted}
                    playsInline
                    preload="metadata"
                    className="relative z-[2] h-full w-full object-cover object-center"
                  />
                  <button
                    type="button"
                    onClick={() => setPreviewMuted((prev) => !prev)}
                    aria-label={previewMuted ? 'Unmute preview' : 'Mute preview'}
                    className="absolute right-3 top-3 z-[6] inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-black/75 px-3 py-1.5 text-xs font-semibold text-[#FAF4EA] backdrop-blur-md hover:border-[#FEC70A] cursor-pointer whitespace-nowrap"
                  >
                    {previewMuted ? (
                      <VolumeX
                        className="h-3.5 w-3.5 text-zinc-300"
                        aria-hidden="true"
                      />
                    ) : (
                      <Volume2
                        className="h-3.5 w-3.5 text-[#FEC70A]"
                        aria-hidden="true"
                      />
                    )}
                    <span>{previewMuted ? 'Unmute' : 'Sound On'}</span>
                  </button>
                </>
              )}

              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 bottom-0 z-[3] h-28 bg-gradient-to-t from-black/90 via-black/45 to-transparent"
              />

              <div className="absolute inset-x-0 bottom-0 z-[4] flex flex-wrap items-end justify-between gap-3 p-4">
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums text-zinc-100">
                    <span className="truncate font-semibold">
                      {formatMetricProgress(
                        market.currentMetricValue,
                        market.targetMetricValue,
                        market.metricLabel,
                        market.metricPrefix
                      )}
                    </span>
                    <span className="shrink-0 font-bold text-[#FEC70A]">
                      {progressPct.toFixed(0)}%
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/15">
                    <div
                      style={{width: `${progressPct}%`}}
                      className="h-full rounded-full bg-gradient-to-r from-[#FEC70A] via-[#FC7705] to-[#ED0A2C]"
                    />
                  </div>
                </div>

                {externalSourceUrl && (
                  <a
                    href={externalSourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={handleExternalPostClick}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-black/80 px-3 py-1.5 text-xs font-semibold text-[#F7DBB0] hover:border-[#FEC70A] hover:text-[#FEC70A] whitespace-nowrap shrink-0"
                  >
                    <span>Source Post</span>
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  </a>
                )}
              </div>
            </div>

            {/* Pool Allocation Ledger Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-[1.05fr_1.2fr_0.75fr_0.95fr] sm:divide-x divide-white/10 border-y border-white/10 py-4 gap-y-3 sm:gap-y-0">
              <div className="pr-4 min-w-0">
                <span className="block text-xs text-zinc-400">
                  Creator Share (5%)
                </span>
                <span className="mt-1 block font-mono text-base font-bold tabular-nums text-[#FEC70A] whitespace-nowrap">
                  {formatCoinAmount(ccAmount, 'CC')}
                </span>
              </div>

              <div className="pl-4 sm:px-4 border-l border-white/10 sm:border-l-0 min-w-0">
                <span className="block text-xs text-zinc-400">
                  Total Market Pool
                </span>
                <span className="mt-1 block font-mono text-base font-bold tabular-nums text-[#FAF4EA] whitespace-nowrap">
                  {formatCoinAmount(totalMarketPool, 'CC')}
                </span>
              </div>

              <div className="pt-3 sm:pt-0 pr-4 sm:px-4 border-t border-white/10 sm:border-t-0 min-w-0">
                <span className="block text-xs text-zinc-400">Amplifiers</span>
                <span className="mt-1 block font-mono text-base font-bold tabular-nums text-[#00F0B5] whitespace-nowrap">
                  {formatCompactCount(amplifierCount)}
                </span>
              </div>

              <div className="pt-3 sm:pt-0 pl-4 border-t border-l border-white/10 sm:border-t-0 sm:border-l-0 min-w-0">
                <span className="block text-xs text-zinc-400">Pool Status</span>
                <span className="mt-1 inline-flex items-center gap-1.5 text-base font-bold text-[#FAF4EA] whitespace-nowrap">
                  {claimStatus === 'UNCLAIMED' ? (
                    <>
                      <Gift
                        className="h-4 w-4 shrink-0 text-[#FEC70A]"
                        aria-hidden="true"
                      />
                      <span>Unclaimed</span>
                    </>
                  ) : claimStatus === 'CLAIMED' ? (
                    <>
                      <CheckCircle2
                        className="h-4 w-4 shrink-0 text-[#00F0B5]"
                        aria-hidden="true"
                      />
                      <span>Claimed</span>
                    </>
                  ) : (
                    <>
                      <HeartHandshake
                        className="h-4 w-4 shrink-0 text-[#FF4BA2]"
                        aria-hidden="true"
                      />
                      <span>Donated</span>
                    </>
                  )}
                </span>
              </div>
            </div>

            {/* Settlement Basis */}
            <div className="space-y-1.5">
              <h2 className="text-xs font-semibold text-zinc-300">
                Market Settlement Basis
              </h2>
              <p className="text-xs sm:text-sm leading-relaxed text-zinc-400">
                {market.resolutionCriteria}
              </p>
            </div>

            {/* Creator & Brand Partner Value Strip */}
            <div className="border-t border-white/10 pt-5 space-y-3">
              <h2 className="text-xs font-semibold text-zinc-200">
                Why creators &amp; brands claim on 810
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-5 text-xs leading-relaxed">
                <div className="space-y-1">
                  <p className="font-semibold text-[#F7DBB0]">
                    5% ongoing creator share
                  </p>
                  <p className="text-zinc-400">
                    Every market tied to your posts accrues an ATTN pool you can
                    claim directly or donate 100% to a cause.
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-[#F7DBB0]">
                    Cross-platform lift
                  </p>
                  <p className="text-zinc-400">
                    Community amplifiers earn XP to open your original post,
                    follow your handle, and drive off-app reach.
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="font-semibold text-[#F7DBB0]">
                    Live campaign intel
                  </p>
                  <p className="text-zinc-400">
                    Track real-time fan sentiment, outbound clicks, and verified
                    milestone velocity for future brand drops.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Right Column: Single-Elevation Settlement & Amplifier Console */}
          <section className="relative overflow-hidden rounded-3xl border border-[#F7DBB0]/15 bg-[#09090B] shadow-2xl">
            <SpectrumRule className="opacity-85" />

            {/* Balance Banner */}
            <div className="border-b border-white/10 p-6">
              <div className="flex items-center justify-between gap-2 text-xs text-zinc-400">
                <span>
                  {claimStatus === 'UNCLAIMED'
                    ? 'Available Creator Allocation'
                    : 'Settled Creator Allocation'}
                </span>
                <span className="font-mono text-zinc-300">{market.handle}</span>
              </div>

              <div className="mt-2 font-mono text-3xl sm:text-4xl font-extrabold tabular-nums text-[#FEC70A]">
                {formatCoinAmount(ccAmount, 'CC')}
              </div>

              <p className="mt-2 text-xs leading-relaxed text-zinc-400">
                {claimStatus !== 'UNCLAIMED'
                  ? formattedClaimedDate
                    ? `Finalized on ${formattedClaimedDate} UTC.`
                    : 'Creator pool distribution finalized.'
                  : canClaimOrDonate
                    ? `5% of all ATTN lockIns on this market accrue to ${market.handle}. Claim to your balance or direct 100% to a vetted cause.`
                    : `Only the signed-in post owner (${market.handle}) can claim or donate. Community members can amplify to earn +${AMPLIFY_REWARD_XP} XP & +${AMPLIFY_REWARD_ATTN} ATTN.`}
              </p>
            </div>

            {/* Console Action Area */}
            <div className="p-6 space-y-5">
              {claimStatus !== 'UNCLAIMED' ? (
                <div className="space-y-4">
                  <div className="flex items-start gap-3">
                    {claimStatus === 'CLAIMED' ? (
                      <CheckCircle2
                        className="h-5 w-5 shrink-0 text-[#00F0B5] mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <HeartHandshake
                        className="h-5 w-5 shrink-0 text-[#FF4BA2] mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-[#FAF4EA]">
                        {claimStatus === 'CLAIMED'
                          ? `Claimed by ${claimedTo || market.handle}`
                          : `Donated to ${donatedCause}`}
                      </p>
                      <p className="text-xs leading-relaxed text-zinc-400">
                        {claimStatus === 'CLAIMED'
                          ? 'Creator pool rewards have been credited to the verified post owner.'
                          : '100% of this creator pool has been directed to the selected community cause.'}
                      </p>
                    </div>
                  </div>

                  <div className="divide-y divide-white/10 border-y border-white/10 text-xs font-mono tabular-nums">
                    <div className="flex items-center justify-between py-2.5">
                      <span className="font-sans text-zinc-400">Allocation</span>
                      <span className="font-bold text-[#FEC70A]">
                        {formatCoinAmount(ccAmount, 'CC')}
                      </span>
                    </div>
                    <div className="flex items-center justify-between py-2.5">
                      <span className="font-sans text-zinc-400">
                        {claimStatus === 'CLAIMED' ? 'Recipient' : 'Cause'}
                      </span>
                      <span className="text-zinc-200 truncate max-w-[220px]">
                        {claimStatus === 'CLAIMED'
                          ? claimedTo || market.handle
                          : donatedCause}
                      </span>
                    </div>
                    {formattedClaimedDate && (
                      <div className="flex items-center justify-between py-2.5">
                        <span className="font-sans text-zinc-400">Date</span>
                        <span className="text-zinc-200">
                          {formattedClaimedDate}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleCopyLink}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#100F12] px-4 py-2 text-xs font-bold text-[#FAF4EA] hover:border-[#FEC70A] cursor-pointer whitespace-nowrap"
                    >
                      {copiedLink ? (
                        <>
                          <Check
                            className="h-4 w-4 text-[#FEC70A]"
                            aria-hidden="true"
                          />
                          <span>Receipt Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" aria-hidden="true" />
                          <span>Copy Receipt Link</span>
                        </>
                      )}
                    </button>

                    <Link
                      href={`/?market=${encodeURIComponent(market.id)}`}
                      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#FEC70A] px-4 py-2 text-xs font-bold text-black hover:bg-[#FFD646] whitespace-nowrap"
                    >
                      <span>Open Market</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  </div>

                  {crossDriveChecklist}
                </div>
              ) : canClaimOrDonate ? (
                <div className="space-y-5">
                  <div className="flex items-center gap-2 text-xs font-medium text-[#00F0B5]">
                    <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {isAdmin
                        ? `Admin session verified for ${market.handle}`
                        : `Signed in as post owner ${market.handle}`}
                    </span>
                  </div>

                  {/* Segmented Action Switcher */}
                  <div
                    role="tablist"
                    aria-label="Creator pool action"
                    className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-[#100F12] p-1"
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'claim'}
                      onClick={() => {
                        setActiveTab('claim');
                        setErrorText(null);
                      }}
                      className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        activeTab === 'claim'
                          ? 'bg-[#FEC70A] text-black'
                          : 'text-zinc-400 hover:text-[#FAF4EA]'
                      }`}
                    >
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Claim to 810</span>
                    </button>

                    <button
                      type="button"
                      role="tab"
                      aria-selected={activeTab === 'donate'}
                      onClick={() => {
                        setActiveTab('donate');
                        setErrorText(null);
                      }}
                      className={`inline-flex min-h-[40px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                        activeTab === 'donate'
                          ? 'bg-[#FF3D96] text-black'
                          : 'text-zinc-400 hover:text-[#FAF4EA]'
                      }`}
                    >
                      <HeartHandshake className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Donate to Cause</span>
                    </button>
                  </div>

                  {activeTab === 'claim' ? (
                    <div className="space-y-4">
                      <div>
                        <label
                          htmlFor="claim-handle"
                          className="block text-xs font-medium text-zinc-400 mb-1.5"
                        >
                          {isAdmin
                            ? 'Recipient creator handle'
                            : 'Verified post owner handle'}
                        </label>
                        <input
                          id="claim-handle"
                          type="text"
                          readOnly={!isAdmin}
                          value={isAdmin ? recipientHandle : market.handle}
                          onChange={(e) => setRecipientHandle(e.target.value)}
                          placeholder={market.handle}
                          className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#100F12] px-3.5 text-base sm:text-sm text-[#FAF4EA] placeholder:text-zinc-500 read-only:text-zinc-300 focus:border-[#FEC70A] focus:outline-none"
                        />
                      </div>

                      <div className="divide-y divide-white/10 border-y border-white/10 text-xs font-mono tabular-nums">
                        <div className="flex items-center justify-between py-2.5">
                          <span className="font-sans text-zinc-400">
                            Recipient Handle
                          </span>
                          <span className="text-zinc-200 truncate max-w-[200px]">
                            {effectiveHandle}
                          </span>
                        </div>
                        <div className="flex items-center justify-between py-2.5">
                          <span className="font-sans text-zinc-400">
                            Wallet Credit
                          </span>
                          <span className="font-bold text-[#FEC70A]">
                            +{formatCoinAmount(ccAmount, 'CC')}
                          </span>
                        </div>
                        <div className="flex items-center justify-between py-2.5">
                          <span className="font-sans text-zinc-400">
                            Account Session
                          </span>
                          <span className="text-zinc-200 truncate max-w-[200px]">
                            {privySession
                              ? privySession.handle
                              : 'Admin Verified'}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleAction('claim')}
                        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#FEC70A] px-4 py-2 text-sm font-bold text-black hover:bg-[#FFD646] active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer"
                      >
                        <Sparkles className="h-4 w-4" aria-hidden="true" />
                        <span>
                          {submitting
                            ? 'Processing Claim...'
                            : `Claim ${formatCoinAmount(ccAmount, 'CC')}`}
                        </span>
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-4">
                      <div>
                        <span className="block text-xs font-medium text-zinc-400 mb-1.5">
                          Select cause or foundation
                        </span>
                        <CustomSelect
                          id="donation-cause"
                          ariaLabel="Donate creator pool to a cause"
                          value={selectedCause}
                          options={CAUSE_OPTIONS}
                          onChange={(val) => {
                            setSelectedCause(val);
                            setCustomCause('');
                          }}
                          size="lg"
                          fullWidth
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="claim-custom-cause"
                          className="block text-xs font-medium text-zinc-400 mb-1.5"
                        >
                          Custom charity or community fund (optional)
                        </label>
                        <input
                          id="claim-custom-cause"
                          type="text"
                          value={customCause}
                          onChange={(e) => setCustomCause(e.target.value)}
                          placeholder="e.g. Local Youth Track Club"
                          className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#100F12] px-3.5 text-base sm:text-sm text-[#FAF4EA] placeholder:text-zinc-500 focus:border-[#FF3D96] focus:outline-none"
                        />
                      </div>

                      <button
                        type="button"
                        disabled={submitting}
                        onClick={() => void handleAction('donate')}
                        className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#FF3D96] px-4 py-2 text-sm font-bold text-black hover:bg-[#FF63AB] active:scale-[0.98] disabled:opacity-50 transition-all cursor-pointer"
                      >
                        <HeartHandshake className="h-4 w-4" aria-hidden="true" />
                        <span className="truncate">
                          {submitting
                            ? 'Processing Donation...'
                            : `Donate ${formatCoinAmount(ccAmount, 'CC')} to ${effectiveCause}`}
                        </span>
                      </button>
                    </div>
                  )}

                  {crossDriveChecklist}
                </div>
              ) : (
                <div className="space-y-5">
                  {/* Ownership Lock Notice */}
                  <div className="flex items-start gap-2.5 border-b border-white/10 pb-4">
                    <Lock
                      className="h-4 w-4 shrink-0 text-[#FEC70A] mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <h2 className="text-sm font-bold text-[#FAF4EA]">
                        {isHandleMatch
                          ? `Verify ownership to unlock payouts`
                          : `Claim & Donate reserved for ${market.handle}`}
                      </h2>
                      <p className="text-xs leading-relaxed text-zinc-400">
                        {isHandleMatch
                          ? `You’re signed in as ${privySession?.handle}, but email accounts need ${market.handle}’s private creator claim link or verified social OAuth to claim or donate.`
                          : `Only the signed-in post owner (${market.handle}) can claim or donate this ${formatCoinAmount(ccAmount, 'CC')} pool. As a community member, amplify this post to earn rewards and help bring the creator in.`}
                      </p>
                      {!isHandleMatch && (
                        <button
                          type="button"
                          onClick={() => setPrivyModalOpen(true)}
                          className="inline-flex items-center gap-1.5 pt-0.5 text-xs font-semibold text-[#FEC70A] hover:text-[#FFD646] cursor-pointer"
                        >
                          <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>
                            {privySession
                              ? `Switch account to ${market.handle}`
                              : `Sign in as ${market.handle}`}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Primary Community Amplifier Action */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-zinc-200">
                        Community Amplifier
                      </span>
                      <span className="font-mono tabular-nums text-[#00F0B5]">
                        +{AMPLIFY_REWARD_XP} XP · +{AMPLIFY_REWARD_ATTN} ATTN
                      </span>
                    </div>

                    <button
                      type="button"
                      disabled={hasAmplified || submitting}
                      onClick={() => void handleAction('notify')}
                      className={`flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2 text-sm font-bold transition-all cursor-pointer ${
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
                            Amplified · Earned +{AMPLIFY_REWARD_XP} XP &amp; +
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
                              : `Amplify & Notify ${market.handle}`}
                          </span>
                        </>
                      )}
                    </button>

                    <p className="text-[11px] leading-relaxed text-zinc-400">
                      {formatCompactCount(amplifierCount)}{' '}
                      {amplifierCount === 1 ? 'member has' : 'members have'}{' '}
                      amplified this pool. One reward per signed-in member per
                      market.
                    </p>
                  </div>

                  {crossDriveChecklist}
                </div>
              )}

              {statusNotice && (
                <p
                  role="status"
                  className="text-xs font-semibold text-[#00F0B5]"
                >
                  {statusNotice}
                </p>
              )}

              {errorText && (
                <p
                  role="alert"
                  className="text-xs font-medium text-[#FF5E73]"
                >
                  {errorText}
                </p>
              )}
            </div>

            {/* Footer Metadata */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-black/40 px-6 py-4 text-xs text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                {canClaimOrDonate ? (
                  <ShieldCheck
                    className="h-3.5 w-3.5 shrink-0 text-[#00F0B5]"
                    aria-hidden="true"
                  />
                ) : (
                  <BellRing
                    className="h-3.5 w-3.5 shrink-0 text-[#FEC70A]"
                    aria-hidden="true"
                  />
                )}
                <span>
                  {isAdmin
                    ? 'Verified admin session'
                    : canClaimOrDonate
                      ? `Verified post owner (${market.handle})`
                      : claimToken
                        ? `Private link ready · Sign in as ${market.handle}`
                        : 'Public pool & community amplifier'}
                </span>
              </span>

              <button
                type="button"
                onClick={handleCopyLink}
                className="inline-flex items-center gap-1.5 font-semibold text-[#F7DBB0] hover:text-[#FEC70A] cursor-pointer whitespace-nowrap"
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
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>
          </section>
        </div>
      </main>

      {/* Sign-in Modal for Direct Owner Claim / Community Amplify */}
      <PrivyLoginModal
        isOpen={privyModalOpen}
        onClose={() => setPrivyModalOpen(false)}
        session={privySession}
        sessionToken={sessionToken}
        onAuthenticated={({
          sessionToken: nextToken,
          session,
          account,
        }: {
          sessionToken?: string;
          session: PrivySession;
          account: {ccBalance: number; dailyClaimed: boolean; xp?: number};
          bids: UserBid[];
        }) => {
          if (nextToken) {
            sessionTokenRef.current = nextToken;
            setSessionToken(nextToken);
            try {
              window.localStorage.setItem(SESSION_TOKEN_STORAGE_KEY, nextToken);
            } catch {
              // ignore
            }
          }
          setPrivySession(session);
          setCcBalance(account.ccBalance);
          if (typeof account.xp === 'number') {
            setXp(account.xp);
          }
          setErrorText(null);
          setStatusNotice(
            `Signed in as ${session.handle} · ${formatCoinAmount(account.ccBalance, 'CC')}`
          );
          void refreshPoolState();
        }}
        onLogout={async () => {
          const headers = authHeaders();
          sessionTokenRef.current = null;
          setSessionToken(null);
          try {
            window.localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
          } catch {
            // ignore
          }
          setCcBalance(0);
          setXp(0);
          setLikedMarketIds([]);
          setFollowedHandles([]);
          setPrivySession(null);
          setServerCanClaim(isAdmin);
          setServerIsPostOwner(false);
          setHasAmplified(false);
          try {
            await fetch('/api/auth/session', {method: 'DELETE', headers});
          } catch {
            // ignore
          }
          void refreshPoolState();
        }}
        onDeleteAccount={async () => {
          const headers = authHeaders();
          sessionTokenRef.current = null;
          setSessionToken(null);
          try {
            window.localStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
          } catch {
            // ignore
          }
          setCcBalance(0);
          setXp(0);
          setLikedMarketIds([]);
          setFollowedHandles([]);
          setPrivySession(null);
          setServerCanClaim(isAdmin);
          setServerIsPostOwner(false);
          setHasAmplified(false);
          try {
            await fetch('/api/auth/session?deleteAccount=1', {
              method: 'DELETE',
              headers,
            });
          } catch {
            // ignore
          }
          void refreshPoolState();
        }}
      />
    </div>
  );
}
