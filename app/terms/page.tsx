import Link from 'next/link';
import {ArrowLeft, Sparkles} from 'lucide-react';
import BrandWordmark, {SpectrumRule} from '@/components/BrandWordmark';

export default function TermsOfServicePage() {
  return (
    <main className="min-h-dvh bg-black text-[#FAF4EA] px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-2xl space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-white/10 bg-[#100F12] px-3.5 text-xs font-semibold text-[#FAF4EA] hover:border-[#FEC70A]/50 hover:text-[#FEC70A]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            <span>Back to 810</span>
          </Link>
          <BrandWordmark size="sm" />
        </div>

        <header className="relative overflow-hidden space-y-2 border-b border-white/10 pb-5 pt-3">
          <SpectrumRule className="absolute inset-x-0 top-0 opacity-80" />
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#FEC70A]">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            <span>Free-to-Play Rules</span>
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#F7DBB0]">
            Terms of Service
          </h1>
          <p className="text-xs text-zinc-400">
            Effective November 2026 · 810 Social Attention Markets
          </p>
        </header>

        <section className="space-y-4 text-sm leading-relaxed text-zinc-300">
          <div>
            <h2 className="font-display text-base font-bold text-[#F7DBB0]">
              1. 100% Free-to-Play Social Entertainment
            </h2>
            <p className="mt-1">
              810 uses a single virtual social score called{' '}
              <strong className="text-[#FEC70A]">ATTN</strong>. There are no
              buy-ins, no in-app token purchases, no real-money wagering, and no
              monetary redemptions or cash prizes. ATTN points have zero cash
              value and cannot be transferred or exchanged for money.
            </p>
          </div>

          <div>
            <h2 className="font-display text-base font-bold text-[#F7DBB0]">
              2. Daily Drops &amp; Free Refills
            </h2>
            <p className="mt-1">
              Every account starts with 25,000 free ATTN, may claim a +500 ATTN
              daily drop, and unlocks free +2,500 ATTN refills whenever the
              balance falls below 2,500 ATTN.
            </p>
          </div>

          <div>
            <h2 className="font-display text-base font-bold text-[#F7DBB0]">
              3. Community Conduct &amp; Content
            </h2>
            <p className="mt-1">
              Users must keep comments respectful and avoid spam, harassment, or
              automated manipulation of pools or leaderboards.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
