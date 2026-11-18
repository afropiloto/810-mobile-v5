'use client';

import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {ChevronDown, ChevronUp, Crown, Flame, Gem, LayoutGrid, Trophy} from 'lucide-react';
import {AnimatePresence, motion} from 'motion/react';
import {useDataSource} from '@/lib/view/source';
import type {CommentView, LeaderboardView, MarketView, MeView, PositionView, Side} from '@/lib/view/types';
import AccountDrawer from './AccountDrawer';
import BidSlipPanel from './BidSlipPanel';
import CommentDrawer from './CommentDrawer';
import LeaderboardDrawer, {type LeaderboardTab} from './LeaderboardDrawer';
import MarketsDirectoryView from './MarketsDirectoryView';
import My810sView from './My810sView';
import PostMarketCard from './PostMarketCard';
import QuickLockInDrawer from './QuickLockInDrawer';
import TopHeader, {type AppView} from './TopHeader';

const GUEST: MeView = {
  signedIn: false,
  handle: null,
  gemsDisplay: '0',
  gemsMicro: '0',
  daily: {available: false, streak: 0, nextAmountDisplay: '0'},
};

/**
 * App shell: owns state and talks to the data source. Every screen it renders is
 * presentational, so the same screens work with any DataSource.
 */
export default function AttentionMarketsApp() {
  const source = useDataSource();

  const [markets, setMarkets] = useState<MarketView[]>([]);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [me, setMe] = useState<MeView>(GUEST);
  const [positions, setPositions] = useState<PositionView[]>([]);
  const [board, setBoard] = useState<LeaderboardView>({top: [], bottom: []});

  const [activeView, setActiveView] = useState<AppView>('feed');
  const [category, setCategory] = useState('All');
  const [activeMarketId, setActiveMarketId] = useState<string | null>(null);
  const [selectedSide, setSelectedSide] = useState<Side>('YES');

  const [sheetOpen, setSheetOpen] = useState(false);
  const [commentMarketId, setCommentMarketId] = useState<string | null>(null);
  const [comments, setComments] = useState<CommentView[]>([]);
  const [accountOpen, setAccountOpen] = useState(false);
  const [leaderboardOpen, setLeaderboardOpen] = useState(false);
  const [leaderboardTab, setLeaderboardTab] = useState<LeaderboardTab>('leaderboard');
  const [toast, setToast] = useState<string | null>(null);

  const feedRef = useRef<HTMLDivElement | null>(null);
  const cardRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // ---------- data ----------

  const refreshMarkets = useCallback(async () => {
    try {
      setMarkets(await source.listMarkets());
      setLoadState('ready');
    } catch {
      setLoadState((s) => (s === 'ready' ? s : 'error'));
    }
  }, [source]);

  const refreshMe = useCallback(async () => {
    const [nextMe, nextPositions] = await Promise.all([
      source.getMe().catch(() => GUEST),
      source.listPositions().catch(() => [] as PositionView[]),
    ]);
    setMe(nextMe);
    setPositions(nextPositions);
  }, [source]);

  useEffect(() => {
    // Initial load plus polling; the first refresh runs on the next tick, not during render.
    const first = setTimeout(() => {
      refreshMarkets();
      refreshMe();
    }, 0);
    const t = setInterval(refreshMarkets, source.refreshMs);
    return () => {
      clearTimeout(first);
      clearInterval(t);
    };
  }, [refreshMarkets, refreshMe, source.refreshMs]);

  useEffect(() => source.onAuthChange?.(() => void refreshMe()), [source, refreshMe]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  // ---------- derived ----------

  const categories = useMemo(() => {
    const set = new Set(markets.map((m) => m.category).filter((c): c is string => !!c));
    return ['All', ...[...set].sort()];
  }, [markets]);

  const feed = useMemo(
    () => markets.filter((m) => category === 'All' || m.category === category),
    [markets, category]
  );

  const activeMarket = feed.find((m) => m.id === activeMarketId) ?? feed[0] ?? null;
  const feedIndex = Math.max(0, feed.findIndex((m) => m.id === activeMarket?.id));
  const commentMarket = markets.find((m) => m.id === commentMarketId) ?? null;

  // ---------- actions ----------

  const signIn = async () => {
    const res = await source.signIn();
    setToast(res.message);
    if (res.ok) {
      setMe(res.data);
      refreshMe();
    }
  };

  const placeStake = async (side: Side, amount: string) => {
    if (!activeMarket) return {ok: false, message: 'No market selected.'};
    const res = await source.placeStake({marketId: activeMarket.id, side, amount});
    if (res.ok) {
      setMe(res.data.me);
      setMarkets((prev) => prev.map((m) => (m.id === res.data.market.id ? res.data.market : m)));
      setToast(res.message);
      source.listPositions().then(setPositions).catch(() => {});
    }
    return res;
  };

  const signOut = async () => {
    await source.signOut();
    setMe(GUEST);
    setPositions([]);
    setToast('Signed out.');
  };

  const updateHandle = async (handle: string) => {
    const res = await source.updateHandle(handle);
    setToast(res.message);
    if (res.ok) setMe(res.data);
    return res.ok;
  };

  const deleteAccount = async () => {
    const res = await source.deleteAccount();
    setToast(res.message);
    if (res.ok) {
      setMe(GUEST);
      setPositions([]);
    }
    return res.ok;
  };

  const claimDaily = async () => {
    const res = await source.claimDaily();
    setToast(res.message);
    if (res.ok) setMe(res.data);
  };

  const openLeaderboard = (tab: LeaderboardTab) => {
    setLeaderboardTab(tab);
    setLeaderboardOpen(true);
    source.getLeaderboard().then(setBoard).catch(() => {});
  };

  const openComments = source.comments
    ? (marketId: string) => {
        setCommentMarketId(marketId);
        setComments([]);
        source.comments!.list(marketId).then(setComments).catch(() => {});
      }
    : undefined;

  const addComment = async (marketId: string, text: string, stance: Side | null) => {
    if (!source.comments) return false;
    const res = await source.comments.add(marketId, text, stance);
    if (!res.ok) {
      setToast(res.message);
      return false;
    }
    setComments((prev) => [res.data, ...prev]);
    return true;
  };

  const selectSide = (marketId: string, side: Side, how: 'tap' | 'swipe') => {
    setActiveMarketId(marketId);
    setSelectedSide(side);
    if (how === 'swipe') setToast(`Swiped · lockIn ${side} selected`);
    if (window.innerWidth < 1024) setSheetOpen(true);
  };

  const scrollToIndex = useCallback(
    (i: number) => {
      const target = feed[i];
      if (!target) return;
      setActiveMarketId(target.id);
      cardRefs.current[target.id]?.scrollIntoView({behavior: 'smooth', block: 'start'});
    },
    [feed]
  );

  const onFeedScroll = () => {
    const el = feedRef.current;
    if (!el || el.clientHeight <= 0) return;
    const target = feed[Math.round(el.scrollTop / el.clientHeight)];
    if (target && target.id !== activeMarketId) setActiveMarketId(target.id);
  };

  const jumpToMarket = (marketId: string) => {
    setCategory('All');
    setActiveMarketId(marketId);
    setActiveView('feed');
    setTimeout(() => cardRefs.current[marketId]?.scrollIntoView({behavior: 'smooth', block: 'start'}), 60);
  };

  const pickCategory = (cat: string) => {
    setCategory(cat);
    if (feedRef.current) feedRef.current.scrollTop = 0;
  };

  const overlayOpen = accountOpen || leaderboardOpen || commentMarketId !== null || sheetOpen;
  useEffect(() => {
    if (activeView !== 'feed' || overlayOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowDown' && feedIndex < feed.length - 1) {
        e.preventDefault();
        scrollToIndex(feedIndex + 1);
      } else if (e.key === 'ArrowUp' && feedIndex > 0) {
        e.preventDefault();
        scrollToIndex(feedIndex - 1);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeView, overlayOpen, feedIndex, feed.length, scrollToIndex]);

  // ---------- render ----------

  const tabButton = (active: boolean) =>
    `flex min-h-[44px] flex-col items-center justify-center gap-0.5 ${active ? 'text-[#CCFF00]' : 'text-zinc-400'}`;

  return (
    <div className="min-h-dvh bg-zinc-950 text-zinc-50 flex flex-col">
      <TopHeader
        activeView={activeView}
        onChangeView={setActiveView}
        me={me}
        onOpenLeaderboard={() => openLeaderboard('leaderboard')}
        onOpenWallet={() => openLeaderboard('daily')}
        onSignIn={signIn}
        onOpenAccount={() => setAccountOpen(true)}
      />

      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{opacity: 0, y: -12}}
            animate={{opacity: 1, y: 0}}
            exit={{opacity: 0, y: -12}}
            transition={{duration: 0.18}}
            role="status"
            className="fixed top-14 lg:top-20 left-1/2 -translate-x-1/2 z-50 rounded-xl border border-[#CCFF00]/40 bg-zinc-900/95 backdrop-blur-md px-4 py-2.5 text-xs font-semibold text-[#CCFF00] shadow-xl whitespace-nowrap"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>

      {activeView === 'markets' && (
        <MarketsDirectoryView
          markets={markets}
          categories={categories}
          selectedCategory={category}
          onSelectCategory={setCategory}
          onOpenInFeed={jumpToMarket}
        />
      )}

      {activeView === 'my810s' && (
        <My810sView positions={positions} signedIn={me.signedIn} onSignIn={signIn} onJumpToMarket={jumpToMarket} />
      )}

      {activeView === 'feed' && (
        <main className="mx-auto w-full max-w-[1440px] flex-1 px-2 sm:px-4 lg:px-6 lg:py-5">
          {categories.length > 1 && (
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-2 px-1 lg:hidden">
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => pickCategory(cat)}
                  className={`min-h-[34px] rounded-xl px-3 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    category === cat ? 'bg-[#CCFF00] text-zinc-950' : 'bg-zinc-900 text-zinc-400 border border-white/10'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-[260px_minmax(0,1fr)_380px] lg:gap-8 items-start">
            <aside className="hidden lg:flex flex-col gap-6 sticky top-20">
              <div className="space-y-3">
                <h1 className="font-display text-3xl font-bold leading-tight tracking-tight text-zinc-50 [text-wrap:balance]">
                  Social attention, priced live.
                </h1>
                <p className="text-sm leading-relaxed text-zinc-400">
                  Will the post hit the number? Swipe, call YES or NO with free Gems, and climb the leaderboard.
                </p>
              </div>

              {categories.length > 1 && (
                <div className="border-t border-white/10 pt-5 space-y-2">
                  <span className="block text-xs font-semibold text-zinc-400 mb-2">Channels</span>
                  <div className="flex flex-col gap-1">
                    {categories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => pickCategory(cat)}
                        className={`flex min-h-[36px] items-center rounded-xl px-3.5 text-sm font-medium text-left transition-colors cursor-pointer ${
                          category === cat
                            ? 'bg-zinc-900 text-[#CCFF00] border border-white/10 font-semibold'
                            : 'text-zinc-400 hover:bg-zinc-900/50 hover:text-zinc-100'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="rounded-2xl border border-white/10 bg-zinc-900/60 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <button
                    type="button"
                    onClick={() => openLeaderboard('leaderboard')}
                    className="inline-flex items-center gap-1.5 font-semibold text-zinc-200 hover:text-[#CCFF00] cursor-pointer"
                  >
                    <Crown className="h-3.5 w-3.5 text-[#CCFF00]" aria-hidden="true" />
                    <span>Leaderboard</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openLeaderboard('daily')}
                    className="font-semibold text-[#CCFF00] hover:underline cursor-pointer"
                  >
                    {me.daily.available ? 'Claim daily Gems' : 'Daily Gems'}
                  </button>
                </div>
                <div className="flex items-center justify-between rounded-xl border border-[#CCFF00]/40 bg-[#CCFF00]/10 px-3 py-2 text-xs font-mono tabular-nums text-[#CCFF00]">
                  <span className="inline-flex items-center gap-1.5 font-sans font-semibold">
                    <Gem className="h-3.5 w-3.5" aria-hidden="true" />
                    Gems
                  </span>
                  <span className="font-bold">{me.gemsDisplay}</span>
                </div>
              </div>

              <p className="text-[11px] leading-relaxed text-zinc-500">
                18+. Gems are play money with no cash value.{' '}
                <a href="/legal/terms" className="underline hover:text-zinc-300">Terms</a> ·{' '}
                <a href="/legal/privacy" className="underline hover:text-zinc-300">Privacy</a>
              </p>
            </aside>

            <div className="relative mx-auto w-full max-w-[440px]">
              {feed.length === 0 ? (
                <div className="flex h-[calc(100dvh-160px)] flex-col items-center justify-center rounded-3xl border border-white/10 bg-zinc-900/50 p-8 text-center">
                  <p className="font-display text-lg font-bold text-zinc-200">
                    {loadState === 'loading'
                      ? 'Loading markets...'
                      : loadState === 'error'
                        ? 'Markets are unavailable right now.'
                        : markets.length === 0
                          ? 'No markets are live yet.'
                          : `No posts in ${category}`}
                  </p>
                  {loadState === 'ready' && markets.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setCategory('All')}
                      className="mt-4 min-h-[44px] rounded-xl bg-[#CCFF00] px-4 text-xs font-bold text-zinc-950 cursor-pointer"
                    >
                      Show all markets
                    </button>
                  )}
                </div>
              ) : (
                <div className="relative">
                  <div
                    ref={feedRef}
                    onScroll={onFeedScroll}
                    className="h-[calc(100dvh-164px)] lg:h-[calc(100dvh-112px)] max-h-[820px] w-full overflow-y-scroll snap-y snap-mandatory no-scrollbar rounded-2xl lg:rounded-3xl"
                  >
                    {feed.map((market) => (
                      <div
                        key={market.id}
                        ref={(el) => {
                          cardRefs.current[market.id] = el;
                        }}
                        className="h-full w-full snap-start shrink-0 pb-1"
                      >
                        <PostMarketCard
                          market={market}
                          isActive={market.id === activeMarket?.id}
                          onSelectSide={selectSide}
                          onOpenComments={openComments}
                        />
                      </div>
                    ))}
                  </div>

                  <div className="hidden lg:flex flex-col gap-2 absolute -right-14 top-1/2 -translate-y-1/2">
                    <button
                      type="button"
                      onClick={() => scrollToIndex(feedIndex - 1)}
                      disabled={feedIndex === 0}
                      aria-label="Previous post"
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-zinc-900 text-zinc-200 hover:border-white/30 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronUp className="h-5 w-5" aria-hidden="true" />
                    </button>
                    <span className="text-center font-mono text-[11px] tabular-nums text-zinc-500">
                      {feedIndex + 1}/{feed.length}
                    </span>
                    <button
                      type="button"
                      onClick={() => scrollToIndex(feedIndex + 1)}
                      disabled={feedIndex >= feed.length - 1}
                      aria-label="Next post"
                      className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-zinc-900 text-zinc-200 hover:border-white/30 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <ChevronDown className="h-5 w-5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}
            </div>

            <aside className="hidden lg:block sticky top-20 rounded-3xl border border-white/10 bg-zinc-900/60 p-5">
              {activeMarket ? (
                <BidSlipPanel
                  market={activeMarket}
                  selectedSide={selectedSide}
                  onChangeSide={setSelectedSide}
                  me={me}
                  onSignIn={signIn}
                  onPlaceStake={placeStake}
                />
              ) : (
                <p className="text-sm text-zinc-400">Pick a market to lock in.</p>
              )}
            </aside>
          </div>
        </main>
      )}

      <nav
        aria-label="Mobile navigation"
        className="fixed bottom-0 left-0 right-0 z-40 grid h-14 grid-cols-4 items-center border-t border-white/10 bg-zinc-950/90 backdrop-blur-md lg:hidden"
      >
        <button type="button" onClick={() => setActiveView('feed')} className={tabButton(activeView === 'feed')}>
          <Flame className="h-5 w-5" aria-hidden="true" />
          <span className="text-[10px] font-medium tracking-tight">For You</span>
        </button>
        <button type="button" onClick={() => setActiveView('markets')} className={tabButton(activeView === 'markets')}>
          <LayoutGrid className="h-5 w-5" aria-hidden="true" />
          <span className="text-[10px] font-medium tracking-tight">Markets</span>
        </button>
        <button type="button" onClick={() => setActiveView('my810s')} className={tabButton(activeView === 'my810s')}>
          <Trophy className="h-5 w-5" aria-hidden="true" />
          <span className="text-[10px] font-medium tracking-tight">My 810s</span>
        </button>
        <button type="button" onClick={() => openLeaderboard('leaderboard')} className={tabButton(false)}>
          <Crown className="h-5 w-5" aria-hidden="true" />
          <span className="text-[10px] font-medium tracking-tight">Leaderboard</span>
        </button>
      </nav>

      <QuickLockInDrawer
        isOpen={sheetOpen}
        onClose={() => setSheetOpen(false)}
        market={activeMarket}
        selectedSide={selectedSide}
        onChangeSide={setSelectedSide}
        me={me}
        onSignIn={signIn}
        onPlaceStake={placeStake}
      />

      {source.comments && (
        <CommentDrawer
          market={commentMarket}
          comments={comments}
          isOpen={commentMarket !== null}
          onClose={() => setCommentMarketId(null)}
          me={me}
          onSignIn={signIn}
          onAddComment={addComment}
        />
      )}

      {me.signedIn && (
        <AccountDrawer
          key={me.handle ?? ''}
          isOpen={accountOpen}
          onClose={() => setAccountOpen(false)}
          me={me}
          onUpdateHandle={updateHandle}
          onSignOut={signOut}
          onDeleteAccount={deleteAccount}
        />
      )}

      <LeaderboardDrawer
        isOpen={leaderboardOpen}
        activeTab={leaderboardTab}
        onChangeTab={setLeaderboardTab}
        onClose={() => setLeaderboardOpen(false)}
        board={board}
        me={me}
        onSignIn={signIn}
        onClaimDaily={claimDaily}
      />
    </div>
  );
}
