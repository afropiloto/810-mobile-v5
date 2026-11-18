import type {MetadataRoute} from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '810 — Culture Attention Markets',
    short_name: '810',
    description: 'Swipe to bid on what’s trending in culture.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#09090b',
    theme_color: '#09090b',
    icons: [
      {src: '/icons/192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
      {src: '/icons/512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
      {src: '/icons/512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable'},
    ],
  };
}
