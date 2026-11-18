import Link from 'next/link';
import type {ReactNode} from 'react';

const SUPPORT_EMAIL = process.env.NEXT_PUBLIC_SUPPORT_EMAIL;

export default function LegalPage({title, updated, children}: {title: string; updated: string; children: ReactNode}) {
  return (
    <main className="mx-auto max-w-2xl px-5 py-10 text-zinc-300">
      <Link href="/" className="text-sm font-semibold text-[#CCFF00] hover:underline">
        ← 810
      </Link>
      <h1 className="mt-6 font-display text-3xl font-bold text-zinc-50">{title}</h1>
      <p className="mt-1 text-xs text-zinc-500">Last updated {updated}</p>
      <div className="mt-8 space-y-5 text-sm leading-relaxed [&_h2]:mt-8 [&_h2]:font-display [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-zinc-100 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1">
        {children}
        <h2>Contact</h2>
        <p>{SUPPORT_EMAIL ? <a className="text-[#CCFF00] underline" href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a> : 'Use the support link in the app.'}</p>
      </div>
    </main>
  );
}
