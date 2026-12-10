import type { Metadata } from 'next';
import { MatrimonialShell } from '@/components/layout/MatrimonialShell';

export const metadata: Metadata = {
  robots: { index: false, follow: false },
};

export default function MatrimonialLayout({ children }: { children: React.ReactNode }) {
  return <MatrimonialShell>{children}</MatrimonialShell>;
}
