import type {MetadataRoute} from 'next';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: ['/api/', '/ops', '/claim'],
      },
    ],
    sitemap: 'https://swipe.810.one/sitemap.xml',
    host: 'https://swipe.810.one',
  };
}
