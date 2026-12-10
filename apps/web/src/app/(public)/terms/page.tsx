'use client';
import { CmsPageView } from '@/components/public/CmsPageView';
import { useApp } from '@/components/providers';

export default function TermsPage() {
  const { dict } = useApp();
  return <CmsPageView slug="terms" fallbackTitle={dict.nav.terms} />;
}
