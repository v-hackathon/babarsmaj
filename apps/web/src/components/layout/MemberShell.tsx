'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  Award,
  Bell,
  Briefcase,
  Calendar,
  Droplets,
  Globe,
  Heart,
  HeartHandshake,
  IndianRupee,
  LayoutDashboard,
  Lock,
  LogOut,
  Shield,
  ShieldCheck,
  User,
  Users,
} from 'lucide-react';
import { LOCALE_LABELS, SUPPORTED_LOCALES, SupportedLocale } from '@babar/config';
import { useApp } from '@/components/providers';
import { useAppMode } from '@/components/pwa/AppModeProvider';
import { isAdminUser } from '@/lib/rbac';
import { Badge, Button } from '@/components/ui/primitives';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { AppHeader } from './AppHeader';
import { AppBottomNav, OPEN_SERVICES_SHEET_EVENT } from './AppBottomNav';
import { AppFooter } from './AppFooter';
import { MobileNavDrawer } from './MobileNavDrawer';
import { ProfileBottomSheet } from './ProfileBottomSheet';
import { ServicesBottomSheet } from './ServicesBottomSheet';

export function MemberShell({ children }: { children: React.ReactNode }) {
  const { user, authLoading, dict, locale, setLocale, logout } = useApp();
  const { isAppMode } = useAppMode();
  const pathname = usePathname();
  const router = useRouter();
  const isAdmin = isAdminUser(user) && Boolean(user?.onboarding?.isAdminPortalUser ?? isAdminUser(user));
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [servicesOpen, setServicesOpen] = useState(false);

  useEffect(() => {
    const onOpenServices = () => {
      setDrawerOpen(false);
      setProfileOpen(false);
      setServicesOpen(true);
    };
    window.addEventListener(OPEN_SERVICES_SHEET_EVENT, onOpenServices);
    return () => window.removeEventListener(OPEN_SERVICES_SHEET_EVENT, onOpenServices);
  }, []);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace('/login');
      return;
    }
    if (
      !authLoading &&
      user &&
      user.onboarding &&
      !user.onboarding.isAdminPortalUser &&
      !user.onboarding.profileCompleted &&
      pathname !== '/onboarding/profile'
    ) {
      router.replace('/onboarding/profile');
    }
  }, [authLoading, user, pathname, router]);

  const primaryLinks = [
    { href: '/dashboard', label: dict.nav.memberPortal, icon: LayoutDashboard },
    { href: '/profile', label: 'Profile & Photo', icon: User },
    { href: '/jobs?tab=applications', label: dict.jobs.myApplications, icon: Briefcase },
    { href: '/matrimonial', label: dict.portal.matrimonial, icon: Heart },
    { href: '/matrimonial/interests', label: dict.matrimonialShell.interests, icon: HeartHandshake },
    { href: '/family', label: dict.portal.myFamily, icon: Users },
    { href: '/conventions', label: 'Events & Passes', icon: Calendar },
    { href: '/scholarships-portal', label: dict.nav.scholarships, icon: Award },
    { href: '/notifications', label: dict.portal.notifications, icon: Bell },
    { href: '/profile/privacy', label: dict.portal.privacy, icon: Shield },
    { href: '/account/security', label: dict.portal.security, icon: Lock },
  ];

  const extraLinks = [
    { href: '/welfare-portal', label: dict.portal.welfare, icon: HeartHandshake },
    { href: '/blood-donors-portal', label: dict.portal.bloodDonors, icon: Droplets },
    { href: '/donations-portal', label: dict.portal.donations, icon: IndianRupee },
  ];

  const allMobileLinks = [...primaryLinks, ...extraLinks];

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F6F2] pb-16 md:pb-0">
      {isAppMode ? (
        <AppHeader
          titleOverride={dict.nav.memberPortal}
          onOpenMenu={() => {
            setProfileOpen(false);
            setDrawerOpen(true);
          }}
          onOpenProfile={() => {
            setDrawerOpen(false);
            setProfileOpen(true);
          }}
        />
      ) : (
        /* Dedicated Compact Member Portal Header (no repeated public website menu) */
        <header className="sticky top-0 z-40 bg-[#101D35] text-white border-b-2 border-[#D6A84B]">
          <div className="mx-auto max-w-7xl px-4 h-14 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <Link href="/dashboard" className="shrink-0">
                <BrandLogo variant="compact" priority />
              </Link>
              <div className="hidden sm:block min-w-0">
                <div className="text-sm font-bold text-white truncate">{dict.nav.memberPortal}</div>
                <div className="text-[11px] text-slate-300 truncate">
                  {dict.brand.name} • {user?.memberNumber || 'PENDING'}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <div className="flex items-center gap-1 rounded-lg bg-[#172744] p-0.5 mr-1">
                {SUPPORTED_LOCALES.map((loc: SupportedLocale) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setLocale(loc)}
                    className={`min-h-[34px] px-2.5 py-1 rounded text-xs font-semibold cursor-pointer ${
                      locale === loc ? 'bg-[#D6A84B] text-[#101D35]' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {LOCALE_LABELS[loc].native}
                  </button>
                ))}
              </div>

              {isAdmin && (
                <Link href="/admin">
                  <Button variant="gold" size="sm" className="px-2.5 py-1.5 text-xs">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">{dict.nav.adminPortal}</span>
                  </Button>
                </Link>
              )}
              <Link href="/">
                <Button variant="outline" size="sm" className="px-2.5 py-1.5 text-xs bg-white/10 text-white border-white/20 hover:bg-white/20">
                  <Globe className="h-3.5 w-3.5" />
                  <span className="hidden md:inline">{dict.nav.home}</span>
                </Button>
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
        </header>
      )}

      {/* Mobile & Tablet Horizontal Navigation Strip (<lg) */}
      <div className="lg:hidden bg-white border-b border-[#e5dfd0] px-3 py-2 overflow-x-auto">
        <div className="flex items-center gap-1.5 min-w-max">
          {allMobileLinks.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg px-3 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#101D35] text-[#D6A84B]'
                    : 'bg-[#F7F6F2] text-[#17243A] hover:bg-[#efeae0]'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Main Content + Compact Desktop Sidebar */}
      <div className="flex-1 mx-auto w-full max-w-7xl px-4 py-5 grid grid-cols-1 lg:grid-cols-12 gap-5">
        <aside className="hidden lg:block lg:col-span-3">
          <div className="rounded-xl bg-white border border-[#e5dfd0] shadow-sm overflow-hidden sticky top-20">
            <div className="bg-[#101D35] p-4 text-white border-b-2 border-[#D6A84B]">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#172744] border border-[#D6A84B] text-[#D6A84B] font-bold text-sm">
                  {(user?.fullName || 'BC').slice(0, 2).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-bold truncate">{user?.fullName || '...'}</p>
                  <p className="text-[11px] font-mono text-[#D6A84B]">{user?.memberNumber || 'PENDING'}</p>
                </div>
              </div>
              <div className="mt-2.5 flex items-center justify-between text-[11px]">
                <span className="text-slate-300">{dict.portal.verificationStatus}</span>
                <Badge tone={user?.verificationStatus === 'VERIFIED' ? 'green' : 'gold'}>
                  {user?.verificationStatus || 'PENDING'}
                </Badge>
              </div>
            </div>

            <nav className="p-2 space-y-0.5" aria-label="Member Sidebar Navigation">
              {primaryLinks.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'bg-[#101D35] text-[#D6A84B]'
                        : 'text-[#17243A] hover:bg-[#F7F6F2]'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                );
              })}

              <div className="pt-2 mt-2 border-t border-[#efeae0]">
                {extraLinks.map((item) => {
                  const Icon = item.icon;
                  const active = pathname === item.href;
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      className={`flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'bg-[#D6A84B]/20 text-[#101D35] font-semibold'
                          : 'text-[#475569] hover:bg-[#F7F6F2] hover:text-[#101D35]'
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                })}
              </div>
            </nav>
          </div>
        </aside>

        <main className="lg:col-span-9 min-w-0">
          {authLoading || !user ? (
            <div className="rounded-xl bg-white border border-[#e5dfd0] p-8 text-center text-sm text-[#475569]">
              {dict.portal.loading}
            </div>
          ) : (
            children
          )}
        </main>
      </div>

      {isAppMode && <AppFooter />}
      <MobileNavDrawer open={drawerOpen} onClose={() => setDrawerOpen(false)} />
      <ServicesBottomSheet open={servicesOpen} onClose={() => setServicesOpen(false)} />
      <ProfileBottomSheet open={profileOpen} onClose={() => setProfileOpen(false)} />
      <AppBottomNav />
    </div>
  );
}
