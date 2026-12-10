'use client';

import React from 'react';
import { ChevronDown, ChevronRight, Settings } from 'lucide-react';
import { AdminNavItem } from './admin-navigation';
import { SidebarItem } from './SidebarItem';
import {
  SIDEBAR_SUBMENU_LIST_CLASS,
  getSidebarGroupButtonClass,
  getSidebarGroupIconClass,
} from './SidebarGroup';

type SettingsDropdownProps = {
  items: AdminNavItem[];
  isExpanded: boolean;
  collapsed: boolean;
  isSearching: boolean;
  onToggle: () => void;
  isItemActive: (item: AdminNavItem) => boolean;
  onNavigate?: () => void;
};

export function SettingsDropdown({
  items,
  isExpanded,
  collapsed,
  isSearching,
  onToggle,
  isItemActive,
  onNavigate,
}: SettingsDropdownProps) {
  if (items.length === 0) return null;

  const hasActiveChild = items.some((item) => isItemActive(item));
  const open = isSearching || isExpanded;

  if (collapsed) {
    return (
      <div className="pt-1.5 border-t border-white/10">
        <SidebarItem
          item={{
            ...items[0],
            id: 'settings-rail-trigger',
            label: 'Settings',
            description: 'Platform & Website Settings',
            icon: Settings,
          }}
          active={hasActiveChild}
          collapsed
          onNavigate={onNavigate}
        />
      </div>
    );
  }

  return (
    <div className="space-y-0.5">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        title="Settings"
        className={getSidebarGroupButtonClass(hasActiveChild, open)}
      >
        <span className="flex items-center gap-2.5 min-w-0 flex-1">
          <Settings className={getSidebarGroupIconClass(hasActiveChild, open)} />
          <span className="min-w-0 flex-1 text-left leading-snug">Settings</span>
        </span>
        {open ? (
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 ml-auto ${
              hasActiveChild ? 'text-[#D6AD4B]' : 'text-slate-300'
            }`}
          />
        ) : (
          <ChevronRight className="h-3.5 w-3.5 shrink-0 ml-auto text-slate-400/80 group-hover:text-slate-200" />
        )}
      </button>

      <div
        className={`overflow-hidden transition-all duration-200 ease-out ${
          open ? 'max-h-[480px] opacity-100 pt-0.5 pb-1' : 'max-h-0 opacity-0'
        }`}
      >
        <div className={SIDEBAR_SUBMENU_LIST_CLASS}>
          {items.map((item) => (
            <SidebarItem
              key={item.id}
              item={item}
              active={isItemActive(item)}
              collapsed={false}
              onNavigate={onNavigate}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
