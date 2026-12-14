'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Bell,
  ChevronDown,
  LogOut,
  Play,
  Settings,
  ShieldCheck,
  User,
  UserCircle,
} from 'lucide-react';
import { triggerWelcomeReplay } from '@/components/loading/welcome-session';
import { useQuery } from '@tanstack/react-query';
import { CmsNavigationConfig } from '@babar/shared-types';
import { apiFetch } from '@/lib/api';
import { sanitizeSafeHref } from '@/lib/sanitize';
import { LOCALE_LABELS, SUPPORTED_LOCALES, SupportedLocale } from '@babar/config';
import { useApp } from '@/components/providers';
import { useAppMode } from '@/components/pwa/AppModeProvider';
import { isAdminUser } from '@/lib/rbac';
import { buildPrimaryNavGroups, NavGroup } from './navConfig';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { MobileHeader } from './MobileHeader';
import { MobileNavDrawer } from './MobileNavDrawer';
import { AppHeader } from './AppHeader';
import { AppBottomNav, OPEN_SERVICES_SHEET_EVENT } from './AppBottomNav';
import { ServicesBottomSheet } from './ServicesBottomSheet';
import { ProfileBottomSheet } from './ProfileBottomSheet';

export function SiteHeader({
  announcementText,
  initialSiteConfig,
}: {
  announcementText?: string;
  initialSiteConfig?: { navigation?: CmsNavigationConfig };
}) {
  const { locale, setLocale, dict, user, logout } = useApp();
  const { isAppMode } = useAppMode();
  const pathname = usePathname();
  const [servicesSheetOpen, setServicesSheetOpen] = useState(false);
  const [profileSheetOpen, setProfileSheetOpen] = useState(false);
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [accountOpen, setAccountOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  const navRef = useRef<HTMLElement>(null);
  const accountRef = useRef<HTMLDivElement>(null);
  const hoverOpenedRef = useRef<{ key: string; at: number } | null>(null);

  const isAdmin = isAdminUser(user);

  const { data: siteConfig } = useQuery({
    queryKey: ['site-config'],
    queryFn: () => apiFetch<{ navigation?: CmsNavigationConfig }>('/cms/site-config'),
    initialData: initialSiteConfig,
    staleTime: 60_000,
  });
  const navCfg = siteConfig?.navigation;
  const showTopStrip = navCfg ? navCfg.showTopAnnouncementBar : true;
  const isDefaultNavAnnouncement =
    !navCfg?.topAnnouncementText ||
    navCfg.topAnnouncementText.trim() === 'One Community. One Family. One Digital Platform.';
  const resolvedTopText =
    announcementText || (isDefaultNavAnnouncement ? dict.brand.tagline : navCfg!.topAnnouncementText);

  const closeAllMenus = useCallback(() => {
    setOpenDropdown(null);
    setAccountOpen(false);
  }, []);

  useEffect(() => {
    const onOpenServices = () => {
      setMobileDrawerOpen(false);
      setProfileSheetOpen(false);
      setServicesSheetOpen(true);
    };
    window.addEventListener(OPEN_SERVICES_SHEET_EVENT, onOpenServices);
    return () => window.removeEventListener(OPEN_SERVICES_SHEET_EVENT, onOpenServices);
  }, []);

  const closeMobileDrawer = useCallback(() => {
    setMobileDrawerOpen(false);
  }, []);

  useEffect(() => {
    closeAllMenus();
    setMobileDrawerOpen(false);
  }, [pathname, closeAllMenus]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    function handleOutside(e: MouseEvent) {
      const target = e.target as Node;
      if (navRef.current && !navRef.current.contains(target)) {
        setOpenDropdown(null);
      }
      if (accountRef.current && !accountRef.current.contains(target)) {
        setAccountOpen(false);
      }
    }
    function handleEscape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        closeAllMenus();
      }
    }
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [closeAllMenus]);

  const navItems: NavGroup[] = buildPrimaryNavGroups(dict, Boolean(user));
  const extraLinks = (navCfg?.customLinks || []).filter((l) => l.visible && l.label && l.href);
  if (extraLinks.length > 0) {
    const moreIdx = navItems.findIndex((g) => g.key === 'more');
    const customNavChildren = extraLinks.map((l) => ({
      href: l.href,
      label: l.label,
      icon: Settings,
    }));
    if (moreIdx >= 0 && navItems[moreIdx].children) {
      navItems[moreIdx] = {
        ...navItems[moreIdx],
        children: [...navItems[moreIdx].children!, ...customNavChildren],
      };
    }
  }

  function cleanPath(href: string) {
    return href.split('#')[0].split('?')[0];
  }

  function isItemActive(item: NavGroup) {
    if (item.href === '/') return pathname === '/';
    if (item.children) {
      return item.children.some((c) => {
        const p = cleanPath(c.href);
        return p && (pathname === p || pathname.startsWith(p + '/'));
      });
    }
    const p = cleanPath(item.href);
    return p ? pathname === p || pathname.startsWith(p + '/') : false;
  }

  if (isAppMode) {
    return (
      <>
        <AppHeader
          onOpenMenu={() => {
            setServicesSheetOpen(false);
            setProfileSheetOpen(false);
            setMobileDrawerOpen(true);
          }}
          onOpenProfile={() => {
            setMobileDrawerOpen(false);
            setServicesSheetOpen(false);
            setProfileSheetOpen(true);
          }}
        />
        <MobileNavDrawer open={mobileDrawerOpen} onClose={closeMobileDrawer} />
        <ServicesBottomSheet
          open={servicesSheetOpen}
          onClose={() => setServicesSheetOpen(false)}
        />
        <ProfileBottomSheet
          open={profileSheetOpen}
          onClose={() => setProfileSheetOpen(false)}
        />
        <AppBottomNav />
      </>
    );
  }

  return (
    <>
      <MobileHeader
        onOpenMenu={() => {
          setServicesSheetOpen(false);
          setProfileSheetOpen(false);
          setMobileDrawerOpen(true);
        }}
        onOpenProfile={() => {
          setMobileDrawerOpen(false);
          setServicesSheetOpen(false);
          setProfileSheetOpen(true);
        }}
      />

      {/* Desktop & Tablet Sticky Header (>=768px) */}
      <header
        className={`hidden md:block sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-[#e5dfd0] transition-shadow duration-200 ${
          scrolled ? 'shadow-md' : 'shadow-none'
        }`}
      >
        {/* Slim Top Announcement & Language Selector Strip */}
        {showTopStrip && (
          <div className="bg-[#101E38] text-white text-xs py-1.5 px-4 border-b border-[#D6AD4B]/30">
            <div className="mx-auto max-w-[1440px] flex items-center justify-between gap-4">
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="inline-block h-2 w-2 rounded-full bg-[#D6AD4B] shrink-0" />
                <span className="truncate font-medium text-[#F7F6F1] text-[11px] sm:text-xs">
                  {resolvedTopText}
                </span>
                <Link
                  href="/news"
                  className="hidden lg:inline-flex items-center gap-1 rounded-full bg-[#172744] border border-[#D6AD4B]/40 px-2 py-0.5 text-[10px] font-semibold text-[#F6CA6E] hover:bg-[#D6AD4B] hover:text-[#101E38] transition-colors shrink-0"
                >
                  {dict.nav.news} →
                </Link>
              </div>

              <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Language switcher">
                {SUPPORTED_LOCALES.map((loc: SupportedLocale) => (
                  <button
                    key={loc}
                    type="button"
                    onClick={() => setLocale(loc)}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold cursor-pointer transition-colors ${
                      locale === loc
                        ? 'bg-[#D6AD4B] text-[#101E38]'
                        : 'text-[#F7F6F1]/90 hover:text-white hover:bg-[#1b2c4e]'
                    }`}
                  >
                    {LOCALE_LABELS[loc].native}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Main Navigation Row */}
        <div className="mx-auto max-w-[1440px] px-4 lg:px-6 h-16 flex items-center justify-between gap-3">
          {/* LEFT: Babar Samaj Brand Identity */}
          <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
            <BrandLogo
              variant="navbar"
              className="group-hover:scale-[1.03]"
            />
            <div className="hidden sm:block">
              <div className="text-sm lg:text-[15px] font-bold text-[#111D35] leading-tight whitespace-nowrap">
                {dict.brand.name}
              </div>
              <div className="text-[10px] font-semibold tracking-wide text-[#475569] whitespace-nowrap">
                {dict.brand.trustLabel}
              </div>
            </div>
          </Link>

          {/* CENTER: 6 Unified Navigation Menus */}
          <nav
            ref={navRef}
            aria-label="Primary Navigation"
            className="flex items-center justify-center gap-0.5 lg:gap-1 xl:gap-1.5 min-w-0"
          >
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = isItemActive(item);
              const isOpen = openDropdown === item.key;

              if (item.children) {
                return (
                  <div
                    key={item.key}
                    className={`relative shrink-0 ${item.responsiveClass || 'inline-flex'}`}
                    onMouseEnter={() => {
                      if (openDropdown !== item.key) {
                        hoverOpenedRef.current = { key: item.key, at: Date.now() };
                      }
                      setOpenDropdown(item.key);
                    }}
                    onMouseLeave={() => {
                      hoverOpenedRef.current = null;
                      setOpenDropdown((cur) => (cur === item.key ? null : cur));
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        const recentHover =
                          hoverOpenedRef.current?.key === item.key &&
                          Date.now() - hoverOpenedRef.current.at < 350;
                        if (isOpen && recentHover) {
                          hoverOpenedRef.current = null;
                          return;
                        }
                        hoverOpenedRef.current = null;
                        setOpenDropdown(isOpen ? null : item.key);
                      }}
                      aria-expanded={isOpen}
                      className={`inline-flex items-center gap-1.5 h-10 px-2.5 xl:px-3 rounded-lg text-xs xl:text-[13px] font-semibold transition-all whitespace-nowrap cursor-pointer ${
                        active
                          ? 'bg-[#F7F6F2] text-[#111D35] border-b-2 border-[#D6AA48]'
                          : 'text-[#17243A] hover:bg-[#F7F6F2] hover:text-[#111D35]'
                      }`}
                    >
                      <span>{item.label}</span>
                      <ChevronDown
                        className={`h-3.5 w-3.5 text-[#475569] transition-transform duration-150 ${
                          isOpen ? 'rotate-180 text-[#111D35]' : ''
                        }`}
                      />
                    </button>

                    {isOpen && (
                      <div
                        className={`absolute top-full pt-1.5 z-50 w-60 ${
                          item.key === 'more' || item.key === 'events' ? 'right-0' : 'left-0'
                        }`}
                      >
                        <div className="rounded-2xl bg-white border border-[#e5dfd0] shadow-[0_18px_40px_-15px_rgba(17,29,53,0.2)] p-2 space-y-0.5 transition-all duration-150">
                          {item.children.map((sub) => {
                            const SubIcon = sub.icon;
                            const subActive =
                              pathname === sub.href || pathname.startsWith(sub.href + '/');
                            return (
                              <Link
                                key={sub.href + sub.label}
                                href={sanitizeSafeHref(sub.href, '/')}
                                onClick={() => setOpenDropdown(null)}
                                className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-medium transition-colors ${
                                  sub.responsiveClass || ''
                                } ${
                                  subActive
                                    ? 'bg-[#111D35] text-[#D6AA48] font-semibold'
                                    : 'text-[#17243A] hover:bg-[#F7F6F2] hover:text-[#111D35]'
                                }`}
                              >
                                <span
                                  className={`flex h-6 w-6 items-center justify-center rounded-lg shrink-0 ${
                                    subActive
                                      ? 'bg-white/10 text-[#D6AA48]'
                                      : 'bg-[#F7F6F2] text-[#111D35]'
                                  }`}
                                >
                                  <SubIcon className="h-3.5 w-3.5" />
                                </span>
                                <span className="truncate">{sub.label}</span>
                              </Link>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              }

              return (
                <Link
                  key={item.key}
                  href={sanitizeSafeHref(item.href, '/')}
                  className={`${
                    item.responsiveClass || 'inline-flex'
                  } items-center gap-1.5 h-10 shrink-0 px-2.5 xl:px-3 rounded-lg text-xs xl:text-[13px] font-semibold transition-all whitespace-nowrap ${
                    active
                      ? 'bg-[#F7F6F2] text-[#111D35] border-b-2 border-[#D6AA48]'
                      : 'text-[#17243A] hover:bg-[#F7F6F2] hover:text-[#111D35]'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 text-[#D6AA48] hidden xl:inline shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>

          {/* RIGHT: Distinct Member Portal, Admin Portal & Profile / Login Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {user ? (
              <>
                <Link
                  href="/dashboard"
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white border border-[#d6cfc0] text-[#111D35] text-xs font-semibold hover:border-[#D6AA48] hover:bg-[#F7F6F2] transition-colors whitespace-nowrap"
                >
                  <User className="h-3.5 w-3.5 text-[#D6AA48] shrink-0" />
                  <span className="hidden xl:inline">{dict.nav.memberPortal}</span>
                </Link>

                {isAdmin && (
                  <Link
                    href="/admin"
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-[#D6AA48] text-[#111D35] text-xs font-bold hover:bg-[#c89a38] shadow-xs transition-colors whitespace-nowrap"
                  >
                    <ShieldCheck className="h-3.5 w-3.5 text-[#111D35] shrink-0" />
                    <span className="hidden xl:inline">{dict.nav.adminPortal}</span>
                  </Link>
                )}

                <div ref={accountRef} className="relative">
                  <button
                    type="button"
                    onClick={() => setAccountOpen((v) => !v)}
                    aria-expanded={accountOpen}
                    aria-label={dict.nav.myAccount}
                    className="inline-flex items-center justify-center h-9 w-9 rounded-lg border border-[#e5dfd0] bg-[#F7F6F2] text-[#111D35] hover:border-[#D6AA48] transition-colors cursor-pointer"
                  >
                    <UserCircle className="h-4 w-4" />
                  </button>

                  {accountOpen && (
                    <div className="absolute right-0 top-full pt-1.5 z-50 w-56">
                      <div className="rounded-2xl bg-white border border-[#e5dfd0] shadow-[0_18px_40px_-15px_rgba(17,29,53,0.2)] p-2 space-y-1 text-xs">
                        <div className="px-3 py-2 border-b border-[#efeae0]">
                          <div className="font-bold text-[#111D35] truncate">{user.fullName}</div>
                          <div className="text-[11px] text-[#475569] truncate">{user.email}</div>
                        </div>
                        <Link
                          href="/profile"
                          onClick={() => setAccountOpen(false)}
                          className="flex items-center gap-2 rounded-xl px-3 py-2 text-[#17243A] hover:bg-[#F7F6F2]"
                        >
                          <User className="h-3.5 w-3.5 text-[#D6AA48]" />
                          {dict.portal.myProfile}
                        </Link>
                        <Link
                          href="/notifications"
                          onClick={() => setAccountOpen(false)}
                          className="flex items-center gap-2 rounded-xl px-3 py-2 text-[#17243A] hover:bg-[#F7F6F2]"
                        >
                          <Bell className="h-3.5 w-3.5 text-[#D6AA48]" />
                          {dict.portal.notifications}
                        </Link>
                        <Link
                          href="/account/security"
                          onClick={() => setAccountOpen(false)}
                          className="flex items-center gap-2 rounded-xl px-3 py-2 text-[#17243A] hover:bg-[#F7F6F2]"
                        >
                          <Settings className="h-3.5 w-3.5 text-[#D6AA48]" />
                          {dict.portal.security}
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setAccountOpen(false);
                            triggerWelcomeReplay();
                          }}
                          className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-[#17243A] hover:bg-[#F7F6F2] cursor-pointer text-left"
                        >
                          <Play className="h-3.5 w-3.5 text-[#D6AA48]" />
                          {dict.welcomeIntro.replay}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setAccountOpen(false);
                            logout();
                          }}
                          className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-red-700 hover:bg-red-50 font-semibold cursor-pointer"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          {dict.nav.logout}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <Link
                  href="/login"
                  className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg bg-white border border-[#d6cfc0] text-[#111D35] text-xs font-semibold hover:border-[#D6AA48] hover:bg-[#F7F6F2] transition-colors whitespace-nowrap"
                >
                  <User className="h-3.5 w-3.5 text-[#D6AA48] shrink-0" />
                  <span>{dict.nav.login}</span>
                </Link>
                <Link
                  href="/register"
                  className="inline-flex items-center justify-center h-9 px-3.5 rounded-lg bg-[#D6AA48] text-[#111D35] text-xs font-bold hover:bg-[#c89a38] transition-colors whitespace-nowrap"
                >
                  {dict.nav.register}
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <MobileNavDrawer
        open={mobileDrawerOpen}
        onClose={closeMobileDrawer}
      />

      <ServicesBottomSheet
        open={servicesSheetOpen}
        onClose={() => setServicesSheetOpen(false)}
      />

      <ProfileBottomSheet
        open={profileSheetOpen}
        onClose={() => setProfileSheetOpen(false)}
      />

      <AppBottomNav />
    </>
  );
}
