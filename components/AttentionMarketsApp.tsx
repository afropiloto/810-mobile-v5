'use client';

import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Crown,
  Flame,
  LayoutGrid,
  Link2,
  Sparkles,
  Trophy,
} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {INITIAL_MARKETS, INITIAL_USER_BIDS} from '@/lib/initial-markets';
import type {
  AttentionMarket,
  BidSide,
  CoinType,
  MarketCategory,
  PrivySession,
  UserBid,
} from '@/lib/parimutuel';
import {formatCoinAmount} from '@/lib/parimutuel';
import BidCelebrationOverlay, {
  type BidCelebrationEvent,
  playLockInChime,
} from './BidCelebrationOverlay';
import BidSlipPanel from './BidSlipPanel';
import {SpectrumRule} from './BrandWordmark';
import CreatorClaimModal from './CreatorClaimModal';
import CustomSelect, {type SelectOption} from './CustomSelect';
import LeaderboardDrawer, {type LeaderboardTab} from './LeaderboardDrawer';
import MarketsDirectoryView from './MarketsDirectoryView';
import My810sView from './My810sView';
import PostMarketCard from './PostMarketCard';
import PrivyLoginModal from './PrivyLoginModal';
import PullSocialPostModal from './PullSocialPostModal';
import QuickLockInDrawer from './QuickLockInDrawer';
import ShareMarketModal from './ShareMarketModal';
import TopHeader, {type AppView} from './TopHeader';

const FEED_CATEGORIES: MarketCategory[] = [
  'All',
  'Viral Rivals',
  'Trending Culture',
  'Off The Clock',
  'Wellness',
  'Flag Football',
  'Athletes',
  'NIL',
  'Creators',
  'Events',
  'Brands',
];

type MarketSort = 'hot' | 'ending' | 'pool' | 'progress';

const SORT_OPTIONS: SelectOption<MarketSort>[] = [
  {value: 'hot', label: 'Hot', shortLabel: 'Hot'},
  {value: 'ending', label: 'Ending Soon', shortLabel: 'Ending'},
  {value: 'pool', label: 'Top Pool', shortLabel: 'Pool'},
  {value: 'progress', label: 'Near Goal', shortLabel: 'Goal'},
];

export default function AttentionMarketsApp() {
  const [markets, setMarkets] = useState<AttentionMarket[]>(INITIAL_MARKETS);
  const [activeView, setActiveView] = useState<AppView>('feed');
  const [selectedCategory, setSelectedCategory] =
    useState<MarketCategory>('All');
  const [sortBy, setSortBy] = useState<MarketSort>('hot');
  const activeCoin: CoinType = 'CC';

  const [ccBalance, setCcBalance] = useState<number>(25000);
  const [dailyClaimed, setDailyClaimed] = useState<boolean>(false);

  const [privySession, setPrivySession] = useState<PrivySession | null>(null);
  const [privyModalOpen, setPrivyModalOpen] = useState<boolean>(false);

  const [activeMarketId, setActiveMarketId] = useState<string>(
    INITIAL_MARKETS[0].id
  );
  const [selectedSide, setSelectedSide] = useState<BidSide>('YES');
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [followedCreators, setFollowedCreators] = useState<
    Record<string, boolean>
  >({});
  const [userBids, setUserBids] = useState<UserBid[]>(INITIAL_USER_BIDS);

  const [mobileSheetOpen, setMobileSheetOpen] = useState<boolean>(false);
  const [commentMarketId, setCommentMarketId] = useState<string | null>(null);
  const [claimMarketId, setClaimMarketId] = useState<string | null>(null);
  const [shareMarketId, setShareMarketId] = useState<string | null>(null);
  const [pullPostOpen, setPullPostOpen] = useState<boolean>(false);
  const [isVideoMuted, setIsVideoMuted] = useState<boolean>(false);
  const [audioNeedsGesture, setAudioNeedsGesture] = useState<boolean>(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState<boolean>(false);
  const [leaderboardTab, setLeaderboardTab] =
    useState<LeaderboardTab>('leaderboard');
  const [toastText, setToastText] = useState<string | null>(null);
  const [bidCelebration, setBidCelebration] =
    useState<BidCelebrationEvent | null>(null);

  const feedContainerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const showToast = useCallback((msg: string) => {
    setToastText(msg);
  }, []);

  const handleAudioNeedsGesture = useCallback(() => {
    setAudioNeedsGesture(true);
  }, []);

  const handleToggleVideoMute = useCallback(() => {
    if (audioNeedsGesture) {
      setAudioNeedsGesture(false);
      setIsVideoMuted(false);
      return;
    }
    setIsVideoMuted((prev) => !prev);
  }, [audioNeedsGesture]);

  useEffect(() => {
    if (!audioNeedsGesture || isVideoMuted) return;
    const unlockAudio = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-video-mute-btn="true"]')) return;
      setAudioNeedsGesture(false);
    };
    window.addEventListener('pointerdown', unlockAudio, {
      once: true,
      capture: true,
    });
    window.addEventListener('keydown', unlockAudio, {
      once: true,
      capture: true,
    });
    return () => {
      window.removeEventListener('pointerdown', unlockAudio, {capture: true});
      window.removeEventListener('keydown', unlockAudio, {capture: true});
    };
  }, [audioNeedsGesture, isVideoMuted]);

  const openLeaderboardWithTab = (tab: LeaderboardTab) => {
    setLeaderboardTab(tab);
    setLeaderboardOpen(true);
  };

  useEffect(() => {
    if (!toastText) return;
    const t = setTimeout(() => setToastText(null), 3200);
    return () => clearTimeout(t);
  }, [toastText]);

  useEffect(() => {
    if (!bidCelebration) return;
    const t = setTimeout(() => setBidCelebration(null), 2300);
    return () => clearTimeout(t);
  }, [bidCelebration]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sharedId = new URLSearchParams(window.location.search).get('market');
    if (sharedId && INITIAL_MARKETS.some((m) => m.id === sharedId)) {
      const t = setTimeout(() => {
        setActiveMarketId(sharedId);
        const el = cardRefs.current[sharedId];
        if (el) {
          el.scrollIntoView({behavior: 'auto', block: 'start'});
        }
      }, 80);
      return () => clearTimeout(t);
    }
  }, []);

  // Connect to Creator Socket SSE stream + initial backend state
  useEffect(() => {
    const es = new EventSource('/api/creator-socket');

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'snapshot') {
          setMarkets(data.markets);
          setUserBids(data.bids);
          if (data.session) {
            setPrivySession(data.session);
          }
          if (data.account) {
            setCcBalance(data.account.ccBalance);
            setDailyClaimed(data.account.dailyClaimed);
          }
          if (Array.isArray(data.likedMarketIds)) {
            const nextLiked: Record<string, boolean> = {};
            for (const id of data.likedMarketIds) nextLiked[id] = true;
            setLikedIds(nextLiked);
          }
          if (Array.isArray(data.followedHandles)) {
            const nextFollowed: Record<string, boolean> = {};
            for (const h of data.followedHandles) nextFollowed[h] = true;
            setFollowedCreators(nextFollowed);
          }
        } else if (data.type === 'market_created' && data.market) {
          setMarkets((prev) =>
            prev.some((m) => m.id === data.market.id)
              ? prev
              : [data.market, ...prev]
          );
        } else if (
          data.type === 'market_update' ||
          data.type === 'creator_claim_update'
        ) {
          setMarkets((prev) =>
            prev.map((m) => (m.id === data.market.id ? data.market : m))
          );
        } else if (data.type === 'new_comment') {
          setMarkets((prev) =>
            prev.map((m) => {
              if (m.id !== data.marketId) return m;
              if (m.comments.some((c) => c.id === data.comment.id)) return m;
              const optIndex = m.comments.findIndex(
                (c) =>
                  c.id.startsWith('opt-') &&
                  c.handle === data.comment.handle &&
                  c.text === data.comment.text
              );
              if (optIndex !== -1) {
                const updated = [...m.comments];
                updated[optIndex] = data.comment;
                return {...m, comments: updated};
              }
              return {...m, comments: [data.comment, ...m.comments]};
            })
          );
        } else if (data.type === 'social_sync') {
          setMarkets((prev) =>
            prev.map((m) =>
              m.id === data.marketId
                ? {
                    ...m,
                    currentMetricValue: data.currentMetricValue,
                    likesCount: data.likesCount,
                  }
                : m
            )
          );
        }
      } catch {
        // Ignore malformed socket frames
      }
    };

    return () => {
      es.close();
    };
  }, []);

  // Local 1-second smooth countdown display tick
  useEffect(() => {
    const timer = setInterval(() => {
      setMarkets((prev) =>
        prev.map((m) =>
          m.status === 'LIVE' && m.closesInSeconds > 0
            ? {...m, closesInSeconds: m.closesInSeconds - 1}
            : m
        )
      );
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const filteredMarkets = useMemo(() => {
    const filtered = markets.filter((m) => {
      if (selectedCategory === 'All') return true;
      if (selectedCategory === 'Off The Clock') {
        return m.category === 'Off The Clock' || m.isOffTheClock;
      }
      return (
        m.category === selectedCategory || m.subCategory === selectedCategory
      );
    });

    if (sortBy === 'hot') return filtered;

    return [...filtered].sort((a, b) => {
      if (sortBy === 'ending') {
        if (a.status !== b.status) return a.status === 'LIVE' ? -1 : 1;
        return a.closesInSeconds - b.closesInSeconds;
      }
      if (sortBy === 'pool') {
        const poolA = a.pools[activeCoin].yes + a.pools[activeCoin].no;
        const poolB = b.pools[activeCoin].yes + b.pools[activeCoin].no;
        return poolB - poolA;
      }
      const pctA =
        a.targetMetricValue > 0
          ? a.currentMetricValue / a.targetMetricValue
          : 0;
      const pctB =
        b.targetMetricValue > 0
          ? b.currentMetricValue / b.targetMetricValue
          : 0;
      return pctB - pctA;
    });
  }, [markets, selectedCategory, sortBy, activeCoin]);

  const activeMarket = useMemo(() => {
    return (
      filteredMarkets.find((m) => m.id === activeMarketId) ??
      filteredMarkets[0] ??
      markets[0]
    );
  }, [filteredMarkets, activeMarketId, markets]);

  const claimDrawerMarket = useMemo(() => {
    if (!claimMarketId) return null;
    return markets.find((m) => m.id === claimMarketId) ?? null;
  }, [markets, claimMarketId]);

  const handleFeedScroll = useCallback(() => {
    const container = feedContainerRef.current;
    if (!container) return;
    const scrollTop = container.scrollTop;
    const height = container.clientHeight;
    if (height <= 0) return;

    const index = Math.round(scrollTop / height);
    const target = filteredMarkets[index];
    if (target && target.id !== activeMarketId) {
      setActiveMarketId(target.id);
      setCommentMarketId(null);
    }
  }, [filteredMarkets, activeMarketId]);

  const scrollToMarketIndex = useCallback(
    (index: number) => {
      const target = filteredMarkets[index];
      if (!target) return;
      setActiveMarketId(target.id);
      const el = cardRefs.current[target.id];
      if (el) {
        el.scrollIntoView({behavior: 'smooth', block: 'start'});
      }
    },
    [filteredMarkets]
  );

  // Keyboard Up/Down support on desktop feed
  useEffect(() => {
    if (
      activeView !== 'feed' ||
      leaderboardOpen ||
      privyModalOpen ||
      pullPostOpen ||
      commentMarketId !== null ||
      claimMarketId !== null ||
      mobileSheetOpen
    ) {
      return;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const currentIdx = filteredMarkets.findIndex(
        (m) => m.id === activeMarket?.id
      );
      if (e.key === 'ArrowDown' && currentIdx < filteredMarkets.length - 1) {
        e.preventDefault();
        scrollToMarketIndex(currentIdx + 1);
      } else if (e.key === 'ArrowUp' && currentIdx > 0) {
        e.preventDefault();
        scrollToMarketIndex(currentIdx - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    activeView,
    leaderboardOpen,
    privyModalOpen,
    pullPostOpen,
    commentMarketId,
    claimMarketId,
    mobileSheetOpen,
    filteredMarkets,
    activeMarket,
    scrollToMarketIndex,
  ]);

  const handleToggleFollow = async (handle: string) => {
    const nextFollowing = !followedCreators[handle];
    setFollowedCreators((prev) => ({...prev, [handle]: nextFollowing}));
    showToast(
      nextFollowing ? `Following ${handle}` : `Unfollowed ${handle}`
    );
    try {
      await fetch('/api/social/metrics', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          action: 'follow',
          handle,
          following: nextFollowing,
        }),
      });
    } catch {
      // Non-fatal UI sync fallback
    }
  };

  const handleToggleLike = async (marketId: string) => {
    const nextLiked = !likedIds[marketId];
    setLikedIds((prev) => ({...prev, [marketId]: nextLiked}));

    try {
      const res = await fetch('/api/social/metrics', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          marketId,
          action: 'like',
          likesDelta: nextLiked ? 1 : -1,
        }),
      });
      const data = await res.json();
      if (res.ok && data.market) {
        setMarkets((prev) =>
          prev.map((m) => (m.id === marketId ? data.market : m))
        );
      }
    } catch {
      // Non-fatal UI sync fallback
    }
  };

  const handleSelectBidFromCard = (
    marketId: string,
    side: BidSide,
    source: 'tap' | 'swipe' = 'tap'
  ) => {
    setActiveMarketId(marketId);
    setSelectedSide(side);
    if (source === 'swipe') {
      const target = markets.find((m) => m.id === marketId);
      const sideLabel = target?.rivalsMatchup
        ? side === 'YES'
          ? target.rivalsMatchup.rightLabel
          : target.rivalsMatchup.leftLabel
        : side;
      showToast(
        side === 'YES'
          ? `Swiped right · lockIn ${sideLabel} selected`
          : `Swiped left · lockIn ${sideLabel} selected`
      );
    }
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileSheetOpen(true);
    }
  };

  const handleOpenComments = (marketId: string) => {
    setActiveMarketId(marketId);
    setCommentMarketId((prev) => (prev === marketId ? null : marketId));
  };

  const handleOpenCreatorClaim = (marketId: string) => {
    setActiveMarketId(marketId);
    setClaimMarketId(marketId);
  };

  const handleCreatorClaimAction = async (
    marketId: string,
    action: 'notify' | 'claim' | 'donate',
    options?: {recipientHandle?: string; donatedCause?: string}
  ): Promise<{ok: boolean; error?: string}> => {
    try {
      const res = await fetch('/api/creator-claim', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          marketId,
          action,
          recipientHandle: options?.recipientHandle,
          donatedCause: options?.donatedCause,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return {ok: false, error: data.error || 'Could not update creator pool.'};
      }
      if (data.market) {
        setMarkets((prev) =>
          prev.map((m) => (m.id === marketId ? data.market : m))
        );
        if (action === 'notify') {
          showToast(`Sent claim link notification to ${data.market.handle}`);
        } else if (action === 'claim') {
          showToast(
            `Claimed creator pool for ${data.market.creatorPool.recipientHandle || data.market.handle}`
          );
        } else {
          showToast(
            `Donated pool to ${data.market.creatorPool.donatedCause}`
          );
        }
      }
      return {ok: true};
    } catch {
      return {ok: false, error: 'Network error updating creator pool.'};
    }
  };

  const handleAddComment = async (
    marketId: string,
    text: string,
    stance?: BidSide
  ) => {
    const handle = privySession?.handle ?? '@guest.810';
    const cleanText = text.trim();
    if (!cleanText) return;

    const optimisticId = `opt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const optimisticComment = {
      id: optimisticId,
      handle,
      text: cleanText,
      stance,
      timeAgo: 'Just now',
    };

    setMarkets((prev) =>
      prev.map((m) =>
        m.id === marketId
          ? {...m, comments: [optimisticComment, ...m.comments]}
          : m
      )
    );

    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({marketId, handle, text: cleanText, stance}),
      });
      const data = await res.json();
      if (res.ok && data.comment) {
        setMarkets((prev) =>
          prev.map((m) => {
            if (m.id !== marketId) return m;
            const alreadySynced = m.comments.some(
              (c) => c.id === data.comment.id
            );
            if (alreadySynced) {
              return {
                ...m,
                comments: m.comments.filter((c) => c.id !== optimisticId),
              };
            }
            return {
              ...m,
              comments: m.comments.map((c) =>
                c.id === optimisticId ? data.comment : c
              ),
            };
          })
        );
      } else {
        setMarkets((prev) =>
          prev.map((m) =>
            m.id === marketId
              ? {
                  ...m,
                  comments: m.comments.filter((c) => c.id !== optimisticId),
                }
              : m
          )
        );
        showToast(data.error || 'Could not post comment.');
      }
    } catch {
      setMarkets((prev) =>
        prev.map((m) =>
          m.id === marketId
            ? {
                ...m,
                comments: m.comments.filter((c) => c.id !== optimisticId),
              }
            : m
        )
      );
      showToast('Could not post comment.');
    }
  };

  const handlePlaceBid = async (
    marketId: string,
    side: BidSide,
    amount: number,
    coin: CoinType
  ): Promise<{ok: boolean; message: string}> => {
    if (!privySession) {
      setPrivyModalOpen(true);
      return {ok: false, message: 'Sign in to lockIn.'};
    }

    const playerId = `${privySession.provider.toLowerCase()}:${privySession.handle.toLowerCase()}`;

    try {
      const res = await fetch('/api/bids', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          playerId,
          marketId,
          side,
          amount,
          coin,
          handle: privySession.handle,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        return {ok: false, message: data.error || 'lockIn rejected.'};
      }

      setCcBalance(data.account.ccBalance);
      setMarkets((prev) =>
        prev.map((m) => (m.id === marketId ? data.market : m))
      );
      setUserBids((prev) => [data.bid, ...prev]);

      const sideLabel = data.market?.rivalsMatchup
        ? side === 'YES'
          ? data.market.rivalsMatchup.rightLabel
          : data.market.rivalsMatchup.leftLabel
        : side;

      playLockInChime(side);
      setBidCelebration({
        id: data.bid?.id || `cel-${Date.now()}`,
        amount,
        coin,
        side,
        sideLabel,
        projectedMult: data.quote.projectedMult,
        projectedPayout: data.quote.projectedPayout,
        handle: data.market.handle,
      });

      showToast(
        `lockIn confirmed: ${formatCoinAmount(amount, coin)} on ${sideLabel} (${data.quote.projectedMult.toFixed(2)}x)`
      );

      return {
        ok: true,
        message: `lockIn confirmed: ${formatCoinAmount(amount, coin)} on ${sideLabel}. Est. payout ${formatCoinAmount(data.quote.projectedPayout, coin)}.`,
      };
    } catch {
      return {ok: false, message: 'Network error submitting lockIn.'};
    }
  };

  const handleSettleMarket = async (marketId: string, winningSide: BidSide) => {
    try {
      const res = await fetch('/api/markets/settle', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({marketId, winningSide}),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        showToast(data.error || 'Could not settle market.');
        return;
      }

      setMarkets((prev) =>
        prev.map((m) => (m.id === marketId ? data.market : m))
      );
      setUserBids(data.bids);
      setCcBalance(data.account.ccBalance);

      const wonTotal = data.ccWonTotal ?? 0;
      if (wonTotal > 0) {
        showToast(
          `Settled ${winningSide} — Won ${formatCoinAmount(wonTotal, 'CC')}`
        );
      } else {
        showToast(`${data.market.handle} settled ${winningSide}.`);
      }
    } catch {
      showToast('Network error settling market.');
    }
  };

  const handleClaimDailyDrop = async () => {
    if (dailyClaimed) return;
    const playerId = privySession
      ? `${privySession.provider.toLowerCase()}:${privySession.handle.toLowerCase()}`
      : undefined;
    try {
      const res = await fetch('/api/daily-attn', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({type: 'daily', playerId}),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setDailyClaimed(true);
        setCcBalance(data.account.ccBalance);
        showToast('Daily Free Drop claimed: +500 ATTN');
      } else {
        showToast(data.error || 'Could not claim daily ATTN.');
      }
    } catch {
      showToast('Failed to claim daily ATTN.');
    }
  };

  const handleClaimFreeRefill = async () => {
    const playerId = privySession
      ? `${privySession.provider.toLowerCase()}:${privySession.handle.toLowerCase()}`
      : undefined;
    try {
      const res = await fetch('/api/daily-attn', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({type: 'refill', playerId}),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setCcBalance(data.account.ccBalance);
        showToast('+2,500 ATTN free refill added');
      } else {
        showToast(data.error || 'Refill unlocks when balance drops below 2,500 ATTN.');
      }
    } catch {
      showToast('Failed to request free ATTN refill.');
    }
  };

  const handleJumpToMarket = (marketId: string) => {
    setSelectedCategory('All');
    setActiveMarketId(marketId);
    setActiveView('feed');
    setTimeout(() => {
      const el = cardRefs.current[marketId];
      if (el) {
        el.scrollIntoView({behavior: 'smooth', block: 'start'});
      }
    }, 60);
  };

  const currentFeedIndex = Math.max(
    0,
    filteredMarkets.findIndex((m) => m.id === activeMarket?.id)
  );

  return (
    <div
      className={`bg-black text-[#FAF4EA] flex flex-col ${
        activeView === 'feed'
          ? 'fixed inset-0 overflow-hidden lg:static lg:h-auto lg:min-h-dvh lg:overflow-visible'
          : 'min-h-dvh pb-16 lg:pb-0'
      }`}
    >
      <TopHeader
        activeView={activeView}
        onChangeView={setActiveView}
        attnBalance={ccBalance}
        privySession={privySession}
        onOpenLeaderboard={() => openLeaderboardWithTab('leaderboard')}
        onOpenDailyDrop={() => openLeaderboardWithTab('daily')}
        onOpenPrivyLogin={() => setPrivyModalOpen(true)}
      />

      {/* Live Inline Toast */}
      <AnimatePresence>
        {toastText && (
          <motion.div
            initial={{opacity: 0, y: -12}}
            animate={{opacity: 1, y: 0}}
            exit={{opacity: 0, y: -12}}
            transition={{duration: 0.18}}
            role="status"
            className="fixed top-14 lg:top-20 left-1/2 -translate-x-1/2 z-50 rounded-xl border border-[#FEC70A]/45 bg-[#100F12]/95 backdrop-blur-md px-4 py-2.5 text-xs font-semibold text-[#FEC70A] shadow-xl whitespace-nowrap"
          >
            {toastText}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Main Content */}
      {activeView === 'markets' && (
        <MarketsDirectoryView
          markets={markets}
          activeCoin={activeCoin}
          selectedCategory={selectedCategory}
          onSelectCategory={setSelectedCategory}
          onOpenInFeed={handleJumpToMarket}
          onOpenImportPost={() => setPullPostOpen(true)}
        />
      )}

      {activeView === 'my810s' && (
        <My810sView
          bids={userBids}
          markets={markets}
          onJumpToMarket={handleJumpToMarket}
        />
      )}

      {activeView === 'feed' && (
        <main className="mx-auto w-full max-w-[1440px] flex-1 min-h-0 flex flex-col px-0 lg:px-6 lg:py-5">
          {/* Desktop 3-Column Command Layout | Mobile Full-Bleed Vertical Reel */}
          <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[260px_minmax(0,1fr)_380px] lg:gap-8 lg:items-start">
            {/* Desktop Left Rail */}
            <aside className="hidden lg:flex flex-col gap-6 sticky top-20 z-30">
              <div className="space-y-3">
                <h1 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-[#F7DBB0] [text-wrap:balance]">
                  Social attention, priced live.
                </h1>
                <p className="text-sm leading-relaxed text-zinc-400">
                  Swipe trending culture, Wellness, Flag Football, Off The Clock
                  athletes, NIL drops, and brands. Climb the Superfan
                  Leaderboard.
                </p>
              </div>

              <div className="border-t border-white/10 pt-5 space-y-2">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <span className="text-xs font-semibold text-zinc-400">
                    Channels
                  </span>
                  <CustomSelect
                    ariaLabel="Sort markets"
                    value={sortBy}
                    options={SORT_OPTIONS}
                    prefix="Sort:"
                    align="right"
                    size="compact"
                    onChange={(val) => {
                      setSortBy(val);
                      if (feedContainerRef.current) {
                        feedContainerRef.current.scrollTop = 0;
                      }
                    }}
                    leadingIcon={
                      <ArrowUpDown
                        className="h-3 w-3 text-[#FEC70A]"
                        aria-hidden="true"
                      />
                    }
                  />
                </div>
                <div className="flex flex-col gap-1">
                  {FEED_CATEGORIES.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setSelectedCategory(cat);
                        if (feedContainerRef.current) {
                          feedContainerRef.current.scrollTop = 0;
                        }
                      }}
                      className={`flex min-h-[36px] items-center justify-between rounded-xl px-3.5 text-sm font-medium text-left transition-colors cursor-pointer ${
                        selectedCategory === cat
                          ? 'bg-[#100F12] text-[#FEC70A] border border-[#FEC70A]/30 font-semibold'
                          : 'text-zinc-400 hover:bg-[#100F12]/70 hover:text-[#FAF4EA]'
                      }`}
                    >
                      <span>{cat}</span>
                      {(cat === 'Viral Rivals' ||
                        cat === 'Off The Clock' ||
                        cat === 'Trending Culture') && (
                        <Flame
                          className="h-3.5 w-3.5 text-[#FC7705]"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-hidden rounded-2xl border border-[#F7DBB0]/15 bg-[#100F12]">
                <SpectrumRule />
                <div className="p-4 space-y-3">
                  <div className="flex items-center justify-between text-xs">
                    <button
                      type="button"
                      onClick={() => openLeaderboardWithTab('leaderboard')}
                      className="inline-flex items-center gap-1.5 font-semibold text-zinc-200 hover:text-[#FEC70A] cursor-pointer"
                    >
                      <Crown
                        className="h-3.5 w-3.5 text-[#FEC70A]"
                        aria-hidden="true"
                      />
                      <span>Leaderboard</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openLeaderboardWithTab('daily')}
                      className="font-semibold text-[#FEC70A] hover:underline cursor-pointer"
                    >
                      Daily ATTN
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => openLeaderboardWithTab('daily')}
                    className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 border border-[#FEC70A]/45 bg-[#FEC70A]/10 text-[#FEC70A] text-xs font-mono tabular-nums cursor-pointer hover:bg-[#FEC70A]/15 transition-colors"
                  >
                    <span className="inline-flex items-center gap-1.5 font-sans font-semibold">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      ATTN Balance
                    </span>
                    <span className="font-bold">
                      {Math.round(ccBalance).toLocaleString()} ATTN
                    </span>
                  </button>

                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <span className="text-[11px] text-zinc-400">
                      Free-to-play · Zero buy-in
                    </span>
                    <button
                      type="button"
                      onClick={() => setPullPostOpen(true)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-zinc-200 hover:border-[#FEC70A]/55 hover:text-[#FEC70A] transition-colors cursor-pointer"
                    >
                      <Link2 className="h-3 w-3" aria-hidden="true" />
                      Pull Post
                    </button>
                  </div>
                </div>
              </div>
            </aside>

            {/* Center Stage: TikTok 9:16 Vertical Snap-Scroll Feed */}
            <div className="relative mx-auto w-full lg:max-w-[440px] flex-1 min-h-0 flex flex-col lg:block lg:flex-none">
              {filteredMarkets.length === 0 ? (
                <div className="flex flex-1 min-h-0 lg:h-[calc(100dvh-112px)] flex-col items-center justify-center rounded-none lg:rounded-3xl border border-white/10 bg-[#100F12] p-8 text-center">
                  <p className="font-display text-lg font-bold text-[#FAF4EA]">
                    No posts in {selectedCategory}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('All')}
                    className="mt-4 min-h-[44px] rounded-xl bg-[#FEC70A] px-4 text-xs font-bold text-black cursor-pointer"
                  >
                    Show All Markets
                  </button>
                </div>
              ) : (
                <div className="relative flex-1 min-h-0 flex flex-col lg:block lg:h-full">
                  <div
                    ref={feedContainerRef}
                    onScroll={handleFeedScroll}
                    className="flex-1 min-h-0 lg:flex-none lg:h-[calc(100dvh-112px)] lg:max-h-[820px] w-full overflow-y-scroll snap-y snap-mandatory no-scrollbar rounded-none lg:rounded-3xl"
                  >
                    {filteredMarkets.map((market) => (
                      <div
                        key={market.id}
                        ref={(el) => {
                          cardRefs.current[market.id] = el;
                        }}
                        className="h-full w-full snap-start shrink-0 pb-0 lg:pb-1"
                      >
                        <PostMarketCard
                          market={market}
                          activeCoin={activeCoin}
                          isActive={market.id === activeMarket?.id}
                          isLiked={Boolean(likedIds[market.id])}
                          isFollowing={Boolean(followedCreators[market.handle])}
                          isCommentsOpen={commentMarketId === market.id}
                          isVideoMuted={isVideoMuted}
                          audioNeedsGesture={audioNeedsGesture}
                          userHandle={privySession?.handle ?? '@guest.810'}
                          onToggleLike={handleToggleLike}
                          onToggleFollow={handleToggleFollow}
                          onSelectBid={handleSelectBidFromCard}
                          onOpenComments={handleOpenComments}
                          onAddComment={handleAddComment}
                          onOpenCreatorClaim={handleOpenCreatorClaim}
                          onOpenShare={(id) => setShareMarketId(id)}
                          onToggleVideoMute={handleToggleVideoMute}
                          onAudioNeedsGesture={handleAudioNeedsGesture}
                        />
                      </div>
                    ))}
                  </div>

                  {/* Desktop Quick Up/Down Reel Steppers */}
                  <div className="hidden lg:flex flex-col gap-2 absolute -right-14 top-1/2 -translate-y-1/2">
                    <button
                      type="button"
                      onClick={() =>
                        scrollToMarketIndex(Math.max(0, currentFeedIndex - 1))
                      }
                      disabled={currentFeedIndex === 0}
                      aria-label="Previous post"
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-zinc-900 text-zinc-200 hover:border-white/30 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronUp className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <span className="text-center font-mono text-[11px] tabular-nums text-zinc-500">
                      {currentFeedIndex + 1}/{filteredMarkets.length}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        scrollToMarketIndex(
                          Math.min(filteredMarkets.length - 1, currentFeedIndex + 1)
                        )
                      }
                      disabled={currentFeedIndex >= filteredMarkets.length - 1}
                      aria-label="Next post"
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-zinc-900 text-zinc-200 hover:border-white/30 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronDown className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Desktop Right Rail: Live Dynamic Parimutuel Bid Slip */}
            <aside className="hidden lg:block sticky top-20 overflow-hidden rounded-3xl border border-[#F7DBB0]/15 bg-[#100F12]">
              <SpectrumRule />
              <div className="p-5">
                {activeMarket && (
                  <BidSlipPanel
                    market={activeMarket}
                    selectedSide={selectedSide}
                    onChangeSide={setSelectedSide}
                    attnBalance={ccBalance}
                    privySession={privySession}
                    onOpenPrivyLogin={() => setPrivyModalOpen(true)}
                    onPlaceBid={handlePlaceBid}
                    onSettleMarket={handleSettleMarket}
                    onOpenDailyAttn={() => openLeaderboardWithTab('daily')}
                  />
                )}
              </div>
            </aside>
          </div>
        </main>
      )}

      {/* Mobile Bottom Tab Navigation (flex-anchored on feed for exact full-screen fit) */}
      <nav
        aria-label="Mobile navigation"
        className={`${
          activeView === 'feed'
            ? 'shrink-0'
            : 'fixed bottom-0 left-0 right-0'
        } z-40 grid min-h-[52px] grid-cols-4 items-center border-t border-white/10 bg-black/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-md lg:hidden`}
      >
        <button
          type="button"
          onClick={() => setActiveView('feed')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 ${
            activeView === 'feed' ? 'text-[#FEC70A]' : 'text-zinc-400'
          }`}
        >
          <Flame className="h-5 w-5" aria-hidden="true" />
          <span className="text-[10px] font-medium tracking-tight">For You</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView('markets')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 ${
            activeView === 'markets' ? 'text-[#FEC70A]' : 'text-zinc-400'
          }`}
        >
          <LayoutGrid className="h-5 w-5" aria-hidden="true" />
          <span className="text-[10px] font-medium tracking-tight">Markets</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView('my810s')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 ${
            activeView === 'my810s' ? 'text-[#FEC70A]' : 'text-zinc-400'
          }`}
        >
          <Trophy className="h-5 w-5" aria-hidden="true" />
          <span className="text-[10px] font-medium tracking-tight">
            My 810s
          </span>
        </button>

        <button
          type="button"
          onClick={() => openLeaderboardWithTab('leaderboard')}
          className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-zinc-400 hover:text-[#FEC70A]"
        >
          <Crown className="h-5 w-5" aria-hidden="true" />
          <span className="text-[10px] font-medium tracking-tight">
            Leaderboard
          </span>
        </button>
      </nav>

      {/* Compact Slide-Up Amount Drawer for Quick lockIn */}
      <QuickLockInDrawer
        isOpen={mobileSheetOpen}
        onClose={() => setMobileSheetOpen(false)}
        market={activeMarket ?? null}
        selectedSide={selectedSide}
        onChangeSide={setSelectedSide}
        attnBalance={ccBalance}
        privySession={privySession}
        onOpenPrivyLogin={() => setPrivyModalOpen(true)}
        onPlaceBid={handlePlaceBid}
        onOpenDailyAttn={() => openLeaderboardWithTab('daily')}
      />

      {/* Creator Pool Claim Link Modal */}
      <CreatorClaimModal
        market={claimDrawerMarket}
        isOpen={claimDrawerMarket !== null}
        onClose={() => setClaimMarketId(null)}
        onCreatorAction={handleCreatorClaimAction}
      />

      {/* High-Energy Bid Confirmation Burst */}
      <BidCelebrationOverlay celebration={bidCelebration} />

      {/* Social Share Sheet */}
      <ShareMarketModal
        market={markets.find((m) => m.id === shareMarketId) ?? null}
        activeCoin={activeCoin}
        isOpen={shareMarketId !== null}
        onClose={() => setShareMarketId(null)}
        onShared={(label) => {
          showToast(label);
          if (shareMarketId) {
            fetch('/api/social/metrics', {
              method: 'POST',
              headers: {'Content-Type': 'application/json'},
              body: JSON.stringify({marketId: shareMarketId, action: 'share'}),
            }).catch(() => {});
          }
        }}
      />

      {/* Privy Social & Email OTP Account Modal */}
      <PrivyLoginModal
        isOpen={privyModalOpen}
        onClose={() => setPrivyModalOpen(false)}
        session={privySession}
        onAuthenticated={({
          session,
          account,
          bids,
          likedMarketIds,
          followedHandles,
        }) => {
          setPrivySession(session);
          setCcBalance(account.ccBalance);
          setDailyClaimed(account.dailyClaimed);
          setUserBids(bids);
          if (Array.isArray(likedMarketIds)) {
            const nextLiked: Record<string, boolean> = {};
            for (const id of likedMarketIds) nextLiked[id] = true;
            setLikedIds(nextLiked);
          }
          if (Array.isArray(followedHandles)) {
            const nextFollowed: Record<string, boolean> = {};
            for (const h of followedHandles) nextFollowed[h] = true;
            setFollowedCreators(nextFollowed);
          }
          showToast(
            `Signed in via ${session.provider} as ${session.handle}`
          );
        }}
        onLogout={async () => {
          try {
            const res = await fetch('/api/auth/session', {method: 'DELETE'});
            const data = await res.json();
            if (res.ok && data.ok) {
              setCcBalance(data.account.ccBalance);
              setDailyClaimed(data.account.dailyClaimed);
              setUserBids(data.bids);
              const nextLiked: Record<string, boolean> = {};
              for (const id of data.likedMarketIds ?? []) nextLiked[id] = true;
              setLikedIds(nextLiked);
              const nextFollowed: Record<string, boolean> = {};
              for (const h of data.followedHandles ?? []) nextFollowed[h] = true;
              setFollowedCreators(nextFollowed);
            }
          } catch {
            // ignore
          }
          setPrivySession(null);
          showToast('Signed out.');
        }}
        onDeleteAccount={async () => {
          try {
            const res = await fetch('/api/auth/session?deleteAccount=1', {
              method: 'DELETE',
            });
            const data = await res.json();
            if (res.ok && data.ok) {
              setCcBalance(data.account.ccBalance);
              setDailyClaimed(data.account.dailyClaimed);
              setUserBids(data.bids);
              setLikedIds({});
              setFollowedCreators({});
            }
          } catch {
            // ignore
          }
          setPrivySession(null);
          showToast('Account & data deleted.');
        }}
      />

      {/* Gamified Superfan Leaderboard, Loserboard & Daily ATTN Drawer */}
      <LeaderboardDrawer
        isOpen={leaderboardOpen}
        activeTab={leaderboardTab}
        onChangeTab={setLeaderboardTab}
        onClose={() => setLeaderboardOpen(false)}
        attnBalance={ccBalance}
        dailyClaimed={dailyClaimed}
        privySession={privySession}
        onOpenPrivyLogin={() => setPrivyModalOpen(true)}
        onClaimDailyDrop={handleClaimDailyDrop}
        onClaimFreeRefill={handleClaimFreeRefill}
      />

      {/* Fast Social Post Importer Drawer */}
      <PullSocialPostModal
        isOpen={pullPostOpen}
        onClose={() => setPullPostOpen(false)}
        onImported={(market) => {
          setMarkets((prev) =>
            prev.some((m) => m.id === market.id) ? prev : [market, ...prev]
          );
          handleJumpToMarket(market.id);
          showToast(`Pulled ${market.handle} into feed`);
        }}
      />
    </div>
  );
}
