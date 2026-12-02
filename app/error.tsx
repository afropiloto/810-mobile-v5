'use client';

import Link from 'next/link';
import BrandWordmark, {SpectrumRule} from '@/components/BrandWordmark';

export default function GlobalAppError({
  reset,
}: {
  error: Error & {digest?: string};
  reset: () => void;
}) {
  return (
    <main className="min-h-dvh bg-black text-[#FAF4EA] flex flex-col items-center justify-center px-6 py-10">
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[#F7DBB0]/15 bg-[#09090B] p-6 text-center shadow-2xl">
        <SpectrumRule className="absolute inset-x-0 top-0 opacity-85" />
        <div className="mt-2 flex justify-center">
          <BrandWordmark size="sm" priority />
        </div>
        <h1 className="mt-5 font-display text-2xl font-extrabold text-[#F7DBB0]">
          Something slipped off-screen
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-zinc-400">
          The feed hit a temporary hiccup. Reload this view or return to the 810
          home feed.
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <button
            type="button"
            onClick={reset}
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#FEC70A] px-5 text-xs font-bold text-black hover:bg-[#FFD646] cursor-pointer transition-colors"
          >
            Try Again
          </button>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/15 bg-[#100F12] px-5 text-xs font-bold text-[#FAF4EA] hover:border-[#F7DBB0]/35 transition-colors"
          >
            Home Feed
          </Link>
        </div>
      </div>
    </main>
  );
}
