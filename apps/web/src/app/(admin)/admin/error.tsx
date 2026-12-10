'use client';

import React, { useEffect, useState } from 'react';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';
import { API_BASE } from '@/lib/api';

export default function AdminPortalErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [referenceId, setReferenceId] = useState<string | undefined>(error?.digest);

  useEffect(() => {
    fetch(`${API_BASE}/system/client-error`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        errorType: error?.name || 'AdminBoundaryError',
        errorCode: 'CLIENT_RUNTIME_ERROR',
        route: typeof window !== 'undefined' ? window.location.pathname : '/admin',
        message: 'Admin portal rendering exception',
      }),
    })
      .then((r) => r.json())
      .then((json) => {
        const ref = json?.data?.referenceId || json?.referenceId;
        if (ref) setReferenceId(ref);
      })
      .catch(() => undefined);
  }, [error]);

  return (
    <AdminErrorView
      descriptor={{
        ...ERROR_CATALOG['unexpected-error'],
        actions: ['try-again', 'admin-overview', 'go-back'],
        isAdmin: true,
      }}
      referenceId={referenceId}
      onRetry={reset}
    />
  );
}
