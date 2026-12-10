'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, History, KeyRound, Lock, RotateCcw, ShieldCheck } from 'lucide-react';
import {
  ADMIN_PERMISSION_MODULES,
  PAGE_PERMISSION_ACTIONS,
  PagePermissionAction,
  PagePermissionMatrix,
  PagePermissionStatus,
  PERMISSIONS,
  RoleCode,
} from '@babar/shared-types';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { WebsiteAdminProfileNav } from '@/components/admin/WebsiteAdminProfileNav';
import { ButtonLoader, ErrorState } from '@/components/loading';
import { Badge, Button, Card, Input, Select, Skeleton } from '@/components/ui/primitives';

type PermissionsDetailPayload = {
  profile: {
    id: string;
    userId: string;
    fullName: string;
    designationEn: string;
    email: string;
    photoUrl: string | null;
    roleCode: string;
    roleName: string;
    tier: string;
    departmentCode: string;
    city: { id: string; code: string; name: string } | null;
    isActive: boolean;
  };
  isSuperAdmin: boolean;
  cityRestriction: string;
  departmentRestriction: string;
  inheritedPermissionCodes: string[];
  assignedPermissionCodes: string[];
  customGrantedCodes: string[];
  customRestrictedCodes: string[];
  pagePermissions: PagePermissionMatrix;
  inheritedMatrix: PagePermissionMatrix;
  permissionHistory: Array<{
    id: string;
    action: string;
    reason: string | null;
    createdAt: string;
    actor: { id: string; fullName: string; email: string } | null;
  }>;
  permissionAuditLogs: Array<{
    id: string;
    action: string;
    createdAt: string;
    actor: { id: string; fullName: string; email: string } | null;
    metadata: Record<string, unknown> | null;
  }>;
};

const GROUP_DISPLAY_TITLES: Record<string, string> = {
  'Governance & Administration': 'Governance & Cities',
  'Community Portals': 'Community Portals',
  'Jobs & Recruitment': 'Jobs & Recruitment',
  'Content & Media': 'Content & Media',
  Finance: 'Finance',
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

function StatusPill({ status }: { status: PagePermissionStatus }) {
  if (status === 'ALLOWED') return <Badge tone="green">Allowed</Badge>;
  if (status === 'RESTRICTED') return <Badge tone="red">Restricted</Badge>;
  return <Badge tone="slate">Not Assigned</Badge>;
}

export default function WebsiteAdminPermissionsPage() {
  const { id } = useParams<{ id: string }>();
  const { user: actor, toast, refreshUser } = useApp();
  const qc = useQueryClient();

  const [matrix, setMatrix] = useState<PagePermissionMatrix>({});
  const [departmentCode, setDepartmentCode] = useState('ALL');
  const [reason, setReason] = useState('');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['website-admin-permissions', id],
    queryFn: () =>
      apiFetch<PermissionsDetailPayload>(`/admin/website-admins/${id}/permissions`),
  });

  useEffect(() => {
    if (!data) return;
    setMatrix(data.pagePermissions);
    setDepartmentCode(data.profile.departmentCode || 'ALL');
  }, [data]);

  const canModifyPermissions = Boolean(
    actor &&
      (actor.roles.includes(RoleCode.SUPER_ADMIN) ||
        actor.roles.includes(RoleCode.MAIN_ADMIN) ||
        actor.permissions.includes(PERMISSIONS.WEBSITE_ADMIN_MANAGE)) &&
      (!data ||
        data.profile.userId !== actor.id ||
        actor.roles.includes(RoleCode.SUPER_ADMIN)),
  );

  const groupedModules = useMemo(() => {
    const groups = new Map<string, (typeof ADMIN_PERMISSION_MODULES)[number][]>();
    for (const m of ADMIN_PERMISSION_MODULES) {
      const list = groups.get(m.moduleGroup) || [];
      list.push(m);
      groups.set(m.moduleGroup, list);
    }
    return Array.from(groups.entries());
  }, []);

  const stats = useMemo(() => {
    let granted = 0;
    let restricted = 0;
    let customDiffs = 0;
    for (const mod of ADMIN_PERMISSION_MODULES) {
      for (const action of PAGE_PERMISSION_ACTIONS) {
        if (!mod.actionPermissions[action]?.length) continue;
        const st = matrix[mod.key]?.[action] || 'NOT_ASSIGNED';
        const inh = data?.inheritedMatrix?.[mod.key]?.[action] || 'NOT_ASSIGNED';
        if (st === 'ALLOWED') granted++;
        else if (st === 'RESTRICTED') restricted++;
        if (data && st !== inh) customDiffs++;
      }
    }
    return { granted, restricted, customDiffs };
  }, [matrix, data]);

  function toggleAction(pageKey: string, action: PagePermissionAction) {
    if (!canModifyPermissions || data?.isSuperAdmin) return;
    setMatrix((prev) => {
      const row = prev[pageKey] || {};
      const curr = row[action] || 'NOT_ASSIGNED';
      const next: PagePermissionStatus = curr === 'ALLOWED' ? 'RESTRICTED' : 'ALLOWED';
      return {
        ...prev,
        [pageKey]: {
          ...row,
          [action]: next,
        },
      };
    });
  }

  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch<PermissionsDetailPayload>(`/admin/website-admins/${id}/permissions`, {
        method: 'PATCH',
        body: JSON.stringify({
          pagePermissionsJson: matrix,
          departmentCode,
          reason: reason.trim() || 'Permissions updated via Administrator Permissions page',
        }),
      }),
    onSuccess: async () => {
      toast('Permissions saved and enforced server-side.', 'success');
      setReason('');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['website-admin-permissions', id] }),
        qc.invalidateQueries({ queryKey: ['website-admin-detail', id] }),
        qc.invalidateQueries({ queryKey: ['admin-website-admins'] }),
        qc.invalidateQueries({ queryKey: ['website-admin-history', id] }),
      ]);
      if (data?.profile.userId === actor?.id) {
        await refreshUser();
      }
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Failed to save permissions', 'error'),
  });

  const resetMutation = useMutation({
    mutationFn: () =>
      apiFetch<PermissionsDetailPayload>(`/admin/website-admins/${id}/permissions/reset`, {
        method: 'POST',
        body: JSON.stringify({
          reason: reason.trim() || 'Reset to role default permissions',
        }),
      }),
    onSuccess: async () => {
      toast('Permissions reset to role defaults.', 'success');
      setReason('');
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['website-admin-permissions', id] }),
        qc.invalidateQueries({ queryKey: ['website-admin-detail', id] }),
        qc.invalidateQueries({ queryKey: ['admin-website-admins'] }),
        qc.invalidateQueries({ queryKey: ['website-admin-history', id] }),
      ]);
      if (data?.profile.userId === actor?.id) {
        await refreshUser();
      }
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Reset failed', 'error'),
  });

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-36" />
        <Skeleton className="h-96" />
      </div>
    );
  }

  if (isError || !data) {
    return <ErrorState title="Unable to load administrator permissions" onRetry={() => refetch()} />;
  }

  return (
    <div className="space-y-6">
      <WebsiteAdminProfileNav admin={data.profile} sectionLabel="Permissions" />

      {/* Scope, Inherited Role & Restriction Overview */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="p-4 border-l-4 border-[#237A5B]">
          <div className="text-xs font-semibold text-[#475569]">Granted Module Actions</div>
          <div className="text-2xl font-bold text-[#101D35] mt-1">{stats.granted}</div>
          <div className="text-[11px] text-[#237A5B] mt-0.5">
            {data.assignedPermissionCodes.length} backend permission codes
          </div>
        </Card>
        <Card className="p-4 border-l-4 border-[#991B1B]">
          <div className="text-xs font-semibold text-[#475569]">Restricted Actions</div>
          <div className="text-2xl font-bold text-[#101D35] mt-1">{stats.restricted}</div>
          <div className="text-[11px] text-[#475569] mt-0.5">Blocked by backend RBAC</div>
        </Card>
        <Card className="p-4 border-l-4 border-[#D6AA48]">
          <div className="text-xs font-semibold text-[#475569]">Inherited Role</div>
          <div className="text-base font-bold text-[#101D35] mt-1">{data.profile.roleName}</div>
          <div className="text-[11px] text-[#475569] mt-0.5">
            {data.inheritedPermissionCodes.length} inherited • {stats.customDiffs} custom override(s)
          </div>
        </Card>
        <Card className="p-4 border-l-4 border-[#101D35]">
          <div className="text-xs font-semibold text-[#475569]">Scope Restrictions</div>
          <div className="text-xs font-bold text-[#101D35] mt-1">{data.cityRestriction}</div>
          <div className="text-xs font-semibold text-[#237A5B] mt-0.5">
            {data.departmentRestriction}
          </div>
        </Card>
      </div>

      {/* Permission Matrix Card */}
      <Card className="p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#efeae0] pb-4">
          <div>
            <h2 className="text-lg font-bold text-[#101D35] flex items-center gap-2">
              <KeyRound className="h-5 w-5 text-[#D6AA48]" />
              Granular Module &amp; Action Permissions
            </h2>
            <p className="text-xs text-[#475569] mt-0.5">
              Click any cell checkbox/toggle to allow or restrict View, Create, Edit, Delete, Approve, Publish, or Manage capabilities. All changes are validated server-side.
            </p>
          </div>

          {!canModifyPermissions && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#991B1B] bg-red-50 border border-red-200 px-3 py-1 rounded-full">
              <Lock className="h-3.5 w-3.5" /> Read-only: Requires Super Admin authorization
            </span>
          )}
        </div>

        {data.isSuperAdmin && (
          <div className="rounded-xl border border-[#D6AA48]/50 bg-[#FDF9EE] p-3.5 text-xs text-[#101D35] flex items-center gap-2">
            <ShieldCheck className="h-4 w-4 text-[#D6AA48] shrink-0" />
            <span>
              <strong>SUPER_ADMIN</strong> inherits unrestricted full platform permissions across all modules and cities.
            </span>
          </div>
        )}

        {/* Department Scope & Audit Note Row */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-[#FDFCF9] p-4 rounded-xl border border-[#efeae0]">
          <div>
            <label className="block text-xs font-bold text-[#101D35] mb-1">
              Department Restriction Scope
            </label>
            <Select
              disabled={!canModifyPermissions || data.isSuperAdmin}
              value={departmentCode}
              onChange={(e) => setDepartmentCode(e.target.value)}
            >
              {DEPARTMENTS.map((d) => (
                <option key={d} value={d}>
                  {d === 'ALL' ? 'ALL (Unrestricted City Departments)' : `${d} Department Only`}
                </option>
              ))}
            </Select>
          </div>
          <div className="md:col-span-2">
            <label className="block text-xs font-bold text-[#101D35] mb-1">
              Audit Reason / Note
            </label>
            <Input
              disabled={!canModifyPermissions}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Granted event moderation and restricted finance export"
            />
          </div>
        </div>

        {/* Grouped Module Matrix */}
        <div className="space-y-6">
          {groupedModules.map(([groupName, modules]) => (
            <div key={groupName} className="space-y-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-[#101D35] bg-[#F7F6F2] border border-[#efeae0] px-3 py-2 rounded-lg">
                {GROUP_DISPLAY_TITLES[groupName] || groupName}
              </h3>

              {/* Desktop / Tablet Table */}
              <div className="hidden md:block overflow-x-auto rounded-xl border border-[#efeae0]">
                <table className="w-full text-xs">
                  <thead className="bg-[#101D35] text-white">
                    <tr>
                      <th className="text-left px-3 py-2.5 font-semibold">Module / Page</th>
                      {PAGE_PERMISSION_ACTIONS.map((a) => (
                        <th key={a} className="text-center px-2 py-2.5 font-semibold capitalize">
                          {a}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#efeae0] bg-white">
                    {modules.map((mod) => (
                      <tr key={mod.key} className="hover:bg-[#FDFCF9]">
                        <td className="px-3 py-2.5 font-semibold text-[#101D35]">
                          {mod.label}
                          <div className="text-[10px] font-normal text-[#475569]">{mod.route}</div>
                        </td>
                        {PAGE_PERMISSION_ACTIONS.map((action) => {
                          const supported = (mod.actionPermissions[action]?.length || 0) > 0;
                          if (!supported) {
                            return (
                              <td key={action} className="text-center px-2 py-2.5 text-slate-300">
                                —
                              </td>
                            );
                          }
                          const st = matrix[mod.key]?.[action] || 'NOT_ASSIGNED';
                          const inh = data.inheritedMatrix?.[mod.key]?.[action] || 'NOT_ASSIGNED';
                          const isCustom = st !== inh;

                          return (
                            <td key={action} className="text-center px-2 py-2">
                              <div className="flex flex-col items-center gap-1">
                                <input
                                  type="checkbox"
                                  checked={st === 'ALLOWED'}
                                  disabled={!canModifyPermissions || data.isSuperAdmin}
                                  onChange={() => toggleAction(mod.key, action)}
                                  aria-label={`${mod.label} ${action}`}
                                  className="h-4 w-4 accent-[#237A5B] cursor-pointer"
                                />
                                <StatusPill status={st} />
                                {isCustom && (
                                  <span className="text-[9px] font-bold uppercase text-[#D6AA48]">
                                    Custom
                                  </span>
                                )}
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card Matrix (< md) */}
              <div className="md:hidden space-y-2">
                {modules.map((mod) => (
                  <div
                    key={mod.key}
                    className="rounded-xl border border-[#efeae0] bg-white p-3 space-y-2"
                  >
                    <div className="text-xs font-bold text-[#101D35]">{mod.label}</div>
                    <div className="grid grid-cols-2 gap-2">
                      {PAGE_PERMISSION_ACTIONS.map((action) => {
                        const supported = (mod.actionPermissions[action]?.length || 0) > 0;
                        if (!supported) return null;
                        const st = matrix[mod.key]?.[action] || 'NOT_ASSIGNED';
                        const inh = data.inheritedMatrix?.[mod.key]?.[action] || 'NOT_ASSIGNED';
                        const isCustom = st !== inh;
                        return (
                          <label
                            key={action}
                            className="flex items-center justify-between gap-1.5 rounded-lg border border-[#efeae0] bg-[#FDFCF9] px-2 py-1.5 text-[11px]"
                          >
                            <span className="flex items-center gap-1.5 font-medium capitalize text-[#101D35]">
                              <input
                                type="checkbox"
                                checked={st === 'ALLOWED'}
                                disabled={!canModifyPermissions || data.isSuperAdmin}
                                onChange={() => toggleAction(mod.key, action)}
                              />
                              {action}
                              {isCustom && <span className="text-[#D6AA48]">*</span>}
                            </span>
                            <StatusPill status={st} />
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Save & Reset Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[#efeae0]">
          <Button
            type="button"
            variant="outline"
            disabled={!canModifyPermissions || data.isSuperAdmin || resetMutation.isPending}
            onClick={() => resetMutation.mutate()}
          >
            <RotateCcw className="h-4 w-4" />
            Reset to Role Defaults
          </Button>

          <ButtonLoader
            type="button"
            variant="gold"
            loading={saveMutation.isPending}
            loadingText="Saving Permissions..."
            disabled={!canModifyPermissions || data.isSuperAdmin}
            onClick={() => saveMutation.mutate()}
          >
            <CheckCircle2 className="h-4 w-4" />
            Save Permissions
          </ButtonLoader>
        </div>
      </Card>

      {/* Permission Change History */}
      <Card className="p-5 sm:p-6 space-y-4">
        <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
          <History className="h-4 w-4 text-[#D6AA48]" />
          Permission Change History
        </h2>
        {data.permissionHistory.length === 0 && data.permissionAuditLogs.length === 0 ? (
          <p className="text-xs text-[#475569]">No permission changes recorded yet.</p>
        ) : (
          <div className="space-y-2">
            {data.permissionHistory.map((h) => (
              <div
                key={h.id}
                className="rounded-xl border border-[#efeae0] bg-[#FDFCF9] p-3 text-xs flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <Badge tone="navy">{h.action}</Badge>
                  <span className="ml-2 font-medium text-[#101D35]">
                    {h.reason || 'Permission settings updated'}
                  </span>
                  <div className="text-[11px] text-[#475569] mt-1">
                    By {h.actor?.fullName || 'System'} ({h.actor?.email || 'system'})
                  </div>
                </div>
                <span className="text-[#475569]">
                  {new Date(h.createdAt).toLocaleString('en-IN')}
                </span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
