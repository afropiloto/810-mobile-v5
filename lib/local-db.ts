import crypto from 'node:crypto';
import fs from 'node:fs';
import {createRequire} from 'node:module';
import path from 'node:path';
import type {DatabaseSync} from 'node:sqlite';
import {
  type AttentionMarket,
  type PrivySession,
  type SocialProvider,
  STARTING_ATTN_BALANCE,
  type UserBid,
} from './parimutuel';
import type {
  AdminAuditEntry,
  PlatformAdminSettings,
  PlayerRecord,
} from './server-store';

export interface DbPlayerRow extends PlayerRecord {
  passwordHash?: string;
  externalUserId?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface DbOtpChallenge {
  email: string;
  codeHash: string;
  handleHint?: string;
  attempts: number;
  expiresAt: number;
}

export interface DbAdminOperator {
  id: string;
  username: string;
  passwordHash: string;
  role: 'owner' | 'operator';
  createdAt: string;
  updatedAt: string;
}

export type DbAdminOperatorSummary = Omit<DbAdminOperator, 'passwordHash'>;

declare global {
  var __810SqliteDb: DatabaseSync | undefined;
}

const DB_FILE_PATH =
  process.env.DB_FILE_PATH || path.join(process.cwd(), 'data', '810.db');

function loadNodeSqlite(): typeof import('node:sqlite') {
  const req = createRequire(import.meta.url);
  return req('node:sqlite') as typeof import('node:sqlite');
}

function getDb(): DatabaseSync {
  if (globalThis.__810SqliteDb) {
    return globalThis.__810SqliteDb;
  }

  const dir = path.dirname(DB_FILE_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, {recursive: true});
  }

  const {DatabaseSync: SqliteDb} = loadNodeSqlite();
  const db = new SqliteDb(DB_FILE_PATH);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    PRAGMA busy_timeout = 5000;

    CREATE TABLE IF NOT EXISTS app_players (
      player_id TEXT PRIMARY KEY,
      email TEXT UNIQUE,
      password_hash TEXT,
      handle TEXT NOT NULL,
      handle_lower TEXT UNIQUE,
      provider TEXT NOT NULL,
      display_name TEXT NOT NULL,
      auth_method TEXT,
      external_user_id TEXT UNIQUE,
      cc_balance INTEGER NOT NULL DEFAULT 1000,
      xp INTEGER NOT NULL DEFAULT 100,
      daily_claimed INTEGER NOT NULL DEFAULT 0,
      last_daily_claim_date TEXT,
      liked_market_ids TEXT NOT NULL DEFAULT '[]',
      followed_handles TEXT NOT NULL DEFAULT '[]',
      clicked_market_ids TEXT NOT NULL DEFAULT '[]',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_app_players_email ON app_players(email);
    CREATE INDEX IF NOT EXISTS idx_app_players_handle_lower ON app_players(handle_lower);

    CREATE TABLE IF NOT EXISTS app_sessions (
      token_hash TEXT PRIMARY KEY,
      player_id TEXT NOT NULL REFERENCES app_players(player_id) ON DELETE CASCADE,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_app_sessions_player_id ON app_sessions(player_id);
    CREATE INDEX IF NOT EXISTS idx_app_sessions_expires_at ON app_sessions(expires_at);

    CREATE TABLE IF NOT EXISTS app_bids (
      id TEXT PRIMARY KEY,
      player_id TEXT NOT NULL REFERENCES app_players(player_id) ON DELETE CASCADE,
      market_id TEXT NOT NULL,
      market_question TEXT NOT NULL,
      creator_handle TEXT NOT NULL,
      side TEXT NOT NULL CHECK (side IN ('YES', 'NO')),
      amount INTEGER NOT NULL,
      coin TEXT NOT NULL DEFAULT 'CC',
      entry_multiplier REAL NOT NULL,
      created_at TEXT NOT NULL,
      settled INTEGER NOT NULL DEFAULT 0,
      won INTEGER,
      payout INTEGER,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_app_bids_player_id ON app_bids(player_id);
    CREATE INDEX IF NOT EXISTS idx_app_bids_market_id ON app_bids(market_id);

    CREATE TABLE IF NOT EXISTS app_markets (
      id TEXT PRIMARY KEY,
      payload TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_otp_challenges (
      email TEXT PRIMARY KEY,
      code_hash TEXT NOT NULL,
      handle_hint TEXT,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_audit_log (
      id TEXT PRIMARY KEY,
      action TEXT NOT NULL,
      target_id TEXT NOT NULL,
      actor TEXT NOT NULL,
      timestamp TEXT NOT NULL,
      details TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS app_admin_operators (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      username_lower TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'operator',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_app_admin_operators_username_lower ON app_admin_operators(username_lower);
  `);

  globalThis.__810SqliteDb = db;
  return db;
}

function safeJsonArray(raw: unknown): string[] {
  if (typeof raw !== 'string') return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === 'string')
      : [];
  } catch {
    return [];
  }
}

function rowToPlayer(
  row: Record<string, unknown>,
  bids: UserBid[]
): DbPlayerRow {
  const playerId = String(row.player_id);
  const handle = String(row.handle || '@player.810');
  const provider = (String(row.provider || 'Email') as SocialProvider);
  const displayName = String(row.display_name || `${handle} · ${provider}`);
  const email = typeof row.email === 'string' && row.email ? row.email : undefined;
  const authMethod =
    typeof row.auth_method === 'string' && row.auth_method
      ? (row.auth_method as PrivySession['authMethod'])
      : undefined;

  return {
    playerId,
    session: {
      id: playerId,
      handle,
      provider,
      displayName,
      ...(email ? {email} : {}),
      ...(authMethod ? {authMethod} : {}),
    },
    account: {
      ccBalance: Number(row.cc_balance ?? STARTING_ATTN_BALANCE),
      dailyClaimed: Boolean(Number(row.daily_claimed ?? 0)),
      xp: Number(row.xp ?? 100),
    },
    ...(typeof row.last_daily_claim_date === 'string' && row.last_daily_claim_date
      ? {lastDailyClaimDate: row.last_daily_claim_date}
      : {}),
    bids,
    likedMarketIds: safeJsonArray(row.liked_market_ids),
    followedHandles: safeJsonArray(row.followed_handles),
    clickedMarketIds: safeJsonArray(row.clicked_market_ids),
    ...(typeof row.password_hash === 'string' && row.password_hash
      ? {passwordHash: row.password_hash}
      : {}),
    ...(typeof row.external_user_id === 'string' && row.external_user_id
      ? {externalUserId: row.external_user_id}
      : {}),
    ...(typeof row.created_at === 'string' ? {createdAt: row.created_at} : {}),
    ...(typeof row.updated_at === 'string' ? {updatedAt: row.updated_at} : {}),
  };
}

function rowToBid(row: Record<string, unknown>): UserBid {
  return {
    id: String(row.id),
    marketId: String(row.market_id),
    marketQuestion: String(row.market_question),
    creatorHandle: String(row.creator_handle),
    side: row.side === 'NO' ? 'NO' : 'YES',
    amount: Number(row.amount),
    coin: 'CC',
    entryMultiplier: Number(row.entry_multiplier),
    createdAt: String(row.created_at),
    settled: Boolean(Number(row.settled ?? 0)),
    ...(row.won === null || row.won === undefined
      ? {}
      : {won: Boolean(Number(row.won))}),
    ...(row.payout === null || row.payout === undefined
      ? {}
      : {payout: Number(row.payout)}),
  };
}

export function dbGetMeta(key: string): string | null {
  const db = getDb();
  const row = db.prepare('SELECT value FROM app_meta WHERE key = ?').get(key);
  return row && typeof row.value === 'string' ? row.value : null;
}

export function dbSetMeta(key: string, value: string): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO app_meta (key, value) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(key, value);
}

export function dbLoadAllPlayers(): Record<string, DbPlayerRow> {
  const db = getDb();
  const playerRows = db.prepare('SELECT * FROM app_players').all();
  const bidRows = db
    .prepare('SELECT * FROM app_bids ORDER BY rowid DESC')
    .all();

  const bidsByPlayer = new Map<string, UserBid[]>();
  for (const b of bidRows) {
    const pid = String(b.player_id);
    const list = bidsByPlayer.get(pid) ?? [];
    list.push(rowToBid(b));
    bidsByPlayer.set(pid, list);
  }

  const map: Record<string, DbPlayerRow> = {};
  for (const row of playerRows) {
    const pid = String(row.player_id);
    if (pid === 'guest') continue;
    map[pid] = rowToPlayer(row, bidsByPlayer.get(pid) ?? []);
  }
  return map;
}

export function dbFindPlayerById(playerId: string): DbPlayerRow | null {
  if (!playerId || playerId === 'guest') return null;
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM app_players WHERE player_id = ?')
    .get(playerId);
  if (!row) return null;
  const bids = db
    .prepare('SELECT * FROM app_bids WHERE player_id = ? ORDER BY rowid DESC')
    .all(playerId)
    .map(rowToBid);
  return rowToPlayer(row, bids);
}

export function dbFindPlayerByEmail(email: string): DbPlayerRow | null {
  const normalized = email.trim().toLowerCase();
  if (!normalized) return null;
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM app_players WHERE email = ?')
    .get(normalized);
  if (!row) return null;
  const pid = String(row.player_id);
  const bids = db
    .prepare('SELECT * FROM app_bids WHERE player_id = ? ORDER BY rowid DESC')
    .all(pid)
    .map(rowToBid);
  return rowToPlayer(row, bids);
}

export function dbFindPlayerByHandle(handle: string): DbPlayerRow | null {
  const normalized = handle.trim().toLowerCase();
  if (!normalized) return null;
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM app_players WHERE handle_lower = ?')
    .get(normalized);
  if (!row) return null;
  const pid = String(row.player_id);
  const bids = db
    .prepare('SELECT * FROM app_bids WHERE player_id = ? ORDER BY rowid DESC')
    .all(pid)
    .map(rowToBid);
  return rowToPlayer(row, bids);
}

export function dbFindPlayerByExternalId(
  externalUserId: string
): DbPlayerRow | null {
  if (!externalUserId) return null;
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM app_players WHERE external_user_id = ?')
    .get(externalUserId);
  if (!row) return null;
  const pid = String(row.player_id);
  const bids = db
    .prepare('SELECT * FROM app_bids WHERE player_id = ? ORDER BY rowid DESC')
    .all(pid)
    .map(rowToBid);
  return rowToPlayer(row, bids);
}

export function dbUpsertPlayer(player: DbPlayerRow): void {
  if (!player.playerId || player.playerId === 'guest') return;
  const db = getDb();
  const now = new Date().toISOString();
  const handle = player.session?.handle ?? '@player.810';
  const handleLower = handle.toLowerCase();
  const provider = player.session?.provider ?? 'Email';
  const displayName = player.session?.displayName ?? `${handle} · ${provider}`;
  const email = player.session?.email
    ? player.session.email.trim().toLowerCase()
    : null;
  const authMethod = player.session?.authMethod ?? null;

  db.exec('BEGIN');
  try {
    db.prepare(
      `INSERT INTO app_players (
        player_id, email, password_hash, handle, handle_lower, provider,
        display_name, auth_method, external_user_id, cc_balance, xp,
        daily_claimed, last_daily_claim_date, liked_market_ids,
        followed_handles, clicked_market_ids, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(player_id) DO UPDATE SET
        email = COALESCE(excluded.email, app_players.email),
        password_hash = COALESCE(excluded.password_hash, app_players.password_hash),
        handle = excluded.handle,
        handle_lower = excluded.handle_lower,
        provider = excluded.provider,
        display_name = excluded.display_name,
        auth_method = COALESCE(excluded.auth_method, app_players.auth_method),
        external_user_id = COALESCE(excluded.external_user_id, app_players.external_user_id),
        cc_balance = excluded.cc_balance,
        xp = excluded.xp,
        daily_claimed = excluded.daily_claimed,
        last_daily_claim_date = excluded.last_daily_claim_date,
        liked_market_ids = excluded.liked_market_ids,
        followed_handles = excluded.followed_handles,
        clicked_market_ids = excluded.clicked_market_ids,
        updated_at = excluded.updated_at`
    ).run(
      player.playerId,
      email,
      player.passwordHash ?? null,
      handle,
      handleLower,
      provider,
      displayName,
      authMethod,
      player.externalUserId ?? null,
      Math.round(player.account.ccBalance),
      Math.round(player.account.xp ?? 0),
      player.account.dailyClaimed ? 1 : 0,
      player.lastDailyClaimDate ?? null,
      JSON.stringify(player.likedMarketIds ?? []),
      JSON.stringify(player.followedHandles ?? []),
      JSON.stringify(player.clickedMarketIds ?? []),
      player.createdAt ?? now,
      now
    );

    const bidStmt = db.prepare(
      `INSERT INTO app_bids (
        id, player_id, market_id, market_question, creator_handle,
        side, amount, coin, entry_multiplier, created_at, settled,
        won, payout, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        settled = excluded.settled,
        won = excluded.won,
        payout = excluded.payout,
        updated_at = excluded.updated_at`
    );

    for (const bid of player.bids) {
      bidStmt.run(
        bid.id,
        player.playerId,
        bid.marketId,
        bid.marketQuestion,
        bid.creatorHandle,
        bid.side,
        Math.round(bid.amount),
        'CC',
        bid.entryMultiplier,
        bid.createdAt,
        bid.settled ? 1 : 0,
        typeof bid.won === 'boolean' ? (bid.won ? 1 : 0) : null,
        typeof bid.payout === 'number' ? Math.round(bid.payout) : null,
        now
      );
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function dbDeletePlayer(playerId: string): void {
  if (!playerId || playerId === 'guest') return;
  const db = getDb();
  db.prepare('DELETE FROM app_players WHERE player_id = ?').run(playerId);
}

function hashSessionToken(rawToken: string): string {
  return crypto.createHash('sha256').update(rawToken).digest('hex');
}

export function dbCreateSession(
  playerId: string,
  ttlMs = 30 * 24 * 60 * 60 * 1000
): string {
  const db = getDb();
  const rawToken = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashSessionToken(rawToken);
  const now = Date.now();
  const expiresAt = now + ttlMs;
  db.prepare('DELETE FROM app_sessions WHERE expires_at < ?').run(now);
  db.prepare(
    `INSERT INTO app_sessions (token_hash, player_id, expires_at, created_at)
     VALUES (?, ?, ?, ?)`
  ).run(tokenHash, playerId, expiresAt, new Date(now).toISOString());
  return rawToken;
}

export function dbLookupSession(rawToken: string): string | null {
  if (!rawToken) return null;
  const db = getDb();
  const tokenHash = hashSessionToken(rawToken);
  const row = db
    .prepare(
      'SELECT player_id, expires_at FROM app_sessions WHERE token_hash = ?'
    )
    .get(tokenHash);
  if (!row) return null;
  if (Number(row.expires_at) < Date.now()) {
    db.prepare('DELETE FROM app_sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  return typeof row.player_id === 'string' ? row.player_id : null;
}

export function dbDeleteSession(rawToken: string): void {
  if (!rawToken) return;
  const db = getDb();
  const tokenHash = hashSessionToken(rawToken);
  db.prepare('DELETE FROM app_sessions WHERE token_hash = ?').run(tokenHash);
}

export function dbSaveOtpChallenge(challenge: DbOtpChallenge): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO app_otp_challenges (email, code_hash, handle_hint, attempts, expires_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET
       code_hash = excluded.code_hash,
       handle_hint = excluded.handle_hint,
       attempts = excluded.attempts,
       expires_at = excluded.expires_at`
  ).run(
    challenge.email.trim().toLowerCase(),
    challenge.codeHash,
    challenge.handleHint ?? null,
    challenge.attempts,
    challenge.expiresAt
  );
}

export function dbGetOtpChallenge(email: string): DbOtpChallenge | null {
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM app_otp_challenges WHERE email = ?')
    .get(email.trim().toLowerCase());
  if (!row) return null;
  return {
    email: String(row.email),
    codeHash: String(row.code_hash),
    ...(typeof row.handle_hint === 'string' && row.handle_hint
      ? {handleHint: row.handle_hint}
      : {}),
    attempts: Number(row.attempts ?? 0),
    expiresAt: Number(row.expires_at ?? 0),
  };
}

export function dbIncrementOtpAttempts(email: string): void {
  const db = getDb();
  db.prepare(
    'UPDATE app_otp_challenges SET attempts = attempts + 1 WHERE email = ?'
  ).run(email.trim().toLowerCase());
}

export function dbDeleteOtpChallenge(email: string): void {
  const db = getDb();
  db.prepare('DELETE FROM app_otp_challenges WHERE email = ?').run(
    email.trim().toLowerCase()
  );
}

export function dbLoadAllMarkets(): AttentionMarket[] {
  const db = getDb();
  const rows = db.prepare('SELECT id, payload FROM app_markets').all();
  const list: AttentionMarket[] = [];
  for (const r of rows) {
    if (typeof r.payload !== 'string') continue;
    try {
      const parsed = JSON.parse(r.payload) as AttentionMarket;
      if (parsed && typeof parsed.id === 'string') {
        list.push(parsed);
      }
    } catch {
      // ignore corrupted row
    }
  }
  return list;
}

export function dbUpsertMarket(market: AttentionMarket): void {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO app_markets (id, payload, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       payload = excluded.payload,
       updated_at = excluded.updated_at`
  ).run(market.id, JSON.stringify(market), now);
}

export function dbUpsertManyMarkets(markets: AttentionMarket[]): void {
  if (markets.length === 0) return;
  const db = getDb();
  const now = new Date().toISOString();
  const stmt = db.prepare(
    `INSERT INTO app_markets (id, payload, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       payload = excluded.payload,
       updated_at = excluded.updated_at`
  );
  db.exec('BEGIN');
  try {
    for (const m of markets) {
      stmt.run(m.id, JSON.stringify(m), now);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function dbLoadAuditLog(): AdminAuditEntry[] {
  const db = getDb();
  const rows = db
    .prepare('SELECT * FROM app_audit_log ORDER BY rowid DESC LIMIT 100')
    .all();
  return rows.map((r) => ({
    id: String(r.id),
    action: String(r.action),
    targetId: String(r.target_id),
    actor: String(r.actor),
    timestamp: String(r.timestamp),
    details: String(r.details),
  }));
}

export function dbSaveAuditLog(entries: AdminAuditEntry[]): void {
  if (entries.length === 0) return;
  const db = getDb();
  const stmt = db.prepare(
    `INSERT OR IGNORE INTO app_audit_log (id, action, target_id, actor, timestamp, details)
     VALUES (?, ?, ?, ?, ?, ?)`
  );
  db.exec('BEGIN');
  try {
    for (const entry of entries.slice(0, 100)) {
      stmt.run(
        entry.id,
        entry.action,
        entry.targetId,
        entry.actor,
        entry.timestamp,
        entry.details
      );
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

export function dbLoadSettings(): PlatformAdminSettings | null {
  const raw = dbGetMeta('platform_settings');
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PlatformAdminSettings;
  } catch {
    return null;
  }
}

export function dbSaveSettings(settings: PlatformAdminSettings): void {
  dbSetMeta('platform_settings', JSON.stringify(settings));
}

function rowToAdminOperator(row: Record<string, unknown>): DbAdminOperator {
  return {
    id: String(row.id),
    username: String(row.username),
    passwordHash: String(row.password_hash),
    role: row.role === 'owner' ? 'owner' : 'operator',
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function dbCountAdminOperators(): number {
  const db = getDb();
  const row = db.prepare('SELECT COUNT(*) AS cnt FROM app_admin_operators').get() as
    | {cnt?: number}
    | undefined;
  return Number(row?.cnt ?? 0);
}

export function dbListAdminOperators(): DbAdminOperatorSummary[] {
  const db = getDb();
  const rows = db
    .prepare(
      'SELECT id, username, role, created_at, updated_at FROM app_admin_operators ORDER BY CASE WHEN role = \'owner\' THEN 0 ELSE 1 END, created_at ASC'
    )
    .all();
  return rows.map((r) => ({
    id: String(r.id),
    username: String(r.username),
    role: r.role === 'owner' ? 'owner' : 'operator',
    createdAt: String(r.created_at),
    updatedAt: String(r.updated_at),
  }));
}

export function dbFindAdminOperatorByUsername(
  username: string
): DbAdminOperator | null {
  const clean = username.trim().toLowerCase();
  if (!clean) return null;
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM app_admin_operators WHERE username_lower = ?')
    .get(clean);
  return row ? rowToAdminOperator(row as Record<string, unknown>) : null;
}

export function dbFindAdminOperatorById(id: string): DbAdminOperator | null {
  if (!id) return null;
  const db = getDb();
  const row = db
    .prepare('SELECT * FROM app_admin_operators WHERE id = ?')
    .get(id);
  return row ? rowToAdminOperator(row as Record<string, unknown>) : null;
}

export function dbCreateAdminOperator(params: {
  id: string;
  username: string;
  passwordHash: string;
  role: 'owner' | 'operator';
}): DbAdminOperatorSummary {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO app_admin_operators (id, username, username_lower, password_hash, role, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(
    params.id,
    params.username,
    params.username.toLowerCase(),
    params.passwordHash,
    params.role,
    now,
    now
  );
  return {
    id: params.id,
    username: params.username,
    role: params.role,
    createdAt: now,
    updatedAt: now,
  };
}

export function dbUpdateAdminOperator(params: {
  id: string;
  username?: string;
  passwordHash?: string;
  role?: 'owner' | 'operator';
}): DbAdminOperatorSummary | null {
  const existing = dbFindAdminOperatorById(params.id);
  if (!existing) return null;
  const nextUsername = params.username ?? existing.username;
  const nextPasswordHash = params.passwordHash ?? existing.passwordHash;
  const nextRole = params.role ?? existing.role;
  const now = new Date().toISOString();
  const db = getDb();
  db.prepare(
    `UPDATE app_admin_operators
     SET username = ?, username_lower = ?, password_hash = ?, role = ?, updated_at = ?
     WHERE id = ?`
  ).run(
    nextUsername,
    nextUsername.toLowerCase(),
    nextPasswordHash,
    nextRole,
    now,
    params.id
  );
  return {
    id: existing.id,
    username: nextUsername,
    role: nextRole,
    createdAt: existing.createdAt,
    updatedAt: now,
  };
}

export function dbDeleteAdminOperator(id: string): boolean {
  const db = getDb();
  const info = db
    .prepare('DELETE FROM app_admin_operators WHERE id = ?')
    .run(id);
  return Number(info.changes ?? 0) > 0;
}
