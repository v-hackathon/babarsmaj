'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { ArrowLeft, Globe, Heart, HeartHandshake, LogOut, PlusCircle, Search, UserCheck } from 'lucide-react';
import { LOCALE_LABELS, SUPPORTED_LOCALES, SupportedLocale } from '@babar/config';
import { useApp } from '@/components/providers';
import { useAppMode } from '@/components/pwa/AppModeProvider';
import { Badge, Button } from '@/components/ui/primitives';
import { MatrimonialGuidelinesBanner } from '@/components/matrimonial/MatrimonialGuidelinesBanner';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { SiteFooter } from './SiteFooter';
import { AppHeader } from './AppHeader';
import { AppBottomNav } from './AppBottomNav';
import { MobileNavDrawer } from './MobileNavDrawer';
import { ProfileBottomSheet } from './ProfileBottomSheet';

export function MatrimonialShell({ children }: { children: React.ReactNode }) {
  const { user, authLoading, dict, locale, setLocale, logout } = useApp();
  const { isAppMode } = useAppMode();
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
    }
  }, [authLoading, user, router]);

  const navLinks = [
    { href: '/matrimonial', label: dict.matrimonialShell.browse, icon: Search },
    { href: '/matrimonial/create', label: dict.matrimonialShell.createBiodata, icon: PlusCircle },
    { href: '/matrimonial/my-profiles', label: dict.matrimonialShell.myProfiles, icon: UserCheck },
    { href: '/matrimonial/interests', label: dict.matrimonialShell.interests, icon: HeartHandshake },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2]">
      {isAppMode ? (
        <div className="sticky top-0 z-40">
          <AppHeader
            titleOverride={dict.matrimonialShell.title}
            onOpenMenu={() => {
              setProfileOpen(false);
              setDrawerOpen(true);
            }}
            onOpenProfile={() => {
              setDrawerOpen(false);
              setProfileOpen(true);
            }}
          />
          <div className="bg-[#172744] border-b border-white/10">
            <div className="mx-auto max-w-7xl px-4 py-1.5 overflow-x-auto">
              <nav className="flex items-center gap-1.5 min-w-max" aria-label="Matrimonial Navigation">
                {navLinks.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#D6A84B] text-[#101D35]'
                          : 'text-slate-200 hover:bg-[#101D35] hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
          </div>
        </div>
      ) : (
        /* Dedicated Compact Matrimonial Header (separate from large public navbar) */
        <header className="sticky top-0 z-40 bg-[#101D35] text-white border-b-2 border-[#D6A84B]">
          <div className="mx-auto max-w-7xl px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <Link href="/" className="shrink-0">
                <BrandLogo variant="compact" priority />
              </Link>
              <div>
                <div className="flex items-center gap-2">
                  <h1 className="text-sm sm:text-base font-bold text-white leading-tight">
                    {dict.matrimonialShell.title}
                  </h1>
                  <Badge tone="gold">VERIFIED</Badge>
                </div>
                <p className="hidden sm:block text-[11px] text-slate-300">{dict.matrimonialShell.subtitle}</p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-lg bg-[#172744] p-0.5">
                {SUPPORTED_LOCALES.map((loc: SupportedLocale) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setLocale(loc)}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer ${
                      locale === loc ? 'bg-[#D6A84B] text-[#101D35]' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {LOCALE_LABELS[loc].native}
                  </button>
                ))}
              </div>

              <Link
                href="/dashboard"
                className="inline-flex items-center gap-1 rounded-lg border border-white/20 bg-[#172744] px-2.5 py-1.5 text-xs font-semibold text-[#F7F6F2] hover:border-[#D6A84B]"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">{dict.matrimonialShell.backToMember}</span>
              </Link>
              <Link
                href="/"
                className="inline-flex items-center gap-1 rounded-lg border border-white/15 px-2.5 py-1.5 text-xs text-slate-200 hover:text-[#D6A84B]"
              >
                <Globe className="h-3.5 w-3.5" />
              </Link>
              <Button
                variant="ghost"
                size="sm"
                onClick={logout}
                aria-label={dict.nav.logout}
                className="text-slate-200 hover:bg-[#172744] px-2"
              >
                <LogOut className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          {/* Matrimonial Sub-Navigation Bar */}
          <div className="bg-[#172744] border-t border-white/10">
            <div className="mx-auto max-w-7xl px-4 py-1.5 overflow-x-auto">
              <nav className="flex items-center gap-1.5 min-w-max" aria-label="Matrimonial Navigation">
                {navLinks.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        active
                          ? 'bg-[#D6A84B] text-[#101D35]'
                          : 'text-slate-200 hover:bg-[#101D35] hover:text-white'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{item.label}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>
          </div>
        </header>
      )}

      <main className="flex-1 mx-auto w-full max-w-7xl px-4 py-5 min-w-0">
        {authLoading || !user ? (
          <div className="rounded-xl bg-white border border-[#e5dfd0] p-8 text-center text-sm text-[#475569]">
            {dict.portal.loading}
          </div>
        ) : (
          <>
            <MatrimonialGuidelinesBanner />
            {children}
          </>
        )}
      </main>
      <SiteFooter />
      {isAppMode && (
        <>
          <MobileNavDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
          <ProfileBottomSheet open={profileOpen} onClose={() => setProfileOpen(false)} />
          <AppBottomNav />
        </>
      )}
    </div>
  );
}
