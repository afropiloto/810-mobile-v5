import {NextResponse} from 'next/server';
import {EngineError} from '@/lib/engine';
import {AuthError} from '@/lib/auth';

const STATUS: Partial<Record<EngineError['code'], number>> = {
  VALIDATION: 400,
  INVALID_AMOUNT: 400,
  INSUFFICIENT_FUNDS: 400,
  CURRENCY_DISABLED: 400,
  NOT_FOUND: 404,
  POOL_NOT_OPEN: 409,
  POOL_CLOSED: 409,
  NOT_CLOSED: 409,
  POOL_NOT_SETTLEABLE: 409,
  ALREADY_CLAIMED: 409,
  INVALID_RATES: 400,
  MUST_VOID: 409,
};

/** Messages users see for engine errors. Anything not listed gets a generic message. */
const USER_MESSAGE: Partial<Record<EngineError['code'], string>> = {
  INSUFFICIENT_FUNDS: 'Not enough Gems.',
  POOL_CLOSED: 'This market just closed.',
  POOL_NOT_OPEN: 'This market is not taking stakes.',
  CURRENCY_DISABLED: 'Only Gems can be used in the beta.',
  ALREADY_CLAIMED: 'Already claimed today. Come back tomorrow.',
};

export function errorResponse(e: unknown): NextResponse {
  if (e instanceof AuthError) {
    return NextResponse.json({error: {code: e.status === 401 ? 'UNAUTHORIZED' : 'FORBIDDEN', message: e.message}}, {status: e.status});
  }
  if (e instanceof EngineError) {
    const status = STATUS[e.code] ?? 500;
    const message = USER_MESSAGE[e.code] ?? (status < 500 ? e.message : 'Something went wrong.');
    if (status >= 500) console.error(e);
    return NextResponse.json({error: {code: e.code, message}}, {status});
  }
  console.error(e);
  return NextResponse.json({error: {code: 'INTERNAL', message: 'Something went wrong. Try again.'}}, {status: 500});
}

/** Wrap a route handler so thrown AuthError / EngineError become JSON errors. */
export function route<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      return errorResponse(e);
    }
  };
}

export function badRequest(message: string): never {
  throw new EngineError('VALIDATION', message);
}

/** Parse a JSON body; anything unparseable is a 400. */
export async function jsonBody(req: Request): Promise<Record<string, unknown>> {
  try {
    const body = await req.json();
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    // fall through
  }
  return badRequest('Request body must be a JSON object.');
}

export function str(body: Record<string, unknown>, key: string, opts: {max?: number; optional?: boolean} = {}): string {
  const v = body[key];
  if (v === undefined && opts.optional) return '';
  if (typeof v !== 'string' || !v.trim()) badRequest(`${key} is required.`);
  if (opts.max && v.length > opts.max) badRequest(`${key} is too long.`);
  return v.trim();
}
