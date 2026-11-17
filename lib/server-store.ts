import {
  INITIAL_MARKETS,
  INITIAL_USER_BIDS,
  SIMULATED_CROWD_HANDLES,
} from './initial-markets';
import type {
  AttentionMarket,
  BidSide,
  CoinType,
  LeaderboardEntry,
  MarketComment,
  SocialProvider,
  UserBid,
} from './parimutuel';
import {calculateParimutuelQuote} from './parimutuel';

export interface AccountBalanceSnapshot {
  scBalance: number;
  ccBalance: number;
  dailyClaimed: boolean;
}

export interface AdminAuditEntry {
  id: string;
  action: string;
  targetId: string;
  actor: string;
  timestamp: string;
  details: string;
}

export type CreatorSocketEvent =
  | {
      type: 'snapshot';
      markets: AttentionMarket[];
      bids: UserBid[];
      account: AccountBalanceSnapshot;
    }
  | {type: 'market_update'; market: AttentionMarket}
  | {type: 'new_comment'; marketId: string; comment: MarketComment}
  | {type: 'creator_claim_update'; market: AttentionMarket}
  | {
      type: 'social_sync';
      marketId: string;
      currentMetricValue: number;
      likesCount: number;
    };

type SocketListener = (event: CreatorSocketEvent) => void;

interface ServerStoreState {
  markets: AttentionMarket[];
  bids: UserBid[];
  account: AccountBalanceSnapshot;
  auditLog: AdminAuditEntry[];
  listeners: Set<SocketListener>;
  backgroundTickerStarted: boolean;
}

declare global {
  var __810ServerStore: ServerStoreState | undefined;
}

const BASE_LEADERBOARD: LeaderboardEntry[] = [
  {
    id: 'lb-1',
    handle: '@vice.scout',
    provider: 'TikTok',
    superfanTag: 'GTA VI · 11W Streak',
    netSC: 1840,
    netCC: 48200,
    winRatePct: 86,
    streak: 11,
  },
  {
    id: 'lb-2',
    handle: '@la28.watch',
    provider: 'Instagram',
    superfanTag: 'Flag Football · 8W Streak',
    netSC: 1295,
    netCC: 34500,
    winRatePct: 81,
    streak: 8,
  },
  {
    id: 'lb-3',
    handle: '@paris.mma',
    provider: 'Snapchat',
    superfanTag: 'Doumbé · 7W Streak',
    netSC: 980,
    netCC: 29100,
    winRatePct: 78,
    streak: 7,
  },
  {
    id: 'lb-4',
    handle: '@algo.watch',
    provider: 'Whop',
    superfanTag: 'MrBeast · 6W Streak',
    netSC: 745,
    netCC: 21400,
    winRatePct: 74,
    streak: 6,
  },
  {
    id: 'lb-5',
    handle: '@runclub.la',
    provider: 'Google',
    superfanTag: 'Wellness · 5W Streak',
    netSC: 520,
    netCC: 16800,
    winRatePct: 71,
    streak: 5,
  },
  {
    id: 'lb-6',
    handle: '@madrid.fit',
    provider: 'Instagram',
    superfanTag: 'Nude Project · 4W Streak',
    netSC: 390,
    netCC: 12900,
    winRatePct: 68,
    streak: 4,
  },
];

const BASE_LOSERBOARD: LeaderboardEntry[] = [
  {
    id: 'lo-1',
    handle: '@fade.alpha',
    provider: 'TikTok',
    superfanTag: 'Faded GTA 6 Trailer',
    netSC: -1420,
    netCC: -42000,
    winRatePct: 19,
    streak: -6,
  },
  {
    id: 'lo-2',
    handle: '@ring.side',
    provider: 'Snapchat',
    superfanTag: 'Faded Jake Paul Walkout',
    netSC: -840,
    netCC: -24500,
    winRatePct: 24,
    streak: -4,
  },
  {
    id: 'lo-3',
    handle: '@turf.pulse',
    provider: 'Whop',
    superfanTag: 'Faded Flag Overtime TD',
    netSC: -615,
    netCC: -19800,
    winRatePct: 28,
    streak: -4,
  },
  {
    id: 'lo-4',
    handle: '@ctr.lab',
    provider: 'Google',
    superfanTag: 'Faded MrBeast 12h Views',
    netSC: -480,
    netCC: -15200,
    winRatePct: 31,
    streak: -3,
  },
  {
    id: 'lo-5',
    handle: '@matcha.daily',
    provider: 'Instagram',
    superfanTag: 'Faded Bloom Shares',
    netSC: -290,
    netCC: -9600,
    winRatePct: 35,
    streak: -2,
  },
];

function getStore(): ServerStoreState {
  if (!globalThis.__810ServerStore) {
    globalThis.__810ServerStore = {
      markets: INITIAL_MARKETS.map((m) => ({
        ...m,
        pools: {
          SC: {...m.pools.SC},
          CC: {...m.pools.CC},
        },
        creatorPool: {...m.creatorPool},
        recentActivity: [...m.recentActivity],
        comments: [...m.comments],
      })),
      bids: INITIAL_USER_BIDS.map((b) => ({...b})),
      account: {
        scBalance: 25,
        ccBalance: 2500,
        dailyClaimed: false,
      },
      auditLog: [],
      listeners: new Set<SocketListener>(),
      backgroundTickerStarted: false,
    };
  }

  const store = globalThis.__810ServerStore;

  if (!store.backgroundTickerStarted) {
    store.backgroundTickerStarted = true;
    setInterval(() => {
      const liveMarkets = store.markets.filter((m) => m.status === 'LIVE');
      if (liveMarkets.length === 0) return;

      for (const m of liveMarkets) {
        m.closesInSeconds = Math.max(0, m.closesInSeconds - 4);
        const step = Math.max(10, Math.round(m.targetMetricValue * 0.00018));
        m.currentMetricValue = Math.min(
          Math.round(m.targetMetricValue * 1.15),
          m.currentMetricValue + step
        );
      }

      const target =
        liveMarkets[Math.floor(Math.random() * liveMarkets.length)];
      const side: BidSide = Math.random() > 0.45 ? 'YES' : 'NO';
      const coin: CoinType = Math.random() > 0.35 ? 'SC' : 'CC';
      const amount =
        coin === 'SC'
          ? [10, 20, 35, 50][Math.floor(Math.random() * 4)]
          : [250, 500, 1000, 1500][Math.floor(Math.random() * 4)];
      const handle =
        SIMULATED_CROWD_HANDLES[
          Math.floor(Math.random() * SIMULATED_CROWD_HANDLES.length)
        ];

      if (side === 'YES') target.pools[coin].yes += amount;
      else target.pools[coin].no += amount;

      if (coin === 'SC') {
        target.creatorPool.scAmount = Number(
          (target.creatorPool.scAmount + amount * 0.05).toFixed(2)
        );
      } else {
        target.creatorPool.ccAmount = Math.round(
          target.creatorPool.ccAmount + amount * 0.05
        );
      }

      target.recentActivity = [
        {
          id: `crowd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          handle,
          side,
          amount,
          coin,
          timeAgo: 'Just now',
        },
        ...target.recentActivity.slice(0, 5),
      ];

      broadcast({type: 'market_update', market: target});
    }, 4000);
  }

  return store;
}

function broadcast(event: CreatorSocketEvent) {
  const store = getStore();
  for (const listener of store.listeners) {
    try {
      listener(event);
    } catch {
      store.listeners.delete(listener);
    }
  }
}

export function subscribeToCreatorSocket(listener: SocketListener): () => void {
  const store = getStore();
  store.listeners.add(listener);
  listener({
    type: 'snapshot',
    markets: store.markets,
    bids: store.bids,
    account: store.account,
  });
  return () => {
    store.listeners.delete(listener);
  };
}

export function getStateSnapshot() {
  const store = getStore();
  return {
    markets: store.markets,
    bids: store.bids,
    account: store.account,
  };
}

export function getLeaderboardSnapshot(params: {
  handle?: string;
  provider?: SocialProvider;
}) {
  const store = getStore();
  const settledBids = store.bids.filter((b) => b.settled);
  const wins = settledBids.filter((b) => b.won).length;
  const losses = settledBids.filter((b) => !b.won).length;

  let netSC = 0;
  let netCC = 0;
  for (const bid of settledBids) {
    const delta = (bid.payout ?? 0) - bid.amount;
    if (bid.coin === 'SC') netSC += delta;
    else netCC += delta;
  }

  const totalSettled = wins + losses;
  const winRatePct =
    totalSettled > 0 ? Math.round((wins / totalSettled) * 100) : 50;

  const userEntry: LeaderboardEntry = {
    id: 'lb-you',
    handle: params.handle || '@you.810',
    provider: params.provider || 'TikTok',
    superfanTag: `${wins}W - ${losses}L · Active Fan`,
    netSC: Number(netSC.toFixed(2)),
    netCC: Math.round(netCC),
    winRatePct,
    streak: wins - losses,
    isCurrentUser: true,
  };

  const leaderboard = [...BASE_LEADERBOARD, ...(netSC >= 0 ? [userEntry] : [])].sort(
    (a, b) => b.netSC - a.netSC
  );

  const loserboard = [...BASE_LOSERBOARD, ...(netSC < 0 ? [userEntry] : [])].sort(
    (a, b) => a.netSC - b.netSC
  );

  return {
    leaderboard,
    loserboard,
    userSummary: userEntry,
  };
}

export function findMarketByIdOrToken(
  idOrToken: string
): AttentionMarket | undefined {
  const store = getStore();
  return store.markets.find(
    (m) =>
      m.id === idOrToken ||
      m.creatorPool.claimToken === idOrToken ||
      m.handle.replace(/^@/, '').toLowerCase() === idOrToken.toLowerCase()
  );
}

export function placeServerBid(params: {
  marketId: string;
  side: BidSide;
  amount: number;
  coin: CoinType;
  handle: string;
}) {
  const store = getStore();
  const market = store.markets.find((m) => m.id === params.marketId);
  if (!market) {
    return {ok: false as const, error: 'Market not found.'};
  }
  if (market.status === 'SETTLED') {
    return {ok: false as const, error: 'This market has already settled.'};
  }
  if (params.amount <= 0) {
    return {ok: false as const, error: 'Enter a bid amount above zero.'};
  }
  if (params.coin === 'SC' && params.amount > store.account.scBalance) {
    return {ok: false as const, error: 'Insufficient Sweeps Cash (SC).'};
  }
  if (params.coin === 'CC' && params.amount > store.account.ccBalance) {
    return {ok: false as const, error: 'Insufficient Clout Coins (CC).'};
  }

  const pool = market.pools[params.coin];
  const quote = calculateParimutuelQuote(
    pool.yes,
    pool.no,
    params.side,
    params.amount
  );

  if (params.coin === 'SC') {
    store.account.scBalance = Number(
      (store.account.scBalance - params.amount).toFixed(2)
    );
    market.creatorPool.scAmount = Number(
      (market.creatorPool.scAmount + params.amount * 0.05).toFixed(2)
    );
  } else {
    store.account.ccBalance = Math.round(
      store.account.ccBalance - params.amount
    );
    market.creatorPool.ccAmount = Math.round(
      market.creatorPool.ccAmount + params.amount * 0.05
    );
  }

  if (params.side === 'YES') {
    market.pools[params.coin].yes += params.amount;
  } else {
    market.pools[params.coin].no += params.amount;
  }

  market.recentActivity = [
    {
      id: `bid-act-${Date.now()}`,
      handle: params.handle,
      side: params.side,
      amount: params.amount,
      coin: params.coin,
      timeAgo: 'Just now',
    },
    ...market.recentActivity.slice(0, 5),
  ];

  const newBid: UserBid = {
    id: `bid-${Date.now()}`,
    marketId: market.id,
    marketQuestion: market.question,
    creatorHandle: market.handle,
    side: params.side,
    amount: params.amount,
    coin: params.coin,
    entryMultiplier: quote.projectedMult,
    createdAt: 'Just now',
    settled: false,
  };

  store.bids = [newBid, ...store.bids];
  broadcast({type: 'market_update', market});

  return {
    ok: true as const,
    bid: newBid,
    quote,
    market,
    account: store.account,
  };
}

export function addServerComment(params: {
  marketId: string;
  handle: string;
  text: string;
  stance?: BidSide;
}) {
  const store = getStore();
  const market = store.markets.find((m) => m.id === params.marketId);
  if (!market) {
    return {ok: false as const, error: 'Market not found.'};
  }
  const cleanText = params.text.trim();
  if (!cleanText) {
    return {ok: false as const, error: 'Comment cannot be empty.'};
  }

  const comment: MarketComment = {
    id: `cmt-${Date.now()}`,
    handle: params.handle,
    text: cleanText,
    stance: params.stance,
    timeAgo: 'Just now',
  };

  market.comments = [comment, ...market.comments];
  broadcast({type: 'new_comment', marketId: market.id, comment});

  return {ok: true as const, comment, market};
}

export function syncServerSocialMetric(params: {
  marketId: string;
  action: 'like' | 'ingest';
  likesDelta?: number;
  metricDelta?: number;
}) {
  const store = getStore();
  const market = store.markets.find((m) => m.id === params.marketId);
  if (!market) {
    return {ok: false as const, error: 'Market not found.'};
  }

  if (params.action === 'like') {
    market.likesCount += params.likesDelta ?? 1;
    if (market.metricLabel === 'Likes') {
      market.currentMetricValue += params.likesDelta ?? 1;
    }
  } else if (params.action === 'ingest') {
    market.currentMetricValue += params.metricDelta ?? 5000;
    market.likesCount += params.likesDelta ?? 250;
  }

  broadcast({
    type: 'social_sync',
    marketId: market.id,
    currentMetricValue: market.currentMetricValue,
    likesCount: market.likesCount,
  });

  return {ok: true as const, market};
}

export function settleServerMarket(marketId: string, winningSide: BidSide) {
  const store = getStore();
  const market = store.markets.find((m) => m.id === marketId);
  if (!market) {
    return {ok: false as const, error: 'Market not found.'};
  }
  if (market.status === 'SETTLED') {
    return {ok: false as const, error: 'Market already settled.'};
  }

  const takeout = 0.08;
  const scTotal = market.pools.SC.yes + market.pools.SC.no;
  const scWinPool = Math.max(
    1,
    winningSide === 'YES' ? market.pools.SC.yes : market.pools.SC.no
  );
  const scMult = (scTotal * (1 - takeout)) / scWinPool;

  const ccTotal = market.pools.CC.yes + market.pools.CC.no;
  const ccWinPool = Math.max(
    1,
    winningSide === 'YES' ? market.pools.CC.yes : market.pools.CC.no
  );
  const ccMult = (ccTotal * (1 - takeout)) / ccWinPool;

  let scWonTotal = 0;
  let ccWonTotal = 0;

  store.bids = store.bids.map((bid) => {
    if (bid.marketId !== marketId || bid.settled) return bid;
    const won = bid.side === winningSide;
    const mult = bid.coin === 'SC' ? scMult : ccMult;
    const payout = won ? Number((bid.amount * mult).toFixed(2)) : 0;

    if (won) {
      if (bid.coin === 'SC') scWonTotal += payout;
      else ccWonTotal += Math.round(payout);
    }

    return {...bid, settled: true, won, payout};
  });

  if (scWonTotal > 0) {
    store.account.scBalance = Number(
      (store.account.scBalance + scWonTotal).toFixed(2)
    );
  }
  if (ccWonTotal > 0) {
    store.account.ccBalance = Math.round(store.account.ccBalance + ccWonTotal);
  }

  market.status = 'SETTLED';
  market.outcome = winningSide;
  market.closesInSeconds = 0;

  store.auditLog.unshift({
    id: `aud-${Date.now()}`,
    action: 'SETTLE_MARKET',
    targetId: market.id,
    actor: 'system',
    timestamp: new Date().toISOString(),
    details: `Settled ${winningSide} | SC paid: ${scWonTotal}, CC paid: ${ccWonTotal}`,
  });

  broadcast({type: 'market_update', market});

  return {
    ok: true as const,
    market,
    bids: store.bids,
    account: store.account,
    scWonTotal,
    ccWonTotal,
  };
}

export function processServerAmoe(params: {
  type: 'daily' | 'digital' | 'pack';
  emailOrHandle?: string;
  ccGain?: number;
  scBonus?: number;
}) {
  const store = getStore();
  if (params.type === 'daily') {
    if (store.account.dailyClaimed) {
      return {ok: false as const, error: 'Daily drop already claimed today.'};
    }
    store.account.dailyClaimed = true;
    store.account.scBalance = Number((store.account.scBalance + 5).toFixed(2));
    store.account.ccBalance += 500;
    return {ok: true as const, account: store.account};
  }

  if (params.type === 'digital') {
    const code = `AMOE-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
    store.account.scBalance = Number((store.account.scBalance + 10).toFixed(2));
    return {ok: true as const, code, account: store.account};
  }

  const ccGain = params.ccGain ?? 2500;
  const scBonus = params.scBonus ?? 15;
  store.account.ccBalance += ccGain;
  store.account.scBalance = Number(
    (store.account.scBalance + scBonus).toFixed(2)
  );
  return {ok: true as const, account: store.account};
}

export function processCreatorClaimAction(params: {
  marketId: string;
  action: 'notify' | 'claim' | 'donate';
  recipientHandle?: string;
  donatedCause?: string;
}) {
  const market = findMarketByIdOrToken(params.marketId);
  if (!market) {
    return {ok: false as const, error: 'Creator pool not found.'};
  }

  if (params.action === 'notify') {
    market.creatorPool.notified = true;
    broadcast({type: 'creator_claim_update', market});
    return {ok: true as const, market};
  }

  if (market.creatorPool.claimStatus !== 'UNCLAIMED') {
    return {
      ok: false as const,
      error: `Creator pool already ${market.creatorPool.claimStatus.toLowerCase()}.`,
    };
  }

  if (params.action === 'claim') {
    market.creatorPool.claimStatus = 'CLAIMED';
    market.creatorPool.claimedAt = new Date().toISOString();
    market.creatorPool.recipientHandle = params.recipientHandle ?? market.handle;
  } else {
    market.creatorPool.claimStatus = 'DONATED';
    market.creatorPool.claimedAt = new Date().toISOString();
    market.creatorPool.donatedCause =
      params.donatedCause ?? 'NIL Youth Sports & Wellness Fund';
  }

  broadcast({type: 'creator_claim_update', market});
  return {ok: true as const, market};
}

export function adminManageMarkets(params: {
  action: 'create' | 'update_metric' | 'list_audit';
  market?: AttentionMarket;
  marketId?: string;
  currentMetricValue?: number;
  closesInSeconds?: number;
}) {
  const store = getStore();
  if (params.action === 'list_audit') {
    return {ok: true as const, markets: store.markets, auditLog: store.auditLog};
  }

  if (params.action === 'create' && params.market) {
    store.markets = [params.market, ...store.markets];
    store.auditLog.unshift({
      id: `aud-${Date.now()}`,
      action: 'ADMIN_CREATE_MARKET',
      targetId: params.market.id,
      actor: 'admin',
      timestamp: new Date().toISOString(),
      details: `Created market ${params.market.handle}`,
    });
    broadcast({type: 'market_update', market: params.market});
    return {ok: true as const, market: params.market};
  }

  if (params.action === 'update_metric' && params.marketId) {
    const target = store.markets.find((m) => m.id === params.marketId);
    if (!target) return {ok: false as const, error: 'Market not found.'};
    if (typeof params.currentMetricValue === 'number') {
      target.currentMetricValue = params.currentMetricValue;
    }
    if (typeof params.closesInSeconds === 'number') {
      target.closesInSeconds = params.closesInSeconds;
    }
    store.auditLog.unshift({
      id: `aud-${Date.now()}`,
      action: 'ADMIN_UPDATE_MARKET',
      targetId: target.id,
      actor: 'admin',
      timestamp: new Date().toISOString(),
      details: `Updated metric=${target.currentMetricValue}, closesIn=${target.closesInSeconds}`,
    });
    broadcast({type: 'market_update', market: target});
    return {ok: true as const, market: target};
  }

  return {ok: false as const, error: 'Invalid admin operation.'};
}
