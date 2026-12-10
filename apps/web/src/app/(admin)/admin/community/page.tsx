'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageSquare } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Card, Select } from '@/components/ui/primitives';
import { ButtonLoader, TableSkeleton } from '@/components/loading';

export default function AdminCommunityModerationPage() {
  const { toast } = useApp();
  const qc = useQueryClient();
  const [status, setStatus] = useState('APPROVED');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-community-posts', status],
    queryFn: () => apiFetch<{ items: Array<any> }>(`/community-share/posts?status=${status}&limit=30`),
  });

  const { data: reports } = useQuery({
    queryKey: ['admin-community-reports'],
    queryFn: () => apiFetch<Array<any>>('/community-share/admin/reports'),
  });

  async function moderate(id: string, body: { status?: string; isFeatured?: boolean }) {
    const actionName = body.status || (body.isFeatured !== undefined ? 'FEATURE' : 'UPDATE');
    const key = `${id}:${actionName}`;
    setBusyKey(key);
    try {
      await apiFetch(`/community-share/admin/posts/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(body),
      });
      toast('Post moderation updated.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-community-posts'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function resolveReport(id: string, nextStatus: string) {
    const key = `report:${id}:${nextStatus}`;
    setBusyKey(key);
    try {
      await apiFetch(`/community-share/admin/reports/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      toast('Report updated.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-community-reports'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs sm:text-sm text-[#475569]">
          Moderate community share posts, city highlights, and reported member submissions.
        </p>
        <Select className="w-48" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="PENDING">Pending Approval</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
          <option value="REMOVED">Removed</option>
        </Select>
      </div>

      {isLoading ? <TableSkeleton rows={5} cols={4} /> : (
        <div className="space-y-3">
          {data?.items?.map((p) => (
            <Card key={p.id} className="p-5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="font-bold text-[#101D35]">{p.title}</div>
                  <div className="text-xs text-[#475569]">
                    {p.author?.fullName} ({p.author?.memberNumber}) • {p.category} • {p.visibility}
                  </div>
                </div>
                <Badge tone="navy">{p.status}</Badge>
              </div>
              <p className="text-sm text-[#17243A]">{p.description}</p>
              <div className="flex flex-wrap gap-2 pt-2">
                <ButtonLoader
                  size="sm"
                  variant="secondary"
                  loading={busyKey === `${p.id}:APPROVED`}
                  loadingText="Approving..."
                  onClick={() => moderate(p.id, { status: 'APPROVED' })}
                >
                  Approve
                </ButtonLoader>
                <ButtonLoader
                  size="sm"
                  variant={p.isFeatured ? 'gold' : 'outline'}
                  loading={busyKey === `${p.id}:FEATURE`}
                  loadingText="Updating..."
                  onClick={() => moderate(p.id, { isFeatured: !p.isFeatured })}
                >
                  {p.isFeatured ? 'Unfeature' : 'Feature'}
                </ButtonLoader>
                <ButtonLoader
                  size="sm"
                  variant="outline"
                  loading={busyKey === `${p.id}:REJECTED`}
                  loadingText="Rejecting..."
                  onClick={() => moderate(p.id, { status: 'REJECTED' })}
                >
                  Reject
                </ButtonLoader>
                <ButtonLoader
                  size="sm"
                  variant="danger"
                  loading={busyKey === `${p.id}:REMOVED`}
                  loadingText="Deleting..."
                  onClick={() => moderate(p.id, { status: 'REMOVED' })}
                >
                  Remove
                </ButtonLoader>
              </div>
            </Card>
          ))}
        </div>
      )}

      {reports && reports.length > 0 && (
        <Card className="p-6 space-y-3">
          <h2 className="text-lg font-bold text-[#101D35]">Reported Posts</h2>
          {reports.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-[#F7F6F2] p-3 text-sm">
              <div>
                <strong>{r.post?.title}</strong> — {r.reason} ({r.status})
              </div>
              <div className="flex gap-2">
                <ButtonLoader
                  size="sm"
                  variant="outline"
                  loading={busyKey === `report:${r.id}:RESOLVED`}
                  loadingText="Resolving..."
                  onClick={() => resolveReport(r.id, 'RESOLVED')}
                >
                  Resolve
                </ButtonLoader>
                <ButtonLoader
                  size="sm"
                  variant="ghost"
                  loading={busyKey === `report:${r.id}:DISMISSED`}
                  loadingText="Dismissing..."
                  onClick={() => resolveReport(r.id, 'DISMISSED')}
                >
                  Dismiss
                </ButtonLoader>
              </div>
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
