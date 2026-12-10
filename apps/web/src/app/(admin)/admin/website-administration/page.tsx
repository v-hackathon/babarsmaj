'use client';

import React, { useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowRightLeft,
  Calendar,
  Camera,
  Edit3,
  ExternalLink,
  Eye,
  History,
  KeyRound,
  Lock,
  Mail,
  MapPin,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { PERMISSIONS } from '@babar/shared-types';
import { apiFetch, ApiError, uploadWithProgress } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import { AdminAvatar } from '@/components/admin/AdminAvatar';
import { ProfilePhotoCropperModal } from '@/components/shared/ProfilePhotoCropperModal';
import {
  Badge,
  Button,
  Card,
  ConfirmDialog,
  EmptyState,
  Input,
  Select,
  Skeleton,
  Textarea,
} from '@/components/ui/primitives';
import { ButtonLoader } from '@/components/loading';

type WebsiteAdminTier =
  | 'MAIN_WEBSITE_ADMIN'
  | 'CITY_ADMIN'
  | 'ASSISTANT_CITY_ADMIN'
  | 'CITY_TEAM_MANAGER';

type PermissionRow = { id: string; code: string; module: string; description?: string | null };
type RoleRow = {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  rolePermissions: Array<{ permission: PermissionRow }>;
};
type CityRow = { id: string; code: string; name: string; state: string; isFallbackCentral: boolean };
type CandidateUser = {
  id: string;
  fullName: string;
  email: string;
  userRoles: Array<{ role: { code: string; name: string } }>;
};

type WebsiteAdminRow = {
  id: string;
  userId: string;
  cityId: string | null;
  tier: WebsiteAdminTier;
  roleCode: string;
  departmentCode: string;
  fullName: string;
  designationEn: string;
  designationGu: string;
  designationHi: string;
  responsibilityEn: string | null;
  photoUrl: string | null;
  permissionsJson: string[] | null;
  appointedAt: string;
  deactivatedAt: string | null;
  isActive: boolean;
  sortOrder: number;
  city: { id: string; code: string; name: string } | null;
  user: {
    id: string;
    fullName: string;
    email: string;
    isActive: boolean;
    lastLoginAt: string | null;
  };
  appointedBy?: { id: string; fullName: string } | null;
  _count?: { histories: number };
};

type ConsolePayload = {
  items: WebsiteAdminRow[];
  cities: CityRow[];
  roles: RoleRow[];
  permissions: PermissionRow[];
  candidates: CandidateUser[];
};

const TIER_LABELS: Record<WebsiteAdminTier, string> = {
  MAIN_WEBSITE_ADMIN: 'Main Website Administrator',
  CITY_ADMIN: 'City Admin',
  ASSISTANT_CITY_ADMIN: 'Assistant City Admin',
  CITY_TEAM_MANAGER: 'City Management Team',
};

const ADMIN_ROLE_OPTIONS = [
  { code: 'SUPER_ADMIN', label: 'Super Admin / Main Website Admin' },
  { code: 'MAIN_ADMIN', label: 'Main Website Admin' },
  { code: 'CITY_ADMIN', label: 'City Admin' },
  { code: 'ASSISTANT_CITY_ADMIN', label: 'Assistant City Admin' },
  { code: 'CITY_DEPARTMENT_MANAGER', label: 'City Department Manager' },
  { code: 'CITY_STAFF', label: 'City Support Staff' },
];

const DEPARTMENT_OPTIONS = [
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

function formatDateInput(iso?: string | null): string {
  if (!iso) return new Date().toISOString().slice(0, 10);
  return iso.slice(0, 10);
}

function formatReadableDate(iso?: string | null): string {
  if (!iso) return '—';
  return new Date(iso).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function WebsiteAdministrationCmsPage() {
  const { user, toast } = useApp();
  const qc = useQueryClient();
  const canManage = hasAnyPermission(user, [
    PERMISSIONS.WEBSITE_ADMIN_MANAGE,
    PERMISSIONS.PLATFORM_MANAGE,
  ]);

  const { data, isLoading } = useQuery({
    queryKey: ['admin-website-admins'],
    queryFn: () => apiFetch<ConsolePayload>('/admin/website-admins'),
    enabled: canManage,
  });

  const [showCreateForm, setShowCreateForm] = useState(false);
  const [cityFilter, setCityFilter] = useState('ALL');
  const [roleFilter, setRoleFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL');
  const [search, setSearch] = useState('');

  // Create form state
  const [createForm, setCreateForm] = useState({
    userId: '',
    cityId: '',
    tier: 'CITY_ADMIN' as WebsiteAdminTier,
    roleCode: 'CITY_ADMIN',
    departmentCode: 'ALL',
    fullName: '',
    designationEn: '',
    designationGu: '',
    designationHi: '',
    responsibilityEn: '',
    appointedAt: formatDateInput(),
    reason: '',
    permissionsJson: [] as string[],
  });
  const createPhotoInputRef = useRef<HTMLInputElement | null>(null);
  const [createPhotoFile, setCreatePhotoFile] = useState<File | null>(null);
  const [creating, setCreating] = useState(false);

  // Cropper modal & remove dialog state
  const [cropAdmin, setCropAdmin] = useState<WebsiteAdminRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WebsiteAdminRow | null>(null);

  const permissionsByModule = useMemo(() => {
    const groups = new Map<string, PermissionRow[]>();
    for (const p of data?.permissions || []) {
      const list = groups.get(p.module) || [];
      list.push(p);
      groups.set(p.module, list);
    }
    return Array.from(groups.entries());
  }, [data?.permissions]);

  function getRoleDefaultPermissions(roleCode: string): string[] {
    const found = data?.roles?.find((r) => r.code === roleCode);
    return found ? found.rolePermissions.map((rp) => rp.permission.code) : [];
  }

  function handleSelectCandidateForCreate(userId: string) {
    const cand = data?.candidates.find((c) => c.id === userId);
    const defaultPerms =
      createForm.permissionsJson.length > 0
        ? createForm.permissionsJson
        : getRoleDefaultPermissions(createForm.roleCode);
    setCreateForm((prev) => ({
      ...prev,
      userId,
      fullName: cand?.fullName || prev.fullName,
      permissionsJson: defaultPerms,
    }));
  }

  function handleCreateRoleOrTierChange(nextTier: WebsiteAdminTier, nextRole?: string) {
    const derivedRole =
      nextRole ||
      (nextTier === 'MAIN_WEBSITE_ADMIN'
        ? 'MAIN_ADMIN'
        : nextTier === 'ASSISTANT_CITY_ADMIN'
          ? 'ASSISTANT_CITY_ADMIN'
          : nextTier === 'CITY_TEAM_MANAGER'
            ? 'CITY_DEPARTMENT_MANAGER'
            : 'CITY_ADMIN');
    setCreateForm((prev) => ({
      ...prev,
      tier: nextTier,
      roleCode: derivedRole,
      cityId: nextTier === 'MAIN_WEBSITE_ADMIN' ? '' : prev.cityId,
      permissionsJson: getRoleDefaultPermissions(derivedRole),
    }));
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (creating) return;
    setCreating(true);
    try {
      const created = await apiFetch<WebsiteAdminRow>('/admin/website-admins', {
        method: 'POST',
        body: JSON.stringify({
          ...createForm,
          cityId: createForm.tier === 'MAIN_WEBSITE_ADMIN' ? null : createForm.cityId || null,
        }),
      });
      if (createPhotoFile) {
        const fd = new FormData();
        fd.append('file', createPhotoFile);
        await uploadWithProgress(`/admin/website-admins/${created.id}/photo`, fd, {
          fileName: createPhotoFile.name,
          fileSize: createPhotoFile.size,
          label: 'Uploading administrator photo',
        }).promise;
      }
      toast('Website administrator appointed and permissions synced.', 'success');
      setShowCreateForm(false);
      setCreatePhotoFile(null);
      if (createPhotoInputRef.current) createPhotoInputRef.current.value = '';
      setCreateForm({
        userId: '',
        cityId: '',
        tier: 'CITY_ADMIN',
        roleCode: 'CITY_ADMIN',
        departmentCode: 'ALL',
        fullName: '',
        designationEn: '',
        designationGu: '',
        designationHi: '',
        responsibilityEn: '',
        appointedAt: formatDateInput(),
        reason: '',
        permissionsJson: [],
      });
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['admin-website-admins'] }),
        qc.invalidateQueries({ queryKey: ['website-administration'] }),
      ]);
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to appoint administrator', 'error');
    } finally {
      setCreating(false);
    }
  }

  const updateMutation = useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Record<string, unknown> }) =>
      apiFetch(`/admin/website-admins/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    onSuccess: () => {
      toast('Administrator status updated.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-website-admins'] });
      qc.invalidateQueries({ queryKey: ['website-administration'] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Update failed', 'error'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/admin/website-admins/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Website administrator profile removed.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-website-admins'] });
      qc.invalidateQueries({ queryKey: ['website-administration'] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Removal failed', 'error'),
  });

  const filteredItems = useMemo(() => {
    return (data?.items || []).filter((item) => {
      if (statusFilter === 'ACTIVE' && !item.isActive) return false;
      if (statusFilter === 'INACTIVE' && item.isActive) return false;
      if (cityFilter === 'PLATFORM' && item.cityId !== null) return false;
      if (cityFilter !== 'ALL' && cityFilter !== 'PLATFORM' && item.cityId !== cityFilter) {
        return false;
      }
      if (roleFilter !== 'ALL' && item.roleCode !== roleFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hit =
          item.fullName.toLowerCase().includes(q) ||
          item.designationEn.toLowerCase().includes(q) ||
          item.roleCode.toLowerCase().includes(q) ||
          (item.city?.name || '').toLowerCase().includes(q) ||
          item.user.email.toLowerCase().includes(q);
        if (!hit) return false;
      }
      return true;
    });
  }, [data?.items, statusFilter, cityFilter, roleFilter, search]);

  if (!canManage) {
    return (
      <Card className="p-8 text-center">
        <ShieldCheck className="h-10 w-10 text-[#991B1B] mx-auto mb-3" />
        <h2 className="text-xl font-bold text-[#111D35]">Restricted to Main / Super Administrator</h2>
        <p className="text-sm text-[#475569] mt-2">
          Only authorized Main Website Administrators with <code>website_admin:manage</code> permission can add, assign, or manage city website administrators.
        </p>
      </Card>
    );
  }

  const totalCount = data?.items?.length || 0;
  const activeCount = (data?.items || []).filter((i) => i.isActive).length;
  const cityAdminCount = (data?.items || []).filter(
    (i) => i.isActive && i.tier === 'CITY_ADMIN',
  ).length;
  const mainAdminCount = (data?.items || []).filter(
    (i) => i.isActive && i.tier === 'MAIN_WEBSITE_ADMIN',
  ).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 border-b border-[#e5dfd0] pb-4">
        <div className="space-y-1 max-w-4xl">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#237A5B]">
            Admin CMS • Governance
          </span>
          <p className="text-sm text-[#475569]">
            Centralized administrator directory — inspect full profiles, edit assignments, configure granular module permissions, audit history, and manage account security.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link href="/admin/governance">
            <Button variant="outline" size="sm">
              <MapPin className="h-4 w-4" />
              Manage Cities
            </Button>
          </Link>
          <Link href="/admin/website-administration/history">
            <Button variant="outline" size="sm">
              <History className="h-4 w-4" />
              Administrator History
            </Button>
          </Link>
          <Link href="/admin/reports">
            <Button variant="outline" size="sm">
              <Activity className="h-4 w-4" />
              City Reports
            </Button>
          </Link>
          <Link href="/leadership" target="_blank">
            <Button variant="outline" size="sm">
              <ExternalLink className="h-4 w-4" />
              View Public Page
            </Button>
          </Link>
          <Button
            variant="gold"
            size="sm"
            onClick={() => {
              const next = !showCreateForm;
              setShowCreateForm(next);
              if (next && createForm.permissionsJson.length === 0) {
                setCreateForm((prev) => ({
                  ...prev,
                  permissionsJson: getRoleDefaultPermissions(prev.roleCode),
                }));
              }
            }}
          >
            <Plus className="h-4 w-4" />
            {showCreateForm ? 'Close Form' : 'Add Website Administrator'}
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 border-l-4 border-[#101D35]">
          <div className="text-xs font-semibold text-[#475569]">Active Administrators</div>
          <div className="text-2xl font-bold text-[#111D35] mt-1">{activeCount}</div>
          <div className="text-[11px] text-[#475569] mt-0.5">{totalCount} total profiles</div>
        </Card>
        <Card className="p-4 border-l-4 border-[#D6AA48]">
          <div className="text-xs font-semibold text-[#475569]">Main Website Admins</div>
          <div className="text-2xl font-bold text-[#111D35] mt-1">{mainAdminCount}</div>
          <div className="text-[11px] text-[#237A5B] mt-0.5">Platform-wide oversight</div>
        </Card>
        <Card className="p-4 border-l-4 border-[#237A5B]">
          <div className="text-xs font-semibold text-[#475569]">City Website Admins</div>
          <div className="text-2xl font-bold text-[#111D35] mt-1">{cityAdminCount}</div>
          <div className="text-[11px] text-[#475569] mt-0.5">City-scoped governance</div>
        </Card>
        <Card className="p-4 border-l-4 border-[#475569]">
          <div className="text-xs font-semibold text-[#475569]">Configured Cities</div>
          <div className="text-2xl font-bold text-[#111D35] mt-1">{data?.cities?.length || 0}</div>
          <div className="text-[11px] text-[#475569] mt-0.5">Active database cities</div>
        </Card>
      </div>

      {/* Add New Website Administrator Form */}
      {showCreateForm && (
        <Card className="p-5 sm:p-6 border-2 border-[#D6AA48]/50">
          <h2 className="text-lg font-bold text-[#111D35] mb-4">
            Appoint New Website Administrator
          </h2>
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#111D35] mb-1">
                  Account / User *
                </label>
                <Select
                  required
                  value={createForm.userId}
                  onChange={(e) => handleSelectCandidateForCreate(e.target.value)}
                >
                  <option value="">Select verified user account...</option>
                  {(data?.candidates || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.fullName} ({c.email})
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111D35] mb-1">
                  Administrator Tier *
                </label>
                <Select
                  value={createForm.tier}
                  onChange={(e) =>
                    handleCreateRoleOrTierChange(e.target.value as WebsiteAdminTier)
                  }
                >
                  <option value="MAIN_WEBSITE_ADMIN">Main Website Administrator</option>
                  <option value="CITY_ADMIN">City Admin</option>
                  <option value="ASSISTANT_CITY_ADMIN">Assistant City Admin</option>
                  <option value="CITY_TEAM_MANAGER">City Management Team Role</option>
                </Select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111D35] mb-1">
                  RBAC Role *
                </label>
                <Select
                  value={createForm.roleCode}
                  onChange={(e) =>
                    handleCreateRoleOrTierChange(createForm.tier, e.target.value)
                  }
                >
                  {ADMIN_ROLE_OPTIONS.map((r) => (
                    <option key={r.code} value={r.code}>
                      {r.label}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#111D35] mb-1">
                  Assigned City {createForm.tier === 'MAIN_WEBSITE_ADMIN' ? '(Platform-Wide)' : '*'}
                </label>
                <Select
                  required={createForm.tier !== 'MAIN_WEBSITE_ADMIN'}
                  disabled={createForm.tier === 'MAIN_WEBSITE_ADMIN'}
                  value={createForm.cityId}
                  onChange={(e) => setCreateForm({ ...createForm, cityId: e.target.value })}
                >
                  <option value="">
                    {createForm.tier === 'MAIN_WEBSITE_ADMIN'
                      ? 'All Cities (Platform-Wide)'
                      : 'Select assigned city...'}
                  </option>
                  {(data?.cities || []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.state})
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111D35] mb-1">
                  Department Scope
                </label>
                <Select
                  value={createForm.departmentCode}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, departmentCode: e.target.value })
                  }
                >
                  {DEPARTMENT_OPTIONS.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </Select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#111D35] mb-1">
                  Date of Appointment
                </label>
                <Input
                  type="date"
                  value={createForm.appointedAt}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, appointedAt: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#111D35] mb-1">
                  Full Name *
                </label>
                <Input
                  required
                  value={createForm.fullName}
                  onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                  placeholder="Administrator display name"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111D35] mb-1">
                  Designation (English) *
                </label>
                <Input
                  required
                  value={createForm.designationEn}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, designationEn: e.target.value })
                  }
                  placeholder="e.g. Surat City Website Admin"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111D35] mb-1">
                  Profile Photo (JPEG / PNG / WebP)
                </label>
                <input
                  ref={createPhotoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setCreatePhotoFile(e.target.files?.[0] || null)}
                  className="w-full rounded-xl border border-[#d6cfc0] bg-white px-3 py-2 text-xs text-[#111D35]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-[#111D35] mb-1">
                  Responsibility Summary
                </label>
                <Textarea
                  rows={2}
                  value={createForm.responsibilityEn}
                  onChange={(e) =>
                    setCreateForm({ ...createForm, responsibilityEn: e.target.value })
                  }
                  placeholder="City operations, member verification, local events & reports..."
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-[#111D35] mb-1">
                  Appointment Note (Audit Log)
                </label>
                <Textarea
                  rows={2}
                  value={createForm.reason}
                  onChange={(e) => setCreateForm({ ...createForm, reason: e.target.value })}
                  placeholder="Optional reason / resolution reference"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold uppercase tracking-wider text-[#111D35]">
                  Assigned Role Permissions ({createForm.permissionsJson.length} selected)
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setCreateForm((prev) => ({
                      ...prev,
                      permissionsJson: getRoleDefaultPermissions(prev.roleCode),
                    }))
                  }
                  className="text-xs font-semibold text-[#237A5B] hover:underline cursor-pointer"
                >
                  Reset to Role Defaults
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 max-h-56 overflow-y-auto rounded-xl border border-[#e7e1d3] bg-[#FDFCF9] p-3">
                {permissionsByModule.map(([mod, list]) => (
                  <div key={mod} className="space-y-1">
                    <div className="text-[11px] font-bold uppercase text-[#111D35]">{mod}</div>
                    {list.map((p) => {
                      const checked = createForm.permissionsJson.includes(p.code);
                      return (
                        <label
                          key={p.code}
                          className="flex items-center gap-2 text-xs text-[#334155] cursor-pointer"
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={(e) =>
                              setCreateForm((prev) => ({
                                ...prev,
                                permissionsJson: e.target.checked
                                  ? [...prev.permissionsJson, p.code]
                                  : prev.permissionsJson.filter((c) => c !== p.code),
                              }))
                            }
                          />
                          <span className="truncate" title={p.code}>
                            {p.code}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setShowCreateForm(false)}>
                Cancel
              </Button>
              <ButtonLoader
                type="submit"
                variant="gold"
                loading={creating}
                loadingText="Appointing..."
              >
                Save &amp; Appoint Administrator
              </ButtonLoader>
            </div>
          </form>
        </Card>
      )}

      {/* Search & Multi-Filter Bar */}
      <Card className="p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[210px]">
          <Search className="h-4 w-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            className="pl-9"
            placeholder="Search administrators by name, designation, email, role, or city..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select
          className="w-full sm:w-48"
          aria-label="Filter by city"
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
        >
          <option value="ALL">All Cities &amp; Platform</option>
          <option value="PLATFORM">Platform-Wide (Main Admin)</option>
          {(data?.cities || []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select
          className="w-full sm:w-48"
          aria-label="Filter by role"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value)}
        >
          <option value="ALL">All Roles</option>
          {ADMIN_ROLE_OPTIONS.map((r) => (
            <option key={r.code} value={r.code}>
              {r.label}
            </option>
          ))}
        </Select>
        <Select
          className="w-full sm:w-40"
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
        >
          <option value="ALL">All Statuses</option>
          <option value="ACTIVE">Active Only</option>
          <option value="INACTIVE">Deactivated</option>
        </Select>
      </Card>

      {/* Administrator Profile Cards (Responsive 60/40 Desktop Grid, Stacked Tablet, 2-Col Mobile) */}
      {isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : filteredItems.length === 0 ? (
        <EmptyState
          title="No matching website administrators"
          description="Try clearing filters or click Add Website Administrator to appoint an administrator."
        />
      ) : (
        <div className="space-y-4">
          {filteredItems.map((admin) => (
            <Card
              key={admin.id}
              data-testid="admin-profile-card"
              className="p-4 sm:p-5 lg:p-6 hover:border-[#D6AA48]/80 transition-colors overflow-hidden"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* LEFT ~60% (7 cols desktop): Photo, Identity Badges & Multi-Column Details */}
                <div className="lg:col-span-7 min-w-0 space-y-3.5">
                  {/* Top Header Row: Photo + Name + Designation + Status */}
                  <div className="flex items-start gap-3.5 sm:gap-4 min-w-0">
                    <div className="relative shrink-0">
                      <AdminAvatar
                        fullName={admin.fullName}
                        photoUrl={admin.photoUrl}
                        size="lg"
                      />
                      <button
                        type="button"
                        onClick={() => setCropAdmin(admin)}
                        title="Upload, crop, or remove profile photograph"
                        aria-label={`Manage photo for ${admin.fullName}`}
                        className="absolute -bottom-1.5 -right-1.5 h-7 w-7 rounded-full bg-[#D6AA48] hover:bg-[#c59a3a] text-[#111D35] flex items-center justify-center shadow cursor-pointer border-2 border-white"
                      >
                        <Camera className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/admin/website-administration/${admin.id}`}
                          className="text-base sm:text-lg font-bold text-[#111D35] hover:text-[#237A5B] transition-colors break-words"
                        >
                          {admin.fullName}
                        </Link>
                        <Badge tone={admin.isActive ? 'green' : 'red'}>
                          {admin.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </div>

                      <div className="text-sm font-semibold text-[#237A5B] break-words">
                        {admin.designationEn}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <Badge tone={admin.tier === 'MAIN_WEBSITE_ADMIN' ? 'gold' : 'navy'}>
                          {TIER_LABELS[admin.tier]}
                        </Badge>
                        <Badge tone="slate">{admin.roleCode}</Badge>
                      </div>
                    </div>
                  </div>

                  {/* Readable Metadata Grid (never squeezed!) */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2 rounded-xl bg-[#FDFCF9] border border-[#efeae0] p-3 text-xs text-[#475569]">
                    <div className="flex items-center gap-2 min-w-0">
                      <MapPin className="h-3.5 w-3.5 text-[#D6AA48] shrink-0" />
                      <span className="truncate font-medium text-[#111D35]">
                        {admin.city
                          ? `${admin.city.name} (${admin.departmentCode})`
                          : 'Platform-Wide (All Cities)'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <Mail className="h-3.5 w-3.5 text-[#475569] shrink-0" />
                      <span className="break-all">{admin.user.email}</span>
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <Calendar className="h-3.5 w-3.5 text-[#475569] shrink-0" />
                      <span>Appointed: {formatReadableDate(admin.appointedAt)}</span>
                    </div>
                    <div className="flex items-center gap-2 min-w-0 font-semibold text-[#111D35]">
                      <KeyRound className="h-3.5 w-3.5 text-[#D6AA48] shrink-0" />
                      <span>{(admin.permissionsJson || []).length} permission(s)</span>
                    </div>
                  </div>

                  {admin.responsibilityEn && (
                    <p className="text-xs text-[#334155] leading-relaxed line-clamp-2">
                      {admin.responsibilityEn}
                    </p>
                  )}
                </div>

                {/* RIGHT ~40% (5 cols desktop, stacked grid on tablet/mobile): Clean 8 Action Buttons */}
                <div className="lg:col-span-5 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-2 pt-3 lg:pt-0 border-t lg:border-t-0 lg:border-l border-[#efeae0] lg:pl-5">
                  <Link href={`/admin/website-administration/${admin.id}`} className="w-full">
                    <Button size="sm" variant="gold" className="w-full justify-start">
                      <Eye className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">View Profile</span>
                    </Button>
                  </Link>

                  <Link href={`/admin/website-administration/${admin.id}/edit`} className="w-full">
                    <Button size="sm" variant="outline" className="w-full justify-start">
                      <Edit3 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Edit Profile</span>
                    </Button>
                  </Link>

                  <Link
                    href={`/admin/website-administration/${admin.id}/permissions`}
                    className="w-full"
                  >
                    <Button size="sm" variant="outline" className="w-full justify-start">
                      <KeyRound className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Permissions</span>
                    </Button>
                  </Link>

                  <Link href={`/admin/website-administration/${admin.id}/history`} className="w-full">
                    <Button size="sm" variant="outline" className="w-full justify-start">
                      <History className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">History ({admin._count?.histories || 0})</span>
                    </Button>
                  </Link>

                  <Link href={`/admin/website-administration/${admin.id}/security`} className="w-full">
                    <Button size="sm" variant="outline" className="w-full justify-start">
                      <Lock className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Security</span>
                    </Button>
                  </Link>

                  <Link href={`/admin/website-administration/${admin.id}/replace`} className="w-full">
                    <Button size="sm" variant="outline" className="w-full justify-start">
                      <ArrowRightLeft className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Replace</span>
                    </Button>
                  </Link>

                  <Button
                    size="sm"
                    variant={admin.isActive ? 'outline' : 'gold'}
                    className="w-full justify-start"
                    disabled={updateMutation.isPending}
                    onClick={() =>
                      updateMutation.mutate({
                        id: admin.id,
                        payload: {
                          isActive: !admin.isActive,
                          reason: admin.isActive
                            ? 'Deactivated by Main Administrator'
                            : 'Reactivated by Main Administrator',
                        },
                      })
                    }
                  >
                    {admin.isActive ? (
                      <>
                        <UserX className="h-3.5 w-3.5 text-[#991B1B] shrink-0" />
                        <span className="truncate">Deactivate</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">Activate</span>
                      </>
                    )}
                  </Button>

                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full justify-start text-[#991B1B] hover:bg-red-50"
                    disabled={deleteMutation.isPending}
                    onClick={() => setDeleteTarget(admin)}
                  >
                    <Trash2 className="h-3.5 w-3.5 text-[#991B1B] shrink-0" />
                    <span className="truncate">Remove</span>
                  </Button>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}

      {/* Photo Crop / Upload / Remove Modal */}
      {cropAdmin && (
        <ProfilePhotoCropperModal
          open={Boolean(cropAdmin)}
          memberId={cropAdmin.id}
          memberName={cropAdmin.fullName}
          uploadPath={`/admin/website-admins/${cropAdmin.id}/photo`}
          removePath={`/admin/website-admins/${cropAdmin.id}/photo`}
          currentPhotoUrl={cropAdmin.photoUrl}
          onClose={() => setCropAdmin(null)}
          onUploaded={() => {
            toast('Administrator photograph updated.', 'success');
            qc.invalidateQueries({ queryKey: ['admin-website-admins'] });
            qc.invalidateQueries({ queryKey: ['website-administration'] });
            qc.invalidateQueries({ queryKey: ['website-admin-detail', cropAdmin.id] });
          }}
          onRemoved={() => {
            toast('Administrator photograph removed.', 'success');
            qc.invalidateQueries({ queryKey: ['admin-website-admins'] });
            qc.invalidateQueries({ queryKey: ['website-administration'] });
            qc.invalidateQueries({ queryKey: ['website-admin-detail', cropAdmin.id] });
          }}
          onError={(msg) => toast(msg, 'error')}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onCancel={() => setDeleteTarget(null)}
        title={`Remove ${deleteTarget?.fullName || 'Administrator'}?`}
        description="This removes their Website Administrator assignment while preserving underlying audit history. Use Deactivate if you only wish to temporarily suspend portal access."
        confirmLabel={deleteMutation.isPending ? 'Removing...' : 'Remove Administrator'}
        onConfirm={() => {
          if (!deleteTarget) return;
          deleteMutation.mutate(deleteTarget.id, {
            onSuccess: () => setDeleteTarget(null),
          });
        }}
      />
    </div>
  );
}
