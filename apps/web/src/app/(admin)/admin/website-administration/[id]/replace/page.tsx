'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRightLeft, CheckCircle2, MapPin, ShieldCheck } from 'lucide-react';
import { PERMISSIONS } from '@babar/shared-types';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { WebsiteAdminProfileNav } from '@/components/admin/WebsiteAdminProfileNav';
import { ButtonLoader, ErrorState } from '@/components/loading';
import { Badge, Button, Card, Input, Select, Skeleton, Textarea } from '@/components/ui/primitives';
import type { WebsiteAdminDetailPayload } from '../page';

type CandidateRow = {
  id: string;
  fullName: string;
  email: string;
};

type ConsoleListPayload = {
  candidates: CandidateRow[];
};

const DEPARTMENTS = [
  'ALL',
  'MEMBERS',
  'EVENTS',
  'MATRIMONIAL',
  'JOBS',
  'CONVENTIONS',
  'SCHOLARSHIPS',
  'WELFARE',
  'SUPPORT',
  'REPORTS',
];

export default function ReplaceWebsiteAdminPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user, toast } = useApp();
  const qc = useQueryClient();

  const canManage = hasAnyPermission(user, [
    PERMISSIONS.WEBSITE_ADMIN_MANAGE,
    PERMISSIONS.PLATFORM_MANAGE,
  ]);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['website-admin-detail', id],
    queryFn: () => apiFetch<WebsiteAdminDetailPayload>(`/admin/website-admins/${id}`),
    enabled: canManage,
  });

  const { data: consoleData } = useQuery({
    queryKey: ['admin-website-admins'],
    queryFn: () => apiFetch<ConsoleListPayload>('/admin/website-admins'),
    enabled: canManage,
  });

  const [form, setForm] = useState({
    newUserId: '',
    fullName: '',
    designationEn: '',
    responsibilityEn: '',
    roleCode: 'CITY_ADMIN',
    departmentCode: 'ALL',
    appointedAt: new Date().toISOString().slice(0, 10),
    reason: '',
  });
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;
    setForm((prev) => ({
      ...prev,
      designationEn: prev.designationEn || data.designationEn,
      responsibilityEn: prev.responsibilityEn || data.responsibilityEn || '',
      roleCode: data.roleCode || 'CITY_ADMIN',
      departmentCode: data.departmentCode || 'ALL',
    }));
  }, [data]);

  const replaceMutation = useMutation({
    mutationFn: () => {
      if (!form.newUserId) {
        throw new Error('Please choose an incoming replacement administrator.');
      }
      if (!form.reason.trim()) {
        throw new Error('Please record an appointment / handover reason for the audit log.');
      }
      return apiFetch<{ id: string }>(`/admin/website-admins/${id}/replace`, {
        method: 'POST',
        body: JSON.stringify(form),
      });
    },
    onSuccess: async (created) => {
      setFormError(null);
      toast('Administrator replaced and handover recorded in audit history.', 'success');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-website-admins'] }),
        qc.invalidateQueries({ queryKey: ['website-administration'] }),
        qc.invalidateQueries({ queryKey: ['website-admin-history'] }),
      ]);
      router.push(`/admin/website-administration/${created?.id || id}`);
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Replacement failed';
      setFormError(msg);
      toast(msg, 'error');
    },
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-36" />
        <Skeleton className="h-72" />
      </div>
    );
  }

  if (isError || !data) {
    return <ErrorState title="Unable to load administrator record" onRetry={() => refetch()} />;
  }

  const eligibleCandidates = (consoleData?.candidates || []).filter(
    (c) => c.id !== data.userId,
  );

  return (
    <div className="space-y-6">
      <WebsiteAdminProfileNav admin={data} sectionLabel="Replace Administrator" />

      <Card className="p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#efeae0] pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#101D35] flex items-center gap-2">
              <ArrowRightLeft className="h-5 w-5 text-[#D6AA48]" />
              Replace Administrator &amp; Handover Role
            </h2>
            <p className="text-xs text-[#475569] mt-1">
              Transition <strong>{data.city?.name || 'Platform-Wide'}</strong> administration cleanly from{' '}
              <strong>{data.fullName}</strong> to an incoming administrator while preserving full chronological audit history.
            </p>
          </div>
          <Badge tone={data.isActive ? 'green' : 'red'}>
            {data.isActive ? 'Currently Active' : 'Already Inactive'}
          </Badge>
        </div>

        <div className="rounded-xl border border-[#e7e1d3] bg-[#FDFCF9] p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div>
            <div className="text-[#475569]">Outgoing Administrator</div>
            <div className="font-bold text-[#101D35] mt-0.5 text-sm">{data.fullName}</div>
            <div className="text-[#237A5B] font-semibold">{data.designationEn}</div>
          </div>
          <div>
            <div className="text-[#475569]">Scope &amp; Assignment</div>
            <div className="font-semibold text-[#101D35] mt-0.5 flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-[#D6AA48]" />
              {data.city?.name || 'All Cities (Platform-Wide)'} • {data.departmentCode}
            </div>
            <div className="text-[#475569] mt-0.5">Role: {data.roleCode}</div>
          </div>
          <div>
            <div className="text-[#475569]">Handover Impact</div>
            <div className="font-medium text-[#334155] mt-0.5 flex items-start gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#237A5B] shrink-0" />
              Outgoing profile is archived as deactivated while incoming admin inherits city &amp; role scope.
            </div>
          </div>
        </div>

        {formError && (
          <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-xs font-medium text-[#991B1B]">
            {formError}
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            replaceMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Incoming Replacement User *
              </label>
              <Select
                required
                value={form.newUserId}
                onChange={(e) => {
                  const picked = eligibleCandidates.find((c) => c.id === e.target.value);
                  setForm((prev) => ({
                    ...prev,
                    newUserId: e.target.value,
                    fullName: picked?.fullName || prev.fullName,
                  }));
                }}
              >
                <option value="">Select incoming administrator...</option>
                {eligibleCandidates.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} ({c.email})
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Incoming Display Name *
              </label>
              <Input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Full display name for leadership directory"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Administrative Designation *
              </label>
              <Input
                required
                value={form.designationEn}
                onChange={(e) => setForm({ ...form, designationEn: e.target.value })}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Department Assignment
              </label>
              <Select
                value={form.departmentCode}
                onChange={(e) => setForm({ ...form, departmentCode: e.target.value })}
              >
                {DEPARTMENTS.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Appointment Effective Date
              </label>
              <Input
                type="date"
                value={form.appointedAt}
                onChange={(e) => setForm({ ...form, appointedAt: e.target.value })}
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Role Code
              </label>
              <Select
                value={form.roleCode}
                onChange={(e) => setForm({ ...form, roleCode: e.target.value })}
              >
                <option value="MAIN_ADMIN">Main Website Admin</option>
                <option value="CITY_ADMIN">City Admin</option>
                <option value="ASSISTANT_CITY_ADMIN">Assistant City Admin</option>
                <option value="CITY_DEPARTMENT_MANAGER">City Department Manager</option>
                <option value="CITY_STAFF">City Staff</option>
              </Select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Responsibility Description
            </label>
            <Textarea
              rows={2}
              value={form.responsibilityEn}
              onChange={(e) => setForm({ ...form, responsibilityEn: e.target.value })}
              placeholder="Outline key operational responsibilities for this assignment..."
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Reason for Replacement (Recorded in Audit Log) *
            </label>
            <Textarea
              rows={2}
              required
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="e.g., Scheduled city term handover, regional restructuring, or promotion"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <Link href={`/admin/website-administration/${id}`}>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </Link>
            <ButtonLoader
              type="submit"
              variant="gold"
              loading={replaceMutation.isPending}
              loadingText="Completing Handover..."
            >
              <CheckCircle2 className="h-4 w-4" />
              Confirm Administrator Replacement
            </ButtonLoader>
          </div>
        </form>
      </Card>
    </div>
  );
}
