'use client';

import AttentionMarketsApp from '@/components/AttentionMarketsApp';
import AuthProvider from '@/components/AuthProvider';
import {apiSource} from '@/lib/sources/api';
import {DataSourceProvider} from '@/lib/view/source';

/** The only line that differs on the demo build: it passes its sample-data source instead. */
export default function HomePage() {
  return (
    <AuthProvider>
      <DataSourceProvider source={apiSource}>
        <AttentionMarketsApp />
      </DataSourceProvider>
    </AuthProvider>
  );
}
