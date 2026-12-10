'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import { AdminBreadcrumbEntry } from './admin-navigation';

export function AdminBreadcrumbs({ items }: { items: AdminBreadcrumbEntry[] }) {
  if (!items.length) return null;

  return (
    <nav aria-label="Breadcrumb" className="flex items-center text-xs text-slate-500 min-w-0">
      <ol className="flex flex-wrap items-center gap-1 min-w-0">
        {items.map((item, idx) => {
          const isLast = idx === items.length - 1;
          return (
            <li key={`${item.label}-${idx}`} className="flex items-center gap-1 min-w-0">
              {idx > 0 && <ChevronRight className="h-3 w-3 text-slate-400 shrink-0" />}
              {item.href && !isLast ? (
                <Link
                  href={item.href}
                  className="hover:text-[#0F172A] transition-colors truncate max-w-[140px] sm:max-w-none"
                >
                  {item.label}
                </Link>
              ) : (
                <span
                  className={`truncate max-w-[180px] sm:max-w-none ${
                    isLast ? 'font-semibold text-[#0F172A]' : 'text-slate-500'
                  }`}
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
