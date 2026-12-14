'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Menu } from 'lucide-react';
import { useApp } from '@/components/providers';
import { isAdminUser } from '@/lib/rbac';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { AdminErrorView } from '@/components/errors/AdminErrorView';
import { ERROR_CATALOG } from '@/lib/error-catalog';
import { AdminSidebar } from '@/components/admin/layout/AdminSidebar';
import { MobileNavigation } from '@/components/admin/layout/MobileNavigation';
import { AdminHeader } from '@/components/admin/layout/AdminHeader';
import { AdminMobileNav } from '@/components/admin/layout/AdminMobileNav';
import { resolveAdminRouteMeta } from '@/components/admin/layout/admin-navigation';

const SIDEBAR_STORAGE_KEY = 'bc_admin_sidebar_collapsed';

function SearchParamsObserver({ onChange }: { onChange: (qs: string) => void }) {
  const sp = useSearchParams();
  const str = sp.toString();

  useEffect(() => {
    onChange(str);
  }, [str, onChange]);

  return null;
}

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, authLoading, dict, logout } = useApp();
  const pathname = usePathname();
  const router = useRouter();
  const [searchParamsStr, setSearchParamsStr] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);

  const isAdmin = isAdminUser(user);

  const routeMeta = useMemo(
    () => resolveAdminRouteMeta(pathname, searchParamsStr),
    [pathname, searchParamsStr],
  );

  // Restore saved collapsed state smoothly on client navigation / reload
  useEffect(() => {
    try {
      if (typeof window !== 'undefined') {
        const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
        if (saved === 'true') setCollapsed(true);
      }
    } catch {
      // Ignore storage access restriction
    }
  }, []);

  function handleToggleCollapse() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        if (typeof window !== 'undefined') {
          window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
        }
      } catch {
        // Ignore storage error
      }
      return next;
    });
  }

  // Accordion state: only ONE main navigation group (or Settings dropdown) expanded at a time.
  // Automatically expands the active group when navigating to a nested route.
  const [openGroupId, setOpenGroupId] = useState<string>(routeMeta.groupId);

  useEffect(() => {
    setOpenGroupId(routeMeta.groupId);
  }, [routeMeta.groupId]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname, searchParamsStr]);

  useEffect(() => {
    if (!authLoading && !user && !pathname.startsWith('/admin/error/')) {
      router.replace('/admin/login');
      return;
    }
    if (
      !authLoading &&
      user &&
      isAdmin &&
      user.onboarding?.adminOnboardingRequired &&
      pathname !== '/admin/onboarding'
    ) {
      router.replace('/admin/onboarding');
    }
  }, [authLoading, user, isAdmin, pathname, router]);

  function handleSelectGroup(groupId: string) {
    setOpenGroupId((prev) => (prev === groupId ? '' : groupId));
  }

  const hasCustomPageHeading =
    pathname === '/admin/onboarding' ||
    pathname === '/admin/jobs/create' ||
    (pathname.startsWith('/admin/members/') && pathname !== '/admin/members') ||
    (pathname.startsWith('/admin/matrimonial/') && pathname !== '/admin/matrimonial') ||
    (pathname.startsWith('/admin/website-administration/') &&
      pathname !== '/admin/website-administration' &&
      !pathname.startsWith('/admin/website-administration/history'));

  if (pathname.startsWith('/admin/error/')) {
    return <>{children}</>;
  }

  if (authLoading || !user) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 bg-[#F7F6F2] text-sm text-slate-600">
        <BrandLogo variant="portal" priority />
        <span>{dict.portal.loading}</span>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <AdminErrorView
        descriptor={ERROR_CATALOG['unauthorized-admin-access']}
        standalone
      />
    );
  }

  const sidebarWidthClass = collapsed ? 'md:w-[80px]' : 'md:w-[296px]';
  const contentOffsetClass = collapsed ? 'md:pl-[80px]' : 'md:pl-[296px]';

  return (
    <div className="min-h-[100dvh] md:h-[100dvh] md:overflow-hidden flex flex-col bg-[#F7F6F2] overflow-x-hidden">
      <Suspense fallback={null}>
        <SearchParamsObserver onChange={setSearchParamsStr} />
      </Suspense>

      {/* Mobile Navigation Drawer Overlay (< 768px) */}
      <MobileNavigation
        open={drawerOpen}
        user={user}
        dict={dict}
        pathname={pathname}
        searchParamsStr={searchParamsStr}
        openGroupId={openGroupId}
        onSelectGroup={handleSelectGroup}
        onClose={() => setDrawerOpen(false)}
        onLogout={logout}
      />

      {/* Desktop / Tablet Fixed Navy Sidebar (>= 768px) */}
      <aside
        aria-label="Fixed Enterprise Admin Sidebar"
        className={`hidden md:block fixed inset-y-0 left-0 z-30 h-[100dvh] ${sidebarWidthClass} bg-[#101E38] text-white border-r border-[#D6AD4B]/30 overflow-hidden transition-[width] duration-200`}
      >
        <AdminSidebar
          user={user}
          dict={dict}
          pathname={pathname}
          searchParamsStr={searchParamsStr}
          openGroupId={openGroupId}
          collapsed={collapsed}
          onToggleCollapse={handleToggleCollapse}
          onSelectGroup={handleSelectGroup}
          onLogout={logout}
        />
      </aside>

      {/* Independent Right-Side Scrolling Workspace */}
      <div
        id="admin-scroll-container"
        className={`flex-1 min-w-0 min-h-0 flex flex-col ${contentOffsetClass} md:h-[100dvh] md:overflow-y-auto overflow-x-hidden transition-[padding] duration-200`}
      >
        <AdminHeader user={user} onLogout={logout} />

        <main className="flex-1 p-3 pb-[calc(5.25rem+env(safe-area-inset-bottom))] sm:p-5 lg:p-6 md:pb-6 min-w-0 max-w-full">
          {!hasCustomPageHeading ? (
            <div className="mb-3 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="md:hidden inline-flex items-center justify-center h-11 w-11 rounded-xl border border-[#e5dfd0] bg-white text-[#101E38] hover:bg-[#F7F6F2] cursor-pointer shrink-0"
              >
                <Menu className="h-5 w-5" />
              </button>
              <h1 className="text-xl sm:text-2xl font-bold text-[#101E38] tracking-tight truncate">
                {routeMeta.title}
              </h1>
            </div>
          ) : (
            <div className="md:hidden mb-3">
              <button
                type="button"
                onClick={() => setDrawerOpen(true)}
                aria-label="Open navigation menu"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#e5dfd0] bg-white px-3.5 py-2 text-xs font-semibold text-[#101E38] hover:bg-[#F7F6F2] cursor-pointer"
              >
                <Menu className="h-4 w-4" />
                <span>Menu</span>
              </button>
            </div>
          )}
          {children}
        </main>

        <AdminMobileNav user={user} onOpenDrawer={() => setDrawerOpen(true)} />

        <footer className="mt-auto shrink-0 border-t border-slate-200 bg-white px-4 sm:px-6 py-3">
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-slate-600">
            <span>
              © {new Date().getFullYear()}{' '}
              <strong className="text-[#101E38]">Babar Community</strong>
              <span className="mx-2 text-slate-300">|</span>
              Developed by <strong className="text-[#9A6B12]">Therynox</strong>
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-[#F7F6F2] px-2.5 py-0.5 text-[11px] font-medium text-[#101E38]">
              {dict.admin.title}
            </span>
          </div>
        </footer>
      </div>
    </div>
  );
}
