import fs from 'node:fs';
import path from 'node:path';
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
  PrivySession,
  SocialProvider,
  UserBid,
} from './parimutuel';
import {calculateParimutuelQuote, fromMicro, poolTotals, toMicro} from './parimutuel';
import {
  DEFAULT_FEE_RATES,
  settlePool,
  voidPool,
  voidReason,
  type Stake,
  type VoidFlags,
} from './engine';
import {isLiveStoreMode} from './live/config';

export interface AccountBalanceSnapshot {
  ccBalance: number;
  dailyClaimed: boolean;
}

export interface PlayerRecord {
  playerId: string;
  session: PrivySession | null;
  account: AccountBalanceSnapshot;
  lastDailyClaimDate?: string;
  bids: UserBid[];
  likedMarketIds?: string[];
  followedHandles?: string[];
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
      session: PrivySession | null;
      likedMarketIds: string[];
      followedHandles: string[];
    }
  | {type: 'market_update'; market: AttentionMarket}
  | {type: 'market_created'; market: AttentionMarket}
  | {type: 'new_comment'; marketId: string; comment: MarketComment}
  | {type: 'creator_claim_update'; market: AttentionMarket}
  | {
      type: 'social_sync';
      marketId: string;
      currentMetricValue: number;
      likesCount: number;
    };

type SocketListener = (event: CreatorSocketEvent) => void;

export interface OtpRecord {
  codeHash: string;
  expiresAt: number;
  attempts: number;
  handleHint?: string;
}

export interface StoreMeta {
  /** Pending email sign-in codes (hashed), shared across serverless instances. */
  otp?: Record<string, OtpRecord>;
  lastTickAt: number;
  openedSlots: string[];
  usedVideoIds: string[];
  seeded: boolean;
}

export interface PersistedStorePayload {
  markets: AttentionMarket[];
  players: Record<string, PlayerRecord>;
  auditLog: AdminAuditEntry[];
  meta?: StoreMeta;
}

function emptyMeta(): StoreMeta {
  return {lastTickAt: 0, openedSlots: [], usedVideoIds: [], seeded: false};
}

// Live (database-backed) mode: set whenever state changes so the request wrapper
// knows it must be written back to the database.
let liveDirty = false;

interface ServerStoreState extends PersistedStorePayload {
  listeners: Set<SocketListener>;
  backgroundTickerStarted: boolean;
}

declare global {
  var __810ServerStore: ServerStoreState | undefined;
}

export const SESSION_COOKIE_NAME = '810_player_id';
const STATE_FILE_PATH =
  process.env.STATE_FILE_PATH || path.join('/tmp', '810-state.json');

const BASE_LEADERBOARD: LeaderboardEntry[] = [
  {
    id: 'lb-1',
    handle: '@vice.scout',
    provider: 'TikTok',
    superfanTag: 'GTA VI · 11W Streak',
    netCC: 48200,
    winRatePct: 86,
    streak: 11,
  },
  {
    id: 'lb-2',
    handle: '@la28.watch',
    provider: 'Instagram',
    superfanTag: 'Flag Football · 8W Streak',
    netCC: 34500,
    winRatePct: 81,
    streak: 8,
  },
  {
    id: 'lb-3',
    handle: '@paris.mma',
    provider: 'Snapchat',
    superfanTag: 'Doumbé · 7W Streak',
    netCC: 29100,
    winRatePct: 78,
    streak: 7,
  },
  {
    id: 'lb-4',
    handle: '@algo.watch',
    provider: 'Whop',
    superfanTag: 'MrBeast · 6W Streak',
    netCC: 21400,
    winRatePct: 74,
    streak: 6,
  },
  {
    id: 'lb-5',
    handle: '@runclub.la',
    provider: 'Google',
    superfanTag: 'Wellness · 5W Streak',
    netCC: 16800,
    winRatePct: 71,
    streak: 5,
  },
  {
    id: 'lb-6',
    handle: '@madrid.fit',
    provider: 'Instagram',
    superfanTag: 'Nude Project · 4W Streak',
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
    netCC: -42000,
    winRatePct: 19,
    streak: -6,
  },
  {
    id: 'lo-2',
    handle: '@ring.side',
    provider: 'Snapchat',
    superfanTag: 'Faded Jake Paul Walkout',
    netCC: -24500,
    winRatePct: 24,
    streak: -4,
  },
  {
    id: 'lo-3',
    handle: '@turf.pulse',
    provider: 'Whop',
    superfanTag: 'Faded Flag Overtime TD',
    netCC: -19800,
    winRatePct: 28,
    streak: -4,
  },
  {
    id: 'lo-4',
    handle: '@ctr.lab',
    provider: 'Google',
    superfanTag: 'Faded MrBeast 12h Views',
    netCC: -15200,
    winRatePct: 31,
    streak: -3,
  },
  {
    id: 'lo-5',
    handle: '@matcha.daily',
    provider: 'Instagram',
    superfanTag: 'Faded Bloom Shares',
    netCC: -9600,
    winRatePct: 35,
    streak: -2,
  },
];

function todayUtcKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function createInitialMarketsCopy(): AttentionMarket[] {
  return INITIAL_MARKETS.map((m) => ({
    ...m,
    pools: {
      CC: {...m.pools.CC},
    },
    creatorPool: {...m.creatorPool},
    recentActivity: [...m.recentActivity],
    comments: [...m.comments],
  }));
}

function reconcileMarketsWithInitial(
  persistedMarkets?: AttentionMarket[]
): AttentionMarket[] {
  if (!persistedMarkets || persistedMarkets.length === 0) {
    return createInitialMarketsCopy();
  }

  const persistedById = new Map<string, AttentionMarket>();
  for (const m of persistedMarkets) {
    persistedById.set(m.id, m);
  }

  const initialIds = new Set(INITIAL_MARKETS.map((m) => m.id));

  const mergedInitial: AttentionMarket[] = INITIAL_MARKETS.map((init) => {
    const existing = persistedById.get(init.id);
    if (!existing) {
      return {
        ...init,
        pools: {
          CC: {...init.pools.CC},
        },
        creatorPool: {...init.creatorPool},
        recentActivity: [...init.recentActivity],
        comments: [...init.comments],
      };
    }

    return {
      ...init,
      closesInSeconds: existing.closesInSeconds,
      status: existing.status,
      outcome: existing.outcome,
      currentMetricValue: existing.currentMetricValue,
      likesCount: existing.likesCount,
      pools: {
        CC: {...(existing.pools?.CC ?? init.pools.CC)},
      },
      creatorPool: {
        ...init.creatorPool,
        ...existing.creatorPool,
        ccAmount: existing.creatorPool?.ccAmount ?? init.creatorPool.ccAmount,
      },
      recentActivity: [...existing.recentActivity],
      comments: [...existing.comments],
    };
  });

  const extraAdminMarkets = persistedMarkets
    .filter((m) => !initialIds.has(m.id))
    .map((m) => ({
      ...m,
      pools: {
        CC: {...(m.pools?.CC ?? {yes: 500000, no: 500000})},
      },
      creatorPool: {
        ...m.creatorPool,
        ccAmount: m.creatorPool?.ccAmount ?? 50000,
      },
    }));

  return [...mergedInitial, ...extraAdminMarkets];
}

function createGuestPlayer(): PlayerRecord {
  return {
    playerId: 'guest',
    session: null,
    account: {
      ccBalance: 25000,
      dailyClaimed: false,
    },
    bids: isLiveStoreMode() ? [] : INITIAL_USER_BIDS.map((b) => ({...b})),
  };
}

function loadFromDisk(): PersistedStorePayload | null {
  try {
    if (!fs.existsSync(STATE_FILE_PATH)) return null;
    const raw = fs.readFileSync(STATE_FILE_PATH, 'utf8');
    const parsed = JSON.parse(raw) as PersistedStorePayload;
    if (
      !parsed ||
      !Array.isArray(parsed.markets) ||
      typeof parsed.players !== 'object'
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function persistToDisk(store: ServerStoreState) {
  if (isLiveStoreMode()) {
    liveDirty = true;
    return;
  }
  try {
    const dir = path.dirname(STATE_FILE_PATH);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, {recursive: true});
    }
    const payload: PersistedStorePayload = {
      markets: store.markets,
      players: store.players,
      auditLog: store.auditLog.slice(0, 100),
    };
    const tempPath = `${STATE_FILE_PATH}.tmp`;
    fs.writeFileSync(tempPath, JSON.stringify(payload), 'utf8');
    fs.renameSync(tempPath, STATE_FILE_PATH);
  } catch {
    // Non-fatal in read-only environments
  }
}

function refreshPlayerDailyStatus(player: PlayerRecord): PlayerRecord {
  const today = todayUtcKey();
  const claimedToday = player.lastDailyClaimDate === today;
  if (player.account.dailyClaimed !== claimedToday) {
    player.account.dailyClaimed = claimedToday;
  }
  return player;
}

function getOrCreatePlayer(
  store: ServerStoreState,
  playerId?: string
): PlayerRecord {
  const key = playerId && playerId.trim() ? playerId.trim() : 'guest';
  if (!store.players[key]) {
    if (key === 'guest') {
      store.players[key] = createGuestPlayer();
    } else {
      store.players[key] = {
        playerId: key,
        session: null,
        account: {
          ccBalance: 25000,
          dailyClaimed: false,
        },
        bids: [],
      };
    }
  }
  return refreshPlayerDailyStatus(store.players[key]);
}

function sanitizeRestoredPlayers(
  rawPlayers?: Record<string, PlayerRecord>
): Record<string, PlayerRecord> {
  if (!rawPlayers) return {guest: createGuestPlayer()};
  const cleaned: Record<string, PlayerRecord> = {};
  for (const [id, rec] of Object.entries(rawPlayers)) {
    if (!rec || typeof rec !== 'object') continue;
    const rawAccount = (rec.account ?? {}) as unknown as Record<string, unknown>;
    const legacyDaily =
      typeof rawAccount.dailyClaimed === 'boolean'
        ? rawAccount.dailyClaimed
        : Boolean(rawAccount.amoeClaimed);
    const rawBids = Array.isArray(rec.bids) ? rec.bids : [];
    cleaned[id] = {
      playerId: rec.playerId || id,
      session: rec.session ?? null,
      lastDailyClaimDate: rec.lastDailyClaimDate,
      account: {
        ccBalance:
          typeof rawAccount.ccBalance === 'number' ? rawAccount.ccBalance : 25000,
        dailyClaimed: legacyDaily,
      },
      bids: rawBids.map((b) => ({
        ...b,
        coin: 'CC',
      })),
      likedMarketIds: Array.isArray(rec.likedMarketIds)
        ? rec.likedMarketIds.filter((x) => typeof x === 'string')
        : [],
      followedHandles: Array.isArray(rec.followedHandles)
        ? rec.followedHandles.filter((x) => typeof x === 'string')
        : [],
    };
  }
  if (!cleaned.guest) {
    cleaned.guest = createGuestPlayer();
  }
  return cleaned;
}

function getStore(): ServerStoreState {
  if (!globalThis.__810ServerStore) {
    const live = isLiveStoreMode();
    const restored = live ? null : loadFromDisk();
    globalThis.__810ServerStore = {
      markets: live ? [] : reconcileMarketsWithInitial(restored?.markets),
      players: sanitizeRestoredPlayers(restored?.players),
      auditLog: restored?.auditLog ?? [],
      listeners: new Set<SocketListener>(),
      meta: emptyMeta(),
      backgroundTickerStarted: false,
    };
    persistToDisk(globalThis.__810ServerStore);
  }

  const store = globalThis.__810ServerStore;

  // Live mode derives everything from real data on demand; the simulated
  // clock/crowd ticker is only for the offline demo.
  if (!isLiveStoreMode() && !store.backgroundTickerStarted) {
    store.backgroundTickerStarted = true;
    setInterval(() => {
      const liveMarkets = store.markets.filter((m) => m.status === 'LIVE');
      if (liveMarkets.length === 0) return;

      const autoSettleIds: {id: string; winner: BidSide}[] = [];

      for (const m of liveMarkets) {
        m.closesInSeconds = Math.max(0, m.closesInSeconds - 4);
        if (m.targetMetricValue <= 25) {
          m.currentMetricValue = Number(
            Math.min(21, m.currentMetricValue + 0.02).toFixed(2)
          );
        } else if (m.targetMetricValue <= 500) {
          m.currentMetricValue = Number(
            Math.min(
              Math.round(m.targetMetricValue * 1.15),
              m.currentMetricValue + 0.25
            ).toFixed(1)
          );
        } else {
          const step = Math.max(10, Math.round(m.targetMetricValue * 0.00018));
          m.currentMetricValue = Math.min(
            Math.round(m.targetMetricValue * 1.15),
            m.currentMetricValue + step
          );
        }
        if (m.closesInSeconds === 0) {
          autoSettleIds.push({
            id: m.id,
            winner: m.currentMetricValue >= m.targetMetricValue ? 'YES' : 'NO',
          });
        }
      }

      for (const item of autoSettleIds) {
        settleServerMarket(item.id, item.winner, undefined, 'auto-clock');
      }

      const remainingLive = store.markets.filter((m) => m.status === 'LIVE');
      if (remainingLive.length === 0) return;

      const target =
        remainingLive[Math.floor(Math.random() * remainingLive.length)];
      const side: BidSide = Math.random() > 0.45 ? 'YES' : 'NO';
      const coin: CoinType = 'CC';
      const amount = [2500, 5000, 10000, 25000][Math.floor(Math.random() * 4)];
      const handle =
        SIMULATED_CROWD_HANDLES[
          Math.floor(Math.random() * SIMULATED_CROWD_HANDLES.length)
        ];

      if (side === 'YES') target.pools.CC.yes += amount;
      else target.pools.CC.no += amount;

      target.creatorPool.ccAmount = Math.round(
        target.creatorPool.ccAmount + amount * 0.05
      );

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

      persistToDisk(store);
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

export function subscribeToCreatorSocket(
  listener: SocketListener,
  playerId?: string
): () => void {
  const store = getStore();
  const player = getOrCreatePlayer(store, playerId);
  store.listeners.add(listener);
  listener({
    type: 'snapshot',
    markets: store.markets,
    bids: player.bids,
    account: player.account,
    session: player.session,
    likedMarketIds: player.likedMarketIds ?? [],
    followedHandles: player.followedHandles ?? [],
  });
  return () => {
    store.listeners.delete(listener);
  };
}

// Fixed feed order so cards never reshuffle under the viewer's finger:
// curated markets in their original order, then YouTube markets (newest first).
const CURATED_ORDER = new Map(INITIAL_MARKETS.map((m, i) => [m.id, i]));
function sortLiveMarkets(markets: AttentionMarket[]): AttentionMarket[] {
  const rank = (m: AttentionMarket) => {
    const curated = CURATED_ORDER.get(m.id.replace(/-r\d+$/, ''));
    if (curated !== undefined) return curated;
    return 1000 + (4e12 - (Date.parse(m.opensAt ?? '') || 0)) / 1e9;
  };
  return [...markets].sort((a, b) => {
    if (a.status !== b.status) return a.status === 'LIVE' ? -1 : 1;
    return rank(a) - rank(b);
  });
}

export function getStateSnapshot(playerId?: string) {
  const store = getStore();
  const player = getOrCreatePlayer(store, playerId);
  return {
    live: isLiveStoreMode(),
    markets: isLiveStoreMode() ? sortLiveMarkets(store.markets) : store.markets,
    bids: player.bids,
    account: player.account,
    session: player.session,
  };
}

export function upsertPrivyPlayerSession(params: {
  handle: string;
  provider: SocialProvider;
  displayName?: string;
  email?: string;
  authMethod?: PrivySession['authMethod'];
  externalUserId?: string;
}): PlayerRecord {
  const store = getStore();
  const rawHandle = params.handle.trim() || '@player.810';
  const normalizedHandle = rawHandle.startsWith('@')
    ? rawHandle
    : `@${rawHandle}`;
  const playerId = params.externalUserId
    ? `privy:${params.externalUserId}`
    : `${params.provider.toLowerCase()}:${normalizedHandle.toLowerCase()}`;

  const existing = store.players[playerId];
  const session: PrivySession = {
    id:
      params.externalUserId ||
      `privy-${params.provider.toLowerCase()}-${normalizedHandle.replace(/[^a-z0-9]/gi, '').toLowerCase()}`,
    handle: normalizedHandle,
    provider: params.provider,
    displayName:
      params.displayName?.trim() || `${normalizedHandle} · ${params.provider}`,
    email: params.email,
    authMethod: params.authMethod ?? 'social',
  };

  if (existing) {
    existing.session = session;
    refreshPlayerDailyStatus(existing);
    persistToDisk(store);
    return existing;
  }

  const created: PlayerRecord = {
    playerId,
    session,
    account: {
      ccBalance: 25000,
      dailyClaimed: false,
    },
    bids: [],
  };
  store.players[playerId] = created;
  persistToDisk(store);
  return created;
}

export function deletePlayerAccount(playerId?: string) {
  if (!playerId || playerId === 'guest') return false;
  const store = getStore();
  if (store.players[playerId]) {
    delete store.players[playerId];
    persistToDisk(store);
    return true;
  }
  return false;
}

export function getPlayerSessionState(playerId?: string) {
  const store = getStore();
  if (!playerId || !store.players[playerId] || !store.players[playerId].session) {
    const guest = getOrCreatePlayer(store, 'guest');
    return {
      session: null as PrivySession | null,
      account: guest.account,
      bids: guest.bids,
      likedMarketIds: guest.likedMarketIds ?? [],
      followedHandles: guest.followedHandles ?? [],
    };
  }
  const player = refreshPlayerDailyStatus(store.players[playerId]);
  return {
    session: player.session,
    account: player.account,
    bids: player.bids,
    likedMarketIds: player.likedMarketIds ?? [],
    followedHandles: player.followedHandles ?? [],
  };
}

export function getLeaderboardSnapshot(params: {
  playerId?: string;
  handle?: string;
  provider?: SocialProvider;
}) {
  const store = getStore();
  const player = getOrCreatePlayer(store, params.playerId);

  const playerEntries: LeaderboardEntry[] = [];
  let currentUserEntry: LeaderboardEntry | null = null;

  for (const record of Object.values(store.players)) {
    // Refunded (voided) bids are neither a win nor a loss.
    const settledBids = record.bids.filter((b) => b.settled && !b.voided);
    const wins = settledBids.filter((b) => b.won).length;
    const losses = settledBids.filter((b) => !b.won).length;
    let netCC = 0;
    for (const bid of settledBids) {
      const delta = (bid.payout ?? 0) - bid.amount;
      netCC += delta;
    }

    const totalSettled = wins + losses;
    const winRatePct =
      totalSettled > 0 ? Math.round((wins / totalSettled) * 100) : 50;

    const isCurrent =
      record.playerId === player.playerId ||
      (params.handle &&
        record.session?.handle.toLowerCase() === params.handle.toLowerCase());

    if (!record.session && !isCurrent) continue;

    const entry: LeaderboardEntry = {
      id: `lb-${record.playerId}`,
      handle:
        (isCurrent ? params.handle : undefined) ||
        record.session?.handle ||
        '@you.810',
      provider:
        (isCurrent ? params.provider : undefined) ||
        record.session?.provider ||
        'TikTok',
      superfanTag: `${wins}W - ${losses}L · Active Fan`,
      netCC: Math.round(netCC),
      winRatePct,
      streak: wins - losses,
      isCurrentUser: Boolean(isCurrent),
    };

    if (isCurrent) {
      currentUserEntry = entry;
    } else if (totalSettled > 0) {
      playerEntries.push(entry);
    }
  }

  if (!currentUserEntry) {
    currentUserEntry = {
      id: 'lb-you',
      handle: params.handle || '@you.810',
      provider: params.provider || 'TikTok',
      superfanTag: '0W - 0L · Active Fan',
      netCC: 0,
      winRatePct: 50,
      streak: 0,
      isCurrentUser: true,
    };
  }

  const combined = [...BASE_LEADERBOARD, ...BASE_LOSERBOARD, ...playerEntries, currentUserEntry];

  const leaderboard = combined
    .filter((e) => e.netCC >= 0)
    .sort((a, b) => b.netCC - a.netCC);

  const loserboard = combined
    .filter((e) => e.netCC < 0)
    .sort((a, b) => a.netCC - b.netCC);

  return {
    leaderboard,
    loserboard,
    userSummary: currentUserEntry,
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
  playerId?: string;
  marketId: string;
  side: BidSide;
  amount: number;
  coin: CoinType;
  handle: string;
}) {
  const store = getStore();
  const player = getOrCreatePlayer(store, params.playerId);
  const market = store.markets.find((m) => m.id === params.marketId);

  if (!market) {
    return {ok: false as const, error: 'Market not found.'};
  }
  if (market.status === 'SETTLED') {
    return {ok: false as const, error: 'This market has already settled.'};
  }
  if (market.closesAt && Date.parse(market.closesAt) <= Date.now()) {
    return {
      ok: false as const,
      error: 'This market is closed and awaiting resolution.',
    };
  }
  if (!Number.isFinite(params.amount) || params.amount <= 0) {
    return {ok: false as const, error: 'Enter an amount above zero.'};
  }
  // Beta engine limits: 1 to 1,000,000 coins per stake.
  if (params.amount < 1 || params.amount > 1_000_000) {
    return {ok: false as const, error: 'Stake must be between 1 and 1,000,000.'};
  }
  // Single coin (ATTN): every stake goes into the one pool.
  const activeCoin: CoinType = 'CC';

  if (params.amount > player.account.ccBalance) {
    return {ok: false as const, error: 'Insufficient ATTN.'};
  }

  const pool = market.pools[activeCoin];
  const quote = calculateParimutuelQuote(
    pool.yes,
    pool.no,
    params.side,
    params.amount,
    pool
  );

  // Beta rules: creator fees are only taken from winners at settlement, not from stakes.
  player.account.ccBalance = Number(
    (player.account.ccBalance - params.amount).toFixed(6)
  );

  if (params.side === 'YES') {
    market.pools[activeCoin].yes += params.amount;
  } else {
    market.pools[activeCoin].no += params.amount;
  }

  const displayHandle =
    player.session?.handle || params.handle || '@player.810';

  market.recentActivity = [
    {
      id: `lockin-act-${Date.now()}`,
      handle: displayHandle,
      side: params.side,
      amount: params.amount,
      coin: activeCoin,
      timeAgo: 'Just now',
    },
    ...market.recentActivity.slice(0, 5),
  ];

  const newBid: UserBid = {
    id: `lockin-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    marketId: market.id,
    marketQuestion: market.question,
    creatorHandle: market.handle,
    side: params.side,
    amount: params.amount,
    coin: activeCoin,
    entryMultiplier: quote.projectedMult,
    createdAt: 'Just now',
    settled: false,
  };

  player.bids = [newBid, ...player.bids];
  persistToDisk(store);
  broadcast({type: 'market_update', market});

  return {
    ok: true as const,
    bid: newBid,
    quote,
    market,
    account: player.account,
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
  if (!cleanText || cleanText.length > 280) {
    return {
      ok: false as const,
      error: 'Comment must be between 1 and 280 characters.',
    };
  }

  const comment: MarketComment = {
    id: `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    handle: params.handle,
    text: cleanText,
    stance: params.stance,
    timeAgo: 'Just now',
  };

  market.comments = [comment, ...market.comments];
  persistToDisk(store);
  broadcast({type: 'new_comment', marketId: market.id, comment});

  return {ok: true as const, comment, market};
}

export function toggleServerFollow(params: {
  playerId?: string;
  handle: string;
  following: boolean;
}) {
  const store = getStore();
  const player = getOrCreatePlayer(store, params.playerId);
  const current = new Set(player.followedHandles ?? []);
  if (params.following) {
    current.add(params.handle);
  } else {
    current.delete(params.handle);
  }
  player.followedHandles = Array.from(current);
  persistToDisk(store);
  return {ok: true as const, followedHandles: player.followedHandles};
}

export function syncServerSocialMetric(params: {
  playerId?: string;
  marketId: string;
  action: 'like' | 'share' | 'ingest';
  likesDelta?: number;
  metricDelta?: number;
}) {
  const store = getStore();
  const market = store.markets.find((m) => m.id === params.marketId);
  if (!market) {
    return {ok: false as const, error: 'Market not found.'};
  }

  if (params.action === 'like') {
    const delta = params.likesDelta ?? 1;
    market.likesCount = Math.max(0, market.likesCount + delta);
    if (market.metricLabel === 'Likes') {
      market.currentMetricValue = Math.max(
        0,
        market.currentMetricValue + delta
      );
    }
    const player = getOrCreatePlayer(store, params.playerId);
    const likedSet = new Set(player.likedMarketIds ?? []);
    if (delta > 0) {
      likedSet.add(market.id);
    } else {
      likedSet.delete(market.id);
    }
    player.likedMarketIds = Array.from(likedSet);
  } else if (params.action === 'share') {
    if (market.metricLabel === 'Shares') {
      market.currentMetricValue = Math.max(0, market.currentMetricValue + 1);
    }
  } else if (params.action === 'ingest') {
    market.currentMetricValue = Math.max(
      0,
      market.currentMetricValue + (params.metricDelta ?? 5000)
    );
    market.likesCount = Math.max(
      0,
      market.likesCount + (params.likesDelta ?? 250)
    );
  }

  persistToDisk(store);
  broadcast({
    type: 'social_sync',
    marketId: market.id,
    currentMetricValue: market.currentMetricValue,
    likesCount: market.likesCount,
  });

  return {ok: true as const, market};
}

/**
 * Build engine stakes for one coin pool. Player bids are real stakes; any pool amount
 * not backed by a player bid (the sample markets' crowd volume) is a synthetic
 * "crowd" stake, so pool totals always reconcile with stake rows (beta invariant).
 */
function collectStakes(
  store: ServerStoreState,
  market: AttentionMarket,
  coin: CoinType
): {stakes: Stake[]; owners: Map<string, {player: PlayerRecord; bid: UserBid}>} {
  const stakes: Stake[] = [];
  const owners = new Map<string, {player: PlayerRecord; bid: UserBid}>();
  let yes = 0n;
  let no = 0n;
  for (const player of Object.values(store.players)) {
    for (const bid of player.bids) {
      if (bid.marketId !== market.id || bid.settled || bid.coin !== coin) continue;
      const amount = toMicro(bid.amount);
      if (amount <= 0n) continue;
      stakes.push({id: bid.id, userId: player.playerId, side: bid.side, amount});
      owners.set(bid.id, {player, bid});
      if (bid.side === 'YES') yes += amount;
      else no += amount;
    }
  }
  const totals = poolTotals(market.pools[coin]);
  const crowdYes = totals.yesStakes - yes;
  const crowdNo = totals.noStakes - no;
  if (crowdYes > 0n) stakes.push({id: `crowd-yes-${coin}`, userId: 'crowd', side: 'YES', amount: crowdYes});
  if (crowdNo > 0n) stakes.push({id: `crowd-no-${coin}`, userId: 'crowd', side: 'NO', amount: crowdNo});
  // If pool rows drifted below player stakes, trust the stakes (never pay out of thin air).
  if (crowdYes < 0n || crowdNo < 0n) {
    market.pools[coin].yes = fromMicro(yes + (crowdYes > 0n ? crowdYes : 0n));
    market.pools[coin].no = fromMicro(no + (crowdNo > 0n ? crowdNo : 0n));
  }
  return {stakes, owners};
}

function credit(player: PlayerRecord, micro: bigint) {
  player.account.ccBalance = Number(
    (player.account.ccBalance + fromMicro(micro)).toFixed(6)
  );
}

/**
 * Settle a market with beta's pool engine, per coin pool:
 *  - prize = all stakes + side-neutral seed
 *  - each winner gets stake/winning_stakes of the prize, minus fees off their payout
 *    (3% protocol; on seeded pools also 1% market creator + 1% post creator)
 *  - empty or one-sided pools void and refund everyone (seed returns to the sponsor)
 * Post-creator fees go to the market's creator claim pool.
 */
export function settleServerMarket(
  marketId: string,
  winningSide: BidSide,
  playerId?: string,
  actor = 'system',
  flags: VoidFlags = {}
) {
  const store = getStore();
  const market = store.markets.find((m) => m.id === marketId);
  if (!market) {
    return {ok: false as const, error: 'Market not found.'};
  }
  if (market.status === 'SETTLED') {
    return {ok: false as const, error: 'Market already settled.'};
  }

  const paid: Record<CoinType, bigint> = {CC: 0n};
  const voidedPools: string[] = [];

  for (const coin of ['CC'] as CoinType[]) {
    const {stakes, owners} = collectStakes(store, market, coin);
    const totals = poolTotals(market.pools[coin]);
    const reason = voidReason(totals, flags);

    if (reason) {
      const res = voidPool(totals, stakes);
      for (const r of res.refunds) {
        const o = owners.get(r.stakeId);
        if (!o) continue;
        credit(o.player, r.amount);
        Object.assign(o.bid, {settled: true, voided: true, won: undefined, payout: fromMicro(r.amount)});
      }
      if (stakes.length > 0 || totals.seed > 0n) voidedPools.push(`${coin}:${reason}`);
      continue;
    }

    const result = settlePool(totals, stakes, winningSide, DEFAULT_FEE_RATES, flags);
    const byStake = new Map(result.payouts.map((p) => [p.stakeId, p]));
    for (const [stakeId, o] of owners) {
      const payout = byStake.get(stakeId);
      if (payout) {
        credit(o.player, payout.net);
        paid[coin] += payout.net;
      }
      Object.assign(o.bid, {
        settled: true,
        won: Boolean(payout),
        payout: payout ? fromMicro(payout.net) : 0,
      });
    }
    const creatorFee = fromMicro(result.feeTotals.postCreator);
    market.creatorPool.ccAmount = Number((market.creatorPool.ccAmount + creatorFee).toFixed(6));
  }

  // A market is "voided" when every pool that had activity voided.
  const allVoided =
    voidedPools.length > 0 &&
    (['CC'] as CoinType[]).every((c) => {
      const t = poolTotals(market.pools[c]);
      return voidReason(t, flags) !== null;
    });

  market.status = 'SETTLED';
  market.outcome = allVoided ? undefined : winningSide;
  market.voided = allVoided || undefined;
  market.voidReason = allVoided ? voidedPools.join(', ') : undefined;
  market.closesInSeconds = 0;

  const ccWon = fromMicro(paid.CC);
  store.auditLog.unshift({
    id: `aud-${Date.now()}`,
    action: allVoided ? 'VOID_MARKET' : 'SETTLE_MARKET',
    targetId: market.id,
    actor,
    timestamp: new Date().toISOString(),
    details: allVoided
      ? `Voided (${market.voidReason}); all stakes refunded`
      : `Settled ${winningSide} | ATTN paid: ${ccWon.toFixed(2)}` +
        (voidedPools.length ? ` | voided pools: ${voidedPools.join(', ')}` : ''),
  });

  persistToDisk(store);
  broadcast({type: 'market_update', market});

  const activePlayer = getOrCreatePlayer(store, playerId);

  return {
    ok: true as const,
    market,
    bids: activePlayer.bids,
    account: activePlayer.account,
    ccWonTotal: Math.round(ccWon),
  };
}

/** Void a market outright (post removed, manipulation, manual): everyone refunded. */
export function voidServerMarket(
  marketId: string,
  reason: 'postRemoved' | 'manipulation' | 'manual',
  actor = 'system'
) {
  return settleServerMarket(marketId, 'NO', undefined, actor, {[reason]: true});
}

export function processDailyAttnAction(params: {
  playerId?: string;
  type: 'daily' | 'refill';
}) {
  const store = getStore();
  const player = getOrCreatePlayer(store, params.playerId);

  if (params.type === 'daily') {
    if (player.account.dailyClaimed) {
      return {ok: false as const, error: 'Daily drop already claimed today.'};
    }
    player.account.dailyClaimed = true;
    player.lastDailyClaimDate = todayUtcKey();
    player.account.ccBalance += 500;
    persistToDisk(store);
    return {ok: true as const, account: player.account};
  }

  // Free compliant social refill when low on ATTN (no buy-in, no cash value)
  if (player.account.ccBalance >= 2500) {
    return {
      ok: false as const,
      error: 'Free refill unlocks when your balance is under 2,500 ATTN.',
    };
  }
  player.account.ccBalance += 2500;
  persistToDisk(store);
  return {ok: true as const, account: player.account};
}

export function processCreatorClaimAction(params: {
  marketId: string;
  action: 'notify' | 'claim' | 'donate';
  recipientHandle?: string;
  donatedCause?: string;
}) {
  const store = getStore();
  const market = findMarketByIdOrToken(params.marketId);
  if (!market) {
    return {ok: false as const, error: 'Creator pool not found.'};
  }

  if (params.action === 'notify') {
    market.creatorPool.notified = true;
    persistToDisk(store);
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

  persistToDisk(store);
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
    persistToDisk(store);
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
    persistToDisk(store);
    broadcast({type: 'market_update', market: target});
    return {ok: true as const, market: target};
  }

  return {ok: false as const, error: 'Invalid admin operation.'};
}


// ---------------------------------------------------------------------------
// Live-mode support (database-backed state)
// ---------------------------------------------------------------------------

export function exportStorePayload(): PersistedStorePayload {
  const store = getStore();
  return {
    markets: store.markets,
    players: store.players,
    auditLog: store.auditLog.slice(0, 100),
    meta: store.meta ?? emptyMeta(),
  };
}

export function importStorePayload(payload: PersistedStorePayload | null) {
  const store = getStore();
  store.markets = payload?.markets ?? [];
  // Same clean-up as offline restores: single ATTN coin, liked/followed lists.
  store.players = sanitizeRestoredPlayers(payload?.players);
  store.auditLog = payload?.auditLog ?? [];
  store.meta = {...emptyMeta(), ...(payload?.meta ?? {})};
  liveDirty = false;
}

/** Returns true (once) if state changed since the last import/consume. */
export function consumeDirty(): boolean {
  const was = liveDirty;
  liveDirty = false;
  return was;
}

export function markDirty() {
  liveDirty = true;
}

export function getStoreMeta(): StoreMeta {
  const store = getStore();
  if (!store.meta) store.meta = emptyMeta();
  return store.meta;
}

export function getMarketsRaw(): AttentionMarket[] {
  return getStore().markets;
}

export function refreshMarketClocks(nowMs: number) {
  for (const m of getStore().markets) {
    if (m.status === 'LIVE' && m.closesAt) {
      m.closesInSeconds = Math.max(
        0,
        Math.floor((Date.parse(m.closesAt) - nowMs) / 1000)
      );
    }
  }
}

export function removeMarkets(predicate: (m: AttentionMarket) => boolean) {
  const store = getStore();
  const before = store.markets.length;
  store.markets = store.markets.filter((m) => !predicate(m));
  if (store.markets.length !== before) persistToDisk(store);
}

export function seedOfflineMarkets() {
  const store = getStore();
  store.markets = createInitialMarketsCopy();
  persistToDisk(store);
}

export function createImportedMarket(market: AttentionMarket) {
  const store = getStore();
  const existing = store.markets.find(
    (m) =>
      m.id === market.id ||
      (market.sourcePostUrl && m.sourcePostUrl === market.sourcePostUrl)
  );
  if (existing) {
    return {ok: true as const, market: existing, duplicate: true};
  }

  store.markets = [market, ...store.markets];
  persistToDisk(store);
  broadcast({type: 'market_created', market});
  return {ok: true as const, market, duplicate: false};
}

/** Map-like view over the pending email codes kept in the shared live state. */
export function liveOtpStore() {
  const meta = getStoreMeta();
  if (!meta.otp) meta.otp = {};
  const records = meta.otp;
  // Drop expired codes so the saved state stays small.
  const now = Date.now();
  for (const [k, v] of Object.entries(records)) {
    if (v.expiresAt < now) delete records[k];
  }
  return {
    get: (k: string) => records[k],
    set: (k: string, v: OtpRecord) => {
      records[k] = v;
      markDirty();
    },
    delete: (k: string) => {
      delete records[k];
      markDirty();
    },
  };
}
