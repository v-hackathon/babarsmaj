'use client';

import React, { useId, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import {
  Home,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  X,
} from 'lucide-react';
import { AuthUserSummary } from '@babar/shared-types';
import { Dictionary } from '@/lib/i18n';
import { BRAND_LOGO_ALT, BRAND_LOGO_SRC } from '@/components/brand/BrandLogo';
import { AdminAvatar } from '@/components/admin/AdminAvatar';
import {
  ADMIN_NAV_GROUPS,
  AdminNavItem,
  SETTINGS_NAV_ITEMS,
  hasStrictItemAccess,
  isNavItemActive,
} from './admin-navigation';
import { SidebarGroup } from './SidebarGroup';
import { SettingsDropdown } from './SettingsDropdown';

type SidebarIconActionProps = {
  href?: string;
  label: string;
  onClick?: () => void;
  dangerHover?: boolean;
  children: React.ReactNode;
};

function CollapsedIconAction({
  href,
  label,
  onClick,
  dangerHover,
  children,
}: SidebarIconActionProps) {
  const ref = useRef<HTMLAnchorElement & HTMLButtonElement>(null);
  const tipId = useId();
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  const show = () => {
    if (!ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    setPos({ top: rect.top + rect.height / 2, left: rect.right + 10 });
  };
  const hide = () => setPos(null);

  const cls = `mx-auto flex h-9 w-10 items-center justify-center rounded-lg bg-white/8 text-slate-200 transition-colors cursor-pointer ${
    dangerHover ? 'hover:bg-red-500/20 hover:text-red-200' : 'hover:bg-[#172744] hover:text-[#D6AD4B]'
  }`;

  return (
    <div className="relative">
      {href ? (
        <Link
          ref={ref}
          href={href}
          prefetch={false}
          aria-label={label}
          aria-describedby={pos ? tipId : undefined}
          title={label}
          onClick={() => {
            hide();
            onClick?.();
          }}
          onMouseEnter={show}
          onMouseLeave={hide}
          onFocus={show}
          onBlur={hide}
          className={cls}
        >
          {children}
        </Link>
      ) : (
        <button
          ref={ref}
          type="button"
          aria-label={label}
          aria-describedby={pos ? tipId : undefined}
          title={label}
          onClick={() => {
            hide();
            onClick?.();
          }}
          onMouseEnter={show}
          onMouseLeave={hide}
          onFocus={show}
          onBlur={hide}
          className={cls}
        >
          {children}
        </button>
      )}
      {pos && (
        <div
          id={tipId}
          role="tooltip"
          style={{ top: pos.top, left: pos.left }}
          className="pointer-events-none fixed -translate-y-1/2 z-50 whitespace-nowrap rounded-lg bg-[#101E38] text-white px-2.5 py-1.5 text-xs font-semibold shadow-xl border border-[#D6AD4B]/70"
        >
          {label}
        </div>
      )}
    </div>
  );
}

type AdminSidebarProps = {
  user: AuthUserSummary;
  dict: Dictionary;
  pathname: string;
  searchParamsStr: string;
  openGroupId: string;
  collapsed: boolean;
  inMobileDrawer?: boolean;
  searchInputRef?: React.RefObject<HTMLInputElement | null>;
  onToggleCollapse: () => void;
  onSelectGroup: (groupId: string) => void;
  onNavigate?: () => void;
  onCloseMobileDrawer?: () => void;
  onLogout: () => void;
};

const GROUP_TIER_BY_ID: Record<string, { index: number; label: string }> = {
  dashboard: { index: 0, label: 'Core & Governance' },
  'governance-control': { index: 0, label: 'Core & Governance' },
  'access-data-management': { index: 0, label: 'Core & Governance' },
  'community-portal': { index: 1, label: 'Portals & Content' },
  'jobs-recruitment': { index: 1, label: 'Portals & Content' },
  'content-website': { index: 1, label: 'Portals & Content' },
  'ai-management': { index: 1, label: 'Portals & Content' },
  'administration-security': { index: 2, label: 'Security & System' },
};

export function AdminSidebar({
  user,
  dict,
  pathname,
  searchParamsStr,
  openGroupId,
  collapsed,
  inMobileDrawer = false,
  searchInputRef,
  onToggleCollapse,
  onSelectGroup,
  onNavigate,
  onCloseMobileDrawer,
  onLogout,
}: AdminSidebarProps) {
  const [navSearch, setNavSearch] = useState('');
  const effectiveCollapsed = !inMobileDrawer && collapsed;
  const searchTerm = navSearch.trim().toLowerCase();
  const isSearching = searchTerm.length > 0;

  const visibleGroups = useMemo(() => {
    return ADMIN_NAV_GROUPS.filter((sec) => hasStrictItemAccess(user, sec))
      .map((sec) => ({
        ...sec,
        items: sec.items.filter((item) => {
          if (!hasStrictItemAccess(user, item)) return false;
          if (!isSearching) return true;
          return (
            item.label.toLowerCase().includes(searchTerm) ||
            sec.heading.toLowerCase().includes(searchTerm) ||
            item.description.toLowerCase().includes(searchTerm)
          );
        }),
      }))
      .filter((sec) => sec.items.length > 0);
  }, [user, isSearching, searchTerm]);

  const visibleSettingsItems = useMemo(() => {
    return SETTINGS_NAV_ITEMS.filter((item) => {
      if (!hasStrictItemAccess(user, item)) return false;
      if (!isSearching) return true;
      return (
        item.label.toLowerCase().includes(searchTerm) ||
        'settings configuration'.includes(searchTerm) ||
        item.description.toLowerCase().includes(searchTerm)
      );
    });
  }, [user, isSearching, searchTerm]);

  const checkActive = (item: AdminNavItem) => isNavItemActive(item, pathname, searchParamsStr);

  // Group visible sections into clean visual tiers so separators/labels only appear when a tier has visible items
  const tieredGroups = useMemo(() => {
    const out: Array<{
      tierIndex: number;
      tierLabel: string;
      sections: typeof visibleGroups;
    }> = [];
    for (const sec of visibleGroups) {
      const meta = GROUP_TIER_BY_ID[sec.id] ?? { index: 1, label: 'Operations' };
      const existing = out.find((t) => t.tierIndex === meta.index);
      if (existing) {
        existing.sections.push(sec);
      } else {
        out.push({ tierIndex: meta.index, tierLabel: meta.label, sections: [sec] });
      }
    }
    return out;
  }, [visibleGroups]);

  return (
    <div className="flex h-full min-h-0 w-full flex-col overflow-hidden bg-[#101E38] text-white select-none">
      {/* 1. FIXED TOP: Clean Bounded Logo, Title, Toggle & Search */}
      <div className="shrink-0 border-b border-white/10 bg-[#0d1930] p-3">
        {effectiveCollapsed ? (
          <div className="flex flex-col items-center gap-2">
            <Link
              href="/admin"
              onClick={onNavigate}
              title={`${dict.brand.name} — ${dict.admin.title}`}
              aria-label={dict.admin.title}
              className="flex h-10 w-14 items-center justify-center rounded-lg bg-white p-1 border border-[#D6AD4B]/80 shadow-xs overflow-hidden shrink-0"
            >
              <Image
                src={BRAND_LOGO_SRC}
                alt={BRAND_LOGO_ALT}
                width={1024}
                height={682}
                priority
                className="h-full w-full object-contain block"
              />
            </Link>

            <button
              type="button"
              onClick={onToggleCollapse}
              title="Expand sidebar"
              aria-label="Expand sidebar"
              className="inline-flex items-center justify-center h-8 w-10 rounded-lg bg-[#172744] text-[#D6AD4B] hover:bg-[#1e3358] hover:text-white cursor-pointer transition-colors"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <Link
                href="/admin"
                onClick={onNavigate}
                className="flex items-center gap-2.5 min-w-0 flex-1"
              >
                <span className="flex h-10 w-[58px] shrink-0 items-center justify-center rounded-lg bg-white p-1 border border-[#D6AD4B]/80 shadow-xs overflow-hidden">
                  <Image
                    src={BRAND_LOGO_SRC}
                    alt={BRAND_LOGO_ALT}
                    width={1024}
                    height={682}
                    priority
                    className="h-full w-full object-contain block"
                  />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[#D6AD4B] truncate">
                    {dict.brand.name}
                  </div>
                  <div className="text-xs font-bold text-white truncate">{dict.admin.title}</div>
                </div>
              </Link>

              {!inMobileDrawer ? (
                <button
                  type="button"
                  onClick={onToggleCollapse}
                  title="Collapse sidebar"
                  aria-label="Collapse sidebar"
                  className="hidden md:inline-flex items-center justify-center h-7 w-7 rounded-lg bg-[#172744] text-[#D6AD4B] hover:bg-[#1e3358] hover:text-white cursor-pointer shrink-0 transition-colors"
                >
                  <PanelLeftClose className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onCloseMobileDrawer}
                  aria-label="Close navigation drawer"
                  className="inline-flex items-center justify-center h-8 w-8 rounded-lg bg-[#172744] text-[#D6AD4B] hover:text-white cursor-pointer shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Navigation Quick Search */}
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="search"
                value={navSearch}
                onChange={(e) => setNavSearch(e.target.value)}
                placeholder="Search navigation..."
                aria-label="Search admin navigation"
                className="w-full rounded-lg bg-[#172744] border border-white/10 pl-8 pr-7 py-1.5 text-xs text-white placeholder:text-slate-400 focus:outline-none focus:border-[#D6AD4B] transition-colors"
              />
              {navSearch && (
                <button
                  type="button"
                  onClick={() => setNavSearch('')}
                  aria-label="Clear navigation search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* 2. INDEPENDENTLY SCROLLABLE MIDDLE: Accordion Navigation + Consolidated Settings */}
      <nav
        className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden bc-sidebar-scroll px-3 py-3 space-y-1"
        aria-label="Enterprise Admin Navigation"
      >
        {tieredGroups.map((tier, tierIdx) => (
          <div
            key={tier.tierIndex}
            className={
              tierIdx > 0 && !effectiveCollapsed && !isSearching
                ? 'pt-2.5 mt-2 border-t border-white/[0.08] space-y-1'
                : 'space-y-1'
            }
          >
            {!effectiveCollapsed && !isSearching && (
              <div className="px-2.5 pb-0.5 text-[10.5px] font-semibold tracking-wider uppercase text-slate-400/75">
                {tier.tierLabel}
              </div>
            )}
            {tier.sections.map((section) => (
              <SidebarGroup
                key={section.id}
                section={section}
                isExpanded={openGroupId === section.id}
                collapsed={effectiveCollapsed}
                isSearching={isSearching}
                onToggle={onSelectGroup}
                isItemActive={checkActive}
                onNavigate={onNavigate}
              />
            ))}
          </div>
        ))}

        {visibleSettingsItems.length > 0 && (
          <div
            className={
              !effectiveCollapsed && !isSearching && !tieredGroups.some((t) => t.tierIndex === 2)
                ? 'pt-2.5 mt-2 border-t border-white/[0.08] space-y-1'
                : 'space-y-1'
            }
          >
            {!effectiveCollapsed &&
              !isSearching &&
              !tieredGroups.some((t) => t.tierIndex === 2) && (
                <div className="px-2.5 pb-0.5 text-[10.5px] font-semibold tracking-wider uppercase text-slate-400/75">
                  Security &amp; System
                </div>
              )}
            <SettingsDropdown
              items={visibleSettingsItems}
              isExpanded={openGroupId === 'settings'}
              collapsed={effectiveCollapsed}
              isSearching={isSearching}
              onToggle={() => onSelectGroup('settings')}
              isItemActive={checkActive}
              onNavigate={onNavigate}
            />
          </div>
        )}

        {isSearching && visibleGroups.length === 0 && visibleSettingsItems.length === 0 && (
          <div className="px-3 py-6 text-center text-xs text-slate-400">
            No navigation items match &ldquo;{navSearch}&rdquo;.
          </div>
        )}
      </nav>

      {/* 3. FIXED BOTTOM: User Profile + Home + Sign Out */}
      <div className="shrink-0 px-3 py-2.5 border-t border-white/10 bg-[#0b1528] space-y-2">
        {!effectiveCollapsed ? (
          <>
            <div className="flex items-center gap-2.5 rounded-xl bg-white/5 border border-white/10 px-2.5 py-2 min-w-0">
              <AdminAvatar fullName={user.fullName} photoUrl={null} size="sm" />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-white truncate">{user.fullName}</div>
                <div className="text-[10px] font-semibold text-[#D6AD4B] truncate">
                  {user.roles?.[0] || 'ADMIN'}
                  {user.cityAssignments?.[0]?.cityName
                    ? ` • ${user.cityAssignments[0].cityName}`
                    : ''}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <Link
                href="/"
                prefetch={false}
                title={dict.nav.home}
                onClick={onNavigate}
                className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#172744] text-xs font-medium text-slate-200 hover:bg-[#1e3358] hover:text-[#D6AD4B] transition-colors"
              >
                <Home className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{dict.nav.home}</span>
              </Link>

              <button
                type="button"
                onClick={onLogout}
                title={dict.nav.logout}
                className="flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#172744] text-xs font-medium text-slate-200 hover:bg-red-500/20 hover:text-red-200 transition-colors cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{dict.nav.logout}</span>
              </button>
            </div>
          </>
        ) : (
          <div className="flex flex-col items-center gap-1.5">
            <div
              className="flex justify-center py-0.5"
              title={`${user.fullName} (${user.roles?.[0] || 'ADMIN'})`}
            >
              <AdminAvatar fullName={user.fullName} photoUrl={null} size="sm" />
            </div>

            <CollapsedIconAction href="/" label={dict.nav.home} onClick={onNavigate}>
              <Home className="h-4 w-4 shrink-0" />
            </CollapsedIconAction>

            <CollapsedIconAction label={dict.nav.logout} onClick={onLogout} dangerHover>
              <LogOut className="h-4 w-4 shrink-0" />
            </CollapsedIconAction>
          </div>
        )}
      </div>
    </div>
  );
}
