'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { CmsFooterConfig } from '@babar/shared-types';
import { LOCALE_LABELS, SUPPORTED_LOCALES, SupportedLocale } from '@babar/config';
import { apiFetch } from '@/lib/api';
import { sanitizeSafeHref } from '@/lib/sanitize';
import { useApp } from '@/components/providers';
import { useAppMode } from '@/components/pwa/AppModeProvider';
import { triggerWelcomeReplay } from '@/components/loading';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { AppFooter } from './AppFooter';

export function SiteFooter({
  initialSiteConfig,
}: {
  initialSiteConfig?: { footer?: CmsFooterConfig };
} = {}) {
  const { dict, locale, setLocale, user } = useApp();
  const { isAppMode, isInstalledApp, openInstallPromotion } = useAppMode();

  const { data: siteConfig } = useQuery({
    queryKey: ['site-config'],
    queryFn: () => apiFetch<{ footer?: CmsFooterConfig }>('/cms/site-config'),
    initialData: initialSiteConfig,
    staleTime: 60_000,
  });

  const footerCfg = siteConfig?.footer;
  const footerDesc =
    locale === 'gu'
      ? footerCfg?.descriptionGu || dict.brand.subTagline
      : locale === 'hi'
        ? footerCfg?.descriptionHi || dict.brand.subTagline
        : footerCfg?.descriptionEn || dict.brand.subTagline;

  const activeSocials = Object.entries(footerCfg?.socialLinks || {}).filter(
    ([, url]) => typeof url === 'string' && url.trim().length > 0,
  );

  if (isAppMode) {
    return <AppFooter initialSiteConfig={siteConfig || initialSiteConfig} />;
  }

  return (
    <footer className="bg-[#101E38] text-white border-t-4 border-[#D6AD4B]">
      <div className="mx-auto max-w-7xl px-4 py-12 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10">
        {/* COLUMN 1 — BRAND */}
        <div>
          <div className="mb-4">
            <Link href="/" className="inline-block">
              <BrandLogo variant="footer" />
            </Link>
          </div>
          <div className="mb-2">
            <div className="text-base font-bold leading-tight">{dict.brand.name}</div>
            <div className="text-[11px] text-[#D6AA48] font-medium mt-0.5">
              {dict.brand.trustLabel}
            </div>
          </div>
          <p className="text-sm text-[#D6AA48] font-semibold">{dict.brand.tagline}</p>
          <p className="mt-2 text-xs sm:text-sm text-slate-300 leading-relaxed">
            {footerDesc}
          </p>
          {(footerCfg?.contactEmail || footerCfg?.contactPhone) && (
            <div className="mt-3 text-xs text-slate-300 space-y-0.5">
              {footerCfg.contactEmail && <div>{footerCfg.contactEmail}</div>}
              {footerCfg.contactPhone && <div>{footerCfg.contactPhone}</div>}
            </div>
          )}
        </div>

        {/* COLUMN 2 — QUICK LINKS */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#D6AA48] mb-3.5">
            {dict.footer.quickLinks}
          </h3>
          <ul className="space-y-2.5 text-sm text-slate-200">
            <li><Link href="/" className="hover:text-[#D6AA48] transition-colors">{dict.nav.home}</Link></li>
            {footerCfg?.usefulLinks?.length ? (
              footerCfg.usefulLinks.slice(0, 6).map((lnk, idx) => (
                <li key={idx}>
                  <Link href={sanitizeSafeHref(lnk.href, '/')} className="hover:text-[#D6AA48] transition-colors">
                    {lnk.label}
                  </Link>
                </li>
              ))
            ) : (
              <>
                <li><Link href="/about" className="hover:text-[#D6AD4B] transition-colors">{dict.nav.aboutCommunity}</Link></li>
                <li><Link href="/leadership" className="hover:text-[#D6AD4B] transition-colors">{dict.nav.leadership}</Link></li>
                <li><Link href="/news" className="hover:text-[#D6AD4B] transition-colors">{dict.nav.news}</Link></li>
                <li><Link href="/faq" className="hover:text-[#D6AD4B] transition-colors">{dict.nav.faq}</Link></li>
                <li><Link href="/events" className="hover:text-[#D6AD4B] transition-colors">{dict.nav.upcomingEvents}</Link></li>
                <li><Link href="/live" className="hover:text-[#D6AD4B] transition-colors">{dict.nav.pastEvents}</Link></li>
              </>
            )}
          </ul>
        </div>

        {/* COLUMN 3 — SERVICES */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#D6AA48] mb-3.5">
            {dict.footer.services}
          </h3>
          <ul className="space-y-2.5 text-sm text-slate-200">
            <li>
              <Link href={user ? '/matrimonial' : '/matrimonial-info'} className="hover:text-[#D6AA48] transition-colors">
                {dict.nav.matrimonial}
              </Link>
            </li>
            <li><Link href="/students-education" className="hover:text-[#D6AA48] transition-colors">{dict.nav.students}</Link></li>
            <li><Link href="/scholarships" className="hover:text-[#D6AA48] transition-colors">{dict.nav.scholarships}</Link></li>
            <li><Link href="/jobs" className="hover:text-[#D6AA48] transition-colors">{dict.nav.jobs}</Link></li>
            <li><Link href="/welfare" className="hover:text-[#D6AA48] transition-colors">{dict.nav.welfare}</Link></li>
            <li><Link href="/blood-donors" className="hover:text-[#D6AA48] transition-colors">{dict.nav.bloodDonors}</Link></li>
          </ul>
        </div>

        {/* COLUMN 4 — MEMBER SUPPORT */}
        <div>
          <h3 className="text-xs font-bold uppercase tracking-wider text-[#D6AA48] mb-3.5">
            {dict.footer.memberSupport}
          </h3>
          <ul className="space-y-2.5 text-sm text-slate-200">
            <li><Link href="/login" className="hover:text-[#D6AA48] transition-colors">{dict.nav.login}</Link></li>
            <li><Link href="/register" className="hover:text-[#D6AA48] transition-colors">{dict.nav.register}</Link></li>
            <li><Link href="/community-directory" className="hover:text-[#D6AA48] transition-colors">{dict.nav.communityDirectory}</Link></li>
            <li><Link href="/members-directory" className="hover:text-[#D6AA48] transition-colors">{dict.nav.members}</Link></li>
            <li><Link href="/contact" className="hover:text-[#D6AA48] transition-colors">{dict.nav.contact}</Link></li>
            <li><Link href="/faq" className="hover:text-[#D6AA48] transition-colors">{dict.nav.faq}</Link></li>
          </ul>
          {!isInstalledApp && (
            <div className="mt-4">
              <button
                type="button"
                onClick={openInstallPromotion}
                data-testid="footer-install-app-btn"
                className="inline-flex items-center gap-2 rounded-xl border border-[#D6AD4B]/70 bg-[#172744] hover:bg-[#D6AD4B] text-[#D6AD4B] hover:text-[#101E38] px-3.5 py-2 text-xs font-bold transition-colors cursor-pointer"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                Install Babar Community App
              </button>
            </div>
          )}
          {activeSocials.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-2">
              {activeSocials.map(([network, url]) => (
                <a
                  key={network}
                  href={sanitizeSafeHref(url)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-md bg-white/10 px-2 py-1 text-[11px] font-semibold capitalize text-slate-200 hover:text-[#D6AA48]"
                >
                  {network}
                </a>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Bottom Legal + Language Bar */}
      <div className="border-t border-white/10 py-5 px-4">
        <div className="mx-auto max-w-7xl flex flex-col lg:flex-row items-center justify-between gap-4 text-xs text-slate-300">
          <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3">
            <span>
              © {new Date().getFullYear()} {footerCfg?.copyrightText || dict.footer.copyright}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D6AA48]/50 bg-[#18294A] px-3 py-1 text-[11px] font-semibold text-white shadow-xs">
              <span className="text-slate-300">Developed by</span>
              <span className="font-bold tracking-wide text-[#D6AA48]">Therynox</span>
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link href="/privacy-policy" className="hover:text-[#D6AA48]">{dict.nav.privacy}</Link>
            <Link href="/terms" className="hover:text-[#D6AA48]">{dict.nav.terms}</Link>
            <Link href="/about#rules" className="hover:text-[#D6AA48]">Community Rules</Link>
            <Link href="/faq" className="hover:text-[#D6AA48]">{dict.footer.guidelines}</Link>
            <Link href="/offline" className="hover:text-[#D6AA48]">{dict.nav.offlineMode}</Link>
            <button
              type="button"
              onClick={() => triggerWelcomeReplay()}
              className="hover:text-[#D6AA48] transition-colors cursor-pointer"
            >
              {dict.welcomeIntro.replay}
            </button>
          </div>

          <div className="flex items-center gap-1" role="group" aria-label="Footer language selector">
            {SUPPORTED_LOCALES.map((loc: SupportedLocale) => (
              <button
                key={loc}
                type="button"
                onClick={() => setLocale(loc)}
                className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                  locale === loc
                    ? 'bg-[#D6AA48] text-[#111D35]'
                    : 'text-slate-300 hover:text-white hover:bg-white/10'
                }`}
              >
                {LOCALE_LABELS[loc].native}
              </button>
            ))}
          </div>
        </div>
      </div>
    </footer>
  );
}
