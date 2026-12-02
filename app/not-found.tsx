import Link from 'next/link';
import BrandWordmark, {SpectrumRule} from '@/components/BrandWordmark';

export default function NotFound() {
  return (
    <main className="min-h-dvh bg-black text-[#FAF4EA] flex flex-col items-center justify-center px-6 py-10">
      <div className="relative w-full max-w-md overflow-hidden rounded-3xl border border-[#F7DBB0]/15 bg-[#09090B] p-6 text-center shadow-2xl">
        <SpectrumRule className="absolute inset-x-0 top-0 opacity-85" />
        <div className="mt-2 flex justify-center">
          <BrandWordmark size="sm" priority />
        </div>
        <h1 className="mt-5 font-display text-2xl font-extrabold text-[#F7DBB0]">
          Market or page not found
        </h1>
        <p className="mt-2 text-xs leading-relaxed text-zinc-400">
          This 810 link may have moved or closed. Jump back into the live
          attention feed to continue.
        </p>
        <Link
          href="/"
          className="mt-6 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#FEC70A] px-5 text-xs font-bold text-black hover:bg-[#FFD646] transition-colors"
        >
          Back to 810 Feed
        </Link>
      </div>
    </main>
  );
}
