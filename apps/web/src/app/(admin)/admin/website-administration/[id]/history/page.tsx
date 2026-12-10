'use client';

import React, { useState } from 'react';
import { useParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, Calendar, History, User } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import {
  WebsiteAdminNavProfile,
  WebsiteAdminProfileNav,
} from '@/components/admin/WebsiteAdminProfileNav';
import { ErrorState } from '@/components/loading';
import { Badge, Card, EmptyState, Skeleton } from '@/components/ui/primitives';

type TimelineEntry = {
  id: string;
  source: 'APPOINTMENT_HISTORY' | 'AUDIT_LOG';
  category: string;
  action: string;
  description: string;
  previousValue: string | null;
  updatedValue: string | null;
  actor: { id: string; fullName: string; email: string } | null;
  createdAt: string;
};

type HistoryDetailPayload = {
  profile: WebsiteAdminNavProfile & {
    user: { id: string; fullName: string; email: string; lastLoginAt: string | null };
  };
  timeline: TimelineEntry[];
};

const FILTER_OPTIONS = [
  { key: 'ALL', label: 'All Activities' },
  { key: 'PROFILE', label: 'Profile Changes' },
  { key: 'ROLE', label: 'Role Changes' },
  { key: 'PERMISSION', label: 'Permission Changes' },
  { key: 'SECURITY', label: 'Security Events' },
  { key: 'CITY_TRANSFER', label: 'City Transfers' },
];

export default function WebsiteAdminHistoryPage() {
  const { id } = useParams<{ id: string }>();
  const [category, setCategory] = useState('ALL');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['website-admin-history', id, category],
    queryFn: () =>
      apiFetch<HistoryDetailPayload>(
        `/admin/website-admins/${id}/history?category=${encodeURIComponent(category)}`,
      ),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-36" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  if (isError || !data) {
    return <ErrorState title="Unable to load administrator history" onRetry={() => refetch()} />;
  }

  return (
    <div className="space-y-6">
      <WebsiteAdminProfileNav admin={data.profile} sectionLabel="History" />

      <Card className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#efeae0] pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#101D35] flex items-center gap-2">
              <History className="h-5 w-5 text-[#D6AA48]" />
              Appointment &amp; Activity History
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Chronological audit log sourced directly from database appointment history, permission updates, city transfers, logins, and security events.
            </p>
          </div>
          {data.profile.user.lastLoginAt && (
            <Badge tone="navy">
              Last Login: {new Date(data.profile.user.lastLoginAt).toLocaleString('en-IN')}
            </Badge>
          )}
        </div>

        {/* Category Filters */}
        <div className="flex flex-wrap gap-2">
          {FILTER_OPTIONS.map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setCategory(opt.key)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                category === opt.key
                  ? 'bg-[#101D35] text-[#D6AA48] shadow-sm'
                  : 'bg-[#F7F6F2] text-[#334155] hover:bg-[#ebe7dc]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Timeline */}
        {data.timeline.length === 0 ? (
          <EmptyState
            title="No recorded entries for this activity filter"
            description="Try selecting All Activities to view the complete timeline."
          />
        ) : (
          <div className="relative pl-4 sm:pl-6 border-l-2 border-[#D6AA48]/50 space-y-4">
            {data.timeline.map((entry) => (
              <div
                key={entry.id}
                className="relative rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-4 shadow-xs"
              >
                <span className="absolute -left-[23px] sm:-left-[31px] top-5 h-3 w-3 rounded-full bg-[#D6AA48] border-2 border-[#101D35]" />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge tone="navy">{entry.action}</Badge>
                    <Badge tone="gold">{entry.category.replace(/_/g, ' ')}</Badge>
                    <Badge tone="slate">
                      {entry.source === 'APPOINTMENT_HISTORY' ? 'Governance Record' : 'Audit Log'}
                    </Badge>
                  </div>
                  <span className="text-xs text-[#475569] inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {new Date(entry.createdAt).toLocaleString('en-IN')}
                  </span>
                </div>

                <p className="text-sm font-semibold text-[#101D35] mt-2">{entry.description}</p>

                {(entry.previousValue || entry.updatedValue) && (
                  <div className="mt-2 inline-flex flex-wrap items-center gap-2 rounded-lg bg-white border border-[#efeae0] px-3 py-1.5 text-xs">
                    <span className="text-[#475569]">
                      Previous: <strong>{entry.previousValue || '—'}</strong>
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-[#D6AA48]" />
                    <span className="text-[#237A5B]">
                      Updated: <strong>{entry.updatedValue || '—'}</strong>
                    </span>
                  </div>
                )}

                <div className="mt-2.5 text-xs text-[#475569] inline-flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 text-[#101D35]" />
                  <span>
                    Performed by:{' '}
                    <strong className="text-[#101D35]">
                      {entry.actor?.fullName || 'System / Target User'}
                    </strong>
                    {entry.actor?.email ? ` (${entry.actor.email})` : ''}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
