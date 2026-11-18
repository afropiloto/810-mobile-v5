import type {Metadata, Viewport} from 'next';
import {Bricolage_Grotesque, DM_Sans, JetBrains_Mono} from 'next/font/google';
import './globals.css';
import RegisterSW from '@/components/RegisterSW';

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

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
  themeColor: '#09090b',
};

export const metadata: Metadata = {
  metadataBase: new URL('https://swipe.810.one'),
  manifest: '/manifest.webmanifest',
  appleWebApp: {capable: true, title: '810', statusBarStyle: 'black-translucent'},
  icons: {apple: '/icons/180'},
  title: '810 — Social Attention Markets',
  description:
    'Gen-Z TikTok-style mobile attention markets with dynamic parimutuel binary bids across trending culture, athletes, NIL, creators, events, and brands.',
  openGraph: {
    title: '810 — Social Attention Markets',
    description:
      'Gen-Z TikTok-style mobile attention markets with dynamic parimutuel binary bids across trending culture, athletes, NIL, creators, events, and brands.',
    type: 'website',
    images: [{url: '/og.jpg', width: 1200, height: 630, alt: '810 — The Attention Markets'}],
  },
  twitter: {
    card: 'summary_large_image',
    images: ['/og.jpg'],
    title: '810 — Social Attention Markets',
    description:
      'Gen-Z TikTok-style mobile attention markets with dynamic parimutuel binary bids across trending culture, athletes, NIL, creators, events, and brands.',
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
        <RegisterSW />
      </body>
    </html>
  );
}
