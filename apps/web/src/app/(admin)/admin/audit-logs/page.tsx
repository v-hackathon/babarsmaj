import React, { Suspense } from 'react';
import { UnifiedGovernanceHub } from '@/components/admin/UnifiedGovernanceHub';
import { Skeleton } from '@/components/ui/primitives';

export default function AdminAuditLogsPage() {
  return (
    <Suspense fallback={<Skeleton className="h-72" />}>
      <UnifiedGovernanceHub initialTab="audit" />
    </Suspense>
  );
}
