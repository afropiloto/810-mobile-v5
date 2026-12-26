import {NextRequest, NextResponse} from 'next/server';
import {DISCOVERY_HEADERS, getPublicMarket, marketLlmsTxt} from '@/lib/discovery';
import {getPublicBaseUrl} from '@/lib/mcp-server';
import {ensureStoreHydrated} from '@/lib/server-store';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  {params}: {params: Promise<{id: string}>}
) {
  await ensureStoreHydrated();
  const {id} = await params;
  const baseUrl = getPublicBaseUrl(req);
  const market = getPublicMarket(baseUrl, id);
  if (!market) {
    return NextResponse.json({ok: false, error: 'Market not found.'}, {status: 404});
  }
  return new NextResponse(marketLlmsTxt(baseUrl, market), {
    headers: {...DISCOVERY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8'},
  });
}
