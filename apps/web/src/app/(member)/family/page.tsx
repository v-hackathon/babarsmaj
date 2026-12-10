'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Button, Card, EmptyState, Input, Select, Skeleton } from '@/components/ui/primitives';

export default function FamilyPage() {
  const { dict, toast } = useApp();
  const qc = useQueryClient();
  const { data: families, isLoading } = useQuery({
    queryKey: ['my-families'],
    queryFn: () => apiFetch<Array<any>>('/families/me'),
  });

  const [famForm, setFamForm] = useState({ familyName: '', nativeVillage: '', city: '', state: 'Gujarat' });
  const [memberForm, setMemberForm] = useState({ familyId: '', fullName: '', relation: 'SPOUSE', occupation: '', linkedMemberNumber: '' });

  async function createFamily(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch('/families', { method: 'POST', body: JSON.stringify(famForm) });
      toast('Family profile registered.', 'success');
      setFamForm({ familyName: '', nativeVillage: '', city: '', state: 'Gujarat' });
      qc.invalidateQueries({ queryKey: ['my-families'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to create family', 'error');
    }
  }

  async function addMember(e: React.FormEvent) {
    e.preventDefault();
    const targetFam = memberForm.familyId || families?.[0]?.id;
    if (!targetFam) return;
    try {
      await apiFetch(`/families/${targetFam}/members`, {
        method: 'POST',
        body: JSON.stringify({
          fullName: memberForm.fullName,
          relation: memberForm.relation,
          occupation: memberForm.occupation || undefined,
          linkedMemberNumber: memberForm.linkedMemberNumber || undefined,
        }),
      });
      toast('Family member added.', 'success');
      setMemberForm({ ...memberForm, fullName: '', occupation: '', linkedMemberNumber: '' });
      qc.invalidateQueries({ queryKey: ['my-families'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed to add member', 'error');
    }
  }

  async function toggleConsent(familyMemberId: string, allowView: boolean) {
    try {
      await apiFetch(`/families/members/${familyMemberId}/consent`, {
        method: 'PATCH',
        body: JSON.stringify({ allowView }),
      });
      toast('Family consent updated.', 'success');
      qc.invalidateQueries({ queryKey: ['my-families'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed', 'error');
    }
  }

  if (isLoading) return <Skeleton className="h-64" />;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#101D35]">{dict.portal.myFamily}</h1>

      <Card className="p-6">
        <h2 className="text-lg font-bold text-[#101D35] mb-3">Register New Family Profile</h2>
        <form onSubmit={createFamily} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <Input required placeholder="Family Name" value={famForm.familyName} onChange={(e) => setFamForm({ ...famForm, familyName: e.target.value })} />
          <Input placeholder="Native Village" value={famForm.nativeVillage} onChange={(e) => setFamForm({ ...famForm, nativeVillage: e.target.value })} />
          <Input placeholder="City" value={famForm.city} onChange={(e) => setFamForm({ ...famForm, city: e.target.value })} />
          <Button type="submit">Register Family</Button>
        </form>
      </Card>

      {(!families || families.length === 0) ? (
        <EmptyState title="No family profiles linked yet" description="Register a family profile above to manage household members with consent controls." />
      ) : (
        <div className="space-y-6">
          {families.map((fam) => (
            <Card key={fam.id} className="p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-xl font-bold text-[#101D35]">{fam.familyName}</h2>
                  <p className="text-xs text-[#475569]">Code: {fam.familyCode} • Head: {fam.headMember?.fullName}</p>
                </div>
                <Badge tone="navy">{fam.city || fam.nativeVillage || 'India'}</Badge>
              </div>

              <div className="divide-y divide-[#efeae0]">
                {fam.members?.map((fm: any) => (
                  <div key={fm.id} className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
                    <div>
                      <span className="font-semibold text-[#101D35]">{fm.fullName}</span>
                      <span className="ml-2 text-xs text-[#28745B]">({fm.relation})</span>
                      {fm.occupation && <span className="ml-2 text-xs text-[#475569]">• {fm.occupation}</span>}
                    </div>
                    {fm.memberId && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => toggleConsent(fm.id, !fm.consentGrantedByMember)}
                      >
                        {fm.consentGrantedByMember ? 'Sharing Consent: ON' : 'Sharing Consent: OFF'}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </Card>
          ))}

          <Card className="p-6">
            <h2 className="text-lg font-bold text-[#101D35] mb-3">Add Family Member</h2>
            <form onSubmit={addMember} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <Select value={memberForm.familyId || families[0].id} onChange={(e) => setMemberForm({ ...memberForm, familyId: e.target.value })}>
                {families.map((f) => <option key={f.id} value={f.id}>{f.familyName}</option>)}
              </Select>
              <Input required placeholder="Member Name" value={memberForm.fullName} onChange={(e) => setMemberForm({ ...memberForm, fullName: e.target.value })} />
              <Select value={memberForm.relation} onChange={(e) => setMemberForm({ ...memberForm, relation: e.target.value })}>
                <option value="SPOUSE">Spouse</option>
                <option value="SON">Son</option>
                <option value="DAUGHTER">Daughter</option>
                <option value="FATHER">Father</option>
                <option value="MOTHER">Mother</option>
                <option value="BROTHER">Brother</option>
                <option value="SISTER">Sister</option>
                <option value="OTHER">Other</option>
              </Select>
              <Input placeholder="Linked Member ID (optional)" value={memberForm.linkedMemberNumber} onChange={(e) => setMemberForm({ ...memberForm, linkedMemberNumber: e.target.value })} />
              <Button type="submit">Add Member</Button>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
