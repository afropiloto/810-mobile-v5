'use client';

import AttentionMarketsApp from '@/components/AttentionMarketsApp';
import {apiSource} from '@/lib/sources/api';
import {DataSourceProvider} from '@/lib/view/source';

/** The only line that differs on the demo build: it passes its sample-data source instead. */
export default function HomePage() {
  return (
    <DataSourceProvider source={apiSource}>
      <AttentionMarketsApp />
    </DataSourceProvider>
  );
}
