'use client';

import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ChevronDown, ChevronUp} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {useCreatorSocket} from '@/hooks/useCreatorSocket';
import {INITIAL_MARKETS} from '@/lib/initial-markets';
import {filterAndSortMarkets, type MarketSort} from '@/lib/market-filters';
import type {
  AttentionMarket,
  BidSide,
  CoinType,
  MarketCategory,
  PrivySession,
  UserBid,
} from '@/lib/parimutuel';
import {
  formatCoinAmount,
  getSideDisplayLabel,
  toBooleanLookup,
} from '@/lib/parimutuel';
import AppLaunchSplash from './AppLaunchSplash';
import BidCelebrationOverlay, {
  type BidCelebrationEvent,
  playLockInChime,
} from './BidCelebrationOverlay';
import BidSlipPanel from './BidSlipPanel';
import {SpectrumRule} from './BrandWordmark';
import CreatorClaimModal from './CreatorClaimModal';
import DesktopLeftRail from './DesktopLeftRail';
import LeaderboardDrawer, {type LeaderboardTab} from './LeaderboardDrawer';
import MarketsDirectoryView from './MarketsDirectoryView';
import MobileBottomNav from './MobileBottomNav';
import My810sView from './My810sView';
import PostMarketCard from './PostMarketCard';
import PrivyLoginModal from './PrivyLoginModal';
import QuickLockInDrawer from './QuickLockInDrawer';
import ShareMarketModal from './ShareMarketModal';
import TopHeader, {type AppView} from './TopHeader';

const INITIAL_ORDERED_MARKETS = filterAndSortMarkets(INITIAL_MARKETS, {
  category: 'All',
  sortBy: 'hot',
  activeCoin: 'CC',
});

export default function AttentionMarketsApp() {
  const [markets, setMarkets] = useState<AttentionMarket[]>(INITIAL_MARKETS);
  const [activeView, setActiveView] = useState<AppView>('feed');
  const [selectedCategory, setSelectedCategory] =
    useState<MarketCategory>('All');
  const [sortBy, setSortBy] = useState<MarketSort>('hot');
  const activeCoin: CoinType = 'CC';

  const [ccBalance, setCcBalance] = useState<number>(0);
  const [xp, setXp] = useState<number>(0);
  const [dailyClaimed, setDailyClaimed] = useState<boolean>(false);

  const [privySession, setPrivySession] = useState<PrivySession | null>(null);
  const [privyModalOpen, setPrivyModalOpen] = useState<boolean>(false);

  const [activeMarketId, setActiveMarketId] = useState<string>(
    INITIAL_ORDERED_MARKETS[0]?.id ?? INITIAL_MARKETS[0].id
  );
  const [selectedSide, setSelectedSide] = useState<BidSide>('YES');
  const [likedIds, setLikedIds] = useState<Record<string, boolean>>({});
  const [followedCreators, setFollowedCreators] = useState<
    Record<string, boolean>
  >({});
  const [userBids, setUserBids] = useState<UserBid[]>([]);

  const [mobileSheetOpen, setMobileSheetOpen] = useState<boolean>(false);
  const [commentMarketId, setCommentMarketId] = useState<string | null>(null);
  const [claimMarketId, setClaimMarketId] = useState<string | null>(null);
  const [shareMarketId, setShareMarketId] = useState<string | null>(null);
  const [isVideoMuted, setIsVideoMuted] = useState<boolean>(false);
  const [audioNeedsGesture, setAudioNeedsGesture] = useState<boolean>(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState<boolean>(false);
  const [leaderboardTab, setLeaderboardTab] =
    useState<LeaderboardTab>('leaderboard');
  const [toastText, setToastText] = useState<string | null>(null);
  const [bidCelebration, setBidCelebration] =
    useState<BidCelebrationEvent | null>(null);

  const feedContainerRef = useRef<HTMLDivElement | null>(null);
  const wheelStateRef = useRef<{
    dir: number;
    accum: number;
    cooldownUntil: number;
    lastEventAt: number;
    peakDelta: number;
  }>({dir: 0, accum: 0, cooldownUntil: 0, lastEventAt: 0, peakDelta: 0});
  const touchDragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startTime: number;
    axis: 'x' | 'y' | null;
    lastDy: number;
  }>({active: false, startX: 0, startY: 0, startTime: 0, axis: null, lastDy: 0});
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isTouchDragging, setIsTouchDragging] = useState(false);

  const viewedMarketsRef = useRef<Set<string>>(new Set());
  const userNavigatedFeedRef = useRef<boolean>(false);
  const selectedCategoryRef = useRef<MarketCategory>(selectedCategory);
  const sortByRef = useRef<MarketSort>(sortBy);
  useEffect(() => {
    selectedCategoryRef.current = selectedCategory;
    sortByRef.current = sortBy;
  }, [selectedCategory, sortBy]);
  const marketsRef = useRef<AttentionMarket[]>(INITIAL_MARKETS);
  useEffect(() => {
    marketsRef.current = markets;
  }, [markets]);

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
      userNavigatedFeedRef.current = true;
      const t = setTimeout(() => {
        setActiveMarketId(sharedId);
      }, 40);
      return () => clearTimeout(t);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (privySession) {
      try {
        window.localStorage.setItem(
          '810_saved_session',
          JSON.stringify({
            handle: privySession.handle,
            provider: privySession.provider,
            displayName: privySession.displayName,
            email: privySession.email,
          })
        );
      } catch {
        // ignore storage quota errors
      }
    }
  }, [privySession]);

  useCreatorSocket({
    onSnapshot: (data) => {
      setMarkets(data.markets);
      if (!userNavigatedFeedRef.current) {
        const ordered = filterAndSortMarkets(data.markets, {
          category: selectedCategoryRef.current,
          sortBy: sortByRef.current,
          activeCoin,
        });
        if (ordered[0]) {
          setActiveMarketId(ordered[0].id);
        }
      }
      setUserBids(data.bids);
      if (data.session) {
        setPrivySession(data.session);
      } else if (typeof window !== 'undefined') {
        try {
          const raw = window.localStorage.getItem('810_saved_session');
          if (raw) {
            const saved = JSON.parse(raw) as Partial<PrivySession>;
            if (saved?.handle && saved?.provider) {
              fetch('/api/auth/session', {
                method: 'POST',
                headers: {'Content-Type': 'application/json'},
                body: JSON.stringify({
                  mode: 'social',
                  provider: saved.provider,
                  handle: saved.handle,
                  displayName: saved.displayName,
                  email: saved.email,
                }),
              })
                .then((r) => r.json())
                .then((res) => {
                  if (res.ok && res.session) {
                    setPrivySession(res.session);
                    if (res.account) {
                      setCcBalance(res.account.ccBalance);
                      setDailyClaimed(res.account.dailyClaimed);
                      if (typeof res.account.xp === 'number') {
                        setXp(res.account.xp);
                      }
                    }
                    if (Array.isArray(res.bids)) setUserBids(res.bids);
                  }
                })
                .catch(() => {});
            }
          }
        } catch {
          // ignore
        }
      }
      if (data.account) {
        setCcBalance(data.account.ccBalance);
        setDailyClaimed(data.account.dailyClaimed);
        if (typeof data.account.xp === 'number') {
          setXp(data.account.xp);
        }
      }
      if (Array.isArray(data.likedMarketIds)) {
        setLikedIds(toBooleanLookup(data.likedMarketIds));
      }
      if (Array.isArray(data.followedHandles)) {
        setFollowedCreators(toBooleanLookup(data.followedHandles));
      }
    },
    onMarketCreated: (market) => {
      setMarkets((prev) =>
        prev.some((m) => m.id === market.id) ? prev : [market, ...prev]
      );
    },
    onMarketUpdated: (market) => {
      const prevMarket = marketsRef.current.find((m) => m.id === market.id);
      const justSettled =
        prevMarket?.status === 'LIVE' && market.status === 'SETTLED';
      setMarkets((prev) =>
        prev.map((m) => (m.id === market.id ? market : m))
      );
      if (justSettled) {
        fetch('/api/auth/session')
          .then((r) => r.json())
          .then((data) => {
            if (data.ok) {
              if (data.account) {
                setCcBalance(data.account.ccBalance);
                setDailyClaimed(data.account.dailyClaimed);
                if (typeof data.account.xp === 'number') {
                  setXp(data.account.xp);
                }
              }
              if (Array.isArray(data.bids)) {
                setUserBids(data.bids);
              }
            }
          })
          .catch(() => {});
      }
    },
    onNewComment: (marketId, comment) => {
      setMarkets((prev) =>
        prev.map((m) => {
          if (m.id !== marketId) return m;
          if (m.comments.some((c) => c.id === comment.id)) return m;
          const optIndex = m.comments.findIndex(
            (c) =>
              c.id.startsWith('opt-') &&
              c.handle === comment.handle &&
              c.text === comment.text
          );
          if (optIndex !== -1) {
            const updated = [...m.comments];
            updated[optIndex] = comment;
            return {...m, comments: updated};
          }
          return {...m, comments: [comment, ...m.comments]};
        })
      );
    },
    onSocialSync: (
      marketId,
      currentMetricValue,
      likesCount,
      vitalsTelemetry,
      stravaTelemetry,
      sharesCount,
      viewsCount,
      outboundClicks
    ) => {
      setMarkets((prev) =>
        prev.map((m) =>
          m.id === marketId
            ? {
                ...m,
                currentMetricValue,
                likesCount,
                ...(typeof sharesCount === 'number' ? {sharesCount} : {}),
                ...(typeof viewsCount === 'number' ? {viewsCount} : {}),
                ...(typeof outboundClicks === 'number' ? {outboundClicks} : {}),
                ...(vitalsTelemetry ? {vitalsTelemetry} : {}),
                ...(stravaTelemetry ? {stravaTelemetry} : {}),
              }
            : m
        )
      );
    },
  });

  // Track real active feed card view telemetry (debounced once per market)
  useEffect(() => {
    if (activeView !== 'feed' || !activeMarketId) return;
    if (viewedMarketsRef.current.has(activeMarketId)) return;
    const timer = setTimeout(() => {
      viewedMarketsRef.current.add(activeMarketId);
      fetch('/api/social/metrics', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({marketId: activeMarketId, action: 'view'}),
      })
        .then((res) => res.json())
        .then((data) => {
          if (data.ok && data.market) {
            setMarkets((prev) =>
              prev.map((m) => (m.id === data.market.id ? data.market : m))
            );
          }
        })
        .catch(() => {});
    }, 700);
    return () => clearTimeout(timer);
  }, [activeView, activeMarketId]);

  // Periodic visibility-gated sync so cross-instance Supabase updates stay fresh
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const syncFeed = () => {
      if (document.visibilityState !== 'visible') return;
      fetch('/api/markets')
        .then((r) => r.json())
        .then((data) => {
          if (Array.isArray(data.markets)) {
            setMarkets(data.markets);
          }
          if (data.account) {
            setCcBalance(data.account.ccBalance);
            setDailyClaimed(data.account.dailyClaimed);
            if (typeof data.account.xp === 'number') {
              setXp(data.account.xp);
            }
          }
          if (Array.isArray(data.bids)) {
            setUserBids(data.bids);
          }
        })
        .catch(() => {});
    };
    const interval = setInterval(syncFeed, 15000);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') syncFeed();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);

  const filteredMarkets = useMemo(
    () =>
      filterAndSortMarkets(markets, {
        category: selectedCategory,
        sortBy,
        activeCoin,
      }),
    [markets, selectedCategory, sortBy, activeCoin]
  );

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

  const currentFeedIndex = Math.max(
    0,
    filteredMarkets.findIndex((m) => m.id === activeMarket?.id)
  );

  const filteredMarketsRef = useRef(filteredMarkets);
  const currentIndexRef = useRef(currentFeedIndex);
  const modalsOpenRef = useRef(false);

  useEffect(() => {
    filteredMarketsRef.current = filteredMarkets;
    currentIndexRef.current = currentFeedIndex;
  }, [filteredMarkets, currentFeedIndex]);

  useEffect(() => {
    modalsOpenRef.current = Boolean(
      leaderboardOpen ||
        privyModalOpen ||
        commentMarketId !== null ||
        claimMarketId !== null ||
        shareMarketId !== null ||
        mobileSheetOpen
    );
  }, [
    leaderboardOpen,
    privyModalOpen,
    commentMarketId,
    claimMarketId,
    shareMarketId,
    mobileSheetOpen,
  ]);

  const scrollToMarketIndex = useCallback((index: number) => {
    const list = filteredMarketsRef.current;
    if (list.length === 0) return;
    const safeIndex = Math.min(Math.max(0, index), list.length - 1);
    const target = list[safeIndex];
    if (!target) return;
    userNavigatedFeedRef.current = true;
    setActiveMarketId(target.id);
    setCommentMarketId(null);
  }, []);

  // Desktop mouse wheel / trackpad gesture-locked 1-card stepper (bound once per feed view)
  useEffect(() => {
    const container = feedContainerRef.current;
    if (!container || activeView !== 'feed') return;

    const onWheel = (e: WheelEvent) => {
      if (modalsOpenRef.current || e.ctrlKey) return;
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('[data-feed-scrollable="true"]')) return;

      const absDelta = Math.abs(e.deltaY);
      if (absDelta < 3 || absDelta < Math.abs(e.deltaX)) return;

      e.preventDefault();
      const now = Date.now();
      const ws = wheelStateRef.current;
      const dir = e.deltaY > 0 ? 1 : -1;

      if (dir !== ws.dir || now - ws.lastEventAt > 160) {
        ws.accum = 0;
        ws.cooldownUntil = 0;
        ws.peakDelta = 0;
      }

      ws.dir = dir;
      ws.lastEventAt = now;

      if (now < ws.cooldownUntil) {
        ws.peakDelta = Math.max(ws.peakDelta, absDelta);
        return;
      }

      ws.accum += absDelta;
      if (ws.accum < 32) return;

      const list = filteredMarketsRef.current;
      const curIdx = currentIndexRef.current;
      const nextIdx = Math.min(list.length - 1, Math.max(0, curIdx + dir));

      ws.accum = 0;
      ws.cooldownUntil = now + 380;
      ws.peakDelta = absDelta;

      if (nextIdx !== curIdx) {
        scrollToMarketIndex(nextIdx);
      }
    };

    container.addEventListener('wheel', onWheel, {passive: false});
    return () => container.removeEventListener('wheel', onWheel);
  }, [activeView, scrollToMarketIndex]);

  // Keyboard Up/Down support on desktop feed
  useEffect(() => {
    if (activeView !== 'feed') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (modalsOpenRef.current) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const list = filteredMarketsRef.current;
      const curIdx = currentIndexRef.current;
      if (e.key === 'ArrowDown' && curIdx < list.length - 1) {
        e.preventDefault();
        scrollToMarketIndex(curIdx + 1);
      } else if (e.key === 'ArrowUp' && curIdx > 0) {
        e.preventDefault();
        scrollToMarketIndex(curIdx - 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeView, scrollToMarketIndex]);

  const handleFeedTouchStart = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (modalsOpenRef.current || e.touches.length !== 1) return;
      const targetEl = e.target as HTMLElement | null;
      if (targetEl?.closest('[data-feed-scrollable="true"]')) return;
      const t = e.touches[0];
      touchDragRef.current = {
        active: true,
        startX: t.clientX,
        startY: t.clientY,
        startTime: Date.now(),
        axis: null,
        lastDy: 0,
      };
    },
    []
  );

  const handleFeedTouchMove = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      const td = touchDragRef.current;
      if (!td.active || e.touches.length !== 1) return;
      const t = e.touches[0];
      const dx = t.clientX - td.startX;
      const dy = t.clientY - td.startY;

      if (!td.axis) {
        if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.15) {
          td.axis = 'x';
          td.active = false;
          return;
        }
        if (Math.abs(dy) > 8) {
          td.axis = 'y';
          setIsTouchDragging(true);
        } else {
          return;
        }
      }

      if (td.axis === 'y') {
        const curIdx = currentIndexRef.current;
        const maxIdx = filteredMarketsRef.current.length - 1;
        const atTop = curIdx === 0 && dy > 0;
        const atBottom = curIdx >= maxIdx && dy < 0;
        const damped = atTop || atBottom ? Math.round(dy * 0.28) : dy;
        td.lastDy = dy;
        setDragOffsetY(damped);
      }
    },
    []
  );

  const handleFeedTouchEnd = useCallback(() => {
    const td = touchDragRef.current;
    if (!td.active && td.axis !== 'y') {
      return;
    }
    const dy = td.lastDy;
    const dt = Math.max(16, Date.now() - td.startTime);
    const velocity = dy / dt;
    const curIdx = currentIndexRef.current;
    const maxIdx = filteredMarketsRef.current.length - 1;

    td.active = false;
    td.axis = null;
    td.lastDy = 0;
    setIsTouchDragging(false);
    setDragOffsetY(0);

    if ((dy < -48 || velocity < -0.32) && curIdx < maxIdx) {
      scrollToMarketIndex(curIdx + 1);
    } else if ((dy > 48 || velocity > 0.32) && curIdx > 0) {
      scrollToMarketIndex(curIdx - 1);
    }
  }, [scrollToMarketIndex]);

  const requireSocialSignIn = useCallback(
    (reason = 'Sign in with a social account to play & earn XP') => {
      showToast(reason);
      setPrivyModalOpen(true);
    },
    [showToast]
  );

  const handleToggleFollow = async (handle: string) => {
    if (!privySession) {
      requireSocialSignIn('Sign in with a social account to follow & earn XP');
      return;
    }
    const nextFollowing = !followedCreators[handle];
    setFollowedCreators((prev) => ({...prev, [handle]: nextFollowing}));
    showToast(
      nextFollowing ? `Following ${handle}` : `Unfollowed ${handle}`
    );
    try {
      const res = await fetch('/api/social/metrics', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          action: 'follow',
          handle,
          following: nextFollowing,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFollowedCreators((prev) => ({...prev, [handle]: !nextFollowing}));
        if (res.status === 401) {
          requireSocialSignIn();
        }
        return;
      }
      if (data.account && typeof data.account.xp === 'number') {
        setXp(data.account.xp);
      }
    } catch {
      // Non-fatal UI sync fallback
    }
  };

  const handleToggleLike = async (marketId: string) => {
    if (!privySession) {
      requireSocialSignIn('Sign in with a social account to like & earn XP');
      return;
    }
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
      if (!res.ok) {
        setLikedIds((prev) => ({...prev, [marketId]: !nextLiked}));
        if (res.status === 401) {
          requireSocialSignIn();
        }
        return;
      }
      if (data.market) {
        setMarkets((prev) =>
          prev.map((m) => (m.id === marketId ? data.market : m))
        );
      }
      if (data.account && typeof data.account.xp === 'number') {
        setXp(data.account.xp);
      }
    } catch {
      // Non-fatal UI sync fallback
    }
  };

  const handleOriginalPostClick = useCallback((marketId: string) => {
    fetch('/api/social/metrics', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      keepalive: true,
      body: JSON.stringify({marketId, action: 'post_click'}),
    })
      .then((res) => res.json())
      .then((data) => {
        if (data.ok && data.market) {
          setMarkets((prev) =>
            prev.map((m) => (m.id === marketId ? data.market : m))
          );
        }
        if (data.account && typeof data.account.xp === 'number') {
          setXp(data.account.xp);
        }
      })
      .catch(() => {});
  }, []);

  const handleSelectBidFromCard = (
    marketId: string,
    side: BidSide,
    source: 'tap' | 'swipe' = 'tap'
  ) => {
    setActiveMarketId(marketId);
    setSelectedSide(side);
    if (source === 'swipe') {
      const target = markets.find((m) => m.id === marketId);
      const sideLabel = target ? getSideDisplayLabel(target, side) : side;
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
    if (!privySession) {
      requireSocialSignIn('Sign in with a social account to access creator pools');
      return;
    }
    setActiveMarketId(marketId);
    setClaimMarketId(marketId);
  };

  const handleCreatorClaimAction = async (
    marketId: string,
    action: 'notify' | 'claim' | 'donate',
    options?: {recipientHandle?: string; donatedCause?: string}
  ): Promise<{ok: boolean; error?: string}> => {
    if (!privySession) {
      requireSocialSignIn('Sign in with a social account to update creator pools');
      return {ok: false, error: 'Sign in with a social account to continue.'};
    }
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
        if (res.status === 401) {
          requireSocialSignIn();
        }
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
    if (!privySession) {
      requireSocialSignIn('Sign in with a social account to comment & earn XP');
      return;
    }
    const handle = privySession.handle;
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
        body: JSON.stringify({marketId, text: cleanText, stance}),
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
        if (data.account && typeof data.account.xp === 'number') {
          setXp(data.account.xp);
        }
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
        if (res.status === 401) {
          requireSocialSignIn();
        } else {
          showToast(data.error || 'Could not post comment.');
        }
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
      requireSocialSignIn('Sign in with a social account to lockIn & earn XP');
      return {ok: false, message: 'Sign in with a social account to lockIn.'};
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
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        if (res.status === 401) {
          requireSocialSignIn();
        }
        return {ok: false, message: data.error || 'lockIn rejected.'};
      }

      setCcBalance(data.account.ccBalance);
      if (typeof data.account.xp === 'number') {
        setXp(data.account.xp);
      }
      setMarkets((prev) =>
        prev.map((m) => (m.id === marketId ? data.market : m))
      );
      setUserBids((prev) => [data.bid, ...prev]);

      const sideLabel = data.market
        ? getSideDisplayLabel(data.market, side)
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

      const xpLabel =
        typeof data.xpEarned === 'number' && data.xpEarned > 0
          ? ` · +${data.xpEarned} XP`
          : '';
      showToast(
        `lockIn confirmed: ${formatCoinAmount(amount, coin)} on ${sideLabel} (${data.quote.projectedMult.toFixed(2)}x)${xpLabel}`
      );

      return {
        ok: true,
        message: `lockIn confirmed: ${formatCoinAmount(amount, coin)} on ${sideLabel}. Est. payout ${formatCoinAmount(data.quote.projectedPayout, coin)}.`,
      };
    } catch {
      return {ok: false, message: 'Network error submitting lockIn.'};
    }
  };

  const handleClaimDailyDrop = async () => {
    if (!privySession) {
      requireSocialSignIn('Sign in with a social account to claim daily ATTN & XP');
      return;
    }
    if (dailyClaimed) return;
    try {
      const res = await fetch('/api/daily-attn', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({type: 'daily'}),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setDailyClaimed(true);
        setCcBalance(data.account.ccBalance);
        if (typeof data.account.xp === 'number') {
          setXp(data.account.xp);
        }
        showToast('Daily Free Drop claimed: +500 ATTN · +75 XP');
      } else if (res.status === 401) {
        requireSocialSignIn();
      } else {
        showToast(data.error || 'Could not claim daily ATTN.');
      }
    } catch {
      showToast('Failed to claim daily ATTN.');
    }
  };

  const handleClaimFreeRefill = async () => {
    if (!privySession) {
      requireSocialSignIn('Sign in with a social account for free ATTN refills');
      return;
    }
    try {
      const res = await fetch('/api/daily-attn', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({type: 'refill'}),
      });
      const data = await res.json();
      if (res.ok && data.ok) {
        setCcBalance(data.account.ccBalance);
        if (typeof data.account.xp === 'number') {
          setXp(data.account.xp);
        }
        showToast('+2,500 ATTN free refill added · +25 XP');
      } else if (res.status === 401) {
        requireSocialSignIn();
      } else {
        showToast(data.error || 'Refill unlocks when balance drops below 2,500 ATTN.');
      }
    } catch {
      showToast('Failed to request free ATTN refill.');
    }
  };

  const handleJumpToMarket = (marketId: string) => {
    userNavigatedFeedRef.current = true;
    setSelectedCategory('All');
    setActiveMarketId(marketId);
    setCommentMarketId(null);
    setActiveView('feed');
  };

  return (
    <div
      className={`bg-black text-[#FAF4EA] flex flex-col ${
        activeView === 'feed'
          ? 'fixed inset-0 overflow-hidden lg:static lg:h-auto lg:min-h-dvh lg:overflow-visible'
          : 'min-h-dvh pb-16 lg:pb-0'
      }`}
    >
      <AppLaunchSplash />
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
        />
      )}

      {activeView === 'my810s' && (
        <My810sView
          bids={userBids}
          markets={markets}
          isSignedIn={privySession !== null}
          onOpenSignIn={() => setPrivyModalOpen(true)}
          onJumpToMarket={handleJumpToMarket}
        />
      )}

      {activeView === 'feed' && (
        <main className="mx-auto w-full max-w-[1440px] flex-1 min-h-0 flex flex-col px-0 lg:px-6 lg:py-5">
          {/* Desktop 3-Column Command Layout | Mobile Full-Bleed Vertical Reel */}
          <div className="flex-1 min-h-0 flex flex-col lg:grid lg:grid-cols-[260px_minmax(0,1fr)_380px] lg:gap-8 lg:items-start">
            <DesktopLeftRail
              selectedCategory={selectedCategory}
              onSelectCategory={(cat) => {
                userNavigatedFeedRef.current = true;
                setSelectedCategory(cat);
                setCommentMarketId(null);
                const nextList = filterAndSortMarkets(markets, {
                  category: cat,
                  sortBy,
                  activeCoin,
                });
                if (nextList[0]) setActiveMarketId(nextList[0].id);
              }}
              sortBy={sortBy}
              onChangeSort={(val) => {
                userNavigatedFeedRef.current = true;
                setSortBy(val);
                setCommentMarketId(null);
                const nextList = filterAndSortMarkets(markets, {
                  category: selectedCategory,
                  sortBy: val,
                  activeCoin,
                });
                if (nextList[0]) setActiveMarketId(nextList[0].id);
              }}
              ccBalance={ccBalance}
              onOpenLeaderboard={openLeaderboardWithTab}
            />

            {/* Center Stage: TikTok 9:16 GPU-Composited Vertical Card Deck */}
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
                    onTouchStart={handleFeedTouchStart}
                    onTouchMove={handleFeedTouchMove}
                    onTouchEnd={handleFeedTouchEnd}
                    onTouchCancel={handleFeedTouchEnd}
                    className="relative flex-1 min-h-0 lg:flex-none lg:h-[calc(100dvh-112px)] lg:max-h-[820px] w-full overflow-hidden touch-none select-none rounded-none lg:rounded-3xl"
                  >
                    {filteredMarkets.map((market, idx) => {
                      if (Math.abs(idx - currentFeedIndex) > 2) {
                        return null;
                      }
                      const shouldPrioritize =
                        Math.abs(idx - currentFeedIndex) <= 1;
                      const offsetPct = (idx - currentFeedIndex) * 100;
                      return (
                        <div
                          key={market.id}
                          style={{
                            transform:
                              dragOffsetY === 0
                                ? `translate3d(0, ${offsetPct}%, 0)`
                                : `translate3d(0, calc(${offsetPct}% + ${dragOffsetY}px), 0)`,
                            transition: isTouchDragging
                              ? 'none'
                              : 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)',
                            willChange: 'transform',
                          }}
                          className="absolute inset-0 h-full w-full"
                        >
                          <PostMarketCard
                            market={market}
                            activeCoin={activeCoin}
                            isActive={market.id === activeMarket?.id}
                            shouldPrioritize={shouldPrioritize}
                            isLiked={Boolean(likedIds[market.id])}
                            isFollowing={Boolean(
                              followedCreators[market.handle]
                            )}
                            isCommentsOpen={commentMarketId === market.id}
                            isVideoMuted={isVideoMuted}
                            audioNeedsGesture={audioNeedsGesture}
                            userHandle={privySession?.handle ?? '@viewonly'}
                            isSignedIn={privySession !== null}
                            onRequireSignIn={() => setPrivyModalOpen(true)}
                            onToggleLike={handleToggleLike}
                            onToggleFollow={handleToggleFollow}
                            onSelectBid={handleSelectBidFromCard}
                            onOpenComments={handleOpenComments}
                            onAddComment={handleAddComment}
                            onOpenCreatorClaim={handleOpenCreatorClaim}
                            onOpenShare={(id) => setShareMarketId(id)}
                            onToggleVideoMute={handleToggleVideoMute}
                            onAudioNeedsGesture={handleAudioNeedsGesture}
                            onOriginalPostClick={handleOriginalPostClick}
                          />
                        </div>
                      );
                    })}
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
                    onOpenDailyAttn={() => openLeaderboardWithTab('daily')}
                  />
                )}
              </div>
            </aside>
          </div>
        </main>
      )}

      <MobileBottomNav
        activeView={activeView}
        onChangeView={setActiveView}
        onOpenLeaderboard={() => openLeaderboardWithTab('leaderboard')}
      />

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
            })
              .then((res) => res.json())
              .then((data) => {
                if (data.ok && data.market) {
                  setMarkets((prev) =>
                    prev.map((m) =>
                      m.id === data.market.id ? data.market : m
                    )
                  );
                }
                if (data.account && typeof data.account.xp === 'number') {
                  setXp(data.account.xp);
                }
              })
              .catch(() => {});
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
          setXp(typeof account.xp === 'number' ? account.xp : 0);
          setDailyClaimed(account.dailyClaimed);
          setUserBids(bids);
          if (Array.isArray(likedMarketIds)) {
            setLikedIds(toBooleanLookup(likedMarketIds));
          }
          if (Array.isArray(followedHandles)) {
            setFollowedCreators(toBooleanLookup(followedHandles));
          }
          showToast(
            `Signed in via ${session.provider} as ${session.handle}`
          );
        }}
        onLogout={async () => {
          try {
            window.localStorage.removeItem('810_saved_session');
          } catch {
            // ignore
          }
          setCcBalance(0);
          setXp(0);
          setDailyClaimed(false);
          setUserBids([]);
          setLikedIds({});
          setFollowedCreators({});
          try {
            const res = await fetch('/api/auth/session', {method: 'DELETE'});
            const data = await res.json();
            if (res.ok && data.ok) {
              setCcBalance(data.account.ccBalance);
              setXp(typeof data.account.xp === 'number' ? data.account.xp : 0);
              setDailyClaimed(data.account.dailyClaimed);
              setUserBids(data.bids);
              setLikedIds(toBooleanLookup(data.likedMarketIds));
              setFollowedCreators(toBooleanLookup(data.followedHandles));
            }
          } catch {
            // ignore
          }
          setPrivySession(null);
          showToast('Signed out.');
        }}
        onDeleteAccount={async () => {
          try {
            window.localStorage.removeItem('810_saved_session');
          } catch {
            // ignore
          }
          setCcBalance(0);
          setXp(0);
          setDailyClaimed(false);
          setUserBids([]);
          setLikedIds({});
          setFollowedCreators({});
          try {
            const res = await fetch('/api/auth/session?deleteAccount=1', {
              method: 'DELETE',
            });
            const data = await res.json();
            if (res.ok && data.ok) {
              setCcBalance(data.account.ccBalance);
              setXp(typeof data.account.xp === 'number' ? data.account.xp : 0);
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
        xp={xp}
        dailyClaimed={dailyClaimed}
        privySession={privySession}
        onOpenPrivyLogin={() => setPrivyModalOpen(true)}
        onClaimDailyDrop={handleClaimDailyDrop}
        onClaimFreeRefill={handleClaimFreeRefill}
      />
    </div>
  );
}
