'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Award,
  Briefcase,
  Calendar,
  CheckSquare,
  Heart,
  HeartHandshake,
  LayoutDashboard,
  LayoutTemplate,
  Settings,
  SlidersHorizontal,
  Users,
  X,
} from 'lucide-react';
import { AuthUserSummary, PERMISSIONS } from '@babar/shared-types';
import { hasAnyPermission } from '@/lib/rbac';
import { Card } from '@/components/ui/primitives';

export function AdminMobileNav({
  user,
  onOpenDrawer,
}: {
  user: AuthUserSummary;
  onOpenDrawer: () => void;
}) {
  const pathname = usePathname() || '/admin';
  const [tasksOpen, setTasksOpen] = useState(false);

  if (pathname === '/admin/onboarding' || pathname.startsWith('/admin/error/')) {
    return null;
  }

  const canMembers = hasAnyPermission(user, [
    PERMISSIONS.MEMBERS_READ,
    PERMISSIONS.MEMBERS_WRITE,
    PERMISSIONS.MEMBERS_VERIFY,
  ]);
  const approvalModules = [
    {
      label: 'Member Verification',
      href: '/admin/members',
      icon: Users,
      allowed: hasAnyPermission(user, [PERMISSIONS.MEMBERS_VERIFY, PERMISSIONS.MEMBERS_WRITE]),
    },
    {
      label: 'Matrimonial Moderation',
      href: '/admin/matrimonial',
      icon: Heart,
      allowed: hasAnyPermission(user, [PERMISSIONS.MATRIMONIAL_MODERATE, PERMISSIONS.MATRIMONIAL_READ]),
    },
    {
      label: 'Welfare Requests',
      href: '/admin/welfare',
      icon: HeartHandshake,
      allowed: hasAnyPermission(user, [PERMISSIONS.WELFARE_REVIEW, PERMISSIONS.WELFARE_APPROVE, PERMISSIONS.WELFARE_READ]),
    },
    {
      label: 'Jobs & Applications',
      href: '/admin/jobs',
      icon: Briefcase,
      allowed: hasAnyPermission(user, [PERMISSIONS.JOBS_MANAGE, PERMISSIONS.JOBS_APPLICATIONS_MANAGE]),
    },
    {
      label: 'Education & Scholarships',
      href: '/admin/education',
      icon: Award,
      allowed: hasAnyPermission(user, [PERMISSIONS.SCHOLARSHIPS_MANAGE, PERMISSIONS.STUDENTS_READ]),
    },
  ].filter((m) => m.allowed);

  const contentModules = [
    {
      href: '/admin/cms',
      label: 'Community CMS',
      allowed: hasAnyPermission(user, [PERMISSIONS.CMS_MANAGE, PERMISSIONS.ANNOUNCEMENTS_MANAGE]),
    },
    {
      href: '/admin/events',
      label: 'Events',
      allowed: hasAnyPermission(user, [PERMISSIONS.EVENTS_MANAGE, PERMISSIONS.CONVENTIONS_MANAGE]),
    },
  ].filter((m) => m.allowed);

  const canSettings = hasAnyPermission(user, [
    PERMISSIONS.SETTINGS_MANAGE,
    PERMISSIONS.PLATFORM_MANAGE,
  ]);

  const primaryContentHref = contentModules[0]?.href;

  return (
    <>
      <nav
        aria-label="Admin Mobile Bottom Navigation"
        data-testid="admin-mobile-bottom-nav"
        className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0F172A] text-white border-t-2 border-[#D6AD4B] shadow-[0_-6px_24px_rgba(15,23,42,0.35)] pb-safe-bottom"
      >
        <div className="flex items-stretch justify-around px-1 py-1">
          <Link
            href="/admin"
            data-testid="admin-bottom-overview"
            className="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 min-h-[52px] text-[11px] font-medium min-w-0"
          >
            <span
              className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                pathname === '/admin' ? 'bg-[#D6AD4B] text-[#0F172A]' : 'text-slate-200'
              }`}
            >
              <LayoutDashboard className="h-4 w-4 shrink-0" />
            </span>
            <span className={`truncate max-w-full ${pathname === '/admin' ? 'text-[#D6AD4B] font-bold' : 'text-slate-200'}`}>
              Overview
            </span>
          </Link>

          {canMembers && (
            <Link
              href="/admin/members"
              data-testid="admin-bottom-members"
              className="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 min-h-[52px] text-[11px] font-medium min-w-0"
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                  pathname.startsWith('/admin/members') ? 'bg-[#D6AD4B] text-[#0F172A]' : 'text-slate-200'
                }`}
              >
                <Users className="h-4 w-4 shrink-0" />
              </span>
              <span
                className={`truncate max-w-full ${
                  pathname.startsWith('/admin/members') ? 'text-[#D6AD4B] font-bold' : 'text-slate-200'
                }`}
              >
                Members
              </span>
            </Link>
          )}

          {approvalModules.length > 0 && (
            <button
              type="button"
              onClick={() => setTasksOpen(true)}
              data-testid="admin-bottom-queues"
              className="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 min-h-[52px] text-[11px] font-medium text-slate-200 cursor-pointer min-w-0"
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                  ['/admin/matrimonial', '/admin/welfare', '/admin/jobs', '/admin/education'].some((p) =>
                    pathname.startsWith(p),
                  )
                    ? 'bg-[#D6AD4B] text-[#0F172A]'
                    : 'text-slate-200'
                }`}
              >
                <CheckSquare className="h-4 w-4 shrink-0" />
              </span>
              <span className="truncate max-w-full">Queues</span>
            </button>
          )}

          {primaryContentHref && (
            <Link
              href={primaryContentHref}
              data-testid="admin-bottom-content"
              className="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 min-h-[52px] text-[11px] font-medium min-w-0"
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                  pathname.startsWith('/admin/cms') || pathname.startsWith('/admin/events')
                    ? 'bg-[#D6AD4B] text-[#0F172A]'
                    : 'text-slate-200'
                }`}
              >
                {primaryContentHref === '/admin/events' ? (
                  <Calendar className="h-4 w-4 shrink-0" />
                ) : (
                  <LayoutTemplate className="h-4 w-4 shrink-0" />
                )}
              </span>
              <span
                className={`truncate max-w-full ${
                  pathname.startsWith('/admin/cms') || pathname.startsWith('/admin/events')
                    ? 'text-[#D6AD4B] font-bold'
                    : 'text-slate-200'
                }`}
              >
                Content
              </span>
            </Link>
          )}

          {canSettings ? (
            <Link
              href="/admin/settings"
              data-testid="admin-bottom-settings"
              className="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 min-h-[52px] text-[11px] font-medium min-w-0"
            >
              <span
                className={`flex h-7 w-11 items-center justify-center rounded-full transition-colors ${
                  pathname.startsWith('/admin/settings') ? 'bg-[#D6AD4B] text-[#0F172A]' : 'text-slate-200'
                }`}
              >
                <Settings className="h-4 w-4 shrink-0" />
              </span>
              <span
                className={`truncate max-w-full ${
                  pathname.startsWith('/admin/settings') ? 'text-[#D6AD4B] font-bold' : 'text-slate-200'
                }`}
              >
                Settings
              </span>
            </Link>
          ) : (
            <button
              type="button"
              onClick={onOpenDrawer}
              data-testid="admin-bottom-modules"
              className="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 min-h-[52px] text-[11px] font-medium text-slate-200 cursor-pointer min-w-0"
            >
              <span className="flex h-7 w-11 items-center justify-center rounded-full text-slate-200">
                <SlidersHorizontal className="h-4 w-4 shrink-0" />
              </span>
              <span className="truncate max-w-full">Modules</span>
            </button>
          )}
        </div>
      </nav>

      {tasksOpen && (
        <div
          className="md:hidden fixed inset-0 z-50 flex items-end bg-black/55 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-label="Permitted Admin Queues"
          onClick={() => setTasksOpen(false)}
        >
          <Card
            className="w-full rounded-b-none rounded-t-2xl border-t-2 border-[#D6AD4B] bg-white p-4 pb-safe-bottom space-y-3 animate-sheet-up"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#efeae0] pb-2.5">
              <div>
                <h2 className="text-base font-bold text-[#101D38]">Pending Queues &amp; Operations</h2>
                <p className="text-xs text-[#475569]">Scoped strictly to your assigned permissions</p>
              </div>
              <button
                type="button"
                onClick={() => setTasksOpen(false)}
                aria-label="Close"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[#F7F6F1] text-[#101D38]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-2 pb-2">
              {approvalModules.map((mod) => {
                const Icon = mod.icon;
                return (
                  <Link
                    key={mod.href}
                    href={mod.href}
                    onClick={() => setTasksOpen(false)}
                    className="flex min-h-[48px] items-center gap-3 rounded-xl border border-[#e5dfd0] bg-[#F7F6F1]/70 px-4 py-2.5 text-sm font-bold text-[#101D38]"
                  >
                    <Icon className="h-5 w-5 text-[#23785B] shrink-0" />
                    <span>{mod.label}</span>
                  </Link>
                );
              })}
            </div>
          </Card>
        </div>
      )}
    </>
  );
}
