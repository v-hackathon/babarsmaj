'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowLeft,
  ArrowRightLeft,
  Calendar,
  Edit3,
  History,
  KeyRound,
  Lock,
  MapPin,
  ShieldCheck,
  User,
} from 'lucide-react';
import { AdminAvatar } from './AdminAvatar';
import { Badge, Breadcrumbs, Button, Card } from '@/components/ui/primitives';

export type WebsiteAdminNavProfile = {
  id: string;
  fullName: string;
  designationEn: string;
  photoUrl?: string | null;
  roleCode: string;
  tier?: string;
  departmentCode?: string;
  isActive: boolean;
  appointedAt?: string | null;
  city?: { id: string; name: string } | null;
};

export function WebsiteAdminProfileNav({
  admin,
  sectionLabel,
  rightAction,
}: {
  admin: WebsiteAdminNavProfile;
  sectionLabel: string;
  rightAction?: React.ReactNode;
}) {
  const pathname = usePathname();
  const base = `/admin/website-administration/${admin.id}`;

  const tabs = [
    { href: base, label: 'Overview', icon: User, active: pathname === base },
    { href: `${base}/edit`, label: 'Edit Profile', icon: Edit3, active: pathname === `${base}/edit` },
    {
      href: `${base}/permissions`,
      label: 'Permissions',
      icon: KeyRound,
      active: pathname === `${base}/permissions`,
    },
    {
      href: `${base}/history`,
      label: 'History',
      icon: History,
      active: pathname === `${base}/history`,
    },
    {
      href: `${base}/security`,
      label: 'Security',
      icon: Lock,
      active: pathname === `${base}/security`,
    },
    {
      href: `${base}/replace`,
      label: 'Replace',
      icon: ArrowRightLeft,
      active: pathname === `${base}/replace`,
    },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Breadcrumbs
          items={[
            { label: 'Admin Portal', href: '/admin' },
            { label: 'Website Administration', href: '/admin/website-administration' },
            { label: admin.fullName, href: base },
            { label: sectionLabel },
          ]}
        />
        <Link href="/admin/website-administration">
          <Button variant="outline" size="sm">
            <ArrowLeft className="h-3.5 w-3.5" />
            All Administrators
          </Button>
        </Link>
      </div>

      <Card className="p-4 sm:p-5 bg-gradient-to-r from-[#101D35] via-[#152544] to-[#101D35] text-white border-2 border-[#D6AA48]/50">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <AdminAvatar fullName={admin.fullName} photoUrl={admin.photoUrl} size="lg" />
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-lg sm:text-xl font-bold text-white break-words">
                  {admin.fullName}
                </h1>
                <Badge tone={admin.isActive ? 'green' : 'red'}>
                  {admin.isActive ? 'Active Administrator' : 'Inactive'}
                </Badge>
                <Badge tone="gold">{admin.roleCode}</Badge>
              </div>
              <div className="text-sm font-semibold text-[#D6AA48] break-words">
                {admin.designationEn}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-300 pt-0.5">
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5 text-[#D6AA48]" />
                  {admin.city?.name || 'All Cities (Platform-Wide)'}
                  {admin.departmentCode ? ` • ${admin.departmentCode}` : ''}
                </span>
                {admin.appointedAt && (
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5 text-[#D6AA48]" />
                    Appointed {new Date(admin.appointedAt).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                      year: 'numeric',
                    })}
                  </span>
                )}
                {admin.tier && (
                  <span className="inline-flex items-center gap-1">
                    <ShieldCheck className="h-3.5 w-3.5 text-[#D6AA48]" />
                    {admin.tier.replace(/_/g, ' ')}
                  </span>
                )}
              </div>
            </div>
          </div>

          {rightAction && <div className="flex flex-wrap gap-2 shrink-0">{rightAction}</div>}
        </div>

        {/* Dedicated Route Tab Bar preserving admin ID */}
        <nav
          aria-label="Administrator profile sections"
          className="mt-4 pt-3 border-t border-white/15 flex flex-wrap gap-1.5"
        >
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <Link
                key={tab.href}
                href={tab.href}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  tab.active
                    ? 'bg-[#D6AA48] text-[#101D35] shadow-sm'
                    : 'bg-white/10 text-slate-100 hover:bg-white/20'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </nav>
      </Card>
    </div>
  );
}
