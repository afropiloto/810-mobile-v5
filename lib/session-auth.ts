import crypto from 'node:crypto';
import type {NextRequest} from 'next/server';
import {
  dbCreateSession,
  dbDeleteOtpChallenge,
  dbDeleteSession,
  dbFindAdminOperatorById,
  dbGetMeta,
  dbGetOtpChallenge,
  dbIncrementOtpAttempts,
  dbLookupSession,
  dbSaveOtpChallenge,
  dbSetMeta,
} from './local-db';

declare global {
  var __810SessionSecret: string | undefined;
  var __810AdminCredHash: string | undefined;
  var __810RateLimits:
    | Map<string, {count: number; resetAt: number}>
    | undefined;
}

export const ADMIN_SESSION_COOKIE_NAME = '810_admin_session';

export function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  if (globalThis.__810SessionSecret) {
    return globalThis.__810SessionSecret;
  }
  const stored = dbGetMeta('session_hmac_secret');
  if (stored && stored.length >= 32) {
    globalThis.__810SessionSecret = stored;
    return stored;
  }
  const generated = crypto.randomBytes(32).toString('hex');
  dbSetMeta('session_hmac_secret', generated);
  globalThis.__810SessionSecret = generated;
  return generated;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPasswordHash(
  password: string,
  storedHash: string
): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hexHash] = parts;
  if (!salt || !hexHash) return false;
  try {
    const derived = crypto.scryptSync(password, salt, 64);
    const stored = Buffer.from(hexHash, 'hex');
    return (
      derived.length === stored.length && crypto.timingSafeEqual(derived, stored)
    );
  } catch {
    return false;
  }
}

export function signPlayerId(playerId: string): string {
  const payload = Buffer.from(playerId, 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySignedPlayerCookie(
  rawCookie?: string | null
): string | undefined {
  if (!rawCookie) return undefined;
  const dotIdx = rawCookie.indexOf('.');
  if (dotIdx === -1) {
    return undefined;
  }
  const payload = rawCookie.slice(0, dotIdx);
  const providedSig = rawCookie.slice(dotIdx + 1);
  if (!payload || !providedSig) return undefined;

  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');

  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return undefined;
  }

  try {
    const decoded = Buffer.from(payload, 'base64url').toString('utf8');
    return decoded || undefined;
  } catch {
    return undefined;
  }
}

export function createPlayerSessionToken(playerId: string): string {
  return dbCreateSession(playerId);
}

export function extractBearerToken(req: NextRequest): string | undefined {
  const authHeader = req.headers.get('authorization');
  if (!authHeader) return undefined;
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  const token = match?.[1]?.trim();
  return token || undefined;
}

export function revokePlayerSessionToken(req: NextRequest): void {
  const bearer = extractBearerToken(req);
  if (bearer) {
    dbDeleteSession(bearer);
  }
  const cookieVal = req.cookies.get('810_player_id')?.value;
  if (cookieVal && !cookieVal.includes('.')) {
    dbDeleteSession(cookieVal);
  }
}

export function getVerifiedPlayerId(req: NextRequest): string | undefined {
  // 1. Check Authorization: Bearer <token> (immune to third-party iframe cookie blocks)
  const bearerToken = extractBearerToken(req);
  if (bearerToken) {
    const fromDb = dbLookupSession(bearerToken);
    if (fromDb) return fromDb;
  }

  // 2. Check HttpOnly cookie (opaque DB session token or legacy signed cookie)
  const cookieVal = req.cookies.get('810_player_id')?.value;
  if (!cookieVal) return undefined;

  if (!cookieVal.includes('.')) {
    const fromCookieDb = dbLookupSession(cookieVal);
    if (fromCookieDb) return fromCookieDb;
  }

  return verifySignedPlayerCookie(cookieVal);
}

function isRequestSecure(req: NextRequest): boolean {
  const proto = req.headers.get('x-forwarded-proto') || req.nextUrl.protocol;
  if (proto.includes('https')) return true;
  const origin = req.headers.get('origin') || '';
  if (origin.startsWith('https://')) return true;
  const referer = req.headers.get('referer') || '';
  if (referer.startsWith('https://')) return true;
  return false;
}

export function buildCookieOptions(req: NextRequest, maxAge: number) {
  const secure = isRequestSecure(req);
  return {
    httpOnly: true,
    secure,
    sameSite: (secure ? 'none' : 'lax') as 'none' | 'lax',
    partitioned: secure,
    path: '/',
    maxAge,
  };
}

export function isSameOriginPost(req: NextRequest): boolean {
  const secFetchSite = req.headers.get('sec-fetch-site')?.toLowerCase();
  if (secFetchSite === 'cross-site') return false;

  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  const origin = req.headers.get('origin');
  if (origin) {
    if (!host) return false;
    try {
      const parsedOrigin = new URL(origin);
      return parsedOrigin.host === host;
    } catch {
      return false;
    }
  }

  const referer = req.headers.get('referer');
  if (referer) {
    if (!host) return false;
    try {
      const parsedReferer = new URL(referer);
      return parsedReferer.host === host;
    } catch {
      return false;
    }
  }

  return true;
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim() || 'unknown';
  }
  return req.headers.get('x-real-ip') || 'unknown';
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number
): boolean {
  if (!globalThis.__810RateLimits) {
    globalThis.__810RateLimits = new Map();
  }
  const store = globalThis.__810RateLimits;
  const now = Date.now();
  const existing = store.get(key);
  if (!existing || now > existing.resetAt) {
    store.set(key, {count: 1, resetAt: now + windowMs});
    return true;
  }
  if (existing.count >= maxRequests) {
    return false;
  }
  existing.count += 1;
  return true;
}

export function timingSafeMatch(expected: string, provided: string | null): boolean {
  if (!expected || !provided) return false;
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(provided, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function hashAdminPasscode(passcode: string): string {
  return hashPassword(passcode);
}

export function verifyAdminPasscodeHash(
  passcode: string,
  storedHash: string
): boolean {
  return verifyPasswordHash(passcode, storedHash);
}

export interface AdminSessionOperator {
  operatorId?: string;
  username: string;
  role: 'owner' | 'operator';
}

export function signAdminSessionCookie(operator?: AdminSessionOperator): string {
  const payload = Buffer.from(
    JSON.stringify({
      role: 'admin',
      operatorId: operator?.operatorId,
      username: operator?.username || 'owner',
      operatorRole: operator?.role || 'owner',
      iat: Date.now(),
    }),
    'utf8'
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`admin:${payload}`)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifyAdminSessionCookie(
  rawCookie?: string | null
): AdminSessionOperator | null {
  if (!rawCookie) return null;
  const dotIdx = rawCookie.indexOf('.');
  if (dotIdx === -1) return null;
  const payload = rawCookie.slice(0, dotIdx);
  const providedSig = rawCookie.slice(dotIdx + 1);
  if (!payload || !providedSig) return null;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(`admin:${payload}`)
    .digest('base64url');
  const a = Buffer.from(providedSig, 'utf8');
  const b = Buffer.from(expectedSig, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(payload, 'base64url').toString('utf8')
    ) as {
      role?: string;
      operatorId?: string;
      username?: string;
      operatorRole?: string;
      iat?: number;
    };
    if (parsed.role !== 'admin' || typeof parsed.iat !== 'number') return null;
    // 12h admin session expiry
    if (Date.now() - parsed.iat >= 12 * 60 * 60 * 1000) return null;

    if (parsed.operatorId) {
      const dbOp = dbFindAdminOperatorById(parsed.operatorId);
      if (!dbOp) return null;
      return {
        operatorId: dbOp.id,
        username: dbOp.username,
        role: dbOp.role,
      };
    }

    return {
      username:
        typeof parsed.username === 'string' && parsed.username.trim()
          ? parsed.username.trim()
          : 'owner',
      role: parsed.operatorRole === 'operator' ? 'operator' : 'owner',
    };
  } catch {
    return null;
  }
}

export function getAdminSessionOperator(
  req: NextRequest
): AdminSessionOperator | null {
  const providedHeader = req.headers.get('x-admin-key');
  const configuredKey = process.env.ADMIN_API_KEY?.trim();

  if (configuredKey && timingSafeMatch(configuredKey, providedHeader)) {
    return {username: 'api-key', role: 'owner'};
  }

  const cookieVal = req.cookies.get(ADMIN_SESSION_COOKIE_NAME)?.value;
  const cookieOperator = verifyAdminSessionCookie(cookieVal);
  if (cookieOperator && (req.method === 'GET' || isSameOriginPost(req))) {
    return cookieOperator;
  }

  if (!configuredKey && providedHeader) {
    const claimedHash =
      globalThis.__810AdminCredHash || dbGetMeta('admin_credential_hash');
    if (claimedHash && verifyAdminPasscodeHash(providedHeader, claimedHash)) {
      return {username: 'claimed-admin', role: 'owner'};
    }
  }

  return null;
}

export function isAdminAuthorized(req: NextRequest): boolean {
  return getAdminSessionOperator(req) !== null;
}

export function isControllerAuthorized(req: NextRequest): boolean {
  const secret = process.env.FEED_CONTROLLER_SECRET?.trim();
  if (!secret) {
    return isAdminAuthorized(req);
  }
  return (
    timingSafeMatch(secret, req.headers.get('x-controller-secret')) ||
    isAdminAuthorized(req)
  );
}

function hashOtp(email: string, code: string): string {
  return crypto
    .createHmac('sha256', getSessionSecret())
    .update(`${email.toLowerCase()}:${code}`)
    .digest('hex');
}

export function createEmailOtpChallenge(
  email: string,
  handleHint?: string
): {code: string; expiresAt: number} {
  const normalized = email.trim().toLowerCase();
  const num = crypto.randomInt(100000, 1000000);
  const code = String(num);
  const expiresAt = Date.now() + 10 * 60 * 1000;
  dbSaveOtpChallenge({
    email: normalized,
    codeHash: hashOtp(normalized, code),
    expiresAt,
    attempts: 0,
    handleHint,
  });
  return {code, expiresAt};
}

export function verifyEmailOtpChallenge(
  email: string,
  code: string
): {ok: true; handleHint?: string} | {ok: false; error: string} {
  const normalized = email.trim().toLowerCase();
  const entry = dbGetOtpChallenge(normalized);
  if (!entry) {
    return {ok: false, error: 'Request a fresh verification code first.'};
  }
  if (Date.now() > entry.expiresAt) {
    dbDeleteOtpChallenge(normalized);
    return {ok: false, error: 'Verification code expired. Request a new code.'};
  }
  dbIncrementOtpAttempts(normalized);
  if (entry.attempts + 1 > 5) {
    dbDeleteOtpChallenge(normalized);
    return {ok: false, error: 'Too many attempts. Request a new code.'};
  }
  const providedHash = Buffer.from(hashOtp(normalized, code.trim()), 'hex');
  const storedHash = Buffer.from(entry.codeHash, 'hex');
  if (
    providedHash.length !== storedHash.length ||
    !crypto.timingSafeEqual(providedHash, storedHash)
  ) {
    return {ok: false, error: 'Invalid 6-digit code.'};
  }
  const handleHint = entry.handleHint;
  dbDeleteOtpChallenge(normalized);
  return {ok: true, handleHint};
}

export async function verifyPrivyAccessToken(
  token: string
): Promise<{userId: string} | null> {
  const appId = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
  const appSecret = process.env.PRIVY_APP_SECRET;
  const verificationKey = process.env.PRIVY_VERIFICATION_KEY;
  if (!appId || !token) return null;

  // Verify ES256 Privy JWT locally if PRIVY_VERIFICATION_KEY is provided
  if (verificationKey) {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) return null;
      const [headerB64, payloadB64, sigB64] = parts;
      const payload = JSON.parse(
        Buffer.from(payloadB64, 'base64url').toString('utf8')
      ) as {aud?: string; iss?: string; sub?: string; exp?: number};
      if (payload.aud !== appId) return null;
      if (payload.iss !== 'privy.io') return null;
      if (!payload.sub || (payload.exp && payload.exp * 1000 < Date.now())) {
        return null;
      }
      const keyPem = verificationKey.replace(/\\n/g, '\n');
      const ok = crypto.verify(
        'sha256',
        Buffer.from(`${headerB64}.${payloadB64}`),
        {key: keyPem, dsaEncoding: 'ieee-p1363'},
        Buffer.from(sigB64, 'base64url')
      );
      return ok ? {userId: payload.sub} : null;
    } catch {
      return null;
    }
  }

  // Fallback: verify against Privy Auth API using app credentials
  if (!appSecret) return null;
  try {
    const authHeader = Buffer.from(`${appId}:${appSecret}`).toString('base64');
    const res = await fetch('https://auth.privy.io/api/v1/token/verify', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${authHeader}`,
        'privy-app-id': appId,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({token}),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {userId?: string; sub?: string};
    const userId = data.userId || data.sub;
    return userId ? {userId} : null;
  } catch {
    return null;
  }
}
