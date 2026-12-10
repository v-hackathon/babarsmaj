'use client';

import React, { useId, useRef, useState } from 'react';
import Link from 'next/link';
import { AdminNavItem } from './admin-navigation';

type SidebarItemProps = {
  item: AdminNavItem;
  active: boolean;
  collapsed: boolean;
  onNavigate?: () => void;
};

export function SidebarItem({ item, active, collapsed, onNavigate }: SidebarItemProps) {
  const Icon = item.icon;
  const linkRef = useRef<HTMLAnchorElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const tooltipId = useId();
  const [tooltipPos, setTooltipPos] = useState<{ top: number; left: number } | null>(null);

  function showTooltip() {
    if (!linkRef.current) return;
    const isClipped =
      !collapsed &&
      labelRef.current !== null &&
      labelRef.current.scrollWidth > labelRef.current.clientWidth + 1;
    if (!collapsed && !isClipped) return;
    const rect = linkRef.current.getBoundingClientRect();
    setTooltipPos({
      top: rect.top + rect.height / 2,
      left: rect.right + 10,
    });
  }

  function hideTooltip() {
    setTooltipPos(null);
  }

  return (
    <div className="relative">
      <Link
        ref={linkRef}
        href={item.href}
        onClick={() => {
          hideTooltip();
          onNavigate?.();
        }}
        onMouseEnter={showTooltip}
        onMouseLeave={hideTooltip}
        onFocus={showTooltip}
        onBlur={hideTooltip}
        aria-label={item.label}
        aria-describedby={tooltipPos ? tooltipId : undefined}
        aria-current={active ? 'page' : undefined}
        title={collapsed ? item.label : item.description}
        className={`group relative flex items-center transition-colors duration-150 ${
          collapsed
            ? 'mx-auto h-10 w-10 justify-center rounded-xl'
            : 'gap-2.5 px-2.5 py-[7px] justify-start rounded-lg text-[12.5px] font-medium leading-snug'
        } ${
          active
            ? 'bg-[#D6AD4B] text-[#101E38] font-semibold shadow-xs'
            : 'text-slate-300 hover:bg-[#172744] hover:text-white'
        }`}
      >
        <Icon
          className={`shrink-0 transition-colors ${collapsed ? 'h-4 w-4' : 'h-3.5 w-3.5'} ${
            active
              ? 'text-[#101E38]'
              : 'text-slate-400 group-hover:text-[#D6AD4B]/90'
          }`}
        />

        {!collapsed && (
          <span ref={labelRef} className="min-w-0 flex-1 text-left leading-snug break-words">
            {item.label}
          </span>
        )}

        {!collapsed && item.badge && (
          <span
            className={`ml-auto shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
              active ? 'bg-[#101E38]/15 text-[#101E38]' : 'bg-white/10 text-slate-200'
            }`}
          >
            {item.badge}
          </span>
        )}
      </Link>

      {/* Accessible floating tooltip shown on hover AND keyboard focus in collapsed mode or when clipped */}
      {tooltipPos && (
        <div
          id={tooltipId}
          role="tooltip"
          style={{ top: tooltipPos.top, left: tooltipPos.left }}
          className="pointer-events-none fixed -translate-y-1/2 z-50 whitespace-nowrap rounded-lg bg-[#101E38] text-white px-2.5 py-1.5 text-xs font-semibold shadow-xl border border-[#D6AD4B]/70"
        >
          {item.label}
        </div>
      )}
    </div>
  );
}
