'use client';

import React from 'react';
import Link from 'next/link';
import { Bell, Menu, UserCircle } from 'lucide-react';
import { useApp } from '@/components/providers';
import { BrandLogo } from '@/components/brand/BrandLogo';

export function MobileHeader({
  onOpenMenu,
  onOpenProfile,
}: {
  onOpenMenu: () => void;
  onOpenProfile: () => void;
}) {
  const { dict, user } = useApp();

  return (
    <div className="md:hidden sticky top-0 z-40 bg-[#111D35] text-white border-b-2 border-[#D6AA48]">
      <div className="px-3.5 py-2 flex items-center justify-between gap-2">
        <Link href="/" className="flex items-center gap-2.5 min-w-0">
          <BrandLogo variant="compact" />
          <div className="min-w-0">
            <div className="text-sm font-bold leading-tight truncate text-white">
              {dict.brand.name}
            </div>
            <div className="text-[10px] text-[#D6AA48] truncate">
              {dict.brand.trustLabel}
            </div>
          </div>
        </Link>

        <div className="flex items-center gap-1.5 shrink-0">
          {user && (
            <Link
              href="/notifications"
              className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#1a2949] text-[#F7F6F2] hover:text-[#D6AA48]"
              aria-label={dict.portal.notifications}
            >
              <Bell className="h-4 w-4" />
            </Link>
          )}

          <button
            type="button"
            onClick={onOpenProfile}
            className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#1a2949] text-[#D6AA48] cursor-pointer"
            aria-label={dict.mobile.tabProfile}
          >
            <UserCircle className="h-5 w-5" />
          </button>

          <button
            type="button"
            onClick={onOpenMenu}
            className="flex h-11 w-11 items-center justify-center rounded-lg bg-[#D6AA48] text-[#111D35] hover:bg-[#c89a38] cursor-pointer"
            aria-label={dict.nav.openMenu}
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
