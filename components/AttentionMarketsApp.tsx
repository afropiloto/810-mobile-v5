'use client';

import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  ChevronDown,
  ChevronUp,
  Coins,
  Crown,
  Flame,
  LayoutGrid,
  Sparkles,
  Trophy,
  X,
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
import BidSlipPanel from './BidSlipPanel';
import CommentDrawer from './CommentDrawer';
import CreatorClaimModal from './CreatorClaimModal';
import LeaderboardDrawer, {type LeaderboardTab} from './LeaderboardDrawer';
import MarketsDirectoryView from './MarketsDirectoryView';
import My810sView from './My810sView';
import PostMarketCard from './PostMarketCard';
import PrivyLoginModal from './PrivyLoginModal';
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
  const [markets, setMarkets] = useState<AttentionMarket[]>(INITIAL_MARKETS);
  const [activeView, setActiveView] = useState<AppView>('feed');
  const [selectedCategory, setSelectedCategory] =
    useState<MarketCategory>('All');
  const [activeCoin, setActiveCoin] = useState<CoinType>('SC');

  const [scBalance, setScBalance] = useState<number>(25);
  const [ccBalance, setCcBalance] = useState<number>(2500);
  const [dailyClaimed, setDailyClaimed] = useState<boolean>(false);

  const [privySession, setPrivySession] = useState<PrivySession | null>(null);
  const [privyModalOpen, setPrivyModalOpen] = useState<boolean>(false);

  const [activeMarketId, setActiveMarketId] = useState<string>(
    INITIAL_MARKETS[0].id
  );
  const [selectedSide, setSelectedSide] = useState<BidSide>('YES');
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [userBids, setUserBids] = useState<UserBid[]>(INITIAL_USER_BIDS);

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

  // Connect to Creator Socket SSE stream + initial backend state
  useEffect(() => {
    const es = new EventSource('/api/creator-socket');

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'snapshot') {
          setMarkets(data.markets);
          setUserBids(data.bids);
          if (data.account) {
            setScBalance(data.account.scBalance);
            setCcBalance(data.account.ccBalance);
            setDailyClaimed(data.account.dailyClaimed);
          }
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

  const handleSelectBidFromCard = (marketId: string, side: BidSide) => {
    setActiveMarketId(marketId);
    setSelectedSide(side);
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileSheetOpen(true);
    }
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
      return {ok: false, message: 'Sign in with Privy to place a bid.'};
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
        return {ok: false, message: data.error || 'Bid rejected.'};
      }

      setScBalance(data.account.scBalance);
      setCcBalance(data.account.ccBalance);
      setMarkets((prev) =>
        prev.map((m) => (m.id === marketId ? data.market : m))
      );
      setUserBids((prev) => [data.bid, ...prev]);

      showToast(
        `Placed ${formatCoinAmount(amount, coin)} on ${side} (${data.quote.projectedMult.toFixed(2)}x)`
      );

      return {
        ok: true,
        message: `Placed ${formatCoinAmount(amount, coin)} on ${side}. Est. payout ${formatCoinAmount(data.quote.projectedPayout, coin)}.`,
      };
    } catch {
      return {ok: false, message: 'Network error placing bid.'};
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
  const liveBidsCount = userBids.filter((b) => !b.settled).length;

  return (
    <div className="min-h-dvh bg-zinc-950 text-zinc-50 flex flex-col">
      <TopHeader
        activeView={activeView}
        onChangeView={setActiveView}
        activeCoin={activeCoin}
        onToggleCoin={setActiveCoin}
        scBalance={scBalance}
        ccBalance={ccBalance}
        liveBidsCount={liveBidsCount}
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
            className="fixed top-14 lg:top-20 left-1/2 -translate-x-1/2 z-50 rounded-xl border border-[#B4F53C]/40 bg-zinc-900/95 backdrop-blur-md px-4 py-2.5 text-xs font-semibold text-[#B4F53C] shadow-xl whitespace-nowrap"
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
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-2 sm:px-4 lg:px-6 lg:py-5">
          {/* Mobile Horizontal Category Strip */}
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-2 px-1 lg:hidden">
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
                    ? 'bg-[#B4F53C] text-zinc-950'
                    : 'bg-zinc-900 text-zinc-400 border border-white/10'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Desktop 3-Column Command Layout | Mobile Full-Bleed Vertical Reel */}
          <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_380px] lg:gap-8 items-start">
            {/* Desktop Left Rail */}
            <aside className="hidden lg:flex flex-col gap-6 sticky top-20">
              <div className="space-y-3">
                <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-zinc-50 [text-wrap:balance]">
                  Social attention, priced live.
                </h1>
                <p className="text-sm leading-relaxed text-zinc-400">
                  Swipe trending culture, Wellness, Flag Football, Off The Clock
                  athletes, NIL drops, and brands. Climb the Superfan
                  Leaderboard.
                </p>
              </div>

              <div className="border-t border-white/10 pt-5 space-y-2">
                <span className="block text-xs font-semibold text-zinc-400 mb-2">
                  Channels
                </span>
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
                          ? 'bg-zinc-900 text-[#B4F53C] border border-white/10 font-semibold'
                          : 'text-zinc-400 hover:bg-zinc-900/50 hover:text-zinc-100'
                      }`}
                    >
                      <span>{cat}</span>
                      {(cat === 'Off The Clock' ||
                        cat === 'Trending Culture') && (
                        <Flame
                          className="h-3.5 w-3.5 text-amber-400"
                          aria-hidden="true"
                        />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-zinc-900/60 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => openLeaderboardWithTab('leaderboard')}
                    className="inline-flex items-center gap-1.5 font-semibold text-zinc-200 hover:text-[#B4F53C] cursor-pointer"
                  >
                    <Crown
                      className="h-3.5 w-3.5 text-[#B4F53C]"
                      aria-hidden="true"
                    />
                    <span>Leaderboard</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openLeaderboardWithTab('amoe')}
                    className="font-semibold text-[#B4F53C] hover:underline cursor-pointer"
                  >
                    Free AMOE
                  </button>
                </div>

                <div className="space-y-2 text-xs font-mono tabular-nums">
                  <button
                    type="button"
                    onClick={() => setActiveCoin('SC')}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 border transition-colors cursor-pointer ${
                      activeCoin === 'SC'
                        ? 'border-[#B4F53C]/50 bg-[#B4F53C]/10 text-[#B4F53C]'
                        : 'border-white/5 bg-zinc-950/60 text-zinc-300'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 font-sans font-semibold">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      Sweeps (SC)
                    </span>
                    <span className="font-bold">{scBalance.toFixed(2)}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setActiveCoin('CC')}
                    className={`flex w-full items-center justify-between rounded-xl px-3 py-2 border transition-colors cursor-pointer ${
                      activeCoin === 'CC'
                        ? 'border-amber-400/50 bg-amber-400/10 text-amber-300'
                        : 'border-white/5 bg-zinc-950/60 text-zinc-300'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 font-sans font-semibold">
                      <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                      Clout (CC)
                    </span>
                    <span className="font-bold">
                      {Math.round(ccBalance).toLocaleString()}
                    </span>
                  </button>
                </div>
              </div>
            </aside>

            {/* Center Stage: TikTok 9:16 Vertical Snap-Scroll Feed */}
            <div className="relative mx-auto w-full max-w-[440px]">
              {filteredMarkets.length === 0 ? (
                <div className="flex h-[calc(100dvh-160px)] flex-col items-center justify-center rounded-3xl border border-white/10 bg-zinc-900/50 p-8 text-center">
                  <p className="font-display text-lg font-bold text-zinc-200">
                    No posts in {selectedCategory}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSelectedCategory('All')}
                    className="mt-4 min-h-[44px] rounded-xl bg-[#B4F53C] px-4 text-xs font-bold text-zinc-950 cursor-pointer"
                  >
                    Show All Markets
                  </button>
                </div>
              ) : (
                <div className="relative">
                  <div
                    ref={feedContainerRef}
                    onScroll={handleFeedScroll}
                    className="h-[calc(100dvh-164px)] lg:h-[calc(100dvh-112px)] max-h-[820px] w-full overflow-y-scroll snap-y snap-mandatory no-scrollbar rounded-2xl lg:rounded-3xl"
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
            <aside className="hidden lg:block sticky top-20 rounded-3xl border border-white/10 bg-zinc-900/60 p-5">
              {activeMarket && (
                <BidSlipPanel
                  market={activeMarket}
                  selectedSide={selectedSide}
                  onChangeSide={setSelectedSide}
                  activeCoin={activeCoin}
                  onChangeCoin={setActiveCoin}
                  scBalance={scBalance}
                  ccBalance={ccBalance}
                  privySession={privySession}
                  onOpenPrivyLogin={() => setPrivyModalOpen(true)}
                  onPlaceBid={handlePlaceBid}
                  onSettleMarket={handleSettleMarket}
                  onOpenWallet={() => openLeaderboardWithTab('amoe')}
                />
              )}
            </aside>
          </div>
        </main>
      )}

      {/* Mobile Bottom Tab Navigation (56px height, inside 15% sticky cap) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-14 grid-cols-4 items-center border-t border-white/10 bg-zinc-950/90 backdrop-blur-md lg:hidden"
      >
        <button
          type="button"
          onClick={() => setActiveView('feed')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 ${
            activeView === 'feed' ? 'text-[#B4F53C]' : 'text-zinc-400'
          }`}
        >
          <Flame className="h-5 w-5" aria-hidden="true" />
          <span className="text-[10px] font-medium tracking-tight">For You</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView('markets')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 ${
            activeView === 'markets' ? 'text-[#B4F53C]' : 'text-zinc-400'
          }`}
        >
          <LayoutGrid className="h-5 w-5" aria-hidden="true" />
          <span className="text-[10px] font-medium tracking-tight">Markets</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveView('my810s')}
          className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 ${
            activeView === 'my810s' ? 'text-[#B4F53C]' : 'text-zinc-400'
          }`}
        >
          <Trophy className="h-5 w-5" aria-hidden="true" />
          <span className="text-[10px] font-medium tracking-tight">
            {liveBidsCount > 0 ? `My 810s (${liveBidsCount})` : 'My 810s'}
          </span>
        </button>

        <button
          type="button"
          onClick={() => openLeaderboardWithTab('leaderboard')}
          className="flex min-h-[44px] flex-col items-center justify-center gap-0.5 text-zinc-400 hover:text-[#B4F53C]"
        >
          <Crown className="h-5 w-5" aria-hidden="true" />
          <span className="text-[10px] font-medium tracking-tight">
            Leaderboard
          </span>
        </button>
      </nav>

      {/* Mobile Slide-Up Bottom Sheet for Binary Parimutuel Bid Slip */}
      <AnimatePresence>
        {mobileSheetOpen && activeMarket && (
          <motion.div
            initial={{opacity: 0}}
            animate={{opacity: 1}}
            exit={{opacity: 0}}
            transition={{duration: 0.16}}
            className="fixed inset-0 z-50 flex items-end bg-black/70 backdrop-blur-sm lg:hidden"
          >
            <motion.div
              initial={{y: '100%'}}
              animate={{y: 0}}
              exit={{y: '100%'}}
              transition={{type: 'spring', damping: 30, stiffness: 320}}
              className="w-full max-h-[88dvh] overflow-y-auto rounded-t-3xl border-t border-white/15 bg-zinc-950 px-5 pb-6 pt-3"
            >
              <div
                aria-hidden="true"
                className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-zinc-700"
              />
              <div className="flex items-start justify-between gap-3 border-b border-white/10 pb-3 mb-4">
                <div className="min-w-0">
                  <span className="text-xs font-medium text-zinc-400">
                    {activeMarket.handle} · {activeMarket.category}
                  </span>
                  <h2 className="mt-0.5 font-display text-base font-bold text-zinc-50 [text-wrap:balance]">
                    {activeMarket.question}
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  aria-label="Close bid slip"
                  className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl border border-white/10 bg-zinc-900 text-zinc-300"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <BidSlipPanel
                market={activeMarket}
                selectedSide={selectedSide}
                onChangeSide={setSelectedSide}
                activeCoin={activeCoin}
                onChangeCoin={setActiveCoin}
                scBalance={scBalance}
                ccBalance={ccBalance}
                privySession={privySession}
                onOpenPrivyLogin={() => {
                  setMobileSheetOpen(false);
                  setPrivyModalOpen(true);
                }}
                onPlaceBid={handlePlaceBid}
                onSettleMarket={handleSettleMarket}
                onOpenWallet={() => {
                  setMobileSheetOpen(false);
                  openLeaderboardWithTab('amoe');
                }}
                compactHeader
              />
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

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
        onLoginSuccess={(session) => {
          setPrivySession(session);
          showToast(`Signed in via ${session.provider} as ${session.handle}`);
        }}
        onLogout={() => {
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
