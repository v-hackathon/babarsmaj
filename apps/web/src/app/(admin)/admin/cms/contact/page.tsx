'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, Mail, MapPin, Phone, Search } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Card, EmptyState, Input, Select, Textarea } from '@/components/ui/primitives';
import { ButtonLoader, TableSkeleton } from '@/components/loading';

type ContactRow = {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  cityName?: string | null;
  subject: string;
  message: string;
  status: string;
  adminNote?: string | null;
  respondedAt?: string | null;
  createdAt: string;
};

export default function AdminCmsContactInquiriesPage() {
  const { toast } = useApp();
  const qc = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const { data = [], isLoading } = useQuery({
    queryKey: ['admin-contact-inquiries', statusFilter, search],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (statusFilter !== 'ALL') qs.set('status', statusFilter);
      if (search.trim()) qs.set('search', search.trim());
      return apiFetch<ContactRow[]>(`/cms/admin/contact-inquiries?${qs.toString()}`);
    },
  });

  async function updateInquiry(row: ContactRow, status: string) {
    setBusyId(`${row.id}:${status}`);
    try {
      await apiFetch(`/cms/admin/contact-inquiries/${row.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          adminNote: notes[row.id] ?? row.adminNote ?? '',
        }),
      });
      toast(`Inquiry marked ${status}.`, 'success');
      qc.invalidateQueries({ queryKey: ['admin-contact-inquiries'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <p className="text-sm text-[#475569]">
        Track visitor and member inquiries submitted from Contact Us and homepage inquiry forms.
      </p>

      <Card className="p-4 flex flex-wrap gap-3 items-center justify-between">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            className="pl-9"
            placeholder="Search name, email, city, or subject..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select className="w-48" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="ALL">All Statuses</option>
          <option value="OPEN">Open</option>
          <option value="IN_PROGRESS">In Progress</option>
          <option value="RESOLVED">Resolved</option>
          <option value="ARCHIVED">Archived</option>
        </Select>
      </Card>

      {isLoading ? (
        <TableSkeleton rows={5} cols={3} />
      ) : data.length === 0 ? (
        <EmptyState title="No contact inquiries match your filter" />
      ) : (
        <div className="space-y-4">
          {data.map((row) => (
            <Card key={row.id} className="p-5 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-[#111D35]">{row.subject}</h2>
                  <div className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#475569]">
                    <span className="font-semibold text-[#111D35]">{row.fullName}</span>
                    <a href={`mailto:${row.email}`} className="text-[#1A5C46] hover:underline">
                      {row.email}
                    </a>
                    {row.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="h-3 w-3" /> {row.phone}
                      </span>
                    )}
                    {row.cityName && (
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="h-3 w-3 text-[#D6AA48]" /> {row.cityName}
                      </span>
                    )}
                    <span>
                      {new Date(row.createdAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                    </span>
                  </div>
                </div>
                <Badge
                  tone={
                    row.status === 'RESOLVED'
                      ? 'green'
                      : row.status === 'IN_PROGRESS'
                        ? 'gold'
                        : row.status === 'ARCHIVED'
                          ? 'slate'
                          : 'navy'
                  }
                >
                  {row.status}
                </Badge>
              </div>

              <p className="text-sm text-[#17243A] rounded-lg bg-[#F7F6F2] p-3.5 whitespace-pre-line">
                {row.message}
              </p>

              <div className="space-y-2 pt-1">
                <Textarea
                  rows={2}
                  placeholder="Internal response / resolution notes..."
                  value={notes[row.id] ?? row.adminNote ?? ''}
                  onChange={(e) => setNotes({ ...notes, [row.id]: e.target.value })}
                />
                <div className="flex flex-wrap gap-2">
                  <ButtonLoader
                    size="sm"
                    variant="outline"
                    loading={busyId === `${row.id}:IN_PROGRESS`}
                    onClick={() => updateInquiry(row, 'IN_PROGRESS')}
                  >
                    Mark In Progress
                  </ButtonLoader>
                  <ButtonLoader
                    size="sm"
                    variant="secondary"
                    loading={busyId === `${row.id}:RESOLVED`}
                    onClick={() => updateInquiry(row, 'RESOLVED')}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" /> Mark Resolved
                  </ButtonLoader>
                  <ButtonLoader
                    size="sm"
                    variant="ghost"
                    loading={busyId === `${row.id}:ARCHIVED`}
                    onClick={() => updateInquiry(row, 'ARCHIVED')}
                  >
                    Archive
                  </ButtonLoader>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
