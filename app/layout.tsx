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
  maximumScale: 1,
  userScalable: false,
  viewportFit: 'cover',
};

export const metadata: Metadata = {
  title: '810 — Social Attention Markets',
  description:
    'Predict what goes viral next — free-to-play social calls across sports, creators, culture, tech, and brand drops.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: '810',
  },
  formatDetection: {
    telephone: false,
    date: false,
    email: false,
    address: false,
  },
  icons: {
    icon: '/icon.svg',
    apple: '/apple-touch-icon.png',
  },
  openGraph: {
    title: '810 — Social Attention Markets',
    description:
      'Predict what goes viral next — free-to-play social calls across sports, creators, culture, tech, and brand drops.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: '810 — Social Attention Markets',
    description:
      'Predict what goes viral next — free-to-play social calls across sports, creators, culture, tech, and brand drops.',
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
        className="bg-black text-[#FAF4EA] font-sans antialiased selection:bg-[#FEC70A] selection:text-black overflow-x-clip"
      >
        {children}
      </body>
    </html>
  );
}
