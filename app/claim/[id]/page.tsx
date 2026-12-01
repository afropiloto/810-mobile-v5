import Link from 'next/link';
import CreatorClaimPageClient from '@/components/CreatorClaimPageClient';
import {findMarketByIdOrToken} from '@/lib/server-store';

export const dynamic = 'force-dynamic';

export default async function CreatorClaimPage({
  params,
}: {
  params: Promise<{id: string}>;
}) {
  const {id} = await params;
  const market = findMarketByIdOrToken(id);

  if (!market) {
    return (
      <main className="min-h-dvh bg-black text-[#FAF4EA] flex flex-col items-center justify-center p-6 text-center">
        <h1 className="font-display text-2xl font-bold text-[#F7DBB0]">
          Creator claim link not found
        </h1>
        <p className="mt-2 text-sm text-zinc-400">
          This creator pool link may have expired or is invalid.
        </p>
        <Link
          href="/"
          className="mt-5 inline-flex min-h-[44px] items-center rounded-xl bg-[#FEC70A] px-5 text-xs font-bold text-black hover:bg-[#FFD646]"
        >
          Back to 810
        </Link>
      </main>
    );
  }

  return <CreatorClaimPageClient initialMarket={market} />;
}
