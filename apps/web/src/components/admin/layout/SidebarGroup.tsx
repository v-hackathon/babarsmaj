'use client';

import React from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { AdminNavItem, AdminNavSection } from './admin-navigation';
import { SidebarItem } from './SidebarItem';

type SidebarGroupProps = {
  section: AdminNavSection;
  isExpanded: boolean;
  collapsed: boolean;
  isSearching: boolean;
  onToggle: (id: string) => void;
  isItemActive: (item: AdminNavItem) => boolean;
  onNavigate?: () => void;
};

export function getSidebarGroupButtonClass(hasActiveChild: boolean, open: boolean): string {
  const base =
    'group w-full flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg text-[13px] leading-snug transition-colors cursor-pointer';
  if (hasActiveChild) {
    return `${base} bg-white/[0.09] text-white font-semibold`;
  }
  if (open) {
    return `${base} bg-white/[0.04] text-white font-medium hover:bg-[#172744]`;
  }
  return `${base} text-slate-200 font-medium hover:bg-[#172744] hover:text-white`;
}

export function getSidebarGroupIconClass(hasActiveChild: boolean, open: boolean): string {
  if (hasActiveChild || open) {
    return 'h-4 w-4 shrink-0 text-[#D6AD4B] transition-colors';
  }
  return 'h-4 w-4 shrink-0 text-slate-400 group-hover:text-slate-200 transition-colors';
}

export const SIDEBAR_SUBMENU_LIST_CLASS =
  'space-y-0.5 pl-2.5 border-l border-white/[0.12] ml-[18px]';

export function SidebarGroup({
  section,
  isExpanded,
  collapsed,
  isSearching,
  onToggle,
  isItemActive,
  onNavigate,
}: SidebarGroupProps) {
  const GroupIcon = section.icon;
  const hasActiveChild = section.items.some((item) => isItemActive(item));
  const open = isSearching || isExpanded;

  if (collapsed) {
    return (
      <div className="space-y-1 py-1.5 border-b border-white/10 last:border-b-0">
        {section.items.map((item) => (
          <SidebarItem
            key={item.id}
            item={item}
            active={isItemActive(item)}
            collapsed
            onNavigate={onNavigate}
          />
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-0.5">
      <button
        type="button"
        onClick={() => onToggle(section.id)}
        aria-expanded={open}
        title={section.heading}
        className={getSidebarGroupButtonClass(hasActiveChild, open)}
      >
        <span className="flex items-center gap-2.5 min-w-0 flex-1">
          <GroupIcon className={getSidebarGroupIconClass(hasActiveChild, open)} />
          <span className="min-w-0 flex-1 text-left leading-snug">{section.heading}</span>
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
          open ? 'max-h-[560px] opacity-100 pt-0.5 pb-1' : 'max-h-0 opacity-0'
        }`}
      >
        <div className={SIDEBAR_SUBMENU_LIST_CLASS}>
          {section.items.map((item) => (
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
