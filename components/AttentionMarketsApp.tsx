'use client';

import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  Crown,
  Flame,
  LayoutGrid,
  Trophy,
} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import type {
  AttentionMarket,
  BidSide,
  CoinType,
  MarketCategory,
  PrivySession,
  UserBid,
} from '@/lib/parimutuel';
import {formatCoinAmount} from '@/lib/parimutuel';
import CommentDrawer from './CommentDrawer';
import CreatorClaimModal from './CreatorClaimModal';
import LeaderboardDrawer, {type LeaderboardTab} from './LeaderboardDrawer';
import MarketsDirectoryView from './MarketsDirectoryView';
import My810sView from './My810sView';
import PostMarketCard from './PostMarketCard';
import PrivyLoginModal from './PrivyLoginModal';
import QuickLockInDrawer from './QuickLockInDrawer';
import TopHeader, {type AppView} from './TopHeader';

const FEED_CATEGORIES: MarketCategory[] = [
  'All',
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

export default function AttentionMarketsApp() {
  const [markets, setMarkets] = useState<AttentionMarket[]>([]);
  const [loaded, setLoaded] = useState<boolean>(false);
  const [activeView, setActiveView] = useState<AppView>('feed');
  const [selectedCategory, setSelectedCategory] =
    useState<MarketCategory>('All');
  const [activeCoin, setActiveCoin] = useState<CoinType>('SC');

  const [scBalance, setScBalance] = useState<number>(25);
  const [ccBalance, setCcBalance] = useState<number>(2500);
  const [dailyClaimed, setDailyClaimed] = useState<boolean>(false);

  const [privySession, setPrivySession] = useState<PrivySession | null>(null);
  const [privyModalOpen, setPrivyModalOpen] = useState<boolean>(false);

  const [activeMarketId, setActiveMarketId] = useState<string>('');
  const [selectedSide, setSelectedSide] = useState<BidSide>('YES');
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [userBids, setUserBids] = useState<UserBid[]>([]);

  const [mobileSheetOpen, setMobileSheetOpen] = useState<boolean>(false);
  const [commentMarketId, setCommentMarketId] = useState<string | null>(null);
  const [claimMarketId, setClaimMarketId] = useState<string | null>(null);
  const [leaderboardOpen, setLeaderboardOpen] = useState<boolean>(false);
  const [leaderboardTab, setLeaderboardTab] =
    useState<LeaderboardTab>('leaderboard');
  const [toastText, setToastText] = useState<string | null>(null);

  const feedContainerRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const showToast = useCallback((msg: string) => {
    setToastText(msg);
  }, []);

  const openLeaderboardWithTab = (tab: LeaderboardTab) => {
    setLeaderboardTab(tab);
    setLeaderboardOpen(true);
  };

  useEffect(() => {
    if (!toastText) return;
    const t = setTimeout(() => setToastText(null), 3200);
    return () => clearTimeout(t);
  }, [toastText]);

  const applySnapshot = useCallback(
    (data: {
      markets: AttentionMarket[];
      bids: UserBid[];
      session?: PrivySession | null;
      account?: {scBalance: number; ccBalance: number; dailyClaimed: boolean};
    }) => {
      setMarkets(data.markets);
      setUserBids(data.bids);
      if (data.session) setPrivySession(data.session);
      if (data.account) {
        setScBalance(data.account.scBalance);
        setCcBalance(data.account.ccBalance);
        setDailyClaimed(data.account.dailyClaimed);
      }
      setLoaded(true);
    },
    []
  );

  // Live markets: load on mount, then poll so new/resolved markets and payouts appear.
  useEffect(() => {
    let stopped = false;
    const load = async () => {
      try {
        const res = await fetch('/api/markets', {cache: 'no-store'});
        if (!res.ok) return;
        const data = await res.json();
        if (!stopped && Array.isArray(data.markets)) applySnapshot(data);
      } catch {
        // keep showing the last known state
      }
    };
    load();
    const timer = setInterval(load, 10000);
    return () => {
      stopped = true;
      clearInterval(timer);
    };
  }, [applySnapshot]);

  // Offline demo only: Creator Socket SSE stream (live mode answers 204 and uses polling).
  useEffect(() => {
    const es = new EventSource('/api/creator-socket');

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'snapshot') {
          applySnapshot(data);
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
    return markets.filter((m) => {
      if (selectedCategory === 'All') return true;
      if (selectedCategory === 'Off The Clock') {
        return m.category === 'Off The Clock' || m.isOffTheClock;
      }
      return (
        m.category === selectedCategory || m.subCategory === selectedCategory
      );
    });
  }, [markets, selectedCategory]);

  const activeMarket = useMemo(() => {
    return (
      filteredMarkets.find((m) => m.id === activeMarketId) ??
      filteredMarkets[0] ??
      markets[0]
    );
  }, [filteredMarkets, activeMarketId, markets]);

  const commentDrawerMarket = useMemo(() => {
    if (!commentMarketId) return null;
    return markets.find((m) => m.id === commentMarketId) ?? null;
  }, [markets, commentMarketId]);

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
    commentMarketId,
    claimMarketId,
    mobileSheetOpen,
    filteredMarkets,
    activeMarket,
    scrollToMarketIndex,
  ]);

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
      showToast(
        side === 'YES'
          ? 'Swiped left · lockIn YES selected'
          : 'Swiped right · lockIn NO selected'
      );
    }
    setMobileSheetOpen(true);
  };

  const handleOpenComments = (marketId: string) => {
    setActiveMarketId(marketId);
    setCommentMarketId(marketId);
  };

  const handleOpenCreatorClaim = (marketId: string) => {
    setActiveMarketId(marketId);
    setClaimMarketId(marketId);
  };

  const handleNotifyCreator = async (marketId: string) => {
    try {
      const res = await fetch('/api/creator-claim', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({marketId, action: 'notify'}),
      });
      const data = await res.json();
      if (res.ok && data.market) {
        setMarkets((prev) =>
          prev.map((m) => (m.id === marketId ? data.market : m))
        );
        showToast(`Sent claim link notification to ${data.market.handle}`);
      }
    } catch {
      showToast('Failed to notify creator.');
    }
  };

  const handleAddComment = async (
    marketId: string,
    text: string,
    stance?: BidSide
  ) => {
    const handle = privySession?.handle ?? '@guest.810';
    try {
      const res = await fetch('/api/comments', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({marketId, handle, text, stance}),
      });
      const data = await res.json();
      if (res.ok && data.market) {
        setMarkets((prev) =>
          prev.map((m) => (m.id === marketId ? data.market : m))
        );
      }
    } catch {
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
      return {ok: false, message: 'Sign in with Privy to lockIn.'};
    }

    try {
      const res = await fetch('/api/bids', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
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

      setScBalance(data.account.scBalance);
      setCcBalance(data.account.ccBalance);
      setMarkets((prev) =>
        prev.map((m) => (m.id === marketId ? data.market : m))
      );
      setUserBids((prev) => [data.bid, ...prev]);

      showToast(
        `lockIn confirmed: ${formatCoinAmount(amount, coin)} on ${side} (${data.quote.projectedMult.toFixed(2)}x)`
      );

      return {
        ok: true,
        message: `lockIn confirmed: ${formatCoinAmount(amount, coin)} on ${side}. Est. payout ${formatCoinAmount(data.quote.projectedPayout, coin)}.`,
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
      setScBalance(data.account.scBalance);
      setCcBalance(data.account.ccBalance);

      if (data.scWonTotal > 0 || data.ccWonTotal > 0) {
        showToast(
          `Settled ${winningSide} — Won ${
            data.scWonTotal > 0 ? formatCoinAmount(data.scWonTotal, 'SC') : ''
          } ${data.ccWonTotal > 0 ? formatCoinAmount(data.ccWonTotal, 'CC') : ''}`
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
    try {
      const res = await fetch('/api/amoe', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({type: 'daily'}),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setDailyClaimed(true);
        setScBalance(data.account.scBalance);
        setCcBalance(data.account.ccBalance);
        showToast('Daily AMOE Drop claimed: +5.00 SC & +500 CC');
      }
    } catch {
      showToast('Failed to claim daily AMOE.');
    }
  };

  const handleSubmitDigitalAmoe = async (
    emailOrHandle: string
  ): Promise<{ok: boolean; code: string}> => {
    try {
      const res = await fetch('/api/amoe', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({type: 'digital', emailOrHandle}),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setScBalance(data.account.scBalance);
        showToast(`Credited +10.00 SC via AMOE (${emailOrHandle})`);
        return {ok: true, code: data.code};
      }
    } catch {
      // fallthrough
    }
    return {ok: false, code: ''};
  };

  const handleClaimCreatorPack = async (
    packName: string,
    ccGain: number,
    scBonus: number
  ) => {
    try {
      const res = await fetch('/api/amoe', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({type: 'pack', ccGain, scBonus}),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setScBalance(data.account.scBalance);
        setCcBalance(data.account.ccBalance);
        showToast(
          `${packName}: +${ccGain.toLocaleString()} CC & +${scBonus} Free SC`
        );
      }
    } catch {
      showToast('Failed to apply creator pack.');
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
    <div className="mx-auto min-h-dvh w-full max-w-[480px] bg-zinc-950 text-zinc-50 flex flex-col pb-[calc(3.5rem+env(safe-area-inset-bottom))]">
      <TopHeader
        activeView={activeView}
        onChangeView={setActiveView}
        activeCoin={activeCoin}
        onToggleCoin={setActiveCoin}
        scBalance={scBalance}
        ccBalance={ccBalance}
        privySession={privySession}
        onOpenLeaderboard={() => openLeaderboardWithTab('leaderboard')}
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
            className="fixed top-14 left-1/2 -translate-x-1/2 z-50 rounded-xl border border-[#CCFF00]/40 bg-zinc-900/95 backdrop-blur-md px-4 py-2.5 text-xs font-semibold text-[#CCFF00] shadow-xl whitespace-nowrap"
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
        <main className="w-full flex-1 px-2">
          {/* Mobile Horizontal Category Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-2 px-1">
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
                className={`min-h-[34px] rounded-xl px-3 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedCategory === cat
                    ? 'bg-[#CCFF00] text-zinc-950'
                    : 'bg-zinc-900 text-zinc-400 border border-white/10'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div>
            {/* Center Stage: TikTok 9:16 Vertical Snap-Scroll Feed */}
            <div className="relative w-full">
              {!loaded ? (
                <div className="flex h-[calc(100dvh-160px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col items-center justify-center rounded-3xl border border-white/10 bg-zinc-900/50 p-8 text-center">
                  <p className="font-display text-lg font-bold text-zinc-200">
                    Loading live markets…
                  </p>
                </div>
              ) : markets.length === 0 ? (
                <div className="flex h-[calc(100dvh-160px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col items-center justify-center rounded-3xl border border-white/10 bg-zinc-900/50 p-8 text-center">
                  <p className="font-display text-lg font-bold text-zinc-200">
                    Today’s markets are opening soon
                  </p>
                  <p className="mt-2 text-sm text-zinc-400">
                    New trending markets open throughout the day.
                  </p>
                </div>
              ) : filteredMarkets.length === 0 ? (
                <div className="flex h-[calc(100dvh-160px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] flex-col items-center justify-center rounded-3xl border border-white/10 bg-zinc-900/50 p-8 text-center">
                  <p className="font-display text-lg font-bold text-zinc-200">
                    No posts in {selectedCategory}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('All')}
                    className="mt-4 min-h-[44px] rounded-xl bg-[#CCFF00] px-4 text-xs font-bold text-zinc-950 cursor-pointer"
                  >
                    Show All Markets
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <div
                    ref={feedContainerRef}
                    onScroll={handleFeedScroll}
                    className="h-[calc(100dvh-164px-env(safe-area-inset-top)-env(safe-area-inset-bottom))] w-full overflow-y-scroll snap-y snap-mandatory no-scrollbar rounded-2xl"
                  >
                    {filteredMarkets.map((market) => (
                      <div
                        key={market.id}
                        ref={(el) => {
                          cardRefs.current[market.id] = el;
                        }}
                        className="h-full w-full snap-start shrink-0 pb-1"
                      >
                        <PostMarketCard
                          market={market}
                          activeCoin={activeCoin}
                          isActive={market.id === activeMarket?.id}
                          isLiked={Boolean(likedIds[market.id])}
                          onToggleLike={handleToggleLike}
                          onSelectBid={handleSelectBidFromCard}
                          onOpenComments={handleOpenComments}
                          onOpenCreatorClaim={handleOpenCreatorClaim}
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </main>
      )}

      {/* Mobile Bottom Tab Navigation (56px height, inside 15% sticky cap) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-1/2 z-40 grid h-[calc(3.5rem+env(safe-area-inset-bottom))] w-full max-w-[480px] -translate-x-1/2 grid-cols-4 items-start border-t border-white/10 bg-zinc-950/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md"
      >
        <button
          type="button"
          onClick={() => setActiveView('feed')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 ${
            activeView === 'feed' ? 'text-[#CCFF00]' : 'text-zinc-400'
          }`}
        >
          <Flame className="h-5 w-5" aria-hidden="true" />
          <span className="text-[10px] font-medium tracking-tight">For You</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView('markets')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 ${
            activeView === 'markets' ? 'text-[#CCFF00]' : 'text-zinc-400'
          }`}
        >
          <LayoutGrid className="h-5 w-5" aria-hidden="true" />
          <span className="text-[10px] font-medium tracking-tight">Markets</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView('my810s')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 ${
            activeView === 'my810s' ? 'text-[#CCFF00]' : 'text-zinc-400'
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
          className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-zinc-400 hover:text-[#CCFF00]"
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
        activeCoin={activeCoin}
        onChangeCoin={setActiveCoin}
        scBalance={scBalance}
        ccBalance={ccBalance}
        privySession={privySession}
        onOpenPrivyLogin={() => setPrivyModalOpen(true)}
        onPlaceBid={handlePlaceBid}
        onOpenFreeAmoe={() => openLeaderboardWithTab('amoe')}
      />

      {/* Live Slide-Up Comment Drawer (Stays on Main Page) */}
      <CommentDrawer
        market={commentDrawerMarket}
        isOpen={commentDrawerMarket !== null}
        onClose={() => setCommentMarketId(null)}
        userHandle={privySession?.handle ?? '@guest.810'}
        onAddComment={handleAddComment}
      />

      {/* Creator Pool Claim Link Modal */}
      <CreatorClaimModal
        market={claimDrawerMarket}
        isOpen={claimDrawerMarket !== null}
        onClose={() => setClaimMarketId(null)}
        onNotifyCreator={handleNotifyCreator}
      />

      {/* Privy Social Login Modal */}
      <PrivyLoginModal
        isOpen={privyModalOpen}
        onClose={() => setPrivyModalOpen(false)}
        session={privySession}
        onLoginSuccess={async (session) => {
          try {
            const res = await fetch('/api/auth/session', {
              method: 'POST',
              headers: {'Content-Type': 'application/json'},
              body: JSON.stringify({
                handle: session.handle,
                provider: session.provider,
                displayName: session.displayName,
              }),
            });
            const data = await res.json();
            if (res.ok && data.ok) {
              setPrivySession(data.session);
              setScBalance(data.account.scBalance);
              setCcBalance(data.account.ccBalance);
              setDailyClaimed(data.account.dailyClaimed);
              setUserBids(data.bids);
              showToast(
                `Signed in via ${data.session.provider} as ${data.session.handle}`
              );
              return;
            }
          } catch {
            // fallback
          }
          setPrivySession(session);
          showToast(`Signed in via ${session.provider} as ${session.handle}`);
        }}
        onLogout={async () => {
          try {
            const res = await fetch('/api/auth/session', {method: 'DELETE'});
            const data = await res.json();
            if (res.ok && data.ok) {
              setScBalance(data.account.scBalance);
              setCcBalance(data.account.ccBalance);
              setDailyClaimed(data.account.dailyClaimed);
              setUserBids(data.bids);
            }
          } catch {
            // ignore
          }
          setPrivySession(null);
          showToast('Signed out.');
        }}
      />

      {/* Gamified Superfan Leaderboard, Loserboard & Free AMOE Drawer */}
      <LeaderboardDrawer
        isOpen={leaderboardOpen}
        activeTab={leaderboardTab}
        onChangeTab={setLeaderboardTab}
        onClose={() => setLeaderboardOpen(false)}
        scBalance={scBalance}
        ccBalance={ccBalance}
        dailyClaimed={dailyClaimed}
        privySession={privySession}
        onOpenPrivyLogin={() => setPrivyModalOpen(true)}
        onClaimDailyDrop={handleClaimDailyDrop}
        onSubmitDigitalAmoe={handleSubmitDigitalAmoe}
        onClaimCreatorPack={handleClaimCreatorPack}
        onSwitchActiveCoin={setActiveCoin}
      />
    </div>
  );
}
