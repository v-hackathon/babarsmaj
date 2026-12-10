'use client';

import React, { Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { getErrorDescriptor } from '@/lib/error-catalog';

function AdminErrorContent() {
  const { type } = useParams<{ type: string }>();
  const searchParams = useSearchParams();
  const ref = searchParams.get('ref') || undefined;
  const descriptor = getErrorDescriptor(type || 'admin-permission-denied');

  return (
    <AdminErrorView
      descriptor={{
        ...descriptor,
        isAdmin: true,
      }}
      referenceId={ref}
    />
  );
}

export default function AdminSpecificErrorPage() {
  return (
    <Suspense fallback={<div className="p-8" />}>
      <AdminErrorContent />
    </Suspense>
  );
}
