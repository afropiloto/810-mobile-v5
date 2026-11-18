'use client';

import AdminConsole from '@/components/admin/AdminConsole';
import AuthProvider from '@/components/AuthProvider';

export default function AdminPage() {
  return (
    <AuthProvider>
      <AdminConsole />
    </AuthProvider>
  );
}
