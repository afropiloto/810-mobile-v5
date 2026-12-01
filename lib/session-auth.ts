import crypto from 'node:crypto';
import type {NextRequest} from 'next/server';
import {isLiveStoreMode} from './live/config';
import {liveOtpStore} from './server-store';

declare global {
  var __810SessionSecret: string | undefined;
  var __810OtpStore:
    | Map<
        string,
        {
          codeHash: string;
          expiresAt: number;
          attempts: number;
          handleHint?: string;
        }
      >
    | undefined;
}

function getSessionSecret(): string {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length >= 16) {
    return process.env.SESSION_SECRET;
  }
  if (!globalThis.__810SessionSecret) {
    globalThis.__810SessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalThis.__810SessionSecret;
}

function getOtpStore() {
  // Live demo: codes live in the shared database state so whichever server
  // instance checks the code can see it.
  if (isLiveStoreMode()) return liveOtpStore();
  if (!globalThis.__810OtpStore) {
    globalThis.__810OtpStore = new Map();
  }
  return globalThis.__810OtpStore;
}

export function signPlayerId(playerId: string): string {
  const payload = Buffer.from(playerId, 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

export function verifySignedPlayerCookie(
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

export function getVerifiedPlayerId(req: NextRequest): string | undefined {
  const cookieVal = req.cookies.get('810_player_id')?.value;
  return verifySignedPlayerCookie(cookieVal);
}

export function isRequestSecure(req: NextRequest): boolean {
  const proto = req.headers.get('x-forwarded-proto') || req.nextUrl.protocol;
  return proto.includes('https');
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
  const origin = req.headers.get('origin');
  if (!origin) return true;
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  if (!host) return false;
  try {
    const parsedOrigin = new URL(origin);
    return parsedOrigin.host === host;
  } catch {
    return false;
  }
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
  const store = getOtpStore();
  const normalized = email.trim().toLowerCase();
  const num = crypto.randomInt(100000, 1000000);
  const code = String(num);
  const expiresAt = Date.now() + 10 * 60 * 1000;
  store.set(normalized, {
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
  const store = getOtpStore();
  const normalized = email.trim().toLowerCase();
  const entry = store.get(normalized);
  if (!entry) {
    return {ok: false, error: 'Request a fresh verification code first.'};
  }
  if (Date.now() > entry.expiresAt) {
    store.delete(normalized);
    return {ok: false, error: 'Verification code expired. Request a new code.'};
  }
  entry.attempts += 1;
  store.set(normalized, entry); // persist the attempt count
  if (entry.attempts > 5) {
    store.delete(normalized);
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
  store.delete(normalized);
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
