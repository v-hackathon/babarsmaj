'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Bell, Menu, UserCircle } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { useAppMode } from '@/components/pwa/AppModeProvider';
import { BrandLogo } from '@/components/brand/BrandLogo';

const ROOT_TAB_PATHS = new Set([
  '/',
  '/members-directory',
  '/community-directory',
  '/events',
  '/dashboard',
  '/login',
]);

export function AppHeader({
  onOpenMenu,
  onOpenProfile,
  titleOverride,
}: {
  onOpenMenu: () => void;
  onOpenProfile: () => void;
  titleOverride?: string;
}) {
  const pathname = usePathname() || '/';
  const { dict, user } = useApp();
  const { appVersion, handleBackNavigation } = useAppMode();

  const { data: notifRes } = useQuery<{ unreadCount?: number }>({
    queryKey: ['app-header-unread'],
    queryFn: () => apiFetch('/notifications'),
    enabled: Boolean(user),
    staleTime: 60_000,
    retry: 0,
  });
  const unreadCount = notifRes?.unreadCount ?? 0;

  const showBack = !ROOT_TAB_PATHS.has(pathname);

  return (
    <header
      aria-label="App Navigation Header"
      className="sticky top-0 z-40 bg-[#101E38] text-white border-b-2 border-[#D6AD4B] shadow-md"
    >
      <div className="mx-auto max-w-5xl px-3.5 h-14 flex items-center justify-between gap-2">
        {/* Left: Back arrow (sub-pages) + Logo + Community title */}
        <div className="flex items-center gap-2 min-w-0">
          {showBack && (
            <button
              type="button"
              onClick={() => handleBackNavigation('/')}
              aria-label="Go back"
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/10 hover:bg-white/20 text-[#D6AD4B] cursor-pointer shrink-0 transition-colors"
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}

          <Link href="/" className="flex items-center gap-2 min-w-0">
            <BrandLogo variant="compact" priority />
            <div className="min-w-0">
              <div className="text-sm font-bold leading-tight truncate text-white">
                {titleOverride || dict.brand.name}
              </div>
              <div className="text-[10px] font-medium text-[#D6AD4B] truncate">
                App v{appVersion} • Official
              </div>
            </div>
          </Link>
        </div>

        {/* Right: Notifications, Profile, More/Menu */}
        <div className="flex items-center gap-1.5 shrink-0">
          <Link
            href={user ? '/notifications' : '/login'}
            aria-label={dict.portal.notifications}
            className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-[#172744] text-white hover:text-[#D6AD4B] transition-colors"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full bg-[#D6AD4B] text-[#101E38] text-[9px] font-bold">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </Link>

          <button
            type="button"
            onClick={onOpenProfile}
            aria-label={dict.mobile.tabProfile}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#172744] text-[#D6AD4B] hover:bg-[#1e3358] cursor-pointer transition-colors"
          >
            <UserCircle className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={onOpenMenu}
            aria-label={dict.nav.openMenu}
            className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#D6AD4B] text-[#101E38] hover:bg-[#c59b38] cursor-pointer transition-colors"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </div>
    </header>
  );
}
