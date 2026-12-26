import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {INITIAL_MARKETS, SIMULATED_CROWD_HANDLES} from './initial-markets';
import {
  advanceMarketTelemetry,
  type FeedSourceMode,
  getFeedControllerSnapshot,
  getProviderCatalog,
  markMarketSourceMode,
  recordControllerSyncCycle,
  syncSingleMarketFromController,
} from './feed-controller';
import type {
  AttentionMarket,
  BidSide,
  BiometricVitalsTelemetry,
  CoinType,
  LeaderboardEntry,
  MarketComment,
  MarketStatus,
  PrivySession,
  ResolutionMode,
  SocialProvider,
  UserBid,
} from './parimutuel';
import {
  AMPLIFY_REWARD_ATTN,
  AMPLIFY_REWARD_XP,
  calculateParimutuelQuote,
  DAILY_CLAIM_ATTN,
  getXpTier,
  MIN_LOCKIN_ATTN,
  STARTING_ATTN_BALANCE,
} from './parimutuel';
import {
  dbCountAdminOperators,
  dbCreateAdminOperator,
  dbDeleteAdminOperator,
  dbDeletePlayer,
  dbFindAdminOperatorById,
  dbFindAdminOperatorByUsername,
  dbFindPlayerByEmail,
  dbFindPlayerByExternalId,
  dbFindPlayerByHandle,
  dbFindPlayerById,
  dbGetMeta,
  dbListAdminOperators,
  dbLoadAllMarkets,
  dbLoadAllPlayers,
  dbLoadAuditLog,
  dbLoadSettings,
  dbSaveAuditLog,
  dbSaveSettings,
  dbSetMeta,
  dbUpdateAdminOperator,
  dbUpsertManyMarkets,
  dbUpsertMarket,
  dbUpsertPlayer,
} from './local-db';
import {
  type AdminSessionOperator,
  hashAdminPasscode,
  hashPassword,
  verifyAdminPasscodeHash,
  verifyPasswordHash,
} from './session-auth';
import {
  deletePlayerFromSupabase,
  findPlayerByEmailInSupabase,
  isSupabaseDbConfigured,
  loadSnapshotFromSupabase,
  syncMarketToSupabase,
  syncPlayerToSupabase,
} from './supabase-db';
import {loadStored, storeMarket, storeSettings} from './market-db';

export interface AccountBalanceSnapshot {
  ccBalance: number;
  dailyClaimed: boolean;
  xp: number;
}

export interface PlayerRecord {
  playerId: string;
  session: PrivySession | null;
  account: AccountBalanceSnapshot;
  lastDailyClaimDate?: string;
  bids: UserBid[];
  likedMarketIds?: string[];
  followedHandles?: string[];
  clickedMarketIds?: string[];
  passwordHash?: string;
  externalUserId?: string;
  createdAt?: string;
  updatedAt?: string;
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
      sharesCount?: number;
      viewsCount?: number;
      outboundClicks?: number;
      vitalsTelemetry?: AttentionMarket['vitalsTelemetry'];
      stravaTelemetry?: AttentionMarket['stravaTelemetry'];
    };

type SocketListener = (event: CreatorSocketEvent) => void;

export interface PlatformAdminSettings {
  defaultResolutionMode: ResolutionMode;
  demoTelemetryEnabled: boolean;
  showDemoMarkets?: boolean;
}

const DEFAULT_ADMIN_SETTINGS: PlatformAdminSettings = {
  defaultResolutionMode: 'MANUAL',
  demoTelemetryEnabled: true,
  showDemoMarkets: true,
};

interface PersistedStorePayload {
  markets: AttentionMarket[];
  players: Record<string, PlayerRecord>;
  auditLog: AdminAuditEntry[];
  settings?: PlatformAdminSettings;
  adminCredentialHash?: string;
}

interface ServerStoreState extends PersistedStorePayload {
  settings: PlatformAdminSettings;
  listeners: Set<SocketListener>;
  backgroundTickerStarted: boolean;
}

declare global {
  var __810ServerStore: ServerStoreState | undefined;
  var __810HydrationPromise: Promise<void> | undefined;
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
    xp: 16400,
    xpTier: getXpTier(16400).label,
  },
  {
    id: 'lb-2',
    handle: '@la28.watch',
    provider: 'Instagram',
    superfanTag: 'Flag Football · 8W Streak',
    netCC: 34500,
    winRatePct: 81,
    streak: 8,
    xp: 11200,
    xpTier: getXpTier(11200).label,
  },
  {
    id: 'lb-3',
    handle: '@paris.mma',
    provider: 'Snapchat',
    superfanTag: 'Doumbé · 7W Streak',
    netCC: 29100,
    winRatePct: 78,
    streak: 7,
    xp: 8900,
    xpTier: getXpTier(8900).label,
  },
  {
    id: 'lb-4',
    handle: '@algo.watch',
    provider: 'Whop',
    superfanTag: 'MrBeast · 6W Streak',
    netCC: 21400,
    winRatePct: 74,
    streak: 6,
    xp: 6450,
    xpTier: getXpTier(6450).label,
  },
  {
    id: 'lb-5',
    handle: '@runclub.la',
    provider: 'Google',
    superfanTag: 'Wellness · 5W Streak',
    netCC: 16800,
    winRatePct: 71,
    streak: 5,
    xp: 4800,
    xpTier: getXpTier(4800).label,
  },
  {
    id: 'lb-6',
    handle: '@madrid.fit',
    provider: 'Instagram',
    superfanTag: 'Nude Project · 4W Streak',
    netCC: 12900,
    winRatePct: 68,
    streak: 4,
    xp: 3100,
    xpTier: getXpTier(3100).label,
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
    xp: 5200,
    xpTier: getXpTier(5200).label,
  },
  {
    id: 'lo-2',
    handle: '@ring.side',
    provider: 'Snapchat',
    superfanTag: 'Faded Jake Paul Walkout',
    netCC: -24500,
    winRatePct: 24,
    streak: -4,
    xp: 3850,
    xpTier: getXpTier(3850).label,
  },
  {
    id: 'lo-3',
    handle: '@turf.pulse',
    provider: 'Whop',
    superfanTag: 'Faded Flag Overtime TD',
    netCC: -19800,
    winRatePct: 28,
    streak: -4,
    xp: 2940,
    xpTier: getXpTier(2940).label,
  },
  {
    id: 'lo-4',
    handle: '@ctr.lab',
    provider: 'Google',
    superfanTag: 'Faded MrBeast 12h Views',
    netCC: -15200,
    winRatePct: 31,
    streak: -3,
    xp: 2150,
    xpTier: getXpTier(2150).label,
  },
  {
    id: 'lo-5',
    handle: '@matcha.daily',
    provider: 'Instagram',
    superfanTag: 'Faded Bloom Shares',
    netCC: -9600,
    winRatePct: 35,
    streak: -2,
    xp: 1620,
    xpTier: getXpTier(1620).label,
  },
];

function todayUtcKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function cloneMarketDeep(market: AttentionMarket): AttentionMarket {
  return structuredClone(market);
}

function createInitialMarketsCopy(): AttentionMarket[] {
  return INITIAL_MARKETS.map(cloneMarketDeep);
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

  const mergedInitial: AttentionMarket[] = INITIAL_MARKETS.map((rawInit) => {
    const init = cloneMarketDeep(rawInit);
    const existing = persistedById.get(init.id);
    if (!existing) {
      return init;
    }

    const shouldReviveExpiredSeed =
      init.status === 'LIVE' &&
      existing.status === 'AWAITING_RESOLVE' &&
      !existing.outcome &&
      !existing.lastVerifiedAt &&
      !existing.resolutionMode &&
      existing.closesInSeconds <= 0;

    const existingYes = existing.pools?.CC?.yes ?? init.pools.CC.yes;
    const existingNo = existing.pools?.CC?.no ?? init.pools.CC.no;
    const existingTotal = existingYes + existingNo;
    const initTotal = init.pools.CC.yes + init.pools.CC.no;
    const shouldRecalibrateLegacyPool =
      (existingTotal > 300_000 || existingTotal < 34_000) &&
      initTotal >= 34_000 &&
      initTotal <= 250_000;

    return {
      ...init,
      closesInSeconds: shouldReviveExpiredSeed
        ? init.closesInSeconds
        : existing.closesInSeconds,
      status: shouldReviveExpiredSeed ? 'LIVE' : existing.status,
      outcome: existing.outcome,
      resolutionMode: existing.resolutionMode,
      verifiedApiSource: existing.verifiedApiSource,
      lastVerifiedAt: existing.lastVerifiedAt,
      currentMetricValue:
        init.metricLabel !== existing.metricLabel ||
        init.targetMetricValue !== existing.targetMetricValue
          ? init.currentMetricValue
          : shouldReviveExpiredSeed
            ? Math.min(existing.currentMetricValue, Math.max(init.currentMetricValue, existing.currentMetricValue))
            : existing.currentMetricValue,
      likesCount: existing.likesCount,
      sharesCount:
        typeof existing.sharesCount === 'number'
          ? existing.sharesCount
          : Math.max(120, Math.round(existing.likesCount * 0.14)),
      viewsCount:
        typeof existing.viewsCount === 'number'
          ? existing.viewsCount
          : existing.metricLabel === 'Views'
            ? existing.currentMetricValue
            : Math.max(2500, Math.round(existing.likesCount * 9.5)),
      pools: {
        CC: shouldRecalibrateLegacyPool
          ? {...init.pools.CC}
          : {...(existing.pools?.CC ?? init.pools.CC)},
      },
      creatorPool: {
        ...init.creatorPool,
        ...existing.creatorPool,
        ccAmount: shouldRecalibrateLegacyPool
          ? init.creatorPool.ccAmount
          : (existing.creatorPool?.ccAmount ?? init.creatorPool.ccAmount),
      },
      recentActivity: structuredClone(existing.recentActivity),
      comments: [
        ...structuredClone(existing.comments.filter((c) => c.id.startsWith('cmt-'))),
        ...init.comments,
      ],
    };
  });

  const extraAdminMarkets = persistedMarkets
    .filter((m) => !initialIds.has(m.id))
    .map((m) => {
      const cloned = cloneMarketDeep(m);
      return {
        ...cloned,
        pools: {
          CC: {...(cloned.pools?.CC ?? {yes: 25000, no: 25000})},
        },
        creatorPool: {
          ...cloned.creatorPool,
          ccAmount: cloned.creatorPool?.ccAmount ?? 2500,
        },
      };
    });

  return [...mergedInitial, ...extraAdminMarkets];
}

function createViewOnlyAccount(): AccountBalanceSnapshot {
  return {
    ccBalance: 0,
    dailyClaimed: false,
    xp: 0,
  };
}

function createGuestPlayer(): PlayerRecord {
  return {
    playerId: 'guest',
    session: null,
    account: createViewOnlyAccount(),
    bids: [],
  };
}

function savePlayer(store: ServerStoreState, player: PlayerRecord) {
  if (!player.playerId || player.playerId === 'guest') return;
  store.players[player.playerId] = player;
  dbUpsertPlayer(player);
  void syncPlayerToSupabase(player);
}

function saveMarket(market: AttentionMarket) {
  dbUpsertMarket(market);
  void syncMarketToSupabase(market);
  // Only real campaigns are kept; seeded demo markets come from the code.
  if (!DEMO_MARKET_IDS.has(market.id)) void storeMarket(market);
}

function loadFromLegacyJson(): PersistedStorePayload | null {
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

function refreshPlayerDailyStatus(player: PlayerRecord): PlayerRecord {
  const today = todayUtcKey();
  const claimedToday = player.lastDailyClaimDate === today;
  if (player.account.dailyClaimed !== claimedToday) {
    player.account.dailyClaimed = claimedToday;
  }
  return player;
}

function sanitizeRestoredPlayers(
  rawPlayers?: Record<string, PlayerRecord>
): Record<string, PlayerRecord> {
  if (!rawPlayers) return {guest: createGuestPlayer()};
  const cleaned: Record<string, PlayerRecord> = {};
  for (const [id, rec] of Object.entries(rawPlayers)) {
    if (!rec || typeof rec !== 'object' || id === 'guest') continue;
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
          typeof rawAccount.ccBalance === 'number'
            ? rawAccount.ccBalance
            : STARTING_ATTN_BALANCE,
        dailyClaimed: legacyDaily,
        xp: typeof rawAccount.xp === 'number' ? Math.max(0, Math.round(rawAccount.xp)) : 100,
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
      clickedMarketIds: Array.isArray(rec.clickedMarketIds)
        ? rec.clickedMarketIds.filter((x) => typeof x === 'string')
        : [],
      ...(rec.passwordHash ? {passwordHash: rec.passwordHash} : {}),
      ...(rec.externalUserId ? {externalUserId: rec.externalUserId} : {}),
      ...(rec.createdAt ? {createdAt: rec.createdAt} : {}),
      ...(rec.updatedAt ? {updatedAt: rec.updatedAt} : {}),
    };
  }
  cleaned.guest = createGuestPlayer();
  return cleaned;
}

function getStore(): ServerStoreState {
  if (!globalThis.__810ServerStore) {
    let dbMarkets = dbLoadAllMarkets();
    let dbPlayers = dbLoadAllPlayers();
    let dbAudit = dbLoadAuditLog();
    let dbSettings = dbLoadSettings();
    let dbAdminHash = dbGetMeta('admin_credential_hash') ?? undefined;

    // One-time migration from legacy /tmp/810-state.json into SQLite on first boot
    if (dbMarkets.length === 0) {
      const legacy = loadFromLegacyJson();
      if (legacy) {
        dbMarkets = legacy.markets;
        if (Array.isArray(legacy.auditLog) && legacy.auditLog.length > 0) {
          dbAudit = legacy.auditLog;
          dbSaveAuditLog(dbAudit);
        }
        if (legacy.settings) {
          dbSettings = legacy.settings;
          dbSaveSettings(dbSettings);
        }
        if (legacy.adminCredentialHash && !dbAdminHash) {
          dbAdminHash = legacy.adminCredentialHash;
          dbSetMeta('admin_credential_hash', dbAdminHash);
        }
        if (legacy.players && Object.keys(dbPlayers).length === 0) {
          for (const [pid, rec] of Object.entries(legacy.players)) {
            if (!rec || pid === 'guest' || !rec.session) continue;
            // Only migrate accounts that have an email or verified external ID (skip old unverified @alex.* seeds)
            if (rec.session.email || rec.externalUserId || rec.passwordHash) {
              dbPlayers[pid] = rec;
              dbUpsertPlayer(rec);
            }
          }
        }
      }
    }

    const reconciledMarkets = reconcileMarketsWithInitial(dbMarkets);
    dbUpsertManyMarkets(reconciledMarkets);

    const restoredSettings: PlatformAdminSettings = {
      defaultResolutionMode:
        dbSettings?.defaultResolutionMode === 'API_AUTO' ||
        dbSettings?.defaultResolutionMode === 'DEMO_SIM'
          ? dbSettings.defaultResolutionMode
          : DEFAULT_ADMIN_SETTINGS.defaultResolutionMode,
      demoTelemetryEnabled:
        typeof dbSettings?.demoTelemetryEnabled === 'boolean'
          ? dbSettings.demoTelemetryEnabled
          : DEFAULT_ADMIN_SETTINGS.demoTelemetryEnabled,
      showDemoMarkets: dbSettings?.showDemoMarkets !== false,
    };
    if (!dbSettings) {
      dbSaveSettings(restoredSettings);
    }
    if (dbAdminHash) {
      globalThis.__810AdminCredHash = dbAdminHash;
    }

    globalThis.__810ServerStore = {
      markets: reconciledMarkets,
      players: sanitizeRestoredPlayers(dbPlayers),
      auditLog: dbAudit,
      settings: restoredSettings,
      ...(dbAdminHash ? {adminCredentialHash: dbAdminHash} : {}),
      listeners: new Set<SocketListener>(),
      backgroundTickerStarted: false,
    };

    if (isSupabaseDbConfigured() && !globalThis.__810HydrationPromise) {
      globalThis.__810HydrationPromise = loadSnapshotFromSupabase()
        .then((remote) => {
          if (!remote || !globalThis.__810ServerStore) return;
          const st = globalThis.__810ServerStore;
          if (remote.markets.length > 0) {
            const remoteStatusById = new Map(
              remote.markets.map((m) => [m.id, m.status])
            );
            st.markets = reconcileMarketsWithInitial(remote.markets);
            dbUpsertManyMarkets(st.markets);
            for (const m of st.markets) {
              const prevStatus = remoteStatusById.get(m.id);
              if (
                m.status === 'LIVE' &&
                (!prevStatus || prevStatus !== 'LIVE')
              ) {
                void syncMarketToSupabase(m);
              }
            }
          }
          if (Object.keys(remote.players).length > 0) {
            st.players = sanitizeRestoredPlayers({
              ...st.players,
              ...remote.players,
            });
            for (const p of Object.values(remote.players)) {
              if (p.playerId !== 'guest' && p.session) {
                dbUpsertPlayer(p);
              }
            }
          }
        })
        .catch(() => {});
    }
  }

  const store = globalThis.__810ServerStore;

  if (!store.backgroundTickerStarted) {
    store.backgroundTickerStarted = true;
    let tickCount = 0;

    setInterval(() => {
      tickCount += 1;
      const liveMarkets = store.markets.filter((m) => m.status === 'LIVE');
      if (liveMarkets.length === 0) return;

      const autoSettleIds: {id: string; winner: BidSide; actor: string}[] = [];
      const heldIds: string[] = [];
      const syncedIds: string[] = [];

      for (const m of liveMarkets) {
        m.closesInSeconds = Math.max(0, m.closesInSeconds - 4);
        // Demo ticks only ever move seeded markets, never real campaigns.
        if (store.settings.demoTelemetryEnabled && DEMO_MARKET_IDS.has(m.id)) {
          const tick = advanceMarketTelemetry(m, 4);
          if (
            tick.metricChanged ||
            tick.likesChanged ||
            tick.vitalsChanged ||
            tick.stravaChanged
          ) {
            syncedIds.push(m.id);
            broadcast({
              type: 'social_sync',
              marketId: m.id,
              currentMetricValue: m.currentMetricValue,
              likesCount: m.likesCount,
              sharesCount: m.sharesCount,
              viewsCount: m.viewsCount,
              ...(m.vitalsTelemetry ? {vitalsTelemetry: m.vitalsTelemetry} : {}),
              ...(m.stravaTelemetry ? {stravaTelemetry: m.stravaTelemetry} : {}),
            });
          }
        }
        if (m.closesInSeconds === 0) {
          const mode = m.resolutionMode ?? store.settings.defaultResolutionMode;
          if (mode === 'DEMO_SIM') {
            autoSettleIds.push({
              id: m.id,
              winner: m.currentMetricValue >= m.targetMetricValue ? 'YES' : 'NO',
              actor: 'auto-clock',
            });
          } else if (mode === 'API_AUTO' && Boolean(m.verifiedApiSource)) {
            autoSettleIds.push({
              id: m.id,
              winner: m.currentMetricValue >= m.targetMetricValue ? 'YES' : 'NO',
              actor: `api-auto:${m.verifiedApiSource}`,
            });
          } else {
            m.status = 'AWAITING_RESOLVE';
            heldIds.push(m.id);
          }
        }
      }

      if (syncedIds.length > 0) {
        recordControllerSyncCycle(syncedIds);
        if (tickCount % 5 === 0) {
          const updated = store.markets.filter((m) => syncedIds.includes(m.id));
          dbUpsertManyMarkets(updated);
        }
      }

      if (heldIds.length > 0) {
        for (const heldId of heldIds) {
          const heldMarket = store.markets.find((x) => x.id === heldId);
          if (heldMarket) {
            store.auditLog.unshift({
              id: `aud-${Date.now()}-${heldId.slice(-4)}`,
              action: 'AWAITING_RESOLVE',
              targetId: heldMarket.id,
              actor: 'system-hold',
              timestamp: new Date().toISOString(),
              details: `Timer expired for ${heldMarket.handle}; frozen for manual/API outcome check.`,
            });
            saveMarket(heldMarket);
            broadcast({type: 'market_update', market: heldMarket});
          }
        }
        dbSaveAuditLog(store.auditLog);
      }

      // Every 20s, opportunistically poll real upstream provider APIs for linked/configured markets
      if (tickCount % 5 === 0) {
        const upstreamCandidates = liveMarkets
          .filter((m) => Boolean(m.sourcePostUrl))
          .slice(0, 3);
        for (const candidate of upstreamCandidates) {
          void syncSingleMarketFromController(candidate, {
            allowDemoFallback:
              store.settings.demoTelemetryEnabled && DEMO_MARKET_IDS.has(candidate.id),
          }).then((res) => {
            if (res.updated || res.verifiedFromApi) {
              dbUpsertMarket(candidate);
              broadcast({
                type: 'social_sync',
                marketId: candidate.id,
                currentMetricValue: candidate.currentMetricValue,
                likesCount: candidate.likesCount,
                sharesCount: candidate.sharesCount,
                viewsCount: candidate.viewsCount,
                ...(candidate.vitalsTelemetry
                  ? {vitalsTelemetry: candidate.vitalsTelemetry}
                  : {}),
                ...(candidate.stravaTelemetry
                  ? {stravaTelemetry: candidate.stravaTelemetry}
                  : {}),
              });
            }
          });
        }
      }

      for (const item of autoSettleIds) {
        settleServerMarket(item.id, item.winner, undefined, item.actor);
      }

      const crowdBotsEnabled =
        store.settings.demoTelemetryEnabled &&
        process.env.DISABLE_CROWD_BOTS !== 'true' &&
        (!isSupabaseDbConfigured() || process.env.ALLOW_CROWD_BOTS === 'true');

      if (crowdBotsEnabled) {
        const remainingLive = visibleMarkets(store).filter(
          (m) => m.status === 'LIVE' && DEMO_MARKET_IDS.has(m.id)
        );
        if (remainingLive.length === 0) return;

        const target =
          remainingLive[Math.floor(Math.random() * remainingLive.length)];
        const side: BidSide = Math.random() > 0.45 ? 'YES' : 'NO';
        const coin: CoinType = 'CC';
        const amount = [500, 1000, 2500, 5000][Math.floor(Math.random() * 4)];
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

        dbUpsertMarket(target);
        broadcast({type: 'market_update', market: target});
      }
    }, 4000);
  }

  return store;
}

const DEMO_MARKET_IDS = new Set(INITIAL_MARKETS.map((m) => m.id));

/** Seeded markets drop out of every public view when the admin turns them off. */
function visibleMarkets(store: ServerStoreState): AttentionMarket[] {
  return store.settings.showDemoMarkets === false
    ? store.markets.filter((m) => !DEMO_MARKET_IDS.has(m.id))
    : store.markets;
}

const appliedVersions = new Map<string, number>();
let lastStoredLoad = 0;
let storedLoad: Promise<void> | undefined;

/** Reads saved markets and settings, at most every 30s per instance. */
async function refreshFromStorage(store: ServerStoreState): Promise<void> {
  if (Date.now() - lastStoredLoad >= 30_000) {
    lastStoredLoad = Date.now();
    storedLoad = loadStored().then((stored) => {
      if (!stored) return;
      const byId = new Map(store.markets.map((m) => [m.id, m]));
      const added: AttentionMarket[] = [];
      for (const {market, savedAt} of stored.markets) {
        // Apply each saved version once, so local countdowns are not rewound.
        if (appliedVersions.get(market.id) === savedAt) continue;
        appliedVersions.set(market.id, savedAt);
        const current = byId.get(market.id);
        if (current) Object.assign(current, market);
        else added.push(market);
      }
      if (added.length > 0) store.markets = [...added, ...store.markets];
      if (stored.settings) store.settings = {...store.settings, ...stored.settings};
    });
  }
  await storedLoad;
}

export async function ensureStoreHydrated(): Promise<ServerStoreState> {
  const store = getStore();
  if (globalThis.__810HydrationPromise) {
    await globalThis.__810HydrationPromise;
  }
  await refreshFromStorage(store);
  return store;
}

function makeAuditId(): string {
  return `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export function sanitizeMarketForPublic(
  market: AttentionMarket
): AttentionMarket {
  const {amplifierIds, ...restPool} = market.creatorPool;
  const amplifierCount =
    typeof restPool.amplifierCount === 'number'
      ? restPool.amplifierCount
      : Array.isArray(amplifierIds)
        ? amplifierIds.length
        : restPool.notified
          ? 1
          : 0;
  return {
    ...market,
    creatorPool: {
      ...restPool,
      claimToken: '',
      amplifierCount,
    },
  };
}

function sanitizeSocketEvent(event: CreatorSocketEvent): CreatorSocketEvent {
  if (event.type === 'snapshot') {
    return {
      ...event,
      markets: event.markets.map(sanitizeMarketForPublic),
    };
  }
  if (
    event.type === 'market_update' ||
    event.type === 'market_created' ||
    event.type === 'creator_claim_update'
  ) {
    return {
      ...event,
      market: sanitizeMarketForPublic(event.market),
    };
  }
  return event;
}

function broadcast(event: CreatorSocketEvent) {
  const store = getStore();
  const safeEvent = sanitizeSocketEvent(event);
  for (const listener of store.listeners) {
    try {
      listener(safeEvent);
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
  const playerState = getPlayerSessionState(playerId);
  store.listeners.add(listener);
  listener({
    type: 'snapshot',
    markets: visibleMarkets(store).map(sanitizeMarketForPublic),
    bids: playerState.bids,
    account: playerState.account,
    session: playerState.session,
    likedMarketIds: playerState.likedMarketIds,
    followedHandles: playerState.followedHandles,
  });
  return () => {
    store.listeners.delete(listener);
  };
}

export function getStateSnapshot(playerId?: string) {
  const store = getStore();
  const playerState = getPlayerSessionState(playerId);
  return {
    markets: visibleMarkets(store).map(sanitizeMarketForPublic),
    bids: playerState.bids,
    account: playerState.account,
    session: playerState.session,
    likedMarketIds: playerState.likedMarketIds,
    followedHandles: playerState.followedHandles,
  };
}

export function getControllerStatsSnapshot(filter?: {
  marketId?: string;
  provider?: string;
}) {
  const store = getStore();
  return getFeedControllerSnapshot(visibleMarkets(store), filter);
}

export async function syncControllerMarkets(options?: {
  marketId?: string;
  provider?: string;
  realApiOnly?: boolean;
}) {
  const store = getStore();
  const targets = store.markets.filter((m) => {
    if (m.status === 'SETTLED') return false;
    if (options?.marketId && m.id !== options.marketId) return false;
    if (
      options?.provider &&
      m.socialSource.toLowerCase() !== options.provider.toLowerCase()
    ) {
      return false;
    }
    return true;
  });

  const allowDemoFallback =
    options?.realApiOnly === true ? false : store.settings.demoTelemetryEnabled;

  const batch = options?.marketId ? targets : targets.slice(0, 25);
  await Promise.all(
    batch.map(async (market) => {
      const res = await syncSingleMarketFromController(market, {allowDemoFallback});
      if (res.updated || res.verifiedFromApi) {
        broadcast({
          type: 'social_sync',
          marketId: market.id,
          currentMetricValue: market.currentMetricValue,
          likesCount: market.likesCount,
          sharesCount: market.sharesCount,
          viewsCount: market.viewsCount,
          ...(market.vitalsTelemetry
            ? {vitalsTelemetry: market.vitalsTelemetry}
            : {}),
          ...(market.stravaTelemetry
            ? {stravaTelemetry: market.stravaTelemetry}
            : {}),
        });
      }
    })
  );

  if (batch.length > 0) {
    dbUpsertManyMarkets(batch);
  }

  return getFeedControllerSnapshot(store.markets, options);
}

export function ingestControllerTelemetry(params: {
  marketId: string;
  currentMetricValue?: number;
  metricDelta?: number;
  likesCount?: number;
  likesDelta?: number;
  vitalsTelemetry?: Partial<BiometricVitalsTelemetry>;
  stravaProgressPct?: number;
  sourceMode?: FeedSourceMode;
}) {
  const store = getStore();
  const market = store.markets.find((m) => m.id === params.marketId);
  if (!market) {
    return {ok: false as const, error: 'Market not found.'};
  }

  if (
    typeof params.currentMetricValue === 'number' &&
    Number.isFinite(params.currentMetricValue)
  ) {
    market.currentMetricValue = Math.max(0, params.currentMetricValue);
  } else if (
    typeof params.metricDelta === 'number' &&
    Number.isFinite(params.metricDelta)
  ) {
    market.currentMetricValue = Math.max(
      0,
      market.currentMetricValue + params.metricDelta
    );
  }

  if (
    typeof params.likesCount === 'number' &&
    Number.isFinite(params.likesCount)
  ) {
    market.likesCount = Math.max(0, Math.round(params.likesCount));
  } else if (
    typeof params.likesDelta === 'number' &&
    Number.isFinite(params.likesDelta)
  ) {
    market.likesCount = Math.max(
      0,
      Math.round(market.likesCount + params.likesDelta)
    );
  }

  if (params.vitalsTelemetry && market.vitalsTelemetry) {
    const v = params.vitalsTelemetry;
    market.vitalsTelemetry = {
      ...market.vitalsTelemetry,
      ...(typeof v.bpm === 'number' && Number.isFinite(v.bpm)
        ? {bpm: Math.max(35, Math.min(220, Math.round(v.bpm)))}
        : {}),
      ...(typeof v.strain === 'number' && Number.isFinite(v.strain)
        ? {strain: Math.max(0, Math.min(21, Number(v.strain.toFixed(1))))}
        : {}),
      ...(typeof v.recoveryPct === 'number' && Number.isFinite(v.recoveryPct)
        ? {recoveryPct: Math.max(1, Math.min(100, Math.round(v.recoveryPct)))}
        : {}),
      ...(typeof v.hrvMs === 'number' && Number.isFinite(v.hrvMs)
        ? {hrvMs: Math.max(5, Math.min(250, Math.round(v.hrvMs)))}
        : {}),
    };
  }

  if (
    typeof params.stravaProgressPct === 'number' &&
    Number.isFinite(params.stravaProgressPct) &&
    market.stravaTelemetry
  ) {
    market.stravaTelemetry = {
      ...market.stravaTelemetry,
      progressPct: Math.max(0, Math.min(100, Number(params.stravaProgressPct.toFixed(1)))),
    };
  }

  markMarketSourceMode(market.id, params.sourceMode ?? 'webhook');
  saveMarket(market);

  broadcast({
    type: 'social_sync',
    marketId: market.id,
    currentMetricValue: market.currentMetricValue,
    likesCount: market.likesCount,
    sharesCount: market.sharesCount,
    viewsCount: market.viewsCount,
    ...(market.vitalsTelemetry ? {vitalsTelemetry: market.vitalsTelemetry} : {}),
    ...(market.stravaTelemetry ? {stravaTelemetry: market.stravaTelemetry} : {}),
  });

  return {
    ok: true as const,
    market,
    controller: getFeedControllerSnapshot(store.markets, {marketId: market.id}),
  };
}

function normalizeHandleInput(raw?: string): string {
  const cleaned = (raw || '')
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '')
    .slice(0, 28);
  return cleaned ? `@${cleaned}` : '@player.810';
}

function findPlayerByEmail(
  store: ServerStoreState,
  email?: string
): PlayerRecord | null {
  const normalized = email?.trim().toLowerCase();
  if (!normalized) return null;
  for (const rec of Object.values(store.players)) {
    if (rec.playerId !== 'guest' && rec.session?.email?.toLowerCase() === normalized) {
      return rec;
    }
  }
  const fromDb = dbFindPlayerByEmail(normalized);
  if (fromDb) {
    store.players[fromDb.playerId] = fromDb;
    return fromDb;
  }
  return null;
}

function findPlayerByExternalId(
  store: ServerStoreState,
  externalUserId?: string
): PlayerRecord | null {
  if (!externalUserId) return null;
  for (const rec of Object.values(store.players)) {
    if (rec.playerId !== 'guest' && rec.externalUserId === externalUserId) {
      return rec;
    }
  }
  const fromDb = dbFindPlayerByExternalId(externalUserId);
  if (fromDb) {
    store.players[fromDb.playerId] = fromDb;
    return fromDb;
  }
  return null;
}

function isHandleTaken(
  store: ServerStoreState,
  handle: string,
  excludePlayerId?: string
): boolean {
  const lower = handle.trim().toLowerCase();
  for (const rec of Object.values(store.players)) {
    if (
      rec.playerId !== 'guest' &&
      rec.playerId !== excludePlayerId &&
      rec.session?.handle.toLowerCase() === lower
    ) {
      return true;
    }
  }
  const dbMatch = dbFindPlayerByHandle(lower);
  return Boolean(dbMatch && dbMatch.playerId !== excludePlayerId);
}

function generateUniqueHandle(store: ServerStoreState, baseRaw: string): string {
  const base = normalizeHandleInput(baseRaw);
  if (!isHandleTaken(store, base)) return base;
  for (let i = 0; i < 12; i++) {
    const suffix = crypto.randomInt(100, 9999);
    const candidate = `${base.slice(0, 22)}${suffix}`;
    if (!isHandleTaken(store, candidate)) return candidate;
  }
  return `${base.slice(0, 18)}.${crypto.randomBytes(2).toString('hex')}`;
}

export async function registerEmailPlayer(params: {
  email: string;
  password: string;
  handle?: string;
}): Promise<
  | {ok: true; player: PlayerRecord}
  | {ok: false; status: number; error: string}
> {
  const store = getStore();
  const normalizedEmail = params.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return {ok: false, status: 400, error: 'Enter a valid email address.'};
  }
  if (!params.password || params.password.length < 8) {
    return {
      ok: false,
      status: 400,
      error: 'Password must be at least 8 characters.',
    };
  }
  if (params.password.length > 128) {
    return {ok: false, status: 400, error: 'Password is too long.'};
  }

  let existing = findPlayerByEmail(store, normalizedEmail);
  if (!existing && isSupabaseDbConfigured()) {
    const remote = await findPlayerByEmailInSupabase(normalizedEmail);
    if (remote) {
      store.players[remote.playerId] = remote;
      dbUpsertPlayer(remote);
      existing = remote;
    }
  }
  if (existing) {
    return {
      ok: false,
      status: 409,
      error: 'An account with this email already exists. Sign in instead.',
    };
  }

  const rawHandle = params.handle?.trim();
  let finalHandle: string;
  if (rawHandle) {
    finalHandle = normalizeHandleInput(rawHandle);
    if (finalHandle.length < 3) {
      return {
        ok: false,
        status: 400,
        error: 'Handle must contain at least 2 characters.',
      };
    }
    if (isHandleTaken(store, finalHandle)) {
      return {
        ok: false,
        status: 409,
        error: 'That handle is already taken. Choose another.',
      };
    }
  } else {
    const localPart = normalizedEmail.split('@')[0] || 'player';
    finalHandle = generateUniqueHandle(store, localPart);
  }

  const playerId = `usr_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  const created: PlayerRecord = {
    playerId,
    session: {
      id: playerId,
      handle: finalHandle,
      provider: 'Email',
      displayName: `${finalHandle} · Email`,
      email: normalizedEmail,
      authMethod: 'email_password',
    },
    account: {
      ccBalance: STARTING_ATTN_BALANCE,
      dailyClaimed: false,
      xp: 100,
    },
    bids: [],
    likedMarketIds: [],
    followedHandles: [],
    clickedMarketIds: [],
    passwordHash: hashPassword(params.password),
    createdAt: now,
    updatedAt: now,
  };

  savePlayer(store, created);
  return {ok: true, player: created};
}

export async function authenticateEmailPlayer(params: {
  email: string;
  password: string;
}): Promise<
  | {ok: true; player: PlayerRecord}
  | {ok: false; status: number; error: string}
> {
  const store = getStore();
  const normalizedEmail = params.email.trim().toLowerCase();
  if (!normalizedEmail || !params.password) {
    return {ok: false, status: 400, error: 'Email and password are required.'};
  }

  let player = findPlayerByEmail(store, normalizedEmail);
  if (!player && isSupabaseDbConfigured()) {
    const remote = await findPlayerByEmailInSupabase(normalizedEmail);
    if (remote) {
      store.players[remote.playerId] = remote;
      dbUpsertPlayer(remote);
      player = remote;
    }
  }

  if (!player) {
    return {ok: false, status: 401, error: 'Invalid email or password.'};
  }
  if (!player.passwordHash) {
    return {
      ok: false,
      status: 401,
      error:
        'This email uses Email Code or Social login (no password set). Use Email Code tab or sign up with a different email.',
    };
  }
  if (!verifyPasswordHash(params.password, player.passwordHash)) {
    return {ok: false, status: 401, error: 'Invalid email or password.'};
  }

  refreshPlayerDailyStatus(player);
  store.players[player.playerId] = player;
  return {ok: true, player};
}

export function updatePlayerProfile(params: {
  playerId: string;
  handle?: string;
  displayName?: string;
}):
  | {ok: true; player: PlayerRecord}
  | {ok: false; status: number; error: string} {
  const store = getStore();
  const existing = getSignedInPlayer(store, params.playerId);
  if (!existing || !existing.session) {
    return {ok: false, status: 404, error: 'Active session not found.'};
  }

  const nextHandle = params.handle?.trim()
    ? normalizeHandleInput(params.handle)
    : existing.session.handle;

  if (nextHandle.length < 3) {
    return {
      ok: false,
      status: 400,
      error: 'Handle must contain at least 2 characters.',
    };
  }

  if (
    nextHandle.toLowerCase() !== existing.session.handle.toLowerCase() &&
    isHandleTaken(store, nextHandle, existing.playerId)
  ) {
    return {
      ok: false,
      status: 409,
      error: 'That handle is already taken. Choose another.',
    };
  }

  const nextDisplayName =
    params.displayName?.trim() ||
    `${nextHandle} · ${existing.session.provider}`;

  existing.session = {
    ...existing.session,
    handle: nextHandle,
    displayName: nextDisplayName,
  };
  existing.updatedAt = new Date().toISOString();
  savePlayer(store, existing);
  return {ok: true, player: existing};
}

export function upsertPrivyPlayerSession(params: {
  handle: string;
  provider: SocialProvider;
  displayName?: string;
  email?: string;
  authMethod?: PrivySession['authMethod'];
  externalUserId?: string;
  existingPlayerId?: string;
}): PlayerRecord {
  const store = getStore();
  const normalizedEmail = params.email?.trim().toLowerCase() || undefined;

  let existing: PlayerRecord | null = null;
  if (params.existingPlayerId) {
    existing =
      store.players[params.existingPlayerId] ||
      dbFindPlayerById(params.existingPlayerId);
  }
  if (!existing && params.externalUserId) {
    existing = findPlayerByExternalId(store, params.externalUserId);
  }
  if (!existing && normalizedEmail) {
    existing = findPlayerByEmail(store, normalizedEmail);
  }

  if (existing && existing.session) {
    const keepHandle =
      params.existingPlayerId && params.handle.trim()
        ? normalizeHandleInput(params.handle)
        : existing.session.handle;
    existing.session = {
      id: existing.playerId,
      handle: keepHandle,
      provider: params.provider || existing.session.provider,
      displayName:
        params.displayName?.trim() ||
        existing.session.displayName ||
        `${keepHandle} · ${params.provider}`,
      ...(normalizedEmail || existing.session.email
        ? {email: normalizedEmail ?? existing.session.email}
        : {}),
      authMethod: params.authMethod ?? existing.session.authMethod ?? 'social',
    };
    if (params.externalUserId && !existing.externalUserId) {
      existing.externalUserId = params.externalUserId;
    }
    refreshPlayerDailyStatus(existing);
    savePlayer(store, existing);
    return existing;
  }

  const playerId = `usr_${crypto.randomUUID()}`;
  const requestedHandle = normalizeHandleInput(params.handle);
  const finalHandle = isHandleTaken(store, requestedHandle)
    ? generateUniqueHandle(store, requestedHandle)
    : requestedHandle;
  const now = new Date().toISOString();

  const created: PlayerRecord = {
    playerId,
    session: {
      id: playerId,
      handle: finalHandle,
      provider: params.provider,
      displayName:
        params.displayName?.trim() || `${finalHandle} · ${params.provider}`,
      ...(normalizedEmail ? {email: normalizedEmail} : {}),
      authMethod: params.authMethod ?? 'social',
    },
    account: {
      ccBalance: STARTING_ATTN_BALANCE,
      dailyClaimed: false,
      xp: 100,
    },
    bids: [],
    likedMarketIds: [],
    followedHandles: [],
    clickedMarketIds: [],
    ...(params.externalUserId ? {externalUserId: params.externalUserId} : {}),
    createdAt: now,
    updatedAt: now,
  };
  savePlayer(store, created);
  return created;
}

export function deletePlayerAccount(playerId?: string) {
  if (!playerId || playerId === 'guest') return false;
  const store = getStore();
  const hadMemory = Boolean(store.players[playerId]);
  const hadDb = Boolean(dbFindPlayerById(playerId));
  if (hadMemory || hadDb) {
    delete store.players[playerId];
    dbDeletePlayer(playerId);
    void deletePlayerFromSupabase(playerId);
    return true;
  }
  return false;
}

export function getPlayerSessionState(playerId?: string) {
  const store = getStore();
  const player = getSignedInPlayer(store, playerId);
  if (!player || !player.session) {
    return {
      session: null as PrivySession | null,
      account: createViewOnlyAccount(),
      bids: [] as UserBid[],
      likedMarketIds: [] as string[],
      followedHandles: [] as string[],
    };
  }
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
  const activePlayer =
    params.playerId &&
    params.playerId !== 'guest' &&
    store.players[params.playerId]?.session
      ? refreshPlayerDailyStatus(store.players[params.playerId])
      : null;

  const playerEntries: LeaderboardEntry[] = [];
  let currentUserEntry: LeaderboardEntry | null = null;

  for (const record of Object.values(store.players)) {
    if (!record.session || record.playerId === 'guest') continue;
    const settledBids = record.bids.filter((b) => b.settled);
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

    const isCurrent = Boolean(
      activePlayer && record.playerId === activePlayer.playerId
    );
    const playerXp = Math.round(record.account.xp ?? 100);
    const tierLabel = getXpTier(playerXp).label;

    const entry: LeaderboardEntry = {
      id: `lb-${record.playerId}`,
      handle: record.session.handle,
      provider: record.session.provider,
      superfanTag: `${tierLabel} · ${wins}W - ${losses}L`,
      netCC: Math.round(netCC),
      winRatePct,
      streak: wins - losses,
      xp: playerXp,
      xpTier: tierLabel,
      isCurrentUser: isCurrent,
    };

    if (isCurrent) {
      currentUserEntry = entry;
    } else if (totalSettled > 0 || playerXp > 100) {
      playerEntries.push(entry);
    }
  }

  const combined = [
    ...BASE_LEADERBOARD,
    ...BASE_LOSERBOARD,
    ...playerEntries,
    ...(currentUserEntry ? [currentUserEntry] : []),
  ];

  const leaderboard = combined
    .filter((e) => e.netCC >= 0)
    .sort((a, b) => b.netCC - a.netCC || b.xp - a.xp);

  const loserboard = combined
    .filter((e) => e.netCC < 0)
    .sort((a, b) => a.netCC - b.netCC || b.xp - a.xp);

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

function getSignedInPlayer(
  store: ServerStoreState,
  playerId?: string
): PlayerRecord | null {
  if (!playerId || playerId === 'guest') return null;
  let existing = store.players[playerId];
  if (!existing) {
    const fromDb = dbFindPlayerById(playerId);
    if (fromDb) {
      store.players[playerId] = fromDb;
      existing = fromDb;
    }
  }
  if (!existing || !existing.session) return null;
  return refreshPlayerDailyStatus(existing);
}

function awardPlayerXp(player: PlayerRecord, delta: number): number {
  const safeDelta = Math.max(0, Math.round(delta));
  player.account.xp = Math.round((player.account.xp ?? 0) + safeDelta);
  return safeDelta;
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
  const player = getSignedInPlayer(store, params.playerId);
  if (!player) {
    return {
      ok: false as const,
      error: 'Sign in with a social account to lockIn.',
    };
  }
  const market = store.markets.find((m) => m.id === params.marketId);

  if (!market) {
    return {ok: false as const, error: 'Market not found.'};
  }
  if (market.status === 'AWAITING_RESOLVE') {
    return {
      ok: false as const,
      error: 'Market closed and awaiting outcome verification.',
    };
  }
  if (market.status === 'SETTLED') {
    return {ok: false as const, error: 'This market has already settled.'};
  }
  if (market.closesInSeconds <= 0) {
    return {
      ok: false as const,
      error: 'Market closed and awaiting outcome verification.',
    };
  }
  const normalizedAmount = Math.round(params.amount);
  const MAX_LOCKIN_ATTN = 10_000_000;
  if (!Number.isFinite(params.amount) || normalizedAmount < MIN_LOCKIN_ATTN) {
    return {
      ok: false as const,
      error: `Minimum lockIn is ${MIN_LOCKIN_ATTN.toLocaleString('en-US')} ATTN.`,
    };
  }
  if (normalizedAmount > MAX_LOCKIN_ATTN) {
    return {
      ok: false as const,
      error: `Maximum single lockIn is ${MAX_LOCKIN_ATTN.toLocaleString('en-US')} ATTN.`,
    };
  }
  const activeCoin: CoinType = 'CC';

  if (normalizedAmount > player.account.ccBalance) {
    return {ok: false as const, error: 'Insufficient ATTN.'};
  }

  const pool = market.pools[activeCoin];
  const quote = calculateParimutuelQuote(
    pool.yes,
    pool.no,
    params.side,
    normalizedAmount
  );

  player.account.ccBalance = Math.round(
    player.account.ccBalance - normalizedAmount
  );
  market.creatorPool.ccAmount = Math.round(
    market.creatorPool.ccAmount + normalizedAmount * 0.05
  );

  if (params.side === 'YES') {
    market.pools[activeCoin].yes += normalizedAmount;
  } else {
    market.pools[activeCoin].no += normalizedAmount;
  }

  const displayHandle =
    player.session?.handle || params.handle || '@player.810';

  market.recentActivity = [
    {
      id: `lockin-act-${Date.now()}`,
      handle: displayHandle,
      side: params.side,
      amount: normalizedAmount,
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
    amount: normalizedAmount,
    coin: activeCoin,
    entryMultiplier: quote.projectedMult,
    createdAt: 'Just now',
    settled: false,
  };

  player.bids = [newBid, ...player.bids];
  const xpEarned = awardPlayerXp(
    player,
    50 + Math.min(100, Math.round(normalizedAmount / 10))
  );
  savePlayer(store, player);
  saveMarket(market);
  broadcast({type: 'market_update', market});

  return {
    ok: true as const,
    bid: newBid,
    quote,
    market: sanitizeMarketForPublic(market),
    account: player.account,
    xpEarned,
  };
}

export function addServerComment(params: {
  playerId?: string;
  marketId: string;
  handle?: string;
  text: string;
  stance?: BidSide;
}) {
  const store = getStore();
  const player = getSignedInPlayer(store, params.playerId);
  if (!player || !player.session) {
    return {
      ok: false as const,
      error: 'Sign in with a social account to comment.',
    };
  }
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
    handle: player.session.handle,
    text: cleanText,
    stance: params.stance,
    timeAgo: 'Just now',
  };

  market.comments = [comment, ...market.comments];
  const xpEarned = awardPlayerXp(player, 15);
  saveMarket(market);
  savePlayer(store, player);
  broadcast({type: 'new_comment', marketId: market.id, comment});

  return {
    ok: true as const,
    comment,
    market: sanitizeMarketForPublic(market),
    account: player.account,
    xpEarned,
  };
}

export function toggleServerFollow(params: {
  playerId?: string;
  handle: string;
  following: boolean;
}) {
  const store = getStore();
  const player = getSignedInPlayer(store, params.playerId);
  if (!player) {
    return {
      ok: false as const,
      error: 'Sign in with a social account to follow creators.',
    };
  }
  const current = new Set(player.followedHandles ?? []);
  let xpEarned = 0;
  if (params.following) {
    if (!current.has(params.handle)) {
      xpEarned = awardPlayerXp(player, 10);
    }
    current.add(params.handle);
  } else {
    current.delete(params.handle);
  }
  player.followedHandles = Array.from(current);
  savePlayer(store, player);
  return {
    ok: true as const,
    followedHandles: player.followedHandles,
    account: player.account,
    xpEarned,
  };
}

const shareXpAwarded = new Set<string>();

export function syncServerSocialMetric(params: {
  playerId?: string;
  marketId: string;
  action: 'like' | 'share' | 'view' | 'post_click' | 'ingest';
  liked?: boolean;
  likesDelta?: number;
  metricDelta?: number;
}) {
  const store = getStore();
  const market = store.markets.find((m) => m.id === params.marketId);
  if (!market) {
    return {ok: false as const, error: 'Market not found.'};
  }

  if (typeof market.sharesCount !== 'number') {
    market.sharesCount = Math.max(120, Math.round(market.likesCount * 0.14));
  }
  if (typeof market.viewsCount !== 'number') {
    market.viewsCount =
      market.metricLabel === 'Views'
        ? market.currentMetricValue
        : Math.max(2500, Math.round(market.likesCount * 9.5));
  }
  if (typeof market.outboundClicks !== 'number') {
    market.outboundClicks = 0;
  }

  let updatedPlayer: PlayerRecord | null = null;
  let xpEarned = 0;

  // 810-native actions (like/share/post_click/view) NEVER mutate market.currentMetricValue.
  // Resolution metrics are strictly driven by external provider APIs, authenticated webhooks, or admin verification.
  if (params.action === 'like') {
    const player = getSignedInPlayer(store, params.playerId);
    if (!player) {
      return {
        ok: false as const,
        error: 'Sign in with a social account to like posts.',
      };
    }
    const likedSet = new Set(player.likedMarketIds ?? []);
    const currentlyLiked = likedSet.has(market.id);
    const shouldLike =
      typeof params.liked === 'boolean'
        ? params.liked
        : typeof params.likesDelta === 'number'
          ? params.likesDelta > 0
          : !currentlyLiked;

    if (shouldLike && !currentlyLiked) {
      market.likesCount = Math.max(0, market.likesCount + 1);
      likedSet.add(market.id);
      xpEarned = awardPlayerXp(player, 5);
      player.likedMarketIds = Array.from(likedSet);
      updatedPlayer = player;
    } else if (!shouldLike && currentlyLiked) {
      market.likesCount = Math.max(0, market.likesCount - 1);
      likedSet.delete(market.id);
      player.likedMarketIds = Array.from(likedSet);
      updatedPlayer = player;
    }
  } else if (params.action === 'share') {
    market.sharesCount = Math.max(0, market.sharesCount + 1);
    const player = getSignedInPlayer(store, params.playerId);
    if (player) {
      const shareKey = `${player.playerId}:${market.id}`;
      if (!shareXpAwarded.has(shareKey)) {
        shareXpAwarded.add(shareKey);
        xpEarned = awardPlayerXp(player, 25);
        updatedPlayer = player;
      }
    }
  } else if (params.action === 'post_click') {
    market.outboundClicks = Math.max(0, market.outboundClicks + 1);
    const player = getSignedInPlayer(store, params.playerId);
    if (player) {
      const clickedSet = new Set(player.clickedMarketIds ?? []);
      if (!clickedSet.has(market.id)) {
        xpEarned = awardPlayerXp(player, 15);
        clickedSet.add(market.id);
        player.clickedMarketIds = Array.from(clickedSet);
        updatedPlayer = player;
      }
    }
  } else if (params.action === 'view') {
    market.viewsCount = Math.max(0, market.viewsCount + 1);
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

  saveMarket(market);
  if (updatedPlayer) {
    savePlayer(store, updatedPlayer);
  }
  broadcast({
    type: 'social_sync',
    marketId: market.id,
    currentMetricValue: market.currentMetricValue,
    likesCount: market.likesCount,
    sharesCount: market.sharesCount,
    viewsCount: market.viewsCount,
    outboundClicks: market.outboundClicks,
  });

  return {
    ok: true as const,
    market: sanitizeMarketForPublic(market),
    ...(updatedPlayer ? {account: updatedPlayer.account, xpEarned} : {}),
  };
}

export function settleServerMarket(
  marketId: string,
  winningSide: BidSide,
  playerId?: string,
  actor = 'system'
) {
  const store = getStore();
  const market = store.markets.find((m) => m.id === marketId);
  if (!market) {
    return {ok: false as const, error: 'Market not found.'};
  }
  if (market.status === 'SETTLED') {
    return {ok: false as const, error: 'Market already settled.'};
  }

  const takeout = 0.08;
  const ccTotal = market.pools.CC.yes + market.pools.CC.no;
  const ccWinPool = Math.max(
    1,
    winningSide === 'YES' ? market.pools.CC.yes : market.pools.CC.no
  );
  const ccMult = Math.max(1.01, (ccTotal * (1 - takeout)) / ccWinPool);

  let totalCcPaidAllPlayers = 0;

  for (const player of Object.values(store.players)) {
    if (!player.session || player.playerId === 'guest') continue;
    let ccWonPlayer = 0;
    let settledXp = 0;

    player.bids = player.bids.map((bid) => {
      if (bid.marketId !== marketId || bid.settled) return bid;
      const won = bid.side === winningSide;
      const payout = won ? Math.round(bid.amount * ccMult) : 0;

      if (won) {
        ccWonPlayer += payout;
        settledXp += 150 + Math.round(ccMult * 25);
      } else {
        // Bold Fade consolation XP so Loserboard players still level up
        settledXp += 60;
      }

      return {...bid, settled: true, won, payout};
    });

    if (ccWonPlayer > 0) {
      player.account.ccBalance = Math.round(
        player.account.ccBalance + ccWonPlayer
      );
      totalCcPaidAllPlayers += ccWonPlayer;
    }
    if (settledXp > 0) {
      awardPlayerXp(player, settledXp);
    }
  }

  market.status = 'SETTLED';
  market.outcome = winningSide;
  market.closesInSeconds = 0;

  store.auditLog.unshift({
    id: makeAuditId(),
    action: 'SETTLE_MARKET',
    targetId: market.id,
    actor,
    timestamp: new Date().toISOString(),
    details: `Settled ${winningSide} | ATTN paid: ${totalCcPaidAllPlayers}`,
  });

  saveMarket(market);
  dbSaveAuditLog(store.auditLog);
  for (const player of Object.values(store.players)) {
    if (player.session && player.bids.some((b) => b.marketId === marketId)) {
      savePlayer(store, player);
    }
  }
  broadcast({type: 'market_update', market});

  const activeState = getPlayerSessionState(playerId);

  return {
    ok: true as const,
    market,
    bids: activeState.bids,
    account: activeState.account,
    ccWonTotal: totalCcPaidAllPlayers,
  };
}

export function processDailyAttnAction(params: {
  playerId?: string;
  type: 'daily';
}) {
  const store = getStore();
  const player = getSignedInPlayer(store, params.playerId);
  if (!player) {
    return {
      ok: false as const,
      error: 'Sign in with a social account to claim free ATTN & XP.',
    };
  }

  if (params.type !== 'daily') {
    return {ok: false as const, error: 'Invalid free ATTN drop action.'};
  }

  if (player.account.dailyClaimed) {
    return {ok: false as const, error: 'Daily drop already claimed today.'};
  }
  player.account.dailyClaimed = true;
  player.lastDailyClaimDate = todayUtcKey();
  player.account.ccBalance += DAILY_CLAIM_ATTN;
  const xpEarned = awardPlayerXp(player, 75);
  savePlayer(store, player);
  return {ok: true as const, account: player.account, xpEarned};
}

export function normalizeOwnerHandle(raw?: string | null): string {
  if (!raw) return '';
  return raw.trim().replace(/^@+/, '').toLowerCase();
}

export function isMarketPostOwner(
  session: PrivySession | null | undefined,
  market: AttentionMarket
): boolean {
  if (!session?.handle || !market.handle) return false;
  const userHandle = normalizeOwnerHandle(session.handle);
  const ownerHandle = normalizeOwnerHandle(market.handle);
  return Boolean(userHandle && ownerHandle && userHandle === ownerHandle);
}

export function hasPlayerAmplifiedMarket(
  playerId: string | undefined,
  market: AttentionMarket
): boolean {
  if (!playerId) return false;
  return Array.isArray(market.creatorPool.amplifierIds)
    ? market.creatorPool.amplifierIds.includes(playerId)
    : false;
}

export function processCreatorClaimAction(params: {
  marketId: string;
  action: 'notify' | 'claim' | 'donate';
  recipientHandle?: string;
  donatedCause?: string;
  actorPlayerId?: string;
  actorLabel?: string;
  isAdmin?: boolean;
  hasValidClaimToken?: boolean;
  creditClaimerBalance?: boolean;
}) {
  const store = getStore();
  const market = findMarketByIdOrToken(params.marketId);
  if (!market) {
    return {ok: false as const, status: 404, error: 'Creator pool not found.'};
  }

  const player = getSignedInPlayer(store, params.actorPlayerId);

  if (params.action === 'notify') {
    const existingIds = Array.isArray(market.creatorPool.amplifierIds)
      ? [...market.creatorPool.amplifierIds]
      : [];
    const baseCount =
      typeof market.creatorPool.amplifierCount === 'number'
        ? Math.max(market.creatorPool.amplifierCount, existingIds.length)
        : existingIds.length;

    let xpEarned = 0;
    let attnEarned = 0;
    let alreadyAmplified = false;
    let updatedAccount: AccountBalanceSnapshot | undefined;

    market.creatorPool.notified = true;

    if (player) {
      if (existingIds.includes(player.playerId)) {
        alreadyAmplified = true;
        updatedAccount = player.account;
      } else {
        existingIds.push(player.playerId);
        market.creatorPool.amplifierIds = existingIds;
        market.creatorPool.amplifierCount = Math.max(
          baseCount + 1,
          existingIds.length
        );
        market.sharesCount =
          typeof market.sharesCount === 'number'
            ? market.sharesCount + 1
            : Math.max(120, Math.round(market.likesCount * 0.14)) + 1;

        xpEarned = awardPlayerXp(player, AMPLIFY_REWARD_XP);
        player.account.ccBalance = Math.round(
          player.account.ccBalance + AMPLIFY_REWARD_ATTN
        );
        attnEarned = AMPLIFY_REWARD_ATTN;
        updatedAccount = player.account;
        savePlayer(store, player);

        store.auditLog.unshift({
          id: makeAuditId(),
          action: 'CREATOR_POOL_AMPLIFY',
          targetId: market.id,
          actor: player.session?.handle || player.playerId,
          timestamp: new Date().toISOString(),
          details: `Community amplify for ${market.handle} (+${xpEarned} XP, +${attnEarned} ATTN)`,
        });
        dbSaveAuditLog(store.auditLog);
      }
    } else if (baseCount === 0) {
      market.creatorPool.amplifierCount = 1;
    }

    saveMarket(market);
    broadcast({type: 'creator_claim_update', market});
    return {
      ok: true as const,
      market: sanitizeMarketForPublic(market),
      xpEarned,
      attnEarned,
      alreadyAmplified,
      amplifierCount: market.creatorPool.amplifierCount ?? existingIds.length,
      ...(updatedAccount ? {account: updatedAccount} : {}),
    };
  }

  const isOwner = Boolean(player?.session && isMarketPostOwner(player.session, market));
  const isVerifiedSocialSession =
    player?.session?.authMethod === 'privy_jwt' ||
    player?.session?.authMethod === 'social';
  const authorizedOwner =
    isOwner && (isVerifiedSocialSession || Boolean(params.hasValidClaimToken));

  if (!params.isAdmin && !authorizedOwner) {
    if (isOwner) {
      return {
        ok: false as const,
        status: 403,
        error: `Open ${market.handle}’s private creator claim link or sign in with verified social OAuth to claim or donate.`,
      };
    }
    return {
      ok: false as const,
      status: 403,
      error: `Only the signed-in post owner (${market.handle}) can claim or donate this creator pool.`,
    };
  }

  if (market.creatorPool.claimStatus !== 'UNCLAIMED') {
    return {
      ok: false as const,
      status: 400,
      error: `Creator pool already ${market.creatorPool.claimStatus.toLowerCase()}.`,
    };
  }

  let creditedAccount: AccountBalanceSnapshot | undefined;
  const actor = params.actorLabel?.trim() || params.actorPlayerId || 'creator';

  if (params.action === 'claim') {
    market.creatorPool.claimStatus = 'CLAIMED';
    market.creatorPool.claimedAt = new Date().toISOString();
    market.creatorPool.recipientHandle = params.isAdmin
      ? params.recipientHandle?.trim() || market.handle
      : market.handle;

    if ((params.creditClaimerBalance || authorizedOwner) && player) {
      player.account.ccBalance = Math.round(
        player.account.ccBalance + market.creatorPool.ccAmount
      );
      creditedAccount = player.account;
      savePlayer(store, player);
    }

    store.auditLog.unshift({
      id: makeAuditId(),
      action: 'CREATOR_POOL_CLAIM',
      targetId: market.id,
      actor,
      timestamp: new Date().toISOString(),
      details: `Claimed ${market.creatorPool.ccAmount} ATTN to ${market.creatorPool.recipientHandle}${creditedAccount ? ' (credited)' : ' (recorded)'}`,
    });
  } else {
    market.creatorPool.claimStatus = 'DONATED';
    market.creatorPool.claimedAt = new Date().toISOString();
    market.creatorPool.donatedCause =
      params.donatedCause?.trim() || 'NIL Youth Sports & Wellness Fund';

    store.auditLog.unshift({
      id: makeAuditId(),
      action: 'CREATOR_POOL_DONATE',
      targetId: market.id,
      actor,
      timestamp: new Date().toISOString(),
      details: `Donated ${market.creatorPool.ccAmount} ATTN to ${market.creatorPool.donatedCause}`,
    });
  }

  saveMarket(market);
  dbSaveAuditLog(store.auditLog);
  broadcast({type: 'creator_claim_update', market});
  return {
    ok: true as const,
    market: sanitizeMarketForPublic(market),
    ...(creditedAccount ? {account: creditedAccount} : {}),
  };
}

export function normalizeAdminUsername(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .replace(/[^a-zA-Z0-9._-]/g, '');
}

export function getAdminAuthMode(): 'operators' | 'env' | 'claimed' | 'unclaimed' {
  const store = getStore();
  if (dbCountAdminOperators() > 0) return 'operators';
  if (process.env.ADMIN_API_KEY?.trim()) return 'env';
  if (store.adminCredentialHash) return 'claimed';
  return 'unclaimed';
}

export function bootstrapAdminCredential(
  passcode: string,
  username = 'owner'
):
  | {ok: true; operator: AdminSessionOperator}
  | {ok: false; error: string} {
  const store = getStore();
  if (process.env.ADMIN_API_KEY?.trim()) {
    return {ok: false, error: 'Server ADMIN_API_KEY is already configured.'};
  }
  if (store.adminCredentialHash || dbCountAdminOperators() > 0) {
    return {ok: false, error: 'Admin console is already claimed. Sign in instead.'};
  }
  const cleanUsername = normalizeAdminUsername(username);
  if (cleanUsername.length < 2 || cleanUsername.length > 32) {
    return {
      ok: false,
      error: 'Username must be 2-32 characters (letters, numbers, ., _, -).',
    };
  }
  const cleanPass = passcode.trim();
  if (cleanPass.length < 8) {
    return {ok: false, error: 'Password must be at least 8 characters.'};
  }
  const hashed = hashAdminPasscode(cleanPass);
  const operatorId = `adm_${crypto.randomUUID()}`;
  const created = dbCreateAdminOperator({
    id: operatorId,
    username: cleanUsername,
    passwordHash: hashed,
    role: 'owner',
  });
  store.adminCredentialHash = hashed;
  globalThis.__810AdminCredHash = hashed;
  store.auditLog.unshift({
    id: `aud-${Date.now()}`,
    action: 'ADMIN_OWNER_CREATED',
    targetId: created.username,
    actor: created.username,
    timestamp: new Date().toISOString(),
    details: `Primary admin operator "${created.username}" created.`,
  });
  dbSetMeta('admin_credential_hash', hashed);
  dbSaveAuditLog(store.auditLog);
  return {
    ok: true,
    operator: {
      operatorId: created.id,
      username: created.username,
      role: created.role,
    },
  };
}

export function verifyAdminPasscode(passcode: string): boolean {
  const store = getStore();
  const clean = passcode.trim();
  if (!clean) return false;
  const envKey = process.env.ADMIN_API_KEY?.trim();
  if (envKey) {
    const a = Buffer.from(clean, 'utf8');
    const b = Buffer.from(envKey, 'utf8');
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  if (store.adminCredentialHash) {
    return verifyAdminPasscodeHash(clean, store.adminCredentialHash);
  }
  return false;
}

export function authenticateAdminLogin(params: {
  username?: string;
  passcode: string;
}):
  | {ok: true; operator: AdminSessionOperator}
  | {ok: false; error: string} {
  const cleanPass = params.passcode.trim();
  if (!cleanPass) {
    return {ok: false, error: 'Password is required.'};
  }

  const cleanUsername = normalizeAdminUsername(params.username || '');
  const operatorCount = dbCountAdminOperators();

  if (cleanUsername) {
    const existing = dbFindAdminOperatorByUsername(cleanUsername);
    if (existing) {
      if (!verifyAdminPasscodeHash(cleanPass, existing.passwordHash)) {
        return {ok: false, error: 'Invalid username or password.'};
      }
      return {
        ok: true,
        operator: {
          operatorId: existing.id,
          username: existing.username,
          role: existing.role,
        },
      };
    }
  }

  // Fallback to master ADMIN_API_KEY or legacy single passcode
  if (verifyAdminPasscode(cleanPass)) {
    return {
      ok: true,
      operator: {
        username: cleanUsername || 'owner',
        role: 'owner',
      },
    };
  }

  if (operatorCount > 0 && !cleanUsername) {
    return {ok: false, error: 'Enter your admin username and password.'};
  }
  return {ok: false, error: 'Invalid username or password.'};
}

export function listAdminOperators() {
  return dbListAdminOperators();
}

export function updateSelfAdminOperator(params: {
  currentOperator: AdminSessionOperator;
  newUsername: string;
  newPassword?: string;
}):
  | {ok: true; operator: AdminSessionOperator}
  | {ok: false; status: number; error: string} {
  const store = getStore();
  const cleanUsername = normalizeAdminUsername(params.newUsername);
  if (cleanUsername.length < 2 || cleanUsername.length > 32) {
    return {
      ok: false,
      status: 400,
      error: 'Username must be 2-32 characters (letters, numbers, ., _, -).',
    };
  }

  const cleanPassword = params.newPassword?.trim() || '';
  if (cleanPassword && cleanPassword.length < 8) {
    return {
      ok: false,
      status: 400,
      error: 'New password must be at least 8 characters.',
    };
  }

  const conflict = dbFindAdminOperatorByUsername(cleanUsername);
  if (conflict && conflict.id !== params.currentOperator.operatorId) {
    return {
      ok: false,
      status: 409,
      error: `Username "${cleanUsername}" is already in use.`,
    };
  }

  if (params.currentOperator.operatorId) {
    const existing = dbFindAdminOperatorById(params.currentOperator.operatorId);
    if (!existing) {
      return {ok: false, status: 404, error: 'Operator record not found.'};
    }
    const updated = dbUpdateAdminOperator({
      id: existing.id,
      username: cleanUsername,
      ...(cleanPassword ? {passwordHash: hashAdminPasscode(cleanPassword)} : {}),
    });
    if (!updated) {
      return {ok: false, status: 500, error: 'Could not update operator.'};
    }
    store.auditLog.unshift({
      id: `aud-${Date.now()}`,
      action: 'ADMIN_PROFILE_UPDATED',
      targetId: updated.username,
      actor: updated.username,
      timestamp: new Date().toISOString(),
      details: `${existing.username} updated admin credentials${existing.username !== updated.username ? ` (renamed to ${updated.username})` : ''}.`,
    });
    dbSaveAuditLog(store.auditLog);
    return {
      ok: true,
      operator: {
        operatorId: updated.id,
        username: updated.username,
        role: updated.role,
      },
    };
  }

  // Upgrade master passcode / env session into a named operator account
  if (!cleanPassword) {
    return {
      ok: false,
      status: 400,
      error: 'Set a password (min 8 chars) to save your named admin login.',
    };
  }
  const newId = `adm_${crypto.randomUUID()}`;
  const created = dbCreateAdminOperator({
    id: newId,
    username: cleanUsername,
    passwordHash: hashAdminPasscode(cleanPassword),
    role: 'owner',
  });
  store.auditLog.unshift({
    id: `aud-${Date.now()}`,
    action: 'ADMIN_OWNER_CREATED',
    targetId: created.username,
    actor: created.username,
    timestamp: new Date().toISOString(),
    details: `Named owner login "${created.username}" created.`,
  });
  dbSaveAuditLog(store.auditLog);
  return {
    ok: true,
    operator: {
      operatorId: created.id,
      username: created.username,
      role: created.role,
    },
  };
}

export function addAdminOperator(params: {
  actorUsername: string;
  username: string;
  password: string;
  role?: 'owner' | 'operator';
}) {
  const store = getStore();
  const cleanUsername = normalizeAdminUsername(params.username);
  if (cleanUsername.length < 2 || cleanUsername.length > 32) {
    return {
      ok: false as const,
      status: 400,
      error: 'Username must be 2-32 characters (letters, numbers, ., _, -).',
    };
  }
  const cleanPassword = params.password.trim();
  if (cleanPassword.length < 8) {
    return {
      ok: false as const,
      status: 400,
      error: 'Password must be at least 8 characters.',
    };
  }
  if (dbFindAdminOperatorByUsername(cleanUsername)) {
    return {
      ok: false as const,
      status: 409,
      error: `Operator "${cleanUsername}" already exists.`,
    };
  }

  const role: 'owner' | 'operator' =
    params.role === 'owner' ? 'owner' : 'operator';
  const created = dbCreateAdminOperator({
    id: `adm_${crypto.randomUUID()}`,
    username: cleanUsername,
    passwordHash: hashAdminPasscode(cleanPassword),
    role,
  });
  store.auditLog.unshift({
    id: `aud-${Date.now()}`,
    action: 'ADMIN_OPERATOR_ADDED',
    targetId: created.username,
    actor: params.actorUsername,
    timestamp: new Date().toISOString(),
    details: `Added ${created.role} login "${created.username}".`,
  });
  dbSaveAuditLog(store.auditLog);
  return {ok: true as const, operator: created};
}

export function updateAdminOperatorAccount(params: {
  actorUsername: string;
  targetId: string;
  username?: string;
  password?: string;
  role?: 'owner' | 'operator';
}) {
  const store = getStore();
  const existing = dbFindAdminOperatorById(params.targetId);
  if (!existing) {
    return {ok: false as const, status: 404, error: 'Operator not found.'};
  }

  let nextUsername = existing.username;
  if (typeof params.username === 'string' && params.username.trim()) {
    const clean = normalizeAdminUsername(params.username);
    if (clean.length < 2 || clean.length > 32) {
      return {
        ok: false as const,
        status: 400,
        error: 'Username must be 2-32 characters (letters, numbers, ., _, -).',
      };
    }
    const conflict = dbFindAdminOperatorByUsername(clean);
    if (conflict && conflict.id !== existing.id) {
      return {
        ok: false as const,
        status: 409,
        error: `Username "${clean}" is already taken.`,
      };
    }
    nextUsername = clean;
  }

  let nextHash: string | undefined;
  if (typeof params.password === 'string' && params.password.trim()) {
    const cleanPass = params.password.trim();
    if (cleanPass.length < 8) {
      return {
        ok: false as const,
        status: 400,
        error: 'Password must be at least 8 characters.',
      };
    }
    nextHash = hashAdminPasscode(cleanPass);
  }

  const nextRole: 'owner' | 'operator' =
    params.role === 'owner' || params.role === 'operator'
      ? params.role
      : existing.role;

  if (existing.role === 'owner' && nextRole !== 'owner') {
    const ownerCount = dbListAdminOperators().filter((o) => o.role === 'owner').length;
    if (ownerCount <= 1) {
      return {
        ok: false as const,
        status: 400,
        error: 'Keep at least one owner account active.',
      };
    }
  }

  const updated = dbUpdateAdminOperator({
    id: existing.id,
    username: nextUsername,
    ...(nextHash ? {passwordHash: nextHash} : {}),
    role: nextRole,
  });
  if (!updated) {
    return {ok: false as const, status: 500, error: 'Could not update operator.'};
  }

  store.auditLog.unshift({
    id: `aud-${Date.now()}`,
    action: 'ADMIN_OPERATOR_UPDATED',
    targetId: updated.username,
    actor: params.actorUsername,
    timestamp: new Date().toISOString(),
    details: `Updated operator "${updated.username}" (${updated.role}).`,
  });
  dbSaveAuditLog(store.auditLog);
  return {ok: true as const, operator: updated};
}

export function deleteAdminOperatorAccount(params: {
  actorOperatorId?: string;
  actorUsername: string;
  targetId: string;
}) {
  const store = getStore();
  if (params.actorOperatorId && params.actorOperatorId === params.targetId) {
    return {
      ok: false as const,
      status: 400,
      error: 'You cannot remove the operator account you are currently signed in with.',
    };
  }
  const existing = dbFindAdminOperatorById(params.targetId);
  if (!existing) {
    return {ok: false as const, status: 404, error: 'Operator not found.'};
  }
  if (existing.role === 'owner') {
    const ownerCount = dbListAdminOperators().filter((o) => o.role === 'owner').length;
    if (ownerCount <= 1) {
      return {
        ok: false as const,
        status: 400,
        error: 'Cannot delete the last owner account.',
      };
    }
  }

  dbDeleteAdminOperator(existing.id);
  store.auditLog.unshift({
    id: `aud-${Date.now()}`,
    action: 'ADMIN_OPERATOR_REMOVED',
    targetId: existing.username,
    actor: params.actorUsername,
    timestamp: new Date().toISOString(),
    details: `Removed ${existing.role} account "${existing.username}".`,
  });
  dbSaveAuditLog(store.auditLog);
  return {ok: true as const};
}

export function adminManageMarkets(params: {
  action: 'create' | 'update_metric' | 'list_audit' | 'update_settings' | 'revive_expired';
  actorUsername?: string;
  market?: AttentionMarket;
  marketId?: string;
  currentMetricValue?: number;
  closesInSeconds?: number;
  resolutionMode?: ResolutionMode | null;
  status?: Extract<MarketStatus, 'LIVE' | 'AWAITING_RESOLVE'>;
  defaultResolutionMode?: ResolutionMode;
  demoTelemetryEnabled?: boolean;
  showDemoMarkets?: boolean;
}) {
  const store = getStore();
  const actor = params.actorUsername?.trim() || 'admin';
  if (params.action === 'revive_expired') {
    const initById = new Map(INITIAL_MARKETS.map((m) => [m.id, m]));
    let revivedCount = 0;
    for (const m of store.markets) {
      if (m.status !== 'LIVE' || m.closesInSeconds <= 60) {
        const seed = initById.get(m.id);
        m.status = 'LIVE';
        delete m.outcome;
        m.closesInSeconds =
          typeof params.closesInSeconds === 'number' && params.closesInSeconds >= 300
            ? Math.round(params.closesInSeconds)
            : seed?.closesInSeconds ?? 21600;
        if (seed && m.currentMetricValue >= m.targetMetricValue) {
          m.currentMetricValue = seed.currentMetricValue;
        }
        revivedCount += 1;
        broadcast({type: 'market_update', market: m});
        void syncMarketToSupabase(m);
      }
    }
    store.auditLog.unshift({
      id: makeAuditId(),
      action: 'ADMIN_REVIVE_MARKETS',
      targetId: 'all-expired',
      actor,
      timestamp: new Date().toISOString(),
      details: `Reopened ${revivedCount} awaiting/settled market(s) back to LIVE.`,
    });
    dbUpsertManyMarkets(store.markets);
    dbSaveAuditLog(store.auditLog);
    return {
      ok: true as const,
      revivedCount,
      markets: store.markets,
    };
  }

  if (params.action === 'update_settings') {
    if (
      params.defaultResolutionMode === 'MANUAL' ||
      params.defaultResolutionMode === 'API_AUTO' ||
      params.defaultResolutionMode === 'DEMO_SIM'
    ) {
      store.settings.defaultResolutionMode = params.defaultResolutionMode;
    }
    if (typeof params.demoTelemetryEnabled === 'boolean') {
      store.settings.demoTelemetryEnabled = params.demoTelemetryEnabled;
    }
    if (typeof params.showDemoMarkets === 'boolean') {
      if (
        !params.showDemoMarkets &&
        !store.markets.some((m) => !DEMO_MARKET_IDS.has(m.id))
      ) {
        return {
          ok: false as const,
          error: 'Create at least one real market before hiding the demo ones.',
        };
      }
      store.settings.showDemoMarkets = params.showDemoMarkets;
    }
    store.auditLog.unshift({
      id: makeAuditId(),
      action: 'ADMIN_UPDATE_SETTINGS',
      targetId: 'platform-settings',
      actor,
      timestamp: new Date().toISOString(),
      details: `Mode=${store.settings.defaultResolutionMode}, DemoTicks=${store.settings.demoTelemetryEnabled}`,
    });
    dbSaveSettings(store.settings);
    void storeSettings(store.settings);
    dbSaveAuditLog(store.auditLog);
    return {
      ok: true as const,
      settings: store.settings,
    };
  }

  if (params.action === 'list_audit') {
    let totalViews = 0;
    let totalOutboundClicks = 0;
    let totalLikes = 0;
    let totalShares = 0;
    let liveMarkets = 0;
    let awaitingResolveMarkets = 0;
    let settledMarkets = 0;
    for (const m of store.markets) {
      if (m.status === 'LIVE') liveMarkets += 1;
      else if (m.status === 'AWAITING_RESOLVE') awaitingResolveMarkets += 1;
      else settledMarkets += 1;
      totalViews +=
        typeof m.viewsCount === 'number'
          ? m.viewsCount
          : m.metricLabel === 'Views'
            ? m.currentMetricValue
            : Math.round(m.likesCount * 9.5);
      totalOutboundClicks += typeof m.outboundClicks === 'number' ? m.outboundClicks : 0;
      totalLikes += m.likesCount;
      totalShares +=
        typeof m.sharesCount === 'number'
          ? m.sharesCount
          : Math.round(m.likesCount * 0.14);
    }
    return {
      ok: true as const,
      markets: store.markets,
      auditLog: store.auditLog,
      settings: store.settings,
      providers: getProviderCatalog(),
      engagementSummary: {
        liveMarkets,
        awaitingResolveMarkets,
        settledMarkets,
        totalViews,
        totalOutboundClicks,
        totalLikes,
        totalShares,
      },
    };
  }

  if (params.action === 'create' && params.market) {
    const duplicate = store.markets.find(
      (m) =>
        m.id === params.market!.id ||
        (params.market!.sourcePostUrl &&
          m.sourcePostUrl === params.market!.sourcePostUrl)
    );
    if (duplicate) {
      return {
        ok: false as const,
        error: 'A market with this ID or sourcePostUrl already exists.',
      };
    }

    const created: AttentionMarket = {
      ...params.market,
      outboundClicks:
        typeof params.market.outboundClicks === 'number'
          ? params.market.outboundClicks
          : 0,
      viewsCount:
        typeof params.market.viewsCount === 'number'
          ? params.market.viewsCount
          : params.market.metricLabel === 'Views'
            ? params.market.currentMetricValue
            : Math.max(2500, Math.round(params.market.likesCount * 9.5)),
      sharesCount:
        typeof params.market.sharesCount === 'number'
          ? params.market.sharesCount
          : Math.max(120, Math.round(params.market.likesCount * 0.14)),
    };

    store.markets = [created, ...store.markets];
    store.auditLog.unshift({
      id: makeAuditId(),
      action: 'ADMIN_CREATE_MARKET',
      targetId: created.id,
      actor,
      timestamp: new Date().toISOString(),
      details: `Created market ${created.handle}${created.sourcePostUrl ? ` (${created.sourcePostUrl})` : ''}`,
    });
    saveMarket(created);
    dbSaveAuditLog(store.auditLog);
    broadcast({type: 'market_created', market: created});
    return {ok: true as const, market: created};
  }

  if (params.action === 'update_metric' && params.marketId) {
    const target = store.markets.find((m) => m.id === params.marketId);
    if (!target) return {ok: false as const, error: 'Market not found.'};
    if (typeof params.currentMetricValue === 'number') {
      target.currentMetricValue = Math.max(0, params.currentMetricValue);
    }
    if (typeof params.closesInSeconds === 'number') {
      target.closesInSeconds = Math.max(0, Math.round(params.closesInSeconds));
    }
    if (params.resolutionMode === null) {
      delete target.resolutionMode;
    } else if (
      params.resolutionMode === 'MANUAL' ||
      params.resolutionMode === 'API_AUTO' ||
      params.resolutionMode === 'DEMO_SIM'
    ) {
      target.resolutionMode = params.resolutionMode;
    }
    if (
      target.status !== 'SETTLED' &&
      (params.status === 'LIVE' || params.status === 'AWAITING_RESOLVE')
    ) {
      target.status = params.status;
    }
    store.auditLog.unshift({
      id: makeAuditId(),
      action: 'ADMIN_UPDATE_MARKET',
      targetId: target.id,
      actor,
      timestamp: new Date().toISOString(),
      details: `Updated metric=${target.currentMetricValue}, closesIn=${target.closesInSeconds}, status=${target.status}, mode=${target.resolutionMode ?? 'inherit'}`,
    });
    saveMarket(target);
    dbSaveAuditLog(store.auditLog);
    broadcast({type: 'market_update', market: target});
    return {ok: true as const, market: target};
  }

  return {ok: false as const, error: 'Invalid admin operation.'};
}

export function createImportedMarket(
  market: AttentionMarket,
  playerId?: string
) {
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
  let xpEarned = 0;
  let account: AccountBalanceSnapshot | undefined;
  const player = getSignedInPlayer(store, playerId);
  if (player) {
    xpEarned = awardPlayerXp(player, 120);
    account = player.account;
    savePlayer(store, player);
  }
  saveMarket(market);
  broadcast({type: 'market_created', market});
  return {
    ok: true as const,
    market,
    duplicate: false,
    ...(account ? {account, xpEarned} : {}),
  };
}
