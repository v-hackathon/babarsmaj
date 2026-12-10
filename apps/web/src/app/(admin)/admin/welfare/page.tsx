'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Droplets, HeartHandshake } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { WELFARE_ALLOWED_TRANSITIONS, WelfareStatus } from '@babar/shared-types';
import { Badge, Button, Card, EmptyState, Select } from '@/components/ui/primitives';
import { ButtonLoader, TableSkeleton } from '@/components/loading';

export default function AdminWelfarePage() {
  const { toast } = useApp();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'welfare' | 'donors'>('welfare');
  const [cityIdFilter, setCityIdFilter] = useState('');
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const { data: cities = [] } = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ['public-cities'],
    queryFn: () => apiFetch('/cities/public'),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['admin-welfare', cityIdFilter],
    queryFn: () =>
      apiFetch<Array<any>>(`/welfare/admin/applications${cityIdFilter ? `?cityId=${cityIdFilter}` : ''}`),
    enabled: tab === 'welfare',
  });

  const { data: donors, isLoading: donorsLoading } = useQuery({
    queryKey: ['admin-blood-donors'],
    queryFn: () => apiFetch<Array<any>>('/blood-donors/admin'),
    enabled: tab === 'donors',
  });

  async function transition(id: string, toStatus: WelfareStatus) {
    const key = `welfare:${id}:${toStatus}`;
    setBusyKey(key);
    try {
      await apiFetch(`/welfare/admin/applications/${id}/transition`, {
        method: 'PATCH',
        body: JSON.stringify({ toStatus }),
      });
      toast(`Welfare request moved to ${toStatus}.`, 'success');
      qc.invalidateQueries({ queryKey: ['admin-welfare'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Transition failed', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  async function verifyDonor(id: string, verifiedStatus: string) {
    const key = `donor:${id}:${verifiedStatus}`;
    setBusyKey(key);
    try {
      await apiFetch(`/blood-donors/admin/${id}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ verifiedStatus }),
      });
      toast(`Donor marked ${verifiedStatus}.`, 'success');
      qc.invalidateQueries({ queryKey: ['admin-blood-donors'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Update failed', 'error');
    } finally {
      setBusyKey(null);
    }
  }

  return (
    <div className="space-y-5">
      <p className="text-xs sm:text-sm text-[#475569]">
        Review confidential family &amp; medical assistance requests and verify community blood donors.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant={tab === 'welfare' ? 'primary' : 'outline'} onClick={() => setTab('welfare')}>
            Welfare Applications
          </Button>
          <Button size="sm" variant={tab === 'donors' ? 'primary' : 'outline'} onClick={() => setTab('donors')}>
            <Droplets className="h-3.5 w-3.5" /> Blood Donor Network
          </Button>
        </div>
        {tab === 'welfare' && (
          <div className="w-56">
            <Select value={cityIdFilter} onChange={(e) => setCityIdFilter(e.target.value)}>
              <option value="">All Accessible Cities</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {tab === 'welfare' && (
        isLoading ? <TableSkeleton rows={5} cols={4} /> : !data?.length ? (
          <EmptyState title="No welfare assistance requests submitted yet" />
        ) : (
          <div className="space-y-4">
            {data.map((req) => {
              const allowed = WELFARE_ALLOWED_TRANSITIONS[req.status as WelfareStatus] || [];
              return (
                <Card key={req.id} className="p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-[#101D35]">{req.title} ({req.applicationNumber})</div>
                      <div className="text-xs text-[#475569]">
                        Member: {req.member?.fullName} ({req.member?.memberNumber}) • {req.category} • Urgency: {req.urgencyLevel}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {req.assignedCity?.name && (
                        <Badge tone="navy">Team: {req.assignedCity.name}</Badge>
                      )}
                      {req.isFallbackAssigned && <Badge tone="gold">Fallback Assigned</Badge>}
                      <Badge tone="gold">{req.status}</Badge>
                    </div>
                  </div>
                  <p className="text-sm text-[#202938]">{req.description}</p>
                  <div className="flex flex-wrap gap-2 pt-2">
                    {allowed.map((nextState) => (
                      <ButtonLoader
                        key={nextState}
                        size="sm"
                        variant="outline"
                        loading={busyKey === `welfare:${req.id}:${nextState}`}
                        loadingText="Processing..."
                        onClick={() => transition(req.id, nextState)}
                      >
                        Move to {nextState}
                      </ButtonLoader>
                    ))}
                  </div>
                </Card>
              );
            })}
          </div>
        )
      )}

      {tab === 'donors' && (
        donorsLoading ? <TableSkeleton rows={5} cols={4} /> : !donors?.length ? (
          <EmptyState title="No blood donors registered yet" />
        ) : (
          <div className="space-y-3">
            {donors.map((d) => (
              <Card key={d.id} className="p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge tone="red">{d.bloodGroup}</Badge>
                    <span className="font-bold text-[#101D35]">{d.member?.fullName}</span>
                    <span className="text-xs font-mono text-[#475569]">({d.member?.memberNumber})</span>
                  </div>
                  <p className="text-xs text-[#475569] mt-1">
                    {d.city}, {d.state} • Available: {d.isAvailable ? 'Yes' : 'No'} • Consent: {d.contactConsent ? 'Yes' : 'No'}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={d.verifiedStatus === 'VERIFIED' ? 'green' : 'gold'}>{d.verifiedStatus}</Badge>
                  {d.verifiedStatus !== 'VERIFIED' && (
                    <ButtonLoader
                      size="sm"
                      variant="secondary"
                      loading={busyKey === `donor:${d.id}:VERIFIED`}
                      loadingText="Verifying..."
                      onClick={() => verifyDonor(d.id, 'VERIFIED')}
                    >
                      Verify
                    </ButtonLoader>
                  )}
                  {d.verifiedStatus !== 'REJECTED' && (
                    <ButtonLoader
                      size="sm"
                      variant="outline"
                      loading={busyKey === `donor:${d.id}:REJECTED`}
                      loadingText="Processing..."
                      onClick={() => verifyDonor(d.id, 'REJECTED')}
                    >
                      Reject
                    </ButtonLoader>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )
      )}
    </div>
  );
}
