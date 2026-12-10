'use client';

import React, { Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { BrandedErrorView } from '@/components/errors/BrandedErrorView';
import { getErrorDescriptor } from '@/lib/error-catalog';

function DynamicErrorContent() {
  const { code } = useParams<{ code: string }>();
  const searchParams = useSearchParams();
  const ref = searchParams.get('ref') || undefined;
  const descriptor = getErrorDescriptor(code || '404');

  return <BrandedErrorView descriptor={descriptor} referenceId={ref} />;
}

export default function DynamicErrorPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#F7F6F2]" />}>
      <DynamicErrorContent />
    </Suspense>
  );
}
