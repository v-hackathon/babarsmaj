import type { Metadata } from 'next';
import React from 'react';
import { AdminShell } from '@/components/layout/AdminShell';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}
