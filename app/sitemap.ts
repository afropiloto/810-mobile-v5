import type {MetadataRoute} from 'next';
import {marketFileUrls, marketIndex} from '@/lib/discovery';
import {ensureStoreHydrated} from '@/lib/server-store';

export const dynamic = 'force-dynamic';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = 'https://swipe.810.one';
  await ensureStoreHydrated();
  return [
    {url: `${base}/`, changeFrequency: 'hourly', priority: 1},
    {url: `${base}/privacy`, changeFrequency: 'yearly', priority: 0.2},
    {url: `${base}/terms`, changeFrequency: 'yearly', priority: 0.2},
    {url: `${base}/llms.txt`, changeFrequency: 'hourly', priority: 0.8},
    {url: `${base}/markets/index.json`, changeFrequency: 'hourly', priority: 0.8},
    ...marketIndex(base).flatMap((m) => {
      const files = marketFileUrls(base, m.id);
      return [
        {url: files.llmsTxt, changeFrequency: 'hourly' as const, priority: 0.6},
        {url: files.json, changeFrequency: 'hourly' as const, priority: 0.5},
      ];
    }),
  ];
}
