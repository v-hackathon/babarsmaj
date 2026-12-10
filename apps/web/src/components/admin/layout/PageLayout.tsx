'use client';

import React from 'react';
import { EmptyState, TableSkeleton } from '@/components/loading';

type PageLayoutProps = {
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  loading?: boolean;
  empty?: boolean;
  emptyTitle?: string;
  emptyDescription?: string;
  children?: React.ReactNode;
};

export function PageLayout({
  actions,
  loading,
  empty,
  emptyTitle = 'No records available',
  emptyDescription = 'There are no items matching the current selection.',
  children,
}: PageLayoutProps) {
  return (
    <div className="space-y-5">
      {actions && <div className="flex flex-wrap items-center justify-end gap-2">{actions}</div>}

      {loading ? (
        <TableSkeleton rows={5} />
      ) : empty ? (
        <EmptyState title={emptyTitle} description={emptyDescription} />
      ) : (
        children
      )}
    </div>
  );
}
