/**
 * Server-side authentication. Every authenticated request carries a Privy access token
 * as `Authorization: Bearer <token>` (no cookies), so the web app and the native shell
 * authenticate the same way.
 *
 * Tokens are ES256 JWTs verified against the app's public key: PRIVY_VERIFICATION_KEY
 * (copied from the Privy dashboard) if set, otherwise Privy's JWKS endpoint for the app.
 * No Privy secret is needed to verify.
 */
import {createRemoteJWKSet, importSPKI, jwtVerify, type JWTVerifyGetKey, type CryptoKey} from 'jose';
import {isAdmin, upsertUserByPrivyDid, type Sql, type UserRow} from '@/lib/db';

export class AuthError extends Error {
  constructor(
    public readonly status: 401 | 403,
    message: string
  ) {
    super(message);
    this.name = 'AuthError';
  }
}

type VerifyKey = CryptoKey | JWTVerifyGetKey;

let cachedKey: Promise<VerifyKey> | null = null;

function appId(): string {
  const id = process.env.NEXT_PUBLIC_PRIVY_APP_ID;
  if (!id) throw new AuthError(401, 'Sign-in is not configured.');
  return id;
}

function verificationKey(): Promise<VerifyKey> {
  if (!cachedKey) {
    const pem = process.env.PRIVY_VERIFICATION_KEY;
    cachedKey = pem
      ? importSPKI(pem.replace(/\\n/g, '\n'), 'ES256')
      : Promise.resolve(createRemoteJWKSet(new URL(`https://auth.privy.io/api/v1/apps/${appId()}/jwks.json`)));
  }
  return cachedKey;
}

/** Verify a Privy access token and return the user's Privy DID. Throws AuthError(401). */
export async function verifyPrivyToken(
  token: string,
  opts: {appId?: string; key?: VerifyKey} = {}
): Promise<string> {
  try {
    const key = opts.key ?? (await verificationKey());
    const {payload} = await jwtVerify(token, key as CryptoKey, {
      issuer: 'privy.io',
      audience: opts.appId ?? appId(),
      algorithms: ['ES256'],
    });
    if (!payload.sub) throw new Error('missing sub');
    return payload.sub;
  } catch (e) {
    if (e instanceof AuthError) throw e;
    throw new AuthError(401, 'Your session has expired. Sign in again.');
  }
}

export function bearerToken(req: Request): string | null {
  const h = req.headers.get('authorization');
  const m = h ? /^Bearer\s+(.+)$/i.exec(h) : null;
  return m ? m[1].trim() : null;
}

/** Test seam: replace token verification (DID in, DID out). */
let verifier: (token: string) => Promise<string> = (t) => verifyPrivyToken(t);
export function setTokenVerifier(fn: (token: string) => Promise<string>) {
  verifier = fn;
}

/** The signed-in user, created on first sign-in. Throws AuthError(401). Deleted accounts are refused. */
export async function requireUser(sql: Sql, req: Request): Promise<UserRow> {
  const token = bearerToken(req);
  if (!token) throw new AuthError(401, 'Sign in to continue.');
  const did = await verifier(token);
  const user = await upsertUserByPrivyDid(sql, did);
  if (user.deleted_at) throw new AuthError(401, 'This account was deleted.');
  return user;
}

/** The signed-in user if there is a valid token, otherwise null. Never throws for a missing token. */
export async function optionalUser(sql: Sql, req: Request): Promise<UserRow | null> {
  if (!bearerToken(req)) return null;
  try {
    return await requireUser(sql, req);
  } catch (e) {
    if (e instanceof AuthError) return null;
    throw e;
  }
}

export async function requireAdmin(
  sql: Sql,
  req: Request,
  minRole: 'viewer' | 'operator' | 'superadmin' = 'operator'
): Promise<UserRow> {
  const user = await requireUser(sql, req);
  if (!(await isAdmin(sql, user.id, minRole))) throw new AuthError(403, 'Admins only.');
  return user;
}
