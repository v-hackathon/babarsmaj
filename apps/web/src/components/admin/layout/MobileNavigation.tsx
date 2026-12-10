'use client';

import React, { useEffect } from 'react';
import { AuthUserSummary } from '@babar/shared-types';
import { Dictionary } from '@/lib/i18n';
import { AdminSidebar } from './AdminSidebar';

type MobileNavigationProps = {
  open: boolean;
  user: AuthUserSummary;
  dict: Dictionary;
  pathname: string;
  searchParamsStr: string;
  openGroupId: string;
  onSelectGroup: (groupId: string) => void;
  onClose: () => void;
  onLogout: () => void;
};

export function MobileNavigation({
  open,
  user,
  dict,
  pathname,
  searchParamsStr,
  openGroupId,
  onSelectGroup,
  onClose,
  onLogout,
}: MobileNavigationProps) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="md:hidden fixed inset-0 z-50 flex"
      role="dialog"
      aria-modal="true"
      aria-label="Mobile Admin Navigation Drawer"
    >
      <div
        className="fixed inset-0 bg-slate-950/60 backdrop-blur-[2px] transition-opacity"
        onClick={onClose}
      />
      <aside className="relative z-10 w-[296px] max-w-[85vw] h-[100dvh] bg-[#101E38] text-white border-r border-[#D6AD4B]/30 shadow-2xl overflow-hidden">
        <AdminSidebar
          user={user}
          dict={dict}
          pathname={pathname}
          searchParamsStr={searchParamsStr}
          openGroupId={openGroupId}
          collapsed={false}
          inMobileDrawer
          onToggleCollapse={() => undefined}
          onSelectGroup={onSelectGroup}
          onNavigate={onClose}
          onCloseMobileDrawer={onClose}
          onLogout={onLogout}
        />
      </aside>
    </div>
  );
}
