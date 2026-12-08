import type {Metadata} from 'next';
import OpsAdminConsole from '@/components/OpsAdminConsole';

export const metadata: Metadata = {
  title: '810 Operations Console',
  description: 'Internal market creation, telemetry verification, and settlement console.',
  robots: {
    index: false,
    follow: false,
  },
};

export default function OpsPage() {
  return <OpsAdminConsole />;
}
