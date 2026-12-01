import Link from 'next/link';
import {ArrowLeft, ShieldCheck} from 'lucide-react';
import BrandWordmark, {SpectrumRule} from '@/components/BrandWordmark';

export default function PrivacyPolicyPage() {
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
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>App Store &amp; Google Play Compliance</span>
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[#F7DBB0]">
            Privacy Policy
          </h1>
          <p className="text-xs text-zinc-400">
            Effective November 2026 · 810 Social Attention Markets
          </p>
        </header>

        <section className="space-y-4 text-sm leading-relaxed text-zinc-300">
          <div>
            <h2 className="font-display text-base font-bold text-[#F7DBB0]">
              1. Information We Collect
            </h2>
            <p className="mt-1">
              When you sign in via Email verification, Sign in with Apple,
              Google, or supported social providers, 810 stores only your chosen
              display handle, provider identifier, optional email address,
              prediction history, and free-to-play ATTN score.
            </p>
          </div>

          <div>
            <h2 className="font-display text-base font-bold text-[#F7DBB0]">
              2. How We Use Your Information
            </h2>
            <p className="mt-1">
              Your account details are used strictly to keep your free-to-play
              ATTN balance, live predictions, comments, and Superfan Leaderboard
              rankings synced across sessions. We do not sell personal data or
              run third-party ad tracking SDKs.
            </p>
          </div>

          <div>
            <h2 className="font-display text-base font-bold text-[#F7DBB0]">
              3. Session Cookies &amp; Security
            </h2>
            <p className="mt-1">
              Authentication uses signed, HTTP-only session cookies to protect
              your account against tampering.
            </p>
          </div>

          <div>
            <h2 className="font-display text-base font-bold text-[#F7DBB0]">
              4. In-App Account &amp; Data Deletion
            </h2>
            <p className="mt-1">
              You can permanently delete your 810 account and associated
              prediction history at any time directly inside the app by opening
              your account sheet and selecting{' '}
              <strong className="text-[#FAF4EA]">Delete Account &amp; Data</strong>.
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
