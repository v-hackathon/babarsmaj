import React from 'react';
import { BrandedErrorView } from '@/components/errors/BrandedErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';

export default function NotFoundPage() {
  return <BrandedErrorView descriptor={ERROR_CATALOG['404']} />;
}
