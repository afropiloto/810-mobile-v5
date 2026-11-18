import {NextResponse} from 'next/server';
import {db, listMarketViews} from '@/lib/db';
import {route} from '@/lib/http';

export const dynamic = 'force-dynamic';

/** Public list of published markets, in the screen contract shape (lib/view/types.ts). */
export const GET = route(async () => NextResponse.json({markets: await listMarketViews(db())}));
