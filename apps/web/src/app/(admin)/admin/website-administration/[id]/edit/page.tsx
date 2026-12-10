'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, CheckCircle2, Lock, Trash2 } from 'lucide-react';
import { PERMISSIONS, RoleCode } from '@babar/shared-types';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { AdminAvatar } from '@/components/admin/AdminAvatar';
import { WebsiteAdminProfileNav } from '@/components/admin/WebsiteAdminProfileNav';
import { ProfilePhotoCropperModal } from '@/components/shared/ProfilePhotoCropperModal';
import { ButtonLoader, ErrorState } from '@/components/loading';
import { Button, Card, Input, Select, Skeleton, Textarea } from '@/components/ui/primitives';
import type { WebsiteAdminDetailPayload } from '../page';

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

export default function EditWebsiteAdminProfilePage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user: actor, toast, refreshUser } = useApp();
  const qc = useQueryClient();

  const [photoCropOpen, setPhotoCropOpen] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['website-admin-detail', id],
    queryFn: () => apiFetch<WebsiteAdminDetailPayload>(`/admin/website-admins/${id}`),
  });

  const [form, setForm] = useState({
    fullName: '',
    email: '',
    mobileNumber: '',
    designationEn: '',
    designationGu: '',
    designationHi: '',
    tier: 'CITY_ADMIN',
    roleCode: 'CITY_ADMIN',
    cityId: '',
    departmentCode: 'ALL',
    reportingToUserId: '',
    appointedAt: '',
    isActive: true,
    responsibilityEn: '',
    biography: '',
    reason: '',
  });

  useEffect(() => {
    if (!data) return;
    setForm({
      fullName: data.fullName || '',
      email: data.personal.email || '',
      mobileNumber: data.personal.mobileNumber || '',
      designationEn: data.designationEn || '',
      designationGu: data.designationGu || '',
      designationHi: data.designationHi || '',
      tier: data.tier || 'CITY_ADMIN',
      roleCode: data.roleCode || 'CITY_ADMIN',
      cityId: data.cityId || '',
      departmentCode: data.departmentCode || 'ALL',
      reportingToUserId: data.reportingToUserId || '',
      appointedAt: data.appointedAt ? data.appointedAt.slice(0, 10) : '',
      isActive: Boolean(data.isActive),
      responsibilityEn: data.responsibilityEn || '',
      biography: data.biography || '',
      reason: '',
    });
  }, [data]);

  const isPrivileged = Boolean(
    actor?.roles.includes(RoleCode.SUPER_ADMIN) ||
      actor?.roles.includes(RoleCode.MAIN_ADMIN) ||
      actor?.permissions.includes(PERMISSIONS.WEBSITE_ADMIN_MANAGE),
  );
  const isEditingSelfNonSuper =
    Boolean(data && actor && data.userId === actor.id && !actor.roles.includes(RoleCode.SUPER_ADMIN));

  const saveMutation = useMutation({
    mutationFn: () => {
      if (!form.fullName.trim()) {
        throw new Error('Full name is required.');
      }
      if (!form.email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email.trim())) {
        throw new Error('Please enter a valid email address.');
      }
      if (!form.designationEn.trim()) {
        throw new Error('Administrative designation is required.');
      }
      if (form.tier !== 'MAIN_WEBSITE_ADMIN' && !form.cityId) {
        throw new Error('Assigned city is required for City Administrators and department managers.');
      }

      const payload: Record<string, unknown> = {
        fullName: form.fullName.trim(),
        email: form.email.trim().toLowerCase(),
        mobileNumber: form.mobileNumber.trim() || null,
        designationEn: form.designationEn.trim(),
        designationGu: form.designationGu.trim() || form.designationEn.trim(),
        designationHi: form.designationHi.trim() || form.designationEn.trim(),
        responsibilityEn: form.responsibilityEn.trim() || null,
        biography: form.biography.trim() || null,
        reportingToUserId: form.reportingToUserId || null,
        appointedAt: form.appointedAt || undefined,
        reason: form.reason.trim() || 'Updated via Edit Administrator Profile page',
      };

      if (isPrivileged) {
        payload.cityId = form.tier === 'MAIN_WEBSITE_ADMIN' ? null : form.cityId || null;
        payload.departmentCode = form.departmentCode;
        payload.isActive = form.isActive;
        if (!isEditingSelfNonSuper) {
          payload.tier = form.tier;
          payload.roleCode = form.roleCode;
        }
      }

      return apiFetch<WebsiteAdminDetailPayload>(`/admin/website-admins/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
    },
    onSuccess: async () => {
      setFormError(null);
      setFormSuccess('Administrator profile changes saved successfully.');
      toast('Administrator profile updated.', 'success');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['website-admin-detail', id] }),
        qc.invalidateQueries({ queryKey: ['admin-website-admins'] }),
        qc.invalidateQueries({ queryKey: ['website-administration'] }),
        qc.invalidateQueries({ queryKey: ['website-admin-history', id] }),
      ]);
      if (data?.userId === actor?.id) {
        await refreshUser();
      }
    },
    onError: (err) => {
      const msg =
        err instanceof ApiError
          ? err.message
          : err instanceof Error
            ? err.message
            : 'Failed to save changes';
      setFormError(msg);
      setFormSuccess(null);
      toast(msg, 'error');
    },
  });

  const removePhotoMutation = useMutation({
    mutationFn: () => apiFetch(`/admin/website-admins/${id}/photo`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Profile photograph removed.', 'success');
      qc.invalidateQueries({ queryKey: ['website-admin-detail', id] });
      qc.invalidateQueries({ queryKey: ['admin-website-admins'] });
      qc.invalidateQueries({ queryKey: ['website-administration'] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Failed to remove photo', 'error'),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-36" />
        <Skeleton className="h-80" />
      </div>
    );
  }

  if (isError || !data) {
    return <ErrorState title="Unable to load administrator profile for editing" onRetry={() => refetch()} />;
  }

  return (
    <div className="space-y-6">
      <WebsiteAdminProfileNav admin={data} sectionLabel="Edit Profile" />

      <Card className="p-5 sm:p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#efeae0] pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#101D35]">Edit Administrator Profile</h2>
            <p className="text-xs text-[#475569]">
              Update photograph, personal contact details, designation, city assignment, reporting line, and account status.
            </p>
          </div>
          {!isPrivileged && (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#991B1B] bg-red-50 border border-red-200 px-3 py-1 rounded-full">
              <Lock className="h-3.5 w-3.5" /> Restricted fields locked
            </span>
          )}
        </div>

        {formError && (
          <div className="rounded-xl border border-red-300 bg-red-50 px-4 py-3 text-sm text-[#991B1B]">
            {formError}
          </div>
        )}
        {formSuccess && (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-[#166534] flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              {formSuccess}
            </span>
            <Link
              href={`/admin/website-administration/${id}`}
              className="text-xs font-bold underline"
            >
              View Updated Profile →
            </Link>
          </div>
        )}

        {/* Profile Photograph Preview & Cropper Controls */}
        <div className="rounded-xl border border-[#e7e1d3] bg-[#FDFCF9] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <AdminAvatar fullName={form.fullName || data.fullName} photoUrl={data.photoUrl} size="xl" />
            <div>
              <div className="text-sm font-bold text-[#101D35]">Profile Photograph</div>
              <p className="text-xs text-[#475569] mt-0.5">
                Supports JPEG, PNG, or WebP with 1:1 square cropping. Changes sync across Admin Portal &amp; Leadership directory.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="gold" size="sm" onClick={() => setPhotoCropOpen(true)}>
              <Camera className="h-4 w-4" />
              {data.photoUrl ? 'Upload / Replace & Crop' : 'Upload & Crop Photo'}
            </Button>
            {data.photoUrl && (
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={removePhotoMutation.isPending}
                onClick={() => removePhotoMutation.mutate()}
              >
                <Trash2 className="h-4 w-4" />
                Remove Photo
              </Button>
            )}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            saveMutation.mutate();
          }}
          className="space-y-5"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">Full Name *</label>
              <Input
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Email Address *
              </label>
              <Input
                required
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Phone Number
              </label>
              <Input
                value={form.mobileNumber}
                onChange={(e) => setForm({ ...form, mobileNumber: e.target.value })}
                placeholder="+91 98XXXXXXXX"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Designation (English) *
              </label>
              <Input
                required
                value={form.designationEn}
                onChange={(e) => setForm({ ...form, designationEn: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Designation (Gujarati)
              </label>
              <Input
                value={form.designationGu}
                onChange={(e) => setForm({ ...form, designationGu: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Designation (Hindi)
              </label>
              <Input
                value={form.designationHi}
                onChange={(e) => setForm({ ...form, designationHi: e.target.value })}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Administrator Tier
              </label>
              <Select
                disabled={!isPrivileged || isEditingSelfNonSuper}
                value={form.tier}
                onChange={(e) => setForm({ ...form, tier: e.target.value })}
              >
                <option value="MAIN_WEBSITE_ADMIN">Main Website Administrator</option>
                <option value="CITY_ADMIN">City Admin</option>
                <option value="ASSISTANT_CITY_ADMIN">Assistant City Admin</option>
                <option value="CITY_TEAM_MANAGER">City Team Manager</option>
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">RBAC Role</label>
              <Select
                disabled={!isPrivileged || isEditingSelfNonSuper}
                value={form.roleCode}
                onChange={(e) => setForm({ ...form, roleCode: e.target.value })}
              >
                {(data.options.roles || []).map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.name} ({r.code})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">Assigned City</label>
              <Select
                disabled={!isPrivileged || form.tier === 'MAIN_WEBSITE_ADMIN'}
                value={form.tier === 'MAIN_WEBSITE_ADMIN' ? '' : form.cityId}
                onChange={(e) => setForm({ ...form, cityId: e.target.value })}
              >
                <option value="">
                  {form.tier === 'MAIN_WEBSITE_ADMIN'
                    ? 'All Cities (Platform-Wide)'
                    : 'Select city...'}
                </option>
                {(data.options.cities || []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">Department</label>
              <Select
                disabled={!isPrivileged}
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
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Reporting Administrator
              </label>
              <Select
                value={form.reportingToUserId}
                onChange={(e) => setForm({ ...form, reportingToUserId: e.target.value })}
              >
                <option value="">Main Website Administrator</option>
                {(data.options.reportingCandidates || []).map((rc) => (
                  <option key={rc.id} value={rc.id}>
                    {rc.fullName} ({rc.email})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Appointment Date
              </label>
              <Input
                type="date"
                value={form.appointedAt}
                onChange={(e) => setForm({ ...form, appointedAt: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Account Status
              </label>
              <Select
                disabled={!isPrivileged}
                value={form.isActive ? 'ACTIVE' : 'INACTIVE'}
                onChange={(e) => setForm({ ...form, isActive: e.target.value === 'ACTIVE' })}
              >
                <option value="ACTIVE">Active Administrator</option>
                <option value="INACTIVE">Inactive / Deactivated</option>
              </Select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">
                Responsibilities
              </label>
              <Textarea
                rows={3}
                value={form.responsibilityEn}
                onChange={(e) => setForm({ ...form, responsibilityEn: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#101D35] mb-1">Biography</label>
              <Textarea
                rows={3}
                value={form.biography}
                onChange={(e) => setForm({ ...form, biography: e.target.value })}
                placeholder="Community background, leadership role summary..."
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-[#101D35] mb-1">
              Audit Reason / Note
            </label>
            <Input
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="e.g. Updated contact phone and city assignment"
            />
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[#efeae0]">
            <Button
              type="button"
              variant="outline"
              onClick={() => router.push(`/admin/website-administration/${id}`)}
            >
              Cancel
            </Button>
            <ButtonLoader
              type="submit"
              variant="gold"
              loading={saveMutation.isPending}
              loadingText="Saving Changes..."
            >
              <CheckCircle2 className="h-4 w-4" />
              Save Changes
            </ButtonLoader>
          </div>
        </form>
      </Card>

      <ProfilePhotoCropperModal
        open={photoCropOpen}
        memberId={data.id}
        memberName={data.fullName}
        uploadPath={`/admin/website-admins/${data.id}/photo`}
        removePath={`/admin/website-admins/${data.id}/photo`}
        currentPhotoUrl={data.photoUrl}
        onClose={() => setPhotoCropOpen(false)}
        onUploaded={() => {
          toast('Administrator photograph updated.', 'success');
          qc.invalidateQueries({ queryKey: ['website-admin-detail', id] });
          qc.invalidateQueries({ queryKey: ['admin-website-admins'] });
          qc.invalidateQueries({ queryKey: ['website-administration'] });
        }}
        onRemoved={() => {
          toast('Administrator photograph removed.', 'success');
          qc.invalidateQueries({ queryKey: ['website-admin-detail', id] });
          qc.invalidateQueries({ queryKey: ['admin-website-admins'] });
          qc.invalidateQueries({ queryKey: ['website-administration'] });
        }}
        onError={(msg) => toast(msg, 'error')}
      />
    </div>
  );
}
