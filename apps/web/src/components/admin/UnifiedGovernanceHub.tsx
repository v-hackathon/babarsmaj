'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Activity,
  ArrowRightLeft,
  BarChart3,
  Building2,
  CheckCircle2,
  KeyRound,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { CITY_DEPARTMENT_CODES, PERMISSIONS, RoleCode } from '@babar/shared-types';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { hasAnyPermission } from '@/lib/rbac';
import {
  Badge,
  Button,
  Card,
  EmptyState,
  Input,
  Select,
  Skeleton,
} from '@/components/ui/primitives';

export type HubTab = 'cities' | 'teams' | 'requests' | 'comparison' | 'roles' | 'audit';

type CityDepartmentCode = (typeof CITY_DEPARTMENT_CODES)[number];

type CityAssignment = {
  id: string;
  cityId: string;
  userId: string;
  departmentCode: string;
  roleTitle: string;
  isActive: boolean;
  user: { id: string; fullName: string; email: string };
};

type CityRow = {
  id: string;
  code: string;
  name: string;
  state: string;
  district: string | null;
  isActive: boolean;
  isFallbackCentral: boolean;
  assignments: CityAssignment[];
  metrics: {
    totalAssigned: number;
    totalOriginated: number;
    pendingCount: number;
    approvedCount: number;
    rejectedCount: number;
    fallbackCount: number;
  };
};

type CityRequestRow = {
  id: string;
  requestCode: string;
  entityType: string;
  entityId: string;
  originalCityName: string | null;
  departmentCode: string;
  status: string;
  isFallbackAssigned: boolean;
  createdAt: string;
  updatedAt: string;
  member?: { id: string; memberNumber: string; fullName: string } | null;
  city?: { id: string; code: string; name: string } | null;
  assignedCity?: { id: string; code: string; name: string; isFallbackCentral: boolean } | null;
  assignedAdmin?: { id: string; fullName: string; email: string } | null;
};

type StaffCandidate = {
  id: string;
  fullName: string;
  email: string;
  userRoles: Array<{ role: { code: string; name: string } }>;
};

const DEPARTMENTS: readonly CityDepartmentCode[] = CITY_DEPARTMENT_CODES;

const CITY_ROLES: Array<{ code: RoleCode; label: string }> = [
  { code: RoleCode.CITY_ADMIN, label: 'City Admin' },
  { code: RoleCode.CITY_DEPARTMENT_MANAGER, label: 'City Department Manager' },
  { code: RoleCode.CITY_STAFF, label: 'City Staff' },
];

export function UnifiedGovernanceHub({ initialTab = 'cities' }: { initialTab?: HubTab }) {
  const { user, toast } = useApp();
  const qc = useQueryClient();
  const searchParams = useSearchParams();

  const canReadCities = hasAnyPermission(user, [PERMISSIONS.CITIES_READ, PERMISSIONS.CITIES_MANAGE]);
  const canManageCities = hasAnyPermission(user, [PERMISSIONS.CITIES_MANAGE]);
  const canManageRoles = hasAnyPermission(user, [PERMISSIONS.ROLES_MANAGE, PERMISSIONS.DEPARTMENTS_MANAGE]);
  const canReadAudit = hasAnyPermission(user, [PERMISSIONS.AUDIT_READ]);

  const tabFromUrl = searchParams.get('tab') as HubTab | null;
  const resolvedDefault: HubTab =
    tabFromUrl && ['cities', 'teams', 'requests', 'comparison', 'roles', 'audit'].includes(tabFromUrl)
      ? tabFromUrl
      : initialTab;

  const [tab, setTab] = useState<HubTab>(resolvedDefault);

  useEffect(() => {
    if (tabFromUrl && ['cities', 'teams', 'requests', 'comparison', 'roles', 'audit'].includes(tabFromUrl)) {
      setTab(tabFromUrl);
    }
  }, [tabFromUrl]);

  // If user lacks permission for initial tab, jump to first permitted tab
  useEffect(() => {
    const cityTabs: HubTab[] = ['cities', 'teams', 'requests', 'comparison'];
    if (cityTabs.includes(tab) && !canReadCities) {
      if (canManageRoles) setTab('roles');
      else if (canReadAudit) setTab('audit');
    } else if (tab === 'roles' && !canManageRoles) {
      if (canReadCities) setTab('cities');
      else if (canReadAudit) setTab('audit');
    } else if (tab === 'audit' && !canReadAudit) {
      if (canReadCities) setTab('cities');
      else if (canManageRoles) setTab('roles');
    }
  }, [tab, canReadCities, canManageRoles, canReadAudit]);

  // City form & modals
  const [showAddCity, setShowAddCity] = useState(false);
  const [cityForm, setCityForm] = useState({
    code: '',
    name: '',
    state: 'Gujarat',
    district: '',
    isFallbackCentral: false,
  });

  const [selectedCityId, setSelectedCityId] = useState<string>('');
  const [assignCityForm, setAssignCityForm] = useState({
    userId: '',
    departmentCode: 'ALL' as CityDepartmentCode,
    roleTitle: '',
    roleCode: RoleCode.CITY_DEPARTMENT_MANAGER,
  });

  const [reqFilters, setReqFilters] = useState({
    cityId: '',
    departmentCode: '',
    status: '',
    isFallbackAssigned: '',
    search: '',
    dateFrom: '',
    dateTo: '',
    page: 1,
  });

  const [transferTarget, setTransferTarget] = useState<CityRequestRow | null>(null);
  const [transferCityId, setTransferCityId] = useState('');
  const [transferAdminId, setTransferAdminId] = useState('');
  const [transferReason, setTransferReason] = useState('');

  // Roles & Permissions state
  const [roleAssignForm, setRoleAssignForm] = useState({ userId: '', roleCode: 'CITY_ADMIN' });
  const [roleUserSearch, setRoleUserSearch] = useState('');
  const [showMatrix, setShowMatrix] = useState(false);

  // Audit Logs filters
  const [auditFilters, setAuditFilters] = useState({
    search: '',
    entityType: '',
    dateFrom: '',
    dateTo: '',
    page: 1,
  });

  // Queries
  const { data: cities = [], isLoading: loadingCities } = useQuery<CityRow[]>({
    queryKey: ['admin-cities'],
    queryFn: () => apiFetch<CityRow[]>('/admin/cities'),
    enabled: canReadCities,
  });

  const activeCityId = selectedCityId || cities[0]?.id || '';
  const selectedCity = useMemo(
    () => cities.find((c) => c.id === activeCityId) || null,
    [cities, activeCityId],
  );

  const { data: staffCandidates = [] } = useQuery<StaffCandidate[]>({
    queryKey: ['admin-city-staff-candidates'],
    queryFn: () => apiFetch<StaffCandidate[]>('/admin/cities/staff-candidates'),
    enabled: canManageCities,
  });

  const { data: requestsRes, isLoading: loadingRequests } = useQuery<{
    items: CityRequestRow[];
    meta: { page: number; limit: number; total: number; totalPages: number };
  }>({
    queryKey: ['admin-city-requests', reqFilters],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (reqFilters.cityId) qs.set('cityId', reqFilters.cityId);
      if (reqFilters.departmentCode) qs.set('departmentCode', reqFilters.departmentCode);
      if (reqFilters.status) qs.set('status', reqFilters.status);
      if (reqFilters.isFallbackAssigned) qs.set('isFallbackAssigned', reqFilters.isFallbackAssigned);
      if (reqFilters.search.trim()) qs.set('search', reqFilters.search.trim());
      if (reqFilters.dateFrom) qs.set('dateFrom', reqFilters.dateFrom);
      if (reqFilters.dateTo) qs.set('dateTo', reqFilters.dateTo);
      qs.set('page', String(reqFilters.page));
      return apiFetch(`/admin/cities/requests?${qs.toString()}`);
    },
    enabled: canReadCities && tab === 'requests',
  });

  const { data: rbac, isLoading: loadingRbac } = useQuery<any>({
    queryKey: ['admin-roles'],
    queryFn: () => apiFetch<any>('/admin/roles'),
    enabled: canManageRoles && tab === 'roles',
  });

  const { data: auditRes, isLoading: loadingAudit } = useQuery<{
    items: Array<any>;
    meta: { total: number; page: number; totalPages: number };
  }>({
    queryKey: ['admin-audit-logs', auditFilters],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(auditFilters.page), limit: '25' });
      if (auditFilters.search.trim()) qs.set('search', auditFilters.search.trim());
      if (auditFilters.entityType.trim()) qs.set('entityType', auditFilters.entityType.trim());
      if (auditFilters.dateFrom) qs.set('dateFrom', auditFilters.dateFrom);
      if (auditFilters.dateTo) qs.set('dateTo', auditFilters.dateTo);
      return apiFetch(`/admin/audit-logs?${qs.toString()}`);
    },
    enabled: canReadAudit && tab === 'audit',
  });

  // Mutations
  const createCityMutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/cities', { method: 'POST', body: JSON.stringify(cityForm) }),
    onSuccess: () => {
      toast('City hub created successfully.', 'success');
      setShowAddCity(false);
      setCityForm({ code: '', name: '', state: 'Gujarat', district: '', isFallbackCentral: false });
      qc.invalidateQueries({ queryKey: ['admin-cities'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const updateCityMutation = useMutation({
    mutationFn: (payload: { id: string; isActive?: boolean; isFallbackCentral?: boolean }) =>
      apiFetch(`/admin/cities/${payload.id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
    onSuccess: () => {
      toast('City updated.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-cities'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const assignCityRoleMutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/cities/assignments', {
        method: 'POST',
        body: JSON.stringify({
          cityId: activeCityId,
          userId: assignCityForm.userId,
          departmentCode: assignCityForm.departmentCode,
          roleTitle: assignCityForm.roleTitle,
          roleCode: assignCityForm.roleCode,
        }),
      }),
    onSuccess: () => {
      toast('City team assignment saved.', 'success');
      setAssignCityForm({
        userId: '',
        departmentCode: 'ALL',
        roleTitle: '',
        roleCode: RoleCode.CITY_DEPARTMENT_MANAGER,
      });
      qc.invalidateQueries({ queryKey: ['admin-cities'] });
      qc.invalidateQueries({ queryKey: ['admin-roles'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const revokeCityAssignmentMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/admin/cities/assignments/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('City team assignment removed.', 'info');
      qc.invalidateQueries({ queryKey: ['admin-cities'] });
      qc.invalidateQueries({ queryKey: ['admin-roles'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const transferMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/admin/cities/requests/${transferTarget!.id}/transfer`, {
        method: 'POST',
        body: JSON.stringify({
          targetCityId: transferCityId,
          targetAdminId: transferAdminId || undefined,
          reason: transferReason || undefined,
        }),
      }),
    onSuccess: () => {
      toast('Request transferred to target city team.', 'success');
      setTransferTarget(null);
      setTransferCityId('');
      setTransferAdminId('');
      setTransferReason('');
      qc.invalidateQueries({ queryKey: ['admin-city-requests'] });
      qc.invalidateQueries({ queryKey: ['admin-cities'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const assignGlobalRoleMutation = useMutation({
    mutationFn: () =>
      apiFetch('/admin/roles/assign', {
        method: 'POST',
        body: JSON.stringify({
          userId: roleAssignForm.userId || rbac?.users?.[0]?.id,
          roleCode: roleAssignForm.roleCode,
        }),
      }),
    onSuccess: () => {
      toast('Global role assigned cleanly.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-roles'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const revokeGlobalRoleMutation = useMutation({
    mutationFn: (userRoleId: string) =>
      apiFetch(`/admin/roles/${userRoleId}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Role revoked.', 'info');
      qc.invalidateQueries({ queryKey: ['admin-roles'] });
    },
    onError: (err: Error) => toast(err.message, 'error'),
  });

  const summary = useMemo(() => {
    const activeCities = cities.filter((c) => c.isActive).length;
    const centralHub = cities.find((c) => c.isFallbackCentral)?.name || 'Rajkot';
    const totalRequests = cities.reduce((acc, c) => acc + c.metrics.totalAssigned, 0);
    const totalPending = cities.reduce((acc, c) => acc + c.metrics.pendingCount, 0);
    const totalFallback = cities.reduce((acc, c) => acc + c.metrics.fallbackCount, 0);
    return { activeCities, centralHub, totalRequests, totalPending, totalFallback };
  }, [cities]);

  const transferCityTeam = useMemo(
    () => cities.find((c) => c.id === transferCityId)?.assignments || [],
    [cities, transferCityId],
  );

  const filteredRbacUsers = useMemo(() => {
    const list = rbac?.users || [];
    if (!roleUserSearch.trim()) return list;
    const q = roleUserSearch.trim().toLowerCase();
    return list.filter(
      (u: any) =>
        u.fullName?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.userRoles?.some((ur: any) => ur.role?.code?.toLowerCase().includes(q)),
    );
  }, [rbac, roleUserSearch]);

  const navTabs: Array<{ key: HubTab; label: string; icon: React.ComponentType<{ className?: string }>; visible: boolean }> = [
    { key: 'cities', label: 'Cities Directory', icon: Building2, visible: canReadCities },
    { key: 'teams', label: 'City Teams & Managers', icon: Users, visible: canReadCities },
    { key: 'requests', label: 'Routed Requests & Transfers', icon: ArrowRightLeft, visible: canReadCities },
    { key: 'comparison', label: 'City Performance', icon: BarChart3, visible: canReadCities },
    { key: 'roles', label: 'Roles & Permissions', icon: ShieldCheck, visible: canManageRoles },
    { key: 'audit', label: 'Audit Logs', icon: Activity, visible: canReadAudit },
  ];

  return (
    <div className="space-y-5">
      {/* Sub-header & Action Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#e5dfd0] pb-3.5">
        <p className="text-xs sm:text-sm text-[#475569]">
          Unified workspace for city routing, Rajkot central fallback, team assignments, RBAC roles &amp; permissions, and immutable audit logs.
        </p>
        {canManageCities && ['cities', 'teams', 'requests', 'comparison'].includes(tab) && (
          <Button variant="gold" size="sm" onClick={() => setShowAddCity((v) => !v)}>
            <Plus className="h-4 w-4" /> {showAddCity ? 'Close Form' : 'Add New City'}
          </Button>
        )}
      </div>

      {/* Global City Routing KPI Strip */}
      {canReadCities && !loadingCities && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
          <Card className="p-3.5">
            <div className="text-xs text-[#475569]">Active Cities</div>
            <div className="text-xl font-bold text-[#101D35] mt-1">{summary.activeCities}</div>
          </Card>
          <Card className="p-3.5 border-[#D6A84B]">
            <div className="text-xs text-[#475569]">Central Fallback Hub</div>
            <div className="text-xl font-bold text-[#101D35] mt-1">{summary.centralHub}</div>
          </Card>
          <Card className="p-3.5">
            <div className="text-xs text-[#475569]">Routed Requests</div>
            <div className="text-xl font-bold text-[#101D35] mt-1">{summary.totalRequests}</div>
          </Card>
          <Card className="p-3.5">
            <div className="text-xs text-[#475569]">Pending Approvals</div>
            <div className="text-xl font-bold text-[#D6A84B] mt-1">{summary.totalPending}</div>
          </Card>
          <Card className="p-3.5 col-span-2 sm:col-span-1">
            <div className="text-xs text-[#475569]">Fallback Assigned</div>
            <div className="text-xl font-bold text-[#28745B] mt-1">{summary.totalFallback}</div>
          </Card>
        </div>
      )}

      {/* Add City Drawer */}
      {showAddCity && canManageCities && (
        <Card className="p-4 border-[#D6A84B] bg-[#FFFDF8]">
          <h2 className="text-sm font-bold text-[#101D35] mb-3">Create City Hub</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createCityMutation.mutate();
            }}
            className="grid sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end"
          >
            <div>
              <label className="text-xs font-semibold text-[#101D35] block mb-1">City Code *</label>
              <Input
                placeholder="e.g. JAMNAGAR"
                value={cityForm.code}
                onChange={(e) => setCityForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))}
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#101D35] block mb-1">City Name *</label>
              <Input
                placeholder="e.g. Jamnagar"
                value={cityForm.name}
                onChange={(e) => setCityForm((p) => ({ ...p, name: e.target.value }))}
                required
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#101D35] block mb-1">District</label>
              <Input
                placeholder="e.g. Jamnagar"
                value={cityForm.district}
                onChange={(e) => setCityForm((p) => ({ ...p, district: e.target.value }))}
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-[#101D35] block mb-1">State</label>
              <Input
                placeholder="Gujarat"
                value={cityForm.state}
                onChange={(e) => setCityForm((p) => ({ ...p, state: e.target.value }))}
              />
            </div>
            <Button type="submit" size="sm" disabled={createCityMutation.isPending}>
              {createCityMutation.isPending ? 'Saving...' : 'Save City'}
            </Button>
          </form>
        </Card>
      )}

      {/* Unified Tab Navigation */}
      <div className="flex flex-wrap gap-2 border-b border-[#e5dfd0] pb-2.5">
        {navTabs
          .filter((item) => item.visible)
          .map((item) => {
            const Icon = item.icon;
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setTab(item.key)}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#101D35] text-[#D6A84B] shadow-xs'
                    : 'bg-white text-[#101D35] border border-[#e5dfd0] hover:bg-[#F7F6F2]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" /> {item.label}
              </button>
            );
          })}
      </div>

      {/* TAB 1: CITIES DIRECTORY */}
      {tab === 'cities' && canReadCities && (
        loadingCities ? (
          <Skeleton className="h-64" />
        ) : (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
            {cities.map((c) => (
              <Card key={c.id} className="p-4 flex flex-col justify-between space-y-3">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-base font-bold text-[#101D35] flex flex-wrap items-center gap-1.5">
                        {c.name}
                        {c.isFallbackCentral && <Badge tone="gold">Central Fallback</Badge>}
                      </h3>
                      <p className="text-xs text-[#475569]">
                        {c.code} • {c.district || c.name}, {c.state}
                      </p>
                    </div>
                    <Badge tone={c.isActive ? 'green' : 'red'}>
                      {c.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                    <div className="rounded-lg bg-[#F7F6F2] p-2">
                      <div className="text-sm font-bold text-[#101D35]">{c.metrics.pendingCount}</div>
                      <div className="text-[11px] text-[#475569]">Pending</div>
                    </div>
                    <div className="rounded-lg bg-[#F7F6F2] p-2">
                      <div className="text-sm font-bold text-[#28745B]">{c.metrics.approvedCount}</div>
                      <div className="text-[11px] text-[#475569]">Approved</div>
                    </div>
                    <div className="rounded-lg bg-[#F7F6F2] p-2">
                      <div className="text-sm font-bold text-[#7d5a12]">{c.metrics.fallbackCount}</div>
                      <div className="text-[11px] text-[#475569]">Fallback</div>
                    </div>
                  </div>

                  <div className="mt-3 text-xs text-[#475569]">
                    <strong>Assigned Team ({c.assignments.length}):</strong>{' '}
                    {c.assignments.length === 0
                      ? 'No local team assigned (routes to Central Fallback)'
                      : c.assignments.map((a) => a.roleTitle).slice(0, 3).join(', ')}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-[#e5dfd0]">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setSelectedCityId(c.id);
                      setTab('teams');
                    }}
                  >
                    Manage Team
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setReqFilters((p) => ({ ...p, cityId: c.id, page: 1 }));
                      setTab('requests');
                    }}
                  >
                    View Queue ({c.metrics.totalAssigned})
                  </Button>
                  {canManageCities && !c.isFallbackCentral && (
                    <Button
                      variant={c.isActive ? 'ghost' : 'secondary'}
                      size="sm"
                      onClick={() => updateCityMutation.mutate({ id: c.id, isActive: !c.isActive })}
                    >
                      {c.isActive ? 'Deactivate' : 'Activate'}
                    </Button>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )
      )}

      {/* TAB 2: CITY TEAMS & MANAGERS */}
      {tab === 'teams' && canReadCities && (
        <div className="grid lg:grid-cols-3 gap-5">
          <Card className="p-4 space-y-2 h-fit">
            <h3 className="text-sm font-bold text-[#101D35]">Select City Hub</h3>
            <div className="space-y-1.5">
              {cities.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSelectedCityId(c.id)}
                  className={`w-full text-left px-3 py-2 rounded-lg text-xs font-semibold flex items-center justify-between cursor-pointer ${
                    activeCityId === c.id
                      ? 'bg-[#101D35] text-[#D6A84B]'
                      : 'bg-[#F7F6F2] text-[#101D35] hover:bg-[#efeae0]'
                  }`}
                >
                  <span>
                    {c.name} {c.isFallbackCentral ? '(Central)' : ''}
                  </span>
                  <span className="opacity-80">{c.assignments.length} staff</span>
                </button>
              ))}
            </div>
          </Card>

          <div className="lg:col-span-2 space-y-4">
            {canManageCities && selectedCity && (
              <Card className="p-4">
                <h3 className="text-sm font-bold text-[#101D35] flex items-center gap-1.5 mb-3">
                  <UserPlus className="h-4 w-4 text-[#D6A84B]" /> Assign Team Member to {selectedCity.name}
                </h3>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    assignCityRoleMutation.mutate();
                  }}
                  className="grid sm:grid-cols-2 gap-3"
                >
                  <div>
                    <label className="text-xs font-semibold block mb-1">Admin / Staff User *</label>
                    <Select
                      value={assignCityForm.userId}
                      onChange={(e) => setAssignCityForm((p) => ({ ...p, userId: e.target.value }))}
                      required
                    >
                      <option value="">Choose user...</option>
                      {staffCandidates.map((u) => (
                        <option key={u.id} value={u.id}>
                          {u.fullName} ({u.email})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold block mb-1">Department Scope *</label>
                    <Select
                      value={assignCityForm.departmentCode}
                      onChange={(e) =>
                        setAssignCityForm((p) => ({
                          ...p,
                          departmentCode: e.target.value as CityDepartmentCode,
                        }))
                      }
                    >
                      {DEPARTMENTS.map((d) => (
                        <option key={d} value={d}>
                          {d === 'ALL' ? 'ALL (Full City Admin)' : d}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold block mb-1">Hierarchical Role *</label>
                    <Select
                      value={assignCityForm.roleCode}
                      onChange={(e) =>
                        setAssignCityForm((p) => ({ ...p, roleCode: e.target.value as RoleCode }))
                      }
                    >
                      {CITY_ROLES.map((r) => (
                        <option key={r.code} value={r.code}>
                          {r.label}
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold block mb-1">Role Title *</label>
                    <Input
                      placeholder={`e.g. ${selectedCity.name} Matrimonial Manager`}
                      value={assignCityForm.roleTitle}
                      onChange={(e) => setAssignCityForm((p) => ({ ...p, roleTitle: e.target.value }))}
                      required
                    />
                  </div>
                  <div className="sm:col-span-2 flex justify-end">
                    <Button type="submit" size="sm" disabled={assignCityRoleMutation.isPending}>
                      {assignCityRoleMutation.isPending ? 'Assigning...' : 'Assign to City Team'}
                    </Button>
                  </div>
                </form>
              </Card>
            )}

            <Card className="p-4">
              <h3 className="text-sm font-bold text-[#101D35] mb-3">
                Active Assignments — {selectedCity?.name || ''}
              </h3>
              {!selectedCity || selectedCity.assignments.length === 0 ? (
                <EmptyState
                  title="No active assignments"
                  description="Requests from this city route to Rajkot Central Fallback until a local team member is assigned."
                />
              ) : (
                <div className="divide-y divide-[#e5dfd0]">
                  {selectedCity.assignments.map((a) => (
                    <div key={a.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-[#101D35] flex items-center gap-2">
                          {a.user.fullName}
                          <Badge tone="navy">{a.departmentCode}</Badge>
                        </div>
                        <div className="text-xs text-[#475569]">
                          {a.roleTitle} • {a.user.email}
                        </div>
                      </div>
                      {canManageCities && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => revokeCityAssignmentMutation.mutate(a.id)}
                          className="text-red-700 hover:bg-red-50"
                        >
                          <Trash2 className="h-3.5 w-3.5" /> Remove
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* TAB 3: ROUTED REQUESTS & TRANSFERS */}
      {tab === 'requests' && canReadCities && (
        <div className="space-y-4">
          <Card className="p-4">
            <div className="grid sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
              <Select
                value={reqFilters.cityId}
                onChange={(e) => setReqFilters((p) => ({ ...p, cityId: e.target.value, page: 1 }))}
              >
                <option value="">All Assigned Cities</option>
                {cities.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </Select>
              <Select
                value={reqFilters.departmentCode}
                onChange={(e) =>
                  setReqFilters((p) => ({ ...p, departmentCode: e.target.value, page: 1 }))
                }
              >
                <option value="">All Departments</option>
                {DEPARTMENTS.filter((d) => d !== 'ALL').map((d) => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </Select>
              <Select
                value={reqFilters.isFallbackAssigned}
                onChange={(e) =>
                  setReqFilters((p) => ({ ...p, isFallbackAssigned: e.target.value, page: 1 }))
                }
              >
                <option value="">All Routing Modes</option>
                <option value="true">Fallback Assigned Only</option>
                <option value="false">Local City Team Only</option>
              </Select>
              <Select
                value={reqFilters.status}
                onChange={(e) => setReqFilters((p) => ({ ...p, status: e.target.value, page: 1 }))}
              >
                <option value="">All Statuses</option>
                <option value="PENDING">PENDING</option>
                <option value="PENDING_APPROVAL">PENDING_APPROVAL</option>
                <option value="SUBMITTED">SUBMITTED</option>
                <option value="APPROVED">APPROVED</option>
                <option value="PUBLISHED">PUBLISHED</option>
                <option value="VERIFIED">VERIFIED</option>
                <option value="REJECTED">REJECTED</option>
                <option value="RESOLVED">RESOLVED</option>
              </Select>
              <Input
                placeholder="Search code / member / city..."
                value={reqFilters.search}
                onChange={(e) => setReqFilters((p) => ({ ...p, search: e.target.value, page: 1 }))}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() =>
                  setReqFilters({
                    cityId: '',
                    departmentCode: '',
                    status: '',
                    isFallbackAssigned: '',
                    search: '',
                    dateFrom: '',
                    dateTo: '',
                    page: 1,
                  })
                }
              >
                <RefreshCw className="h-3.5 w-3.5" /> Reset
              </Button>
            </div>
          </Card>

          {loadingRequests ? (
            <Skeleton className="h-48" />
          ) : !requestsRes || requestsRes.items.length === 0 ? (
            <EmptyState
              title="No routed requests match filters"
              description="Submitted member verifications, matrimonial profiles, employers, jobs, events, scholarships, and welfare requests appear here."
            />
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#101D35] text-white">
                    <tr>
                      <th className="px-3 py-2.5">Code / Entity</th>
                      <th className="px-3 py-2.5">Member</th>
                      <th className="px-3 py-2.5">Origin City → Assigned City</th>
                      <th className="px-3 py-2.5">Department</th>
                      <th className="px-3 py-2.5">Status</th>
                      <th className="px-3 py-2.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5dfd0]">
                    {requestsRes.items.map((r) => (
                      <tr key={r.id} className="hover:bg-[#FFFDF8]">
                        <td className="px-3 py-2.5">
                          <div className="font-bold text-[#101D35]">{r.requestCode}</div>
                          <div className="text-[11px] text-[#475569]">{r.entityType}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          {r.member ? (
                            <>
                              <div className="font-semibold text-[#101D35]">{r.member.fullName}</div>
                              <div className="text-[11px] text-[#475569]">{r.member.memberNumber}</div>
                            </>
                          ) : (
                            <span className="text-[#475569]">System / Org</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[#475569]">{r.originalCityName || 'Unknown'}</span>
                            <span>→</span>
                            <span className="font-semibold text-[#101D35]">
                              {r.assignedCity?.name || 'Unassigned'}
                            </span>
                            {r.isFallbackAssigned && <Badge tone="gold">Fallback Assigned</Badge>}
                          </div>
                          {r.assignedAdmin && (
                            <div className="text-[11px] text-[#475569]">
                              Handler: {r.assignedAdmin.fullName}
                            </div>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge tone="navy">{r.departmentCode}</Badge>
                        </td>
                        <td className="px-3 py-2.5">
                          <Badge
                            tone={
                              ['APPROVED', 'PUBLISHED', 'VERIFIED', 'RESOLVED'].includes(r.status)
                                ? 'green'
                                : ['REJECTED', 'SUSPENDED'].includes(r.status)
                                  ? 'red'
                                  : 'gold'
                            }
                          >
                            {r.status}
                          </Badge>
                        </td>
                        <td className="px-3 py-2.5 text-right">
                          {canManageCities && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                setTransferTarget(r);
                                setTransferCityId(r.assignedCity?.id || '');
                                setTransferAdminId(r.assignedAdmin?.id || '');
                              }}
                            >
                              <ArrowRightLeft className="h-3 w-3" /> Transfer
                            </Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {requestsRes.meta.totalPages > 1 && (
                <div className="p-3 border-t border-[#e5dfd0] flex items-center justify-between text-xs text-[#475569]">
                  <span>
                    Page {requestsRes.meta.page} of {requestsRes.meta.totalPages} ({requestsRes.meta.total} total)
                  </span>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={reqFilters.page <= 1}
                      onClick={() => setReqFilters((p) => ({ ...p, page: p.page - 1 }))}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={reqFilters.page >= requestsRes.meta.totalPages}
                      onClick={() => setReqFilters((p) => ({ ...p, page: p.page + 1 }))}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          )}
        </div>
      )}

      {/* TAB 4: CITY-WISE PERFORMANCE COMPARISON */}
      {tab === 'comparison' && canReadCities && (
        <Card className="overflow-hidden">
          <div className="p-4 border-b border-[#e5dfd0]">
            <h3 className="text-sm font-bold text-[#101D35]">City-Wise Operational Comparison</h3>
            <p className="text-xs text-[#475569]">
              Compare request throughput, approval completion rate, fallback absorption, and active staffing across cities.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#101D35] text-white">
                <tr>
                  <th className="px-3 py-2.5">City Hub</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Active Team</th>
                  <th className="px-3 py-2.5">Originated</th>
                  <th className="px-3 py-2.5">Assigned</th>
                  <th className="px-3 py-2.5">Pending</th>
                  <th className="px-3 py-2.5">Approved</th>
                  <th className="px-3 py-2.5">Fallback Load</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e5dfd0]">
                {cities.map((c) => {
                  const completion =
                    c.metrics.totalAssigned > 0
                      ? Math.round((c.metrics.approvedCount / c.metrics.totalAssigned) * 100)
                      : 0;
                  return (
                    <tr key={c.id} className="hover:bg-[#FFFDF8]">
                      <td className="px-3 py-2.5 font-bold text-[#101D35]">
                        {c.name} {c.isFallbackCentral && <Badge tone="gold">Central</Badge>}
                      </td>
                      <td className="px-3 py-2.5">
                        <Badge tone={c.isActive ? 'green' : 'red'}>
                          {c.isActive ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="px-3 py-2.5">{c.assignments.length}</td>
                      <td className="px-3 py-2.5">{c.metrics.totalOriginated}</td>
                      <td className="px-3 py-2.5 font-semibold">{c.metrics.totalAssigned}</td>
                      <td className="px-3 py-2.5 text-[#7d5a12] font-semibold">{c.metrics.pendingCount}</td>
                      <td className="px-3 py-2.5 text-[#28745B] font-semibold">
                        {c.metrics.approvedCount} ({completion}%)
                      </td>
                      <td className="px-3 py-2.5">
                        {c.metrics.fallbackCount > 0 ? (
                          <span className="inline-flex items-center gap-1 text-[#7d5a12] font-semibold">
                            <ShieldAlert className="h-3.5 w-3.5" /> {c.metrics.fallbackCount}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[#475569]">
                            <CheckCircle2 className="h-3.5 w-3.5 text-[#28745B]" /> 0
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* TAB 5: ROLES & PERMISSIONS */}
      {tab === 'roles' && canManageRoles && (
        loadingRbac ? (
          <Skeleton className="h-64" />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Card className="p-3.5">
                <div className="text-xs text-[#475569]">Hierarchical Roles</div>
                <div className="text-xl font-bold text-[#101D35] mt-1">{rbac?.roles?.length || 0}</div>
              </Card>
              <Card className="p-3.5">
                <div className="text-xs text-[#475569]">Granular Permissions</div>
                <div className="text-xl font-bold text-[#28745B] mt-1">{rbac?.permissions?.length || 0}</div>
              </Card>
              <Card className="p-3.5">
                <div className="text-xs text-[#475569]">Registered Users</div>
                <div className="text-xl font-bold text-[#101D35] mt-1">{rbac?.users?.length || 0}</div>
              </Card>
              <Card className="p-3.5 flex items-center justify-between">
                <div>
                  <div className="text-xs text-[#475569]">Permission Matrix</div>
                  <div className="text-xs font-semibold text-[#101D35] mt-1">Inspect Role Scopes</div>
                </div>
                <Button size="sm" variant="outline" onClick={() => setShowMatrix((v) => !v)}>
                  <KeyRound className="h-3.5 w-3.5" /> {showMatrix ? 'Hide' : 'View'}
                </Button>
              </Card>
            </div>

            {showMatrix && (
              <Card className="p-4 space-y-3 bg-[#FFFDF8] border-[#D6A84B]">
                <h3 className="text-sm font-bold text-[#101D35]">Role → Permission Mapping</h3>
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-3">
                  {(rbac?.roles || []).map((r: any) => (
                    <div key={r.id} className="rounded-lg border border-[#e5dfd0] bg-white p-3 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-[#101D35]">{r.code}</span>
                        <Badge tone="navy">{r.rolePermissions?.length || 0} perms</Badge>
                      </div>
                      <p className="text-[11px] text-[#475569]">{r.description || r.name}</p>
                      <div className="flex flex-wrap gap-1 pt-1">
                        {(r.rolePermissions || []).map((rp: any) => (
                          <span
                            key={rp.permissionId}
                            className="rounded bg-[#F7F6F2] px-1.5 py-0.5 text-[10px] font-mono text-[#17243A]"
                          >
                            {rp.permission?.code}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
            )}

            <Card className="p-4 space-y-3">
              <h3 className="text-sm font-bold text-[#101D35]">Assign Global / Hierarchical Role</h3>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  assignGlobalRoleMutation.mutate();
                }}
                className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-end"
              >
                <div>
                  <label className="text-xs font-semibold block mb-1">User Account *</label>
                  <Select
                    value={roleAssignForm.userId || rbac?.users?.[0]?.id || ''}
                    onChange={(e) => setRoleAssignForm({ ...roleAssignForm, userId: e.target.value })}
                  >
                    {(rbac?.users || []).map((u: any) => (
                      <option key={u.id} value={u.id}>
                        {u.fullName} ({u.email})
                      </option>
                    ))}
                  </Select>
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">Role Code *</label>
                  <Select
                    value={roleAssignForm.roleCode}
                    onChange={(e) => setRoleAssignForm({ ...roleAssignForm, roleCode: e.target.value })}
                  >
                    {(rbac?.roles || []).map((r: any) => (
                      <option key={r.id} value={r.code}>
                        {r.code} — {r.name}
                      </option>
                    ))}
                  </Select>
                </div>
                <Button type="submit" size="sm" disabled={assignGlobalRoleMutation.isPending}>
                  {assignGlobalRoleMutation.isPending ? 'Assigning...' : 'Assign Role'}
                </Button>
              </form>
            </Card>

            <Card className="p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-bold text-[#101D35]">User Access &amp; City Assignments</h3>
                <div className="relative w-full sm:w-72">
                  <Search className="h-3.5 w-3.5 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <Input
                    className="pl-8 min-h-[38px] text-xs"
                    placeholder="Filter user name, email, or role..."
                    value={roleUserSearch}
                    onChange={(e) => setRoleUserSearch(e.target.value)}
                  />
                </div>
              </div>

              {filteredRbacUsers.length === 0 ? (
                <EmptyState title="No matching users found" />
              ) : (
                <div className="divide-y divide-[#e5dfd0]">
                  {filteredRbacUsers.map((u: any) => (
                    <div key={u.id} className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div>
                        <div className="font-bold text-[#101D35]">{u.fullName}</div>
                        <div className="text-[#475569]">{u.email}</div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {u.cityAssignments?.map((ca: any) => (
                          <Badge key={ca.id} tone="green">
                            {ca.city?.name}: {ca.departmentCode}
                          </Badge>
                        ))}
                        {u.userRoles?.map((ur: any) => (
                          <span
                            key={ur.id}
                            className="inline-flex items-center gap-1 rounded-full bg-[#101D35] text-white px-2.5 py-0.5 text-[11px] font-semibold"
                          >
                            {ur.role.code}
                            {ur.role.code !== 'SUPER_ADMIN' && (
                              <button
                                type="button"
                                onClick={() => revokeGlobalRoleMutation.mutate(ur.id)}
                                aria-label={`Revoke ${ur.role.code}`}
                                className="ml-1 text-[#D6A84B] hover:text-red-300 cursor-pointer"
                              >
                                ×
                              </button>
                            )}
                          </span>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>
        )
      )}

      {/* TAB 6: IMMUTABLE AUDIT LOGS */}
      {tab === 'audit' && canReadAudit && (
        <div className="space-y-4">
          <Card className="p-4 grid sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
            <Input
              placeholder="Search action, entity, actor..."
              value={auditFilters.search}
              onChange={(e) =>
                setAuditFilters((p) => ({ ...p, search: e.target.value, page: 1 }))
              }
            />
            <Input
              placeholder="Entity type (e.g. City, JobListing)"
              value={auditFilters.entityType}
              onChange={(e) =>
                setAuditFilters((p) => ({ ...p, entityType: e.target.value, page: 1 }))
              }
            />
            <Input
              type="date"
              aria-label="Date from"
              value={auditFilters.dateFrom}
              onChange={(e) =>
                setAuditFilters((p) => ({ ...p, dateFrom: e.target.value, page: 1 }))
              }
            />
            <Input
              type="date"
              aria-label="Date to"
              value={auditFilters.dateTo}
              onChange={(e) =>
                setAuditFilters((p) => ({ ...p, dateTo: e.target.value, page: 1 }))
              }
            />
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setAuditFilters({ search: '', entityType: '', dateFrom: '', dateTo: '', page: 1 })
              }
            >
              <RefreshCw className="h-3.5 w-3.5" /> Reset Filters
            </Button>
          </Card>

          {loadingAudit ? (
            <Skeleton className="h-64" />
          ) : !auditRes?.items?.length ? (
            <EmptyState title="No audit logs match the current filter" />
          ) : (
            <Card className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#101D35] text-white">
                    <tr>
                      <th className="px-3 py-2.5">Action</th>
                      <th className="px-3 py-2.5">Entity</th>
                      <th className="px-3 py-2.5">Actor</th>
                      <th className="px-3 py-2.5">Details</th>
                      <th className="px-3 py-2.5 text-right">Timestamp</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#e5dfd0]">
                    {auditRes.items.map((log: any) => (
                      <tr key={log.id} className="hover:bg-[#FFFDF8]">
                        <td className="px-3 py-2.5">
                          <Badge tone="navy">{log.action}</Badge>
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="font-semibold text-[#101D35]">{log.entityType}</span>
                          {log.entityId && (
                            <span className="ml-1.5 font-mono text-[11px] text-[#475569]">
                              #{String(log.entityId).slice(0, 8)}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">
                          {log.actor ? (
                            <div>
                              <div className="font-semibold text-[#101D35]">{log.actor.fullName}</div>
                              <div className="text-[11px] text-[#475569]">{log.actor.email}</div>
                            </div>
                          ) : (
                            <span className="text-[#475569]">System</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5 max-w-xs truncate font-mono text-[11px] text-[#475569]">
                          {log.metadata ? JSON.stringify(log.metadata) : '-'}
                        </td>
                        <td className="px-3 py-2.5 text-right text-[#475569] whitespace-nowrap">
                          {new Date(log.createdAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="p-3 border-t border-[#e5dfd0] flex items-center justify-between text-xs text-[#475569]">
                <span>
                  Page {auditRes.meta.page} of {auditRes.meta.totalPages} ({auditRes.meta.total} entries)
                </span>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={auditFilters.page <= 1}
                    onClick={() => setAuditFilters((p) => ({ ...p, page: p.page - 1 }))}
                  >
                    Prev
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={auditFilters.page >= auditRes.meta.totalPages}
                    onClick={() => setAuditFilters((p) => ({ ...p, page: p.page + 1 }))}
                  >
                    Next
                  </Button>
                </div>
              </div>
            </Card>
          )}
        </div>
      )}

      {/* TRANSFER RESPONSIBILITY MODAL */}
      {transferTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <Card className="w-full max-w-md p-5 space-y-4">
            <div>
              <h3 className="text-base font-bold text-[#101D35]">Transfer Request Responsibility</h3>
              <p className="text-xs text-[#475569]">
                {transferTarget.requestCode} ({transferTarget.entityType}) • Current City:{' '}
                {transferTarget.assignedCity?.name || 'Unassigned'}
              </p>
            </div>
            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold block mb-1">Target City Hub *</label>
                <Select
                  value={transferCityId}
                  onChange={(e) => {
                    setTransferCityId(e.target.value);
                    setTransferAdminId('');
                  }}
                >
                  <option value="">Select target city...</option>
                  {cities
                    .filter((c) => c.isActive)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.isFallbackCentral ? '(Central Fallback)' : ''}
                      </option>
                    ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Target City Admin / Manager</label>
                <Select value={transferAdminId} onChange={(e) => setTransferAdminId(e.target.value)}>
                  <option value="">Auto-assign matching city manager</option>
                  {transferCityTeam.map((a) => (
                    <option key={a.id} value={a.userId}>
                      {a.user.fullName} — {a.roleTitle}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">Transfer Reason</label>
                <Input
                  placeholder="Reason for city transfer / escalation"
                  value={transferReason}
                  onChange={(e) => setTransferReason(e.target.value)}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 border-t border-[#e5dfd0]">
              <Button variant="outline" size="sm" onClick={() => setTransferTarget(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                disabled={!transferCityId || transferMutation.isPending}
                onClick={() => transferMutation.mutate()}
              >
                {transferMutation.isPending ? 'Transferring...' : 'Confirm Transfer'}
              </Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
