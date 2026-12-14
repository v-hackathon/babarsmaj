'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ChevronDown,
  LayoutDashboard,
  LogIn,
  LogOut,
  Play,
  ShieldCheck,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { triggerWelcomeReplay } from '@/components/loading/welcome-session';
import { LOCALE_LABELS, SUPPORTED_LOCALES, SupportedLocale } from '@babar/config';
import { useApp } from '@/components/providers';
import { useAppMode } from '@/components/pwa/AppModeProvider';
import { isAdminUser } from '@/lib/rbac';
import { buildPrimaryNavGroups } from './navConfig';
import { BrandLogo } from '@/components/brand/BrandLogo';

export function MobileNavDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { locale, setLocale, dict, user, logout } = useApp();
  const { isAppMode } = useAppMode();
  const pathname = usePathname();
  const isAdmin = isAdminUser(user);
  const [expandedKey, setExpandedKey] = useState<string | null>('community');
  const prevPathnameRef = useRef(pathname);

  useEffect(() => {
    if (prevPathnameRef.current !== pathname) {
      prevPathnameRef.current = pathname;
      onClose();
    }
  }, [pathname, onClose]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const groups = buildPrimaryNavGroups(dict, Boolean(user));

  return (
    <div
      className={`${isAppMode ? '' : 'md:hidden '}fixed inset-0 z-50 flex justify-end bg-black/55 backdrop-blur-[1px]`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Mobile Navigation Drawer"
    >
      <div
        className="w-full max-w-sm h-full bg-white text-[#111D35] shadow-2xl flex flex-col overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Drawer Header */}
        <div className="bg-[#111D35] text-white px-4 py-3.5 border-b-2 border-[#D6AA48] flex items-center justify-between gap-3">
          <Link href="/" onClick={onClose} className="flex items-center gap-2.5 min-w-0">
            <BrandLogo variant="compact" />
            <div className="min-w-0">
              <div className="text-sm font-bold leading-tight truncate">{dict.brand.name}</div>
              <div className="text-[11px] text-[#D6AA48] truncate">{dict.brand.trustLabel}</div>
            </div>
          </Link>
          <button
            type="button"
            onClick={onClose}
            aria-label={dict.nav.closeMenu}
            className="h-10 w-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-white cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Language Selector Bar */}
        <div className="px-4 py-3 bg-[#F7F6F2] border-b border-[#e5dfd0] flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#475569]">Language</span>
          <div className="flex items-center gap-1 rounded-xl bg-white p-1 border border-[#e5dfd0]">
            {SUPPORTED_LOCALES.map((loc: SupportedLocale) => (
              <button
                key={loc}
                type="button"
                onClick={() => setLocale(loc)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  locale === loc
                    ? 'bg-[#111D35] text-[#D6AA48]'
                    : 'text-[#111D35] hover:bg-[#F7F6F2]'
                }`}
              >
                {LOCALE_LABELS[loc].native}
              </button>
            ))}
          </div>
        </div>

        {/* Scrollable Navigation Categories */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-2">
          {groups.map((group) => {
            const Icon = group.icon;
            // On mobile drawer, show all non-tablet-duplicate links cleanly inside More
            const subItems = group.children?.filter(
              (c) => group.key !== 'more' || !c.responsiveClass?.includes('lg:hidden'),
            );

            if (!subItems || subItems.length === 0) {
              const active = pathname === group.href;
              return (
                <Link
                  key={group.key}
                  href={group.href}
                  onClick={onClose}
                  className={`flex items-center gap-3 rounded-xl px-3.5 py-3 text-sm font-bold transition-colors ${
                    active
                      ? 'bg-[#111D35] text-[#D6AA48]'
                      : 'bg-[#F7F6F2] text-[#111D35] hover:bg-[#efeae0]'
                  }`}
                >
                  <Icon className="h-4 w-4 text-[#D6AA48] shrink-0" />
                  <span>{group.label}</span>
                </Link>
              );
            }

            const isExpanded = expandedKey === group.key;
            return (
              <div
                key={group.key}
                className="rounded-xl border border-[#e5dfd0] bg-white overflow-hidden"
              >
                <button
                  type="button"
                  aria-expanded={isExpanded}
                  onClick={() => setExpandedKey(isExpanded ? null : group.key)}
                  className="w-full flex items-center justify-between gap-3 px-3.5 py-3 text-sm font-bold text-[#111D35] hover:bg-[#F7F6F2] cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4 w-4 text-[#D6AA48] shrink-0" />
                    <span>{group.label}</span>
                  </span>
                  <ChevronDown
                    className={`h-4 w-4 text-[#475569] transition-transform duration-200 ${
                      isExpanded ? 'rotate-180 text-[#111D35]' : ''
                    }`}
                  />
                </button>
                {isExpanded && (
                  <div className="px-2 pb-2 pt-1 space-y-1 bg-[#F7F6F2]/60 border-t border-[#efeae0]">
                    {subItems.map((sub) => {
                      const SubIcon = sub.icon;
                      const active = pathname === sub.href;
                      return (
                        <Link
                          key={sub.href + sub.label}
                          href={sub.href}
                          onClick={onClose}
                          className={`flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                            active
                              ? 'bg-[#111D35] text-[#D6AA48] font-semibold'
                              : 'text-[#17243A] hover:bg-white'
                          }`}
                        >
                          <SubIcon className="h-4 w-4 text-[#D6AA48] shrink-0" />
                          <span>{sub.label}</span>
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Separated Member Portal & Admin Portal Footer Area */}
        <div className="p-4 border-t border-[#e5dfd0] bg-[#F7F6F2] space-y-2.5 pb-safe-bottom">
          <button
            type="button"
            onClick={() => {
              onClose();
              triggerWelcomeReplay();
            }}
            className="w-full flex items-center justify-center gap-2 min-h-[40px] rounded-xl border border-[#d6cfc0] bg-white px-3 text-xs font-semibold text-[#111D35] hover:border-[#D6AA48] transition-colors cursor-pointer"
          >
            <Play className="h-3.5 w-3.5 text-[#D6AA48]" />
            <span>{dict.welcomeIntro.replay}</span>
          </button>
          {user ? (
            <>
              <div className="flex items-center justify-between gap-2 px-1 pb-1">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-[#111D35] truncate">{user.fullName}</div>
                  <div className="text-[11px] text-[#475569] truncate">{user.email}</div>
                </div>
                <Link
                  href="/profile"
                  onClick={onClose}
                  className="text-xs font-semibold text-[#111D35] underline shrink-0"
                >
                  {dict.nav.myAccount}
                </Link>
              </div>

              <div className="grid grid-cols-1 gap-2">
                <Link
                  href="/dashboard"
                  onClick={onClose}
                  className="flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-white border border-[#d6cfc0] text-[#111D35] text-sm font-bold hover:border-[#D6AA48] transition-colors"
                >
                  <LayoutDashboard className="h-4 w-4 text-[#D6AA48]" />
                  {dict.nav.memberPortal}
                </Link>

                {isAdmin && (
                  <Link
                    href="/admin"
                    onClick={onClose}
                    className="flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-[#D6AA48] text-[#111D35] text-sm font-bold shadow-xs hover:bg-[#c89a38] transition-colors"
                  >
                    <ShieldCheck className="h-4 w-4 text-[#111D35]" />
                    {dict.nav.adminPortal}
                  </Link>
                )}

                <button
                  type="button"
                  onClick={() => {
                    logout();
                    onClose();
                  }}
                  className="flex items-center justify-center gap-2 min-h-[42px] rounded-xl text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                >
                  <LogOut className="h-4 w-4" />
                  {dict.nav.logout}
                </button>
              </div>
            </>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                href="/login"
                onClick={onClose}
                className="flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-white border border-[#d6cfc0] text-[#111D35] text-sm font-bold hover:border-[#D6AA48]"
              >
                <LogIn className="h-4 w-4 text-[#D6AA48]" />
                {dict.nav.login}
              </Link>
              <Link
                href="/register"
                onClick={onClose}
                className="flex items-center justify-center gap-2 min-h-[46px] rounded-xl bg-[#D6AA48] text-[#111D35] text-sm font-bold"
              >
                <UserPlus className="h-4 w-4" />
                {dict.nav.register}
              </Link>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
