'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Building2, Calendar, Home, UserCircle, Users } from 'lucide-react';
import { useApp } from '@/components/providers';
import { useAppMode } from '@/components/pwa/AppModeProvider';

export function AppBottomNav() {
  const pathname = usePathname() || '/';
  const { user } = useApp();
  const { isAppMode } = useAppMode();

  if (!isAppMode) return null;

  // Never render public bottom nav inside the enterprise Admin Portal or error/maintenance screens
  if (
    pathname.startsWith('/admin') ||
    pathname.startsWith('/error') ||
    pathname === '/maintenance'
  ) {
    return null;
  }

  const profileHref = user ? '/dashboard' : '/login';

  const tabs = [
    {
      key: 'home',
      label: 'Home',
      href: '/',
      icon: Home,
      active: pathname === '/',
    },
    {
      key: 'community',
      label: 'Community',
      href: '/members-directory',
      icon: Users,
      active: [
        '/members-directory',
        '/about',
        '/leadership',
        '/news',
        '/jobs',
        '/careers',
        '/welfare',
        '/blood-donors',
        '/scholarships',
        '/students-education',
        '/matrimonial-info',
        '/gallery',
        '/contact',
        '/faq',
      ].some((p) => pathname === p || pathname.startsWith(`${p}/`)),
    },
    {
      key: 'directory',
      label: 'Directory',
      href: '/community-directory',
      icon: Building2,
      active:
        pathname === '/community-directory' ||
        pathname.startsWith('/community-directory/'),
    },
    {
      key: 'events',
      label: 'Events',
      href: '/events',
      icon: Calendar,
      active: ['/events', '/live', '/students-convention'].some(
        (p) => pathname === p || pathname.startsWith(`${p}/`),
      ),
    },
    {
      key: 'profile',
      label: 'Profile',
      href: profileHref,
      icon: UserCircle,
      active: [
        '/dashboard',
        '/profile',
        '/family',
        '/notifications',
        '/account',
        '/matrimonial',
        '/scholarships-portal',
        '/welfare-portal',
        '/blood-donors-portal',
        '/conventions',
        '/donations-portal',
        '/login',
        '/register',
        '/forgot-password',
      ].some((p) => pathname === p || pathname.startsWith(`${p}/`)),
    },
  ];

  return (
    <nav
      aria-label="App Bottom Navigation"
      data-testid="app-bottom-nav"
      className="fixed bottom-0 inset-x-0 z-40 bg-[#101E38] text-white border-t-2 border-[#D6AD4B] shadow-[0_-6px_24px_rgba(16,30,56,0.28)] pb-safe-bottom"
    >
      <div className="mx-auto max-w-2xl flex items-stretch justify-around px-1 py-1">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <Link
              key={tab.key}
              href={tab.href}
              aria-current={tab.active ? 'page' : undefined}
              className="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-medium transition-colors min-w-0"
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                  tab.active
                    ? 'bg-[#D6AD4B] text-[#101E38]'
                    : 'text-white/80 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
              </span>
              <span
                className={`truncate max-w-full ${
                  tab.active ? 'text-[#D6AD4B] font-bold' : 'text-slate-200'
                }`}
              >
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
