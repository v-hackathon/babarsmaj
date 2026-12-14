'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { BookOpen, Calendar, Compass, Home, UserCircle } from 'lucide-react';
import { useApp } from '@/components/providers';
import { useAppMode } from '@/components/pwa/AppModeProvider';

export const OPEN_SERVICES_SHEET_EVENT = 'bc:open-services-sheet';

export function AppBottomNav() {
  const pathname = usePathname() || '/';
  const { user, dict } = useApp();
  const { isAppMode } = useAppMode();

  // Hide bottom nav on Admin Portal (which has its own dedicated Admin navigation),
  // auth/onboarding flows, or error/maintenance pages
  if (
    pathname.startsWith('/admin') ||
    pathname.startsWith('/onboarding') ||
    pathname.startsWith('/error') ||
    pathname === '/maintenance' ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname === '/forgot-password'
  ) {
    return null;
  }

  const profileHref = user ? '/profile' : '/login';
  const communityHref = user ? '/dashboard' : '/community-directory';

  const items = [
    {
      key: 'home',
      label: dict.mobile.tabHome,
      href: '/',
      icon: Home,
      active: pathname === '/',
    },
    {
      key: 'community',
      label: dict.mobile.tabCommunity,
      href: communityHref,
      icon: Compass,
      active: [
        '/dashboard',
        '/community-directory',
        '/about',
        '/leadership',
        '/news',
        '/jobs',
        '/careers',
        '/welfare',
        '/welfare-portal',
        '/blood-donors',
        '/blood-donors-portal',
        '/scholarships',
        '/scholarships-portal',
        '/students-education',
        '/matrimonial',
        '/matrimonial-info',
        '/gallery',
      ].some((p) => pathname === p || pathname.startsWith(`${p}/`)),
    },
    {
      key: 'directory',
      label: dict.mobile.tabDirectory,
      href: '/members-directory',
      icon: BookOpen,
      active: pathname === '/members-directory' || pathname.startsWith('/members-directory/'),
    },
    {
      key: 'events',
      label: dict.nav.events,
      href: '/events',
      icon: Calendar,
      active: ['/events', '/live', '/students-convention', '/conventions'].some(
        (p) => pathname === p || pathname.startsWith(`${p}/`),
      ),
    },
    {
      key: 'profile',
      label: dict.mobile.tabProfile,
      href: profileHref,
      icon: UserCircle,
      active: ['/profile', '/family', '/notifications', '/account', '/donations-portal'].some(
        (p) => pathname === p || pathname.startsWith(`${p}/`),
      ),
    },
  ];

  // Show universally on mobile screens (<768px) and on larger screens in installed/APK app mode
  const visibilityClass = isAppMode ? 'block' : 'md:hidden';

  return (
    <nav
      aria-label="App Bottom Navigation"
      data-testid="app-bottom-nav"
      className={`${visibilityClass} fixed bottom-0 inset-x-0 z-40 bg-[#101D38] text-white border-t-2 border-[#D6AD4B] shadow-[0_-6px_24px_rgba(16,29,56,0.28)] pb-safe-bottom`}
    >
      <div className="mx-auto max-w-2xl flex items-stretch justify-around px-1 py-1">
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.key}
              href={item.href}
              data-testid={`bottom-nav-${item.key}`}
              aria-current={item.active ? 'page' : undefined}
              className="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 min-h-[52px] text-[11px] font-medium transition-colors min-w-0"
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition-all duration-150 ${
                  item.active
                    ? 'bg-[#D6AD4B] text-[#101D38] shadow-xs'
                    : 'text-white/85 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
              </span>
              <span
                className={`truncate max-w-full ${
                  item.active ? 'text-[#D6AD4B] font-bold' : 'text-slate-200'
                }`}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
