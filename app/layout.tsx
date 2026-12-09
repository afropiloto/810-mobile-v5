import type {Metadata, Viewport} from 'next';
import {Archivo, DM_Sans, JetBrains_Mono} from 'next/font/google';
import './globals.css';

const archivo = Archivo({
  subsets: ['latin'],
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
  themeColor: '#000000',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  metadataBase: new URL('https://swipe.810.one'),
  alternates: {canonical: '/'},
  robots: {index: true, follow: true},
  title: '810 — Social Attention Markets',
  description:
    'Free-to-play mobile social attention markets with dynamic parimutuel binary predictions across trending culture, athletes, NIL, creators, events, and brands.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: '810',
  },
  icons: {
    icon: '/icon.svg',
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: '810 — Social Attention Markets',
    description:
      'Free-to-play mobile social attention markets with dynamic parimutuel binary predictions across trending culture, athletes, NIL, creators, events, and brands.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: '810 — Social Attention Markets',
    description:
      'Free-to-play mobile social attention markets with dynamic parimutuel binary predictions across trending culture, athletes, NIL, creators, events, and brands.',
  },
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${archivo.variable} ${dmSans.variable} ${jetbrainsMono.variable} dark`}
    >
      <body
        suppressHydrationWarning
        className="bg-black text-[#FAF4EA] font-sans antialiased selection:bg-[#FEC70A] selection:text-black overflow-x-hidden"
      >
        {children}
      </body>
    </html>
  );
}
