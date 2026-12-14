'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Bell,
  CheckCheck,
  ChevronDown,
  ExternalLink,
  KeyRound,
  LogOut,
  Search,
  Settings,
  User,
  X,
} from 'lucide-react';
import { AuthUserSummary } from '@babar/shared-types';
import { apiFetch } from '@/lib/api';
import { AdminAvatar } from '@/components/admin/AdminAvatar';
import {
  ADMIN_NAV_GROUPS,
  AdminNavItem,
  SETTINGS_NAV_ITEMS,
  hasStrictItemAccess,
} from './admin-navigation';

type NotificationRecord = {
  id: string;
  title: string;
  body: string;
  linkUrl?: string | null;
  isRead: boolean;
  createdAt: string;
};

type SearchEntry = AdminNavItem & {
  groupHeading: string;
};

type AdminHeaderProps = {
  user: AuthUserSummary;
  onLogout: () => void;
};

export function AdminHeader({ user, onLogout }: AdminHeaderProps) {
  const router = useRouter();
  const qc = useQueryClient();

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeResultIdx, setActiveResultIdx] = useState(0);

  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);

  const searchRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);

  const { data: notificationsRes } = useQuery<{
    items: NotificationRecord[];
    unreadCount: number;
  }>({
    queryKey: ['admin-header-notifications'],
    queryFn: () => apiFetch('/notifications'),
    staleTime: 60_000,
    retry: 0,
  });

  const unreadCount = notificationsRes?.unreadCount ?? 0;
  const items = notificationsRes?.items ?? [];

  const searchableItems = useMemo<SearchEntry[]>(() => {
    const entries: SearchEntry[] = [];
    for (const group of ADMIN_NAV_GROUPS) {
      if (!hasStrictItemAccess(user, group)) continue;
      for (const item of group.items) {
        if (hasStrictItemAccess(user, item)) {
          entries.push({ ...item, groupHeading: group.heading });
        }
      }
    }
    for (const sItem of SETTINGS_NAV_ITEMS) {
      if (hasStrictItemAccess(user, sItem)) {
        entries.push({ ...sItem, groupHeading: 'Settings' });
      }
    }
    return entries;
  }, [user]);

  const filteredResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return searchableItems
      .filter(
        (entry) =>
          entry.label.toLowerCase().includes(q) ||
          entry.groupHeading.toLowerCase().includes(q) ||
          entry.description.toLowerCase().includes(q) ||
          entry.href.toLowerCase().includes(q),
      )
      .slice(0, 8);
  }, [searchableItems, searchQuery]);

  useEffect(() => {
    setActiveResultIdx(0);
  }, [searchQuery]);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (searchRef.current && !searchRef.current.contains(target)) {
        setSearchOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(target)) {
        setNotifOpen(false);
      }
      if (profileRef.current && !profileRef.current.contains(target)) {
        setProfileOpen(false);
      }
    };

    const handleGlobalKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchOpen(true);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleGlobalKey);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleGlobalKey);
    };
  }, []);

  function navigateToSearchEntry(entry: SearchEntry) {
    setSearchOpen(false);
    setSearchQuery('');
    router.push(entry.href);
  }

  function handleSearchKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Escape') {
      setSearchOpen(false);
      searchInputRef.current?.blur();
      return;
    }
    if (filteredResults.length === 0) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveResultIdx((i) => (i + 1) % filteredResults.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveResultIdx((i) => (i - 1 + filteredResults.length) % filteredResults.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = filteredResults[activeResultIdx] || filteredResults[0];
      if (target) navigateToSearchEntry(target);
    }
  }

  async function markAllRead() {
    await apiFetch('/notifications/read-all', { method: 'POST' }).catch(() => undefined);
    qc.invalidateQueries({ queryKey: ['admin-header-notifications'] });
  }

  async function markOneRead(id: string) {
    await apiFetch(`/notifications/${id}/read`, { method: 'PATCH' }).catch(() => undefined);
    qc.invalidateQueries({ queryKey: ['admin-header-notifications'] });
  }

  return (
    <header className="sticky top-0 z-20 shrink-0 h-16 bg-white border-b border-[#e5dfd0]/80 px-4 sm:px-6 flex items-center justify-between gap-3">
      {/* 1. LEFT: Minimal Responsive Search Bar */}
      <div className="relative flex-1 min-w-0 max-w-md" ref={searchRef}>
        <div className="flex items-center gap-2 h-9 w-full rounded-lg bg-[#F7F6F2] border border-[#e5dfd0]/80 focus-within:border-[#D6AD4B] focus-within:bg-white px-3 transition-colors">
          <Search className="h-4 w-4 text-slate-400 shrink-0 pointer-events-none" />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchOpen(true);
            }}
            onFocus={() => {
              setNotifOpen(false);
              setProfileOpen(false);
              if (searchQuery.trim().length > 0) setSearchOpen(true);
            }}
            onKeyDown={handleSearchKeyDown}
            placeholder="Search admin pages, settings..."
            aria-label="Search admin portal"
            className="w-full min-w-0 bg-transparent text-xs sm:text-sm text-[#101E38] placeholder:text-slate-400 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSearchOpen(false);
                searchInputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="text-slate-400 hover:text-[#101E38] shrink-0 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {searchOpen && searchQuery.trim().length > 0 && (
          <div
            role="listbox"
            aria-label="Admin search results"
            className="absolute left-0 right-0 mt-2 rounded-xl bg-white border border-slate-200 shadow-xl z-40 overflow-hidden max-h-80 overflow-y-auto divide-y divide-slate-100"
          >
            {filteredResults.length === 0 ? (
              <div className="px-4 py-3 text-xs text-slate-500">
                No admin sections found for &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              filteredResults.map((entry, idx) => {
                const EntryIcon = entry.icon;
                const isSelected = idx === activeResultIdx;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => navigateToSearchEntry(entry)}
                    className={`w-full flex items-start gap-2.5 px-3.5 py-2.5 text-left transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#F7F6F2]' : 'hover:bg-[#F7F6F2]'
                    }`}
                  >
                    <EntryIcon className="h-4 w-4 text-[#9A6B12] shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-[#101E38] truncate">
                          {entry.label}
                        </span>
                        <span className="text-[10px] font-medium text-slate-500 shrink-0">
                          {entry.groupHeading}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 truncate">{entry.description}</p>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {/* 2 & 3. RIGHT: Notifications Button & Super Admin Profile Button */}
      <div className="flex items-center gap-2 sm:gap-3 shrink-0">
        {/* 2. Notification Button */}
        <div className="relative" ref={notifRef}>
          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setProfileOpen(false);
              setSearchOpen(false);
            }}
            aria-label="Notifications"
            aria-expanded={notifOpen}
            className="relative inline-flex items-center justify-center h-11 w-11 rounded-lg text-[#475569] hover:bg-[#F7F6F2] hover:text-[#101E38] cursor-pointer transition-colors"
          >
            <Bell className="h-4 w-4" />
            {unreadCount > 0 && (
              <span className="absolute top-0.5 right-0.5 inline-flex items-center justify-center min-w-[16px] h-[16px] px-1 rounded-full bg-[#D6AD4B] text-[#101E38] text-[10px] font-bold">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div
              role="menu"
              aria-label="Admin Notifications"
              className="absolute right-0 mt-2 w-80 max-w-[90vw] rounded-xl bg-white border border-slate-200 shadow-xl z-40 overflow-hidden"
            >
              <div className="px-3.5 py-2.5 border-b border-slate-100 flex items-center justify-between">
                <span className="text-xs font-bold text-[#101E38]">
                  Notifications ({unreadCount} unread)
                </span>
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={markAllRead}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#9A6B12] hover:underline cursor-pointer"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Mark all read
                  </button>
                )}
              </div>

              <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                {items.length === 0 ? (
                  <div className="p-4 text-center text-xs text-slate-500">
                    No notifications yet.
                  </div>
                ) : (
                  items.slice(0, 6).map((n) => (
                    <div
                      key={n.id}
                      className={`p-3 text-xs space-y-1 transition-colors ${
                        n.isRead ? 'bg-white' : 'bg-[#D6AD4B]/10'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="font-semibold text-[#101E38]">{n.title}</span>
                        {!n.isRead && (
                          <button
                            type="button"
                            onClick={() => markOneRead(n.id)}
                            className="text-[10px] font-semibold text-[#9A6B12] hover:underline shrink-0 cursor-pointer"
                          >
                            Mark read
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-600 line-clamp-2">{n.body}</p>
                      {n.linkUrl && (
                        <Link
                          href={n.linkUrl}
                          onClick={() => setNotifOpen(false)}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#101E38] hover:underline"
                        >
                          Open
                          <ExternalLink className="h-3 w-3" />
                        </Link>
                      )}
                    </div>
                  ))
                )}
              </div>

              <div className="px-3.5 py-2 border-t border-slate-100 bg-slate-50 flex items-center justify-between text-[11px]">
                <Link
                  href="/notifications"
                  onClick={() => setNotifOpen(false)}
                  className="font-semibold text-[#101E38] hover:underline"
                >
                  View all notifications
                </Link>
                <Link
                  href="/admin/settings?section=notifications"
                  onClick={() => setNotifOpen(false)}
                  className="font-semibold text-[#9A6B12] hover:underline"
                >
                  Settings
                </Link>
              </div>
            </div>
          )}
        </div>

        {/* 3. Super Admin Profile Button */}
        <div className="relative" ref={profileRef}>
          <button
            type="button"
            onClick={() => {
              setProfileOpen((v) => !v);
              setNotifOpen(false);
              setSearchOpen(false);
            }}
            aria-label="Admin profile menu"
            aria-expanded={profileOpen}
            className="inline-flex items-center gap-2 rounded-lg hover:bg-[#F7F6F2] px-1.5 py-1 cursor-pointer transition-colors"
          >
            <AdminAvatar fullName={user.fullName} photoUrl={null} size="sm" />
            <div className="hidden sm:block text-left leading-tight">
              <div className="text-xs font-semibold text-[#101E38] max-w-[140px] truncate">
                {user.fullName}
              </div>
              <div className="text-[10px] font-medium text-[#9A6B12]">
                {user.roles?.[0] || 'ADMIN'}
              </div>
            </div>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          </button>

          {profileOpen && (
            <div
              role="menu"
              aria-label="Administrator profile options"
              className="absolute right-0 mt-2 w-60 rounded-xl bg-white border border-slate-200 shadow-xl z-40 overflow-hidden py-1"
            >
              <div className="px-3.5 py-2.5 border-b border-slate-100">
                <div className="text-xs font-bold text-[#101E38] truncate">{user.fullName}</div>
                <div className="text-[11px] text-slate-500 truncate">{user.email}</div>
                <span className="mt-1.5 inline-flex items-center rounded-full bg-[#D6AD4B]/20 border border-[#D6AD4B]/50 px-2 py-0.5 text-[10px] font-bold text-[#101E38]">
                  {user.roles?.[0] || 'ADMIN'}
                </span>
              </div>

              <Link
                href="/dashboard"
                onClick={() => setProfileOpen(false)}
                className="flex items-center gap-2 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 hover:text-[#101E38]"
              >
                <User className="h-3.5 w-3.5 text-slate-400" />
                Member Portal
              </Link>
              <Link
                href="/account/security"
                onClick={() => setProfileOpen(false)}
                className="flex items-center gap-2 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 hover:text-[#101E38]"
              >
                <KeyRound className="h-3.5 w-3.5 text-slate-400" />
                Account Security
              </Link>
              <Link
                href="/admin/settings?section=general"
                onClick={() => setProfileOpen(false)}
                className="flex items-center gap-2 px-3.5 py-2 text-xs text-slate-700 hover:bg-slate-50 hover:text-[#101E38]"
              >
                <Settings className="h-3.5 w-3.5 text-slate-400" />
                Settings
              </Link>

              <div className="my-1 border-t border-slate-100" />

              <button
                type="button"
                onClick={() => {
                  setProfileOpen(false);
                  onLogout();
                }}
                className="w-full flex items-center gap-2 px-3.5 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer text-left"
              >
                <LogOut className="h-3.5 w-3.5" />
                Sign Out
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
