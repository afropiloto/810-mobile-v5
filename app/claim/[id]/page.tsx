import {cookies} from 'next/headers';
import Link from 'next/link';
import {ArrowLeft} from 'lucide-react';
import BrandWordmark, {SpectrumRule} from '@/components/BrandWordmark';
import CreatorClaimPageClient from '@/components/CreatorClaimPageClient';
import {
  ensureStoreHydrated,
  findMarketByIdOrToken,
  sanitizeMarketForPublic,
} from '@/lib/server-store';
import {
  ADMIN_SESSION_COOKIE_NAME,
  timingSafeMatch,
  verifyAdminSessionCookie,
} from '@/lib/session-auth';

export const dynamic = 'force-dynamic';

export default async function CreatorClaimPage({
  params,
}: {
  params: Promise<{id: string}>;
}) {
  await ensureStoreHydrated();
  const {id} = await params;
  const cookieStore = await cookies();
  const adminOperator = verifyAdminSessionCookie(
    cookieStore.get(ADMIN_SESSION_COOKIE_NAME)?.value
  );
  const isAdmin = adminOperator !== null;

  const market = findMarketByIdOrToken(id);

  if (!market) {
    return (
      <div className="min-h-dvh bg-black text-[#FAF4EA] flex flex-col">
        <header className="border-b border-white/10 bg-black/95">
          <div className="mx-auto flex h-16 max-w-[1160px] items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
            <Link
              href="/"
              aria-label="810 home"
              className="flex items-center whitespace-nowrap shrink-0 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#FEC70A]"
            >
              <BrandWordmark size="sm" priority />
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#FEC70A] px-4 py-2 text-xs font-bold text-black hover:bg-[#FFD646] whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Back to Feed</span>
            </Link>
          </div>
          <SpectrumRule />
        </header>

        <main className="flex-1 flex items-center justify-center px-4 py-12">
          <section className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[#F7DBB0]/15 bg-[#09090B] p-6 sm:p-8 text-center shadow-2xl">
            <SpectrumRule className="absolute inset-x-0 top-0 opacity-85" />
            <h1 className="mt-2 font-display text-2xl font-extrabold text-[#F7DBB0] [text-wrap:balance]">
              Creator pool link not found
            </h1>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              This creator pool link may have expired or does not match an active
              810 market.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#FEC70A] px-5 py-2 text-xs font-bold text-black hover:bg-[#FFD646] whitespace-nowrap shrink-0"
              >
                Open Live Feed
              </Link>
              <Link
                href="/ops"
                className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/15 bg-[#100F12] px-5 py-2 text-xs font-bold text-[#FAF4EA] hover:border-[#F7DBB0]/35 whitespace-nowrap shrink-0"
              >
                Ops Console
              </Link>
            </div>
          </section>
        </main>
      </div>
    );
  }

  const matchedToken = timingSafeMatch(market.creatorPool.claimToken, id);
  const sanitized = sanitizeMarketForPublic(market);
  const initialMarket = isAdmin
    ? {
        ...sanitized,
        creatorPool: {
          ...sanitized.creatorPool,
          claimToken: market.creatorPool.claimToken,
        },
      }
    : sanitized;

  return (
    <CreatorClaimPageClient
      initialMarket={initialMarket}
      claimToken={matchedToken ? id : undefined}
      isAdmin={isAdmin}
    />
  );
}
