'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Building2, CheckCircle, FileText, PlusCircle, ShieldAlert, XCircle } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Button, Card, EmptyState, Input, Select, Skeleton } from '@/components/ui/primitives';

export default function AdminEmployersPage() {
  const { toast } = useApp();
  const qc = useQueryClient();
  const [cityIdFilter, setCityIdFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [form, setForm] = useState({
    companyName: '',
    industry: '',
    city: '',
    contactEmail: '',
    contactPhone: '',
    website: '',
    description: '',
    isVerified: true,
  });
  const [creating, setCreating] = useState(false);

  const { data: cities = [] } = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ['public-cities'],
    queryFn: () => apiFetch('/cities/public'),
  });

  const { data: employers, isLoading } = useQuery({
    queryKey: ['admin-employers', cityIdFilter, statusFilter],
    queryFn: () => {
      const qs = new URLSearchParams();
      if (cityIdFilter) qs.set('cityId', cityIdFilter);
      if (statusFilter) qs.set('status', statusFilter);
      return apiFetch<Array<any>>(`/jobs/admin/employers?${qs.toString()}`);
    },
  });

  async function createEmployer(e: React.FormEvent) {
    e.preventDefault();
    setCreating(true);
    try {
      await apiFetch('/jobs/admin/employers', {
        method: 'POST',
        body: JSON.stringify(form),
      });
      toast('Employer onboarded successfully.', 'success');
      setForm({ companyName: '', industry: '', city: '', contactEmail: '', contactPhone: '', website: '', description: '', isVerified: true });
      qc.invalidateQueries({ queryKey: ['admin-employers'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to create employer', 'error');
    } finally {
      setCreating(false);
    }
  }

  async function updateEmployerStatus(id: string, verificationStatus: 'VERIFIED' | 'REJECTED' | 'SUSPENDED') {
    try {
      await apiFetch(`/jobs/admin/employers/${id}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({
          isVerified: verificationStatus === 'VERIFIED',
          verificationStatus,
        }),
      });
      toast(`Employer marked ${verificationStatus}.`, 'success');
      qc.invalidateQueries({ queryKey: ['admin-employers'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Action failed', 'error');
    }
  }

  return (
    <div className="space-y-5">
      <p className="text-xs sm:text-sm text-[#475569]">
        Verify community companies, inspect submitted documents, suspend suspicious employers, and grant hiring access.
      </p>

      <Card className="p-5 space-y-3">
        <h2 className="text-base font-bold text-[#101D35] flex items-center gap-2">
          <PlusCircle className="h-4 w-4 text-[#28745B]" /> Register Verified Employer
        </h2>
        <form onSubmit={createEmployer} className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3 items-end">
          <Input required placeholder="Company Name *" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
          <Input required placeholder="Industry *" value={form.industry} onChange={(e) => setForm({ ...form, industry: e.target.value })} />
          <Input required placeholder="City *" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
          <Input type="email" placeholder="Contact Email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} />
          <Input placeholder="Contact Phone" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} />
          <Button type="submit" disabled={creating}>{creating ? 'Saving...' : 'Add Employer'}</Button>
        </form>
      </Card>

      <Card className="p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Select value={cityIdFilter} onChange={(e) => setCityIdFilter(e.target.value)}>
          <option value="">All Accessible Cities</option>
          {cities.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </Select>
        <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="">All Verification Statuses</option>
          <option value="PENDING">Pending Verification</option>
          <option value="VERIFIED">Verified</option>
          <option value="REJECTED">Rejected</option>
          <option value="SUSPENDED">Suspended</option>
        </Select>
      </Card>

      {isLoading ? (
        <Skeleton className="h-48" />
      ) : !employers?.length ? (
        <EmptyState title="No employers registered yet" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {employers.map((emp) => (
            <Card key={emp.id} className="p-4 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  {emp.logoUrl && (
                    <img src={emp.logoUrl} alt={emp.companyName} className="h-11 w-11 rounded-lg object-cover border border-[#e5dfd0] shrink-0" />
                  )}
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-base font-bold text-[#101D35] truncate">{emp.companyName}</h3>
                      <Badge tone={emp.verificationStatus === 'VERIFIED' ? 'green' : emp.verificationStatus === 'SUSPENDED' || emp.verificationStatus === 'REJECTED' ? 'red' : 'gold'}>
                        {emp.verificationStatus || (emp.isVerified ? 'VERIFIED' : 'PENDING')}
                      </Badge>
                      {emp.isFallbackAssigned && <Badge tone="gold">Fallback Assigned</Badge>}
                    </div>
                    <p className="text-xs text-[#475569]">
                      {emp.industry} • {emp.city} • {emp._count?.jobListings ?? 0} job listing(s)
                      {emp.employerFullName ? ` • Contact: ${emp.employerFullName}` : ''}
                    </p>
                    {emp.businessAddress && (
                      <p className="text-xs text-[#475569]">{emp.businessAddress}</p>
                    )}
                    {(emp.contactEmail || emp.contactPhone) && (
                      <p className="text-xs text-[#17243A]">{emp.contactEmail} {emp.contactPhone}</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[#efeae0]">
                <div>
                  {emp.verificationDocUrl && (
                    <a href={emp.verificationDocUrl} target="_blank" rel="noreferrer">
                      <Button size="sm" variant="outline"><FileText className="h-3.5 w-3.5" /> View Document</Button>
                    </a>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {emp.verificationStatus !== 'VERIFIED' && (
                    <Button size="sm" variant="secondary" onClick={() => updateEmployerStatus(emp.id, 'VERIFIED')}>
                      <CheckCircle className="h-3.5 w-3.5" /> Verify
                    </Button>
                  )}
                  {emp.verificationStatus !== 'REJECTED' && (
                    <Button size="sm" variant="outline" onClick={() => updateEmployerStatus(emp.id, 'REJECTED')}>
                      <XCircle className="h-3.5 w-3.5" /> Reject
                    </Button>
                  )}
                  {emp.verificationStatus !== 'SUSPENDED' && (
                    <Button size="sm" variant="danger" onClick={() => updateEmployerStatus(emp.id, 'SUSPENDED')}>
                      <ShieldAlert className="h-3.5 w-3.5" /> Suspend
                    </Button>
                  )}
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
