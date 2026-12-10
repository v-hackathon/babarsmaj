import React from 'react';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';

export default function AdminNotFoundPage() {
  return (
    <AdminErrorView
      descriptor={{
        ...ERROR_CATALOG['404'],
        title: 'Administration Page Not Found',
        description:
          'The requested administration screen or profile does not exist or has been relocated.',
        actions: ['admin-overview', 'admin-directory', 'go-back'],
        isAdmin: true,
      }}
    />
  );
}
