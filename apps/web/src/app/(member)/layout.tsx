import type { Metadata } from 'next';
import React from 'react';
import { MemberShell } from '@/components/layout/MemberShell';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function MemberLayout({ children }: { children: React.ReactNode }) {
  return <MemberShell>{children}</MemberShell>;
}
