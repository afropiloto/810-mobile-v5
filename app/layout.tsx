import type {Metadata, Viewport} from 'next';
import {Archivo, DM_Sans, JetBrains_Mono} from 'next/font/google';
import './globals.css';
import RegisterSW from '@/components/RegisterSW';

const archivo = Archivo({
  subsets: ['latin'],
  weight: ['600', '700', '800'],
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
  themeColor: '#000000',
};

export const metadata: Metadata = {
  metadataBase: new URL('https://swipe.810.one'),
  manifest: '/manifest.webmanifest',
  title: '810 - Predict what goes viral',
  description:
    'Social attention markets for the creator economy and AI.',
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
    title: '810 - Predict what goes viral',
    description:
      'Social attention markets for the creator economy and AI.',
    type: 'website',
    images: [{url: '/og.jpg', width: 1200, height: 630, alt: '810 — The market for internet culture'}],
  },
  twitter: {
    card: 'summary_large_image',
    images: ['/og.jpg'],
    title: '810 - Predict what goes viral',
    description:
      'Social attention markets for the creator economy and AI.',
  },
};

export default function RootLayout({children}: {children: React.ReactNode}) {
  return (
    <html
      lang="en"
      className={`${archivo.variable} ${dmSans.variable} ${jetbrainsMono.variable} dark`}
    >
      <body
        suppressHydrationWarning
        className="bg-black text-[#FAF4EA] font-sans antialiased selection:bg-[#FEC70A] selection:text-black overflow-x-hidden"
      >
        {children}
        <RegisterSW />
      </body>
    </html>
  );
}
