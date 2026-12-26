import {NextRequest, NextResponse} from 'next/server';
import {DISCOVERY_HEADERS, DISCOVERY_NOTICE, marketIndex} from '@/lib/discovery';
import {getPublicBaseUrl} from '@/lib/mcp-server';
import {ensureStoreHydrated} from '@/lib/server-store';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  await ensureStoreHydrated();
  const markets = marketIndex(getPublicBaseUrl(req));
  return NextResponse.json(
    {count: markets.length, notice: DISCOVERY_NOTICE, markets},
    {headers: DISCOVERY_HEADERS}
  );
}
