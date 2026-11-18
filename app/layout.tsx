import type {Metadata} from 'next';
import {Bricolage_Grotesque, DM_Sans, JetBrains_Mono} from 'next/font/google';
import './globals.css';

const bricolage = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-display',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '700'],
  variable: '--font-sans',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['500', '700'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: '810 — Social Attention Markets',
  description:
    'Call YES or NO on whether a creator’s post hits the number. Play-money Gems, live parimutuel pools.',
  openGraph: {
    title: '810 — Social Attention Markets',
    description:
      'Call YES or NO on whether a creator’s post hits the number. Play-money Gems, live parimutuel pools.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: '810 — Social Attention Markets',
    description:
      'Call YES or NO on whether a creator’s post hits the number. Play-money Gems, live parimutuel pools.',
  },
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html
      lang="en"
      className={`${bricolage.variable} ${dmSans.variable} ${jetbrainsMono.variable} dark`}
    >
      <body
        suppressHydrationWarning
        className="bg-zinc-950 text-zinc-50 font-sans antialiased selection:bg-[#CCFF00] selection:text-zinc-950 overflow-x-hidden"
      >
        {children}
      </body>
    </html>
  );
}
