import {NextResponse} from 'next/server';
import {errorResponse} from '@/lib/http';

/** Public read API: open CORS, short shared caching, JSON errors. */
export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Accept, Mcp-Protocol-Version, Mcp-Session-Id',
};

export function publicJson(data: unknown, maxAge = 5): NextResponse {
  return NextResponse.json(data, {
    headers: {...CORS, 'Cache-Control': `public, s-maxage=${maxAge}, stale-while-revalidate=${maxAge * 2}`},
  });
}

export function publicRoute<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (e) {
      const res = errorResponse(e);
      for (const [k, v] of Object.entries(CORS)) res.headers.set(k, v);
      return res;
    }
  };
}

export function preflight() {
  return new Response(null, {status: 204, headers: CORS});
}
