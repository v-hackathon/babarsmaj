'use client';
import { CmsPageView } from '@/components/public/CmsPageView';
import { useApp } from '@/components/providers';

export default function PrivacyPolicyPage() {
  const { dict } = useApp();
  return <CmsPageView slug="privacy-policy" fallbackTitle={dict.nav.privacy} />;
}
