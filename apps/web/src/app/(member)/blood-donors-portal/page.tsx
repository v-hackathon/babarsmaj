'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Droplets } from 'lucide-react';
import { BLOOD_GROUP_LABELS, BloodGroup } from '@babar/shared-types';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Card, Input, Select } from '@/components/ui/primitives';
import { ButtonLoader } from '@/components/loading';
import { useApiLoading } from '@/hooks/useLoading';

export default function MemberBloodDonorsPortalPage() {
  const { toast } = useApp();
  const qc = useQueryClient();
  const { data: myBlood } = useQuery({
    queryKey: ['my-blood-portal'],
    queryFn: () => apiFetch<any>('/blood-donors/me'),
  });
  const saveDonorReq = useApiLoading({ label: 'Saving blood donor profile' });
  const emergencyReq = useApiLoading({ label: 'Submitting emergency blood alert' });

  const [donorForm, setDonorForm] = useState({ bloodGroup: BloodGroup.O_POS, city: '', district: '', isAvailable: true, contactConsent: false });
  const [reqForm, setReqForm] = useState({ patientName: '', bloodGroup: BloodGroup.O_POS, unitsNeeded: '1', hospitalName: '', city: '', requesterContactPhone: '', consentGiven: false });

  async function registerDonor(e: React.FormEvent) {
    e.preventDefault();
    try {
      await saveDonorReq.run(() =>
        apiFetch('/blood-donors/register', { method: 'POST', body: JSON.stringify(donorForm) }),
      );
      toast('Blood donor profile saved.', 'success');
      qc.invalidateQueries({ queryKey: ['my-blood-portal'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed', 'error');
    }
  }

  async function submitEmergency(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await emergencyReq.run(() =>
        apiFetch<{ notifiedDonors: number }>('/blood-donors/emergency-request', {
          method: 'POST',
          body: JSON.stringify({ ...reqForm, unitsNeeded: Number(reqForm.unitsNeeded) }),
        }),
      );
      if (res) {
        toast(`Emergency request submitted! Alerted ${res.notifiedDonors} consenting donor(s) in ${reqForm.city}.`, 'success');
      }
      qc.invalidateQueries({ queryKey: ['my-blood-portal'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#101D35] flex items-center gap-2">
        <Droplets className="h-6 w-6 text-red-700" /> Blood Donor Network Portal
      </h1>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#101D35]">Volunteer Donor Registration</h2>
            {myBlood?.donorProfile && <Badge tone="green">{BLOOD_GROUP_LABELS[myBlood.donorProfile.bloodGroup as BloodGroup]}</Badge>}
          </div>
          <form onSubmit={registerDonor} className="space-y-3">
            <Select value={donorForm.bloodGroup} onChange={(e) => setDonorForm({ ...donorForm, bloodGroup: e.target.value as BloodGroup })}>
              {Object.entries(BLOOD_GROUP_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </Select>
            <Input required placeholder="City" value={donorForm.city} onChange={(e) => setDonorForm({ ...donorForm, city: e.target.value })} />
            <Input required placeholder="District" value={donorForm.district} onChange={(e) => setDonorForm({ ...donorForm, district: e.target.value })} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={donorForm.isAvailable} onChange={(e) => setDonorForm({ ...donorForm, isAvailable: e.target.checked })} />
              <span>Currently available to donate</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={donorForm.contactConsent} onChange={(e) => setDonorForm({ ...donorForm, contactConsent: e.target.checked })} />
              <span>I consent to receive emergency in-app alerts (my phone remains hidden)</span>
            </label>
            <ButtonLoader
              type="submit"
              status={saveDonorReq.status}
              loadingText="Saving..."
              successText="Profile Saved"
            >
              Save Donor Profile
            </ButtonLoader>
          </form>
        </Card>

        <Card className="p-6 space-y-4">
          <h2 className="text-lg font-bold text-[#101D35]">Submit Emergency Blood Request</h2>
          <form onSubmit={submitEmergency} className="space-y-3">
            <Input required placeholder="Patient Name" value={reqForm.patientName} onChange={(e) => setReqForm({ ...reqForm, patientName: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Select value={reqForm.bloodGroup} onChange={(e) => setReqForm({ ...reqForm, bloodGroup: e.target.value as BloodGroup })}>
                {Object.entries(BLOOD_GROUP_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
              <Input type="number" min={1} max={10} required placeholder="Units" value={reqForm.unitsNeeded} onChange={(e) => setReqForm({ ...reqForm, unitsNeeded: e.target.value })} />
            </div>
            <Input required placeholder="Hospital Name" value={reqForm.hospitalName} onChange={(e) => setReqForm({ ...reqForm, hospitalName: e.target.value })} />
            <div className="grid grid-cols-2 gap-3">
              <Input required placeholder="City" value={reqForm.city} onChange={(e) => setReqForm({ ...reqForm, city: e.target.value })} />
              <Input required placeholder="Attendant Contact Phone" value={reqForm.requesterContactPhone} onChange={(e) => setReqForm({ ...reqForm, requesterContactPhone: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={reqForm.consentGiven} onChange={(e) => setReqForm({ ...reqForm, consentGiven: e.target.checked })} />
              <span>Confirm genuine emergency blood requirement</span>
            </label>
            <ButtonLoader
              type="submit"
              variant="danger"
              status={emergencyReq.status}
              loadingText="Sending Alerts..."
              successText="Donors Notified"
            >
              Notify Matching Donors
            </ButtonLoader>
          </form>
        </Card>
      </div>
    </div>
  );
}
