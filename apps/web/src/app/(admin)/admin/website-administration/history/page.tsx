'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, History, MapPin, Search, ShieldCheck } from 'lucide-react';
import { PERMISSIONS } from '@babar/shared-types';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { Badge, Breadcrumbs, Button, Card, EmptyState, Input, Skeleton } from '@/components/ui/primitives';

type GlobalHistoryItem = {
  id: string;
  websiteAdminId: string;
  adminName: string;
  adminDesignation: string;
  adminCity: string;
  action: string;
  category: string;
  previousCityName: string | null;
  newCityName: string | null;
  previousRoleCode: string | null;
  newRoleCode: string | null;
  reason: string | null;
  createdAt: string;
  actor: { id: string; fullName: string; email: string } | null;
};

const CATEGORIES = [
  { key: 'ALL', label: 'All Activities' },
  { key: 'PROFILE', label: 'Profile Changes' },
  { key: 'ROLE', label: 'Role & Appointments' },
  { key: 'PERMISSION', label: 'Permission Changes' },
  { key: 'CITY_TRANSFER', label: 'City Transfers' },
  { key: 'SECURITY', label: 'Security Events' },
];

export default function AllAdministratorsHistoryPage() {
  const { user } = useApp();
  const canView = hasAnyPermission(user, [
    PERMISSIONS.WEBSITE_ADMIN_MANAGE,
    PERMISSIONS.AUDIT_READ,
    PERMISSIONS.PLATFORM_MANAGE,
  ]);
  const [category, setCategory] = useState('ALL');
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['all-website-admin-histories'],
    queryFn: () => apiFetch<{ items: GlobalHistoryItem[] }>('/admin/website-admins/history?limit=100'),
    enabled: canView,
  });

  const filtered = useMemo(() => {
    return (data?.items || []).filter((item) => {
      if (category !== 'ALL' && item.category !== category) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        return (
          item.adminName.toLowerCase().includes(q) ||
          item.action.toLowerCase().includes(q) ||
          (item.reason || '').toLowerCase().includes(q) ||
          item.adminCity.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [data?.items, category, search]);

  if (!canView) {
    return (
      <Card className="p-8 text-center">
        <ShieldCheck className="h-10 w-10 text-[#991B1B] mx-auto mb-2" />
        <h2 className="text-lg font-bold text-[#101D35]">Access Restricted</h2>
        <p className="text-sm text-[#475569] mt-1">
          Administrator history is visible only to authorized governance administrators.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5dfd0] pb-3.5">
        <p className="text-xs sm:text-sm text-[#475569]">
          Chronological audit trail of administrator appointments, city transfers, role updates, and permission modifications.
        </p>

        <Link href="/admin/website-administration">
          <Button variant="outline" size="sm">
            Website Administrators Directory
          </Button>
        </Link>
      </div>

      <Card className="p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="h-4 w-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              className="pl-9"
              placeholder="Search administrator, action, city, or reason..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {CATEGORIES.map((c) => (
              <button
                key={c.key}
                type="button"
                onClick={() => setCategory(c.key)}
                className={`px-3 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                  category === c.key
                    ? 'bg-[#101D35] text-[#D6AA48]'
                    : 'bg-[#F7F6F2] text-[#334155] hover:bg-[#ebe7dc]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        </div>
      </Card>

      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="No administrator history records match your filter"
          description="Try clearing the search query or switching activity categories."
        />
      ) : (
        <div className="space-y-3">
          {filtered.map((item) => (
            <Card key={item.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="navy">{item.action}</Badge>
                  <Badge tone="gold">{item.category.replace(/_/g, ' ')}</Badge>
                  <span className="text-sm font-bold text-[#101D35]">{item.adminName}</span>
                  <span className="text-xs text-[#237A5B] inline-flex items-center gap-1">
                    <MapPin className="h-3 w-3" /> {item.adminCity}
                  </span>
                </div>
                {item.reason && <p className="text-xs text-[#334155]">{item.reason}</p>}
                <div className="flex flex-wrap gap-3 text-[11px] text-[#475569]">
                  <span>
                    Performed by: <strong>{item.actor?.fullName || 'System'}</strong> (
                    {item.actor?.email || 'system'})
                  </span>
                  {item.previousCityName && item.newCityName && item.previousCityName !== item.newCityName && (
                    <span>
                      City: {item.previousCityName} → {item.newCityName}
                    </span>
                  )}
                  {item.previousRoleCode && item.newRoleCode && item.previousRoleCode !== item.newRoleCode && (
                    <span>
                      Role: {item.previousRoleCode} → {item.newRoleCode}
                    </span>
                  )}
                  <span>{new Date(item.createdAt).toLocaleString()}</span>
                </div>
              </div>

              <Link
                href={`/admin/website-administration/${item.websiteAdminId}/history`}
                className="shrink-0"
              >
                <Button variant="outline" size="sm">
                  View Admin Timeline <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
