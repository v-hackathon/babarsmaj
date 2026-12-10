'use client';

import React from 'react';
import Link from 'next/link';
import { CmsFooterConfig } from '@babar/shared-types';
import { Mail, Phone, ShieldCheck } from 'lucide-react';
import { useApp } from '@/components/providers';
import { useAppMode } from '@/components/pwa/AppModeProvider';
import { BrandLogo } from '@/components/brand/BrandLogo';

export function AppFooter({
  initialSiteConfig,
}: {
  initialSiteConfig?: { footer?: CmsFooterConfig };
} = {}) {
  const { dict } = useApp();
  const { appVersion } = useAppMode();
  const footerCfg = initialSiteConfig?.footer;

  return (
    <footer
      aria-label="Babar Community App Footer"
      data-testid="app-footer"
      className="bg-[#101E38] text-white border-t-2 border-[#D6AD4B] px-4 pt-6 pb-24"
    >
      <div className="mx-auto max-w-4xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandLogo variant="compact" />
            <div className="min-w-0">
              <div className="text-sm font-bold text-white truncate">{dict.brand.name}</div>
              <div className="text-[11px] text-[#D6AD4B] truncate">{dict.brand.tagline}</div>
            </div>
          </div>

          <span className="inline-flex items-center gap-1 rounded-full bg-white/10 border border-[#D6AD4B]/40 px-2.5 py-0.5 text-[11px] font-semibold text-[#D6AD4B]">
            <ShieldCheck className="h-3.5 w-3.5" />
            Version {appVersion}
          </span>
        </div>

        {(footerCfg?.contactEmail || footerCfg?.contactPhone) && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300">
            {footerCfg.contactEmail && (
              <a
                href={`mailto:${footerCfg.contactEmail}`}
                className="inline-flex items-center gap-1 hover:text-[#D6AD4B]"
              >
                <Mail className="h-3.5 w-3.5 text-[#D6AD4B]" />
                {footerCfg.contactEmail}
              </a>
            )}
            {footerCfg.contactPhone && (
              <a
                href={`tel:${footerCfg.contactPhone}`}
                className="inline-flex items-center gap-1 hover:text-[#D6AD4B]"
              >
                <Phone className="h-3.5 w-3.5 text-[#D6AD4B]" />
                {footerCfg.contactPhone}
              </a>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-3 text-xs text-slate-300">
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/privacy-policy" className="hover:text-[#D6AD4B]">
              {dict.nav.privacy}
            </Link>
            <Link href="/terms" className="hover:text-[#D6AD4B]">
              {dict.nav.terms}
            </Link>
            <Link href="/contact" className="hover:text-[#D6AD4B]">
              {dict.nav.contact}
            </Link>
            <Link href="/offline" className="hover:text-[#D6AD4B]">
              {dict.nav.offlineMode}
            </Link>
          </div>

          <span className="text-[11px] text-slate-300">
            © {new Date().getFullYear()} Babar Community | Developed by{' '}
            <strong className="text-[#D6AD4B]">Therynox</strong>
          </span>
        </div>
      </div>
    </footer>
  );
}
