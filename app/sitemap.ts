import type {MetadataRoute} from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  const base = 'https://swipe.810.one';
  return [
    {url: `${base}/`, changeFrequency: 'hourly', priority: 1},
    {url: `${base}/privacy`, changeFrequency: 'yearly', priority: 0.2},
    {url: `${base}/terms`, changeFrequency: 'yearly', priority: 0.2},
  ];
}
