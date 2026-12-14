'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import {
  Bell,
  FileCheck,
  IndianRupee,
  Info,
  LayoutDashboard,
  LogIn,
  LogOut,
  Play,
  Settings,
  ShieldCheck,
  User,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { triggerWelcomeReplay } from '@/components/loading/welcome-session';
import { useApp } from '@/components/providers';
import { useAppMode } from '@/components/pwa/AppModeProvider';
import { isAdminUser } from '@/lib/rbac';

export function ProfileBottomSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { dict, user, logout } = useApp();
  const { isAppMode } = useAppMode();
  const isAdmin = isAdminUser(user);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const memberLinks = [
    { href: '/dashboard', label: dict.nav.memberPortal, icon: LayoutDashboard },
    { href: '/profile', label: dict.portal.myProfile, icon: User },
    { href: '/family', label: dict.portal.myFamily, icon: Users },
    { href: '/jobs?tab=applications', label: dict.jobs.myApplications, icon: FileCheck },
    { href: '/matrimonial/interests', label: dict.matrimonialShell.interests, icon: Users },
    { href: '/donations-portal', label: dict.portal.donations, icon: IndianRupee },
    { href: '/notifications', label: dict.portal.notifications, icon: Bell },
    { href: '/account/security', label: dict.portal.security, icon: Settings },
  ];

  const visitorLinks = [
    { href: '/login', label: dict.nav.login, icon: LogIn },
    { href: '/register', label: dict.nav.register, icon: UserPlus },
    { href: '/about', label: dict.mobile.aboutMembership, icon: Info },
  ];

  return (
    <div
      className={`fixed inset-0 z-50 ${isAppMode ? '' : 'md:hidden '}flex items-end bg-black/50 backdrop-blur-[1px]`}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={dict.mobile.profileTitle}
    >
      <div
        className="w-full max-h-[80vh] overflow-y-auto rounded-t-2xl bg-white border-t-2 border-[#D6A84B] p-4 pb-safe-bottom animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-[#d6cfc0]" />
        <div className="flex items-start justify-between gap-3 pb-3 border-b border-[#efeae0]">
          <div>
            <h2 className="text-lg font-bold text-[#101D35]">
              {user ? user.fullName : dict.mobile.visitorTitle}
            </h2>
            <p className="text-xs text-[#475569]">
              {user
                ? `${dict.portal.memberId}: ${user.memberNumber || 'PENDING'} • ${user.verificationStatus || 'PENDING'}`
                : dict.mobile.visitorSubtitle}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-[#F7F6F2] text-[#101D35] cursor-pointer"
            aria-label={dict.mobile.close}
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="mt-3 space-y-2 pb-4">
          {user ? (
            <>
              {memberLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    className="flex items-center gap-3 rounded-xl border border-[#e5dfd0] bg-[#F7F6F2]/60 px-4 py-3 text-sm font-semibold text-[#101D35] active:bg-[#efeae0]"
                  >
                    <Icon className="h-5 w-5 text-[#172744]" />
                    <span>{item.label}</span>
                  </Link>
                );
              })}

              {isAdmin && (
                <Link
                  href="/admin"
                  onClick={onClose}
                  className="flex items-center gap-3 rounded-xl bg-[#101D35] px-4 py-3 text-sm font-semibold text-[#D6A84B]"
                >
                  <ShieldCheck className="h-5 w-5" />
                  <span>{dict.nav.admin}</span>
                </Link>
              )}

              <button
                type="button"
                onClick={async () => {
                  await logout();
                  onClose();
                }}
                className="w-full flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-semibold text-red-800 cursor-pointer"
              >
                <LogOut className="h-5 w-5" />
                <span>{dict.nav.logout}</span>
              </button>
            </>
          ) : (
            visitorLinks.map((item) => {
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={onClose}
                  className="flex items-center gap-3 rounded-xl border border-[#e5dfd0] bg-[#F7F6F2]/60 px-4 py-3.5 text-sm font-semibold text-[#101D35] active:bg-[#efeae0]"
                >
                  <Icon className="h-5 w-5 text-[#28745B]" />
                  <span>{item.label}</span>
                </Link>
              );
            })
          )}

          <button
            type="button"
            onClick={() => {
              onClose();
              triggerWelcomeReplay();
            }}
            className="w-full flex items-center gap-3 rounded-xl border border-[#e5dfd0] bg-[#F7F6F2]/60 px-4 py-3 text-sm font-semibold text-[#101D35] active:bg-[#efeae0] cursor-pointer"
          >
            <Play className="h-5 w-5 text-[#D6AD4B]" />
            <span>{dict.welcomeIntro.replay}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
