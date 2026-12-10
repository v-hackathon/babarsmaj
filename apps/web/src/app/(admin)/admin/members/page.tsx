'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
  Briefcase,
  Building2,
  Calendar,
  Edit3,
  Eye,
  Mail,
  MapPin,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { CITY_DEPARTMENT_CODES } from '@babar/shared-types';
import { apiFetch } from '@/lib/api';
import { Badge, Button, Card, EmptyState, Input, Pagination, Select } from '@/components/ui/primitives';
import { ErrorState, SearchLoader, TableSkeleton } from '@/components/loading';
import { AdminAvatar } from '@/components/admin/AdminAvatar';

type DirectoryStats = {
  totalMembers: number;
  activeMembers: number;
  cityAdministrators: number;
  departmentManagers: number;
  pendingApprovals: number;
  inactiveMembers: number;
};

type CentralMemberRow = {
  id: string;
  userId: string;
  memberNumber: string;
  fullName: string;
  fatherName: string | null;
  email: string;
  mobileNumber: string | null;
  photoUrl: string | null;
  city: string | null;
  state: string | null;
  assignedCityId: string | null;
  assignedCityName: string | null;
  departmentCode: string;
  designation: string;
  roleCode: string;
  roles: string[];
  tier: string | null;
  websiteAdminId: string | null;
  accountActive: boolean;
  verificationStatus: string;
  joinedAt: string;
  appointedAt: string | null;
  permissionsCount: number;
};

type CentralDirectoryResponse = {
  stats: DirectoryStats;
  items: CentralMemberRow[];
  meta: { page: number; limit: number; total: number; totalPages: number };
  cities: Array<{ id: string; code: string; name: string }>;
  designations: string[];
};

const CATEGORY_TABS = [
  { key: 'ALL', label: 'All Members' },
  { key: 'SUPER_ADMIN', label: 'Super Admin' },
  { key: 'MAIN_WEBSITE_ADMIN', label: 'Main Website Admin' },
  { key: 'CITY_ADMIN', label: 'City Administrators' },
  { key: 'DEPARTMENT_MANAGER', label: 'Department Managers' },
  { key: 'TEAM_MEMBER', label: 'Team Members' },
  { key: 'ACTIVE', label: 'Active Members' },
  { key: 'INACTIVE', label: 'Inactive Members' },
];

const DEPARTMENTS = Array.from(new Set([...CITY_DEPARTMENT_CODES, 'GENERAL']));

export default function CentralizedMembersManagementPage() {
  const [category, setCategory] = useState('ALL');
  const [cityId, setCityId] = useState('');
  const [departmentCode, setDepartmentCode] = useState('ALL');
  const [designation, setDesignation] = useState('');
  const [accountStatus, setAccountStatus] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const { data, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: [
      'central-admin-members',
      category,
      cityId,
      departmentCode,
      designation,
      accountStatus,
      search,
      page,
    ],
    queryFn: () => {
      const qs = new URLSearchParams({
        category,
        page: String(page),
        limit: '18',
      });
      if (cityId) qs.set('cityId', cityId);
      if (departmentCode && departmentCode !== 'ALL') qs.set('departmentCode', departmentCode);
      if (designation) qs.set('designation', designation);
      if (accountStatus) qs.set('accountStatus', accountStatus);
      if (search.trim()) qs.set('search', search.trim());
      return apiFetch<CentralDirectoryResponse>(`/members/admin/directory?${qs.toString()}`);
    },
  });

  const stats = data?.stats;

  return (
    <div className="space-y-6">
      {/* Sub-header & Action Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#e5dfd0] pb-4">
        <div className="space-y-1 max-w-3xl">
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#237A5B]">
            Centralized Administration Workspace
          </span>
          <p className="text-sm text-[#475569]">
            Manage all community members, administrators, department managers, team assignments,
            profiles, and access permissions from one central workspace.
          </p>
        </div>

        <Link href="/admin/governance">
          <Button variant="outline" size="sm">
            <ShieldCheck className="h-4 w-4 text-[#D6AA48]" />
            Cities, Roles &amp; Audit
          </Button>
        </Link>
      </div>

      {/* 6 Dynamic Dashboard Statistics */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3.5">
        <Card className="p-4 border-[#e5dfd0]">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
            Total Members
          </div>
          <div className="text-2xl font-bold text-[#101D35] mt-1">
            {stats?.totalMembers ?? '—'}
          </div>
        </Card>
        <Card className="p-4 border-[#e5dfd0]">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#237A5B]">
            Active Members
          </div>
          <div className="text-2xl font-bold text-[#237A5B] mt-1">
            {stats?.activeMembers ?? '—'}
          </div>
        </Card>
        <Card className="p-4 border-[#e5dfd0]">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
            City Administrators
          </div>
          <div className="text-2xl font-bold text-[#101D35] mt-1">
            {stats?.cityAdministrators ?? '—'}
          </div>
        </Card>
        <Card className="p-4 border-[#e5dfd0]">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#475569]">
            Department Managers
          </div>
          <div className="text-2xl font-bold text-[#101D35] mt-1">
            {stats?.departmentManagers ?? '—'}
          </div>
        </Card>
        <Card className="p-4 border-[#e5dfd0]">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#9A6B12]">
            Pending Approvals
          </div>
          <div className="text-2xl font-bold text-[#9A6B12] mt-1">
            {stats?.pendingApprovals ?? '—'}
          </div>
        </Card>
        <Card className="p-4 border-[#e5dfd0]">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-[#991B1B]">
            Inactive Members
          </div>
          <div className="text-2xl font-bold text-[#991B1B] mt-1">
            {stats?.inactiveMembers ?? '—'}
          </div>
        </Card>
      </div>

      {/* Category Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {CATEGORY_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => {
              setCategory(t.key);
              setPage(1);
            }}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
              category === t.key
                ? 'bg-[#101D35] text-white border border-[#101D35]'
                : 'bg-white border border-[#e5dfd0] text-[#101D35] hover:border-[#D6AA48]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Search & Additional Filters */}
      <Card className="p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
            <Search className="h-4 w-4 text-[#475569] absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              className="pl-9"
              placeholder="Search name, email, phone, member ID, or designation..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>

          <Select
            value={cityId}
            onChange={(e) => {
              setCityId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Accessible Cities</option>
            {(data?.cities || []).map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </Select>

          <Select
            value={departmentCode}
            onChange={(e) => {
              setDepartmentCode(e.target.value);
              setPage(1);
            }}
          >
            <option value="ALL">All Departments</option>
            {DEPARTMENTS.filter((d) => d !== 'ALL').map((d) => (
              <option key={d} value={d}>
                Dept: {d}
              </option>
            ))}
          </Select>

          <Select
            value={accountStatus}
            onChange={(e) => {
              setAccountStatus(e.target.value);
              setPage(1);
            }}
          >
            <option value="">All Account Statuses</option>
            <option value="ACTIVE">Account Active</option>
            <option value="INACTIVE">Account Disabled</option>
            <option value="PENDING">Verification Pending</option>
          </Select>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="w-full sm:w-72">
            <Select
              value={designation}
              onChange={(e) => {
                setDesignation(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Designations</option>
              {(data?.designations || []).map((des) => (
                <option key={des} value={des}>
                  {des}
                </option>
              ))}
            </Select>
          </div>
          <SearchLoader active={isFetching && !isLoading} label="Updating member directory..." />
        </div>
      </Card>

      {/* Centralized Member Cards Grid */}
      {isLoading ? (
        <TableSkeleton rows={6} cols={4} />
      ) : isError ? (
        <ErrorState title="Unable to load Members & Team directory" onRetry={() => refetch()} />
      ) : !data?.items?.length ? (
        <EmptyState
          title="No members match the selected filters"
          description="Try clearing search keywords or switching category filters."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {data.items.map((m) => (
            <Card
              key={m.id}
              className="p-5 flex flex-col justify-between gap-4 border-[#e5dfd0] hover:border-[#D6AA48]/70 transition-all"
            >
              <div className="space-y-3">
                <div className="flex items-start gap-3.5">
                  <AdminAvatar fullName={m.fullName} photoUrl={m.photoUrl} size="sm" />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge tone={m.accountActive ? 'green' : 'red'}>
                        {m.accountActive ? 'Active' : 'Inactive'}
                      </Badge>
                      <Badge tone="navy">{m.memberNumber}</Badge>
                      <Badge
                        tone={
                          m.verificationStatus === 'VERIFIED'
                            ? 'green'
                            : m.verificationStatus === 'REJECTED' ||
                                m.verificationStatus === 'SUSPENDED'
                              ? 'red'
                              : 'gold'
                        }
                      >
                        {m.verificationStatus}
                      </Badge>
                    </div>
                    <h2 className="text-base font-bold text-[#101D35] truncate">{m.fullName}</h2>
                    <p className="text-xs font-semibold text-[#237A5B] truncate">{m.designation}</p>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-1.5 text-xs text-[#475569] bg-[#F7F6F2] rounded-xl p-3 border border-[#efeae0]">
                  <div className="flex items-center gap-1.5 truncate">
                    <MapPin className="h-3.5 w-3.5 text-[#D6AA48] shrink-0" />
                    <span className="font-medium">City:</span>
                    <span className="truncate">{m.assignedCityName || m.city || 'Platform-Wide'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 truncate">
                    <Briefcase className="h-3.5 w-3.5 text-[#D6AA48] shrink-0" />
                    <span className="font-medium">Department:</span>
                    <span className="truncate">{m.departmentCode}</span>
                  </div>
                  <div className="flex items-center gap-1.5 truncate">
                    <Building2 className="h-3.5 w-3.5 text-[#D6AA48] shrink-0" />
                    <span className="font-medium">Role:</span>
                    <span className="truncate">{m.roleCode}</span>
                  </div>
                  <div className="flex items-center gap-1.5 truncate">
                    <Mail className="h-3.5 w-3.5 text-[#D6AA48] shrink-0" />
                    <span className="truncate">{m.email}</span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <Calendar className="h-3.5 w-3.5 text-[#D6AA48] shrink-0" />
                    <span>Joined {new Date(m.joinedAt).toLocaleDateString('en-IN')}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#f1ecdf]">
                <Link href={`/admin/members/${m.id}`} className="flex-1">
                  <Button size="sm" variant="primary" className="w-full">
                    <Eye className="h-3.5 w-3.5" />
                    View Full Profile
                  </Button>
                </Link>
                <Link href={`/admin/members/${m.id}?edit=1`} className="flex-1">
                  <Button size="sm" variant="gold" className="w-full">
                    <Edit3 className="h-3.5 w-3.5" />
                    Edit Member
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </div>
      )}

      {data?.meta && (
        <Pagination page={data.meta.page} totalPages={data.meta.totalPages} onPageChange={setPage} />
      )}
    </div>
  );
}
