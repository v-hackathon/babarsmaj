'use client';

import React, { useEffect, useState } from 'react';
import { BrandedErrorView } from '@/components/errors/BrandedErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';
import { API_BASE } from '@/lib/api';

export default function GlobalAppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const [referenceId, setReferenceId] = useState<string | undefined>(error?.digest);

  useEffect(() => {
    console.error('Application error boundary:', error);
    fetch(`${API_BASE}/system/client-error`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        errorType: error?.name || 'ClientBoundaryError',
        errorCode: 'CLIENT_RUNTIME_ERROR',
        route: typeof window !== 'undefined' ? window.location.pathname : '/',
        message: error?.message || 'Unexpected rendering error',
      }),
    })
      .then((r) => r.json())
      .then((json) => {
        const ref = json?.data?.referenceId || json?.referenceId;
        if (ref) setReferenceId(ref);
      })
      .catch(() => undefined);
  }, [error]);

  const isChunkError =
    error?.name === 'ChunkLoadError' ||
    String(error?.message || '').includes('Loading chunk') ||
    String(error?.message || '').includes('Failed to fetch dynamically imported module');

  function handleRetry() {
    if (isChunkError && typeof window !== 'undefined') {
      window.location.reload();
      return;
    }
    reset();
  }

  return (
    <BrandedErrorView
      descriptor={ERROR_CATALOG['unexpected-error']}
      referenceId={referenceId}
      onRetry={handleRetry}
    />
  );
}
