'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { HeartHandshake } from 'lucide-react';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Card, EmptyState, Input, Select, Textarea } from '@/components/ui/primitives';
import { ButtonLoader, CardSkeleton } from '@/components/loading';
import { useApiLoading } from '@/hooks/useLoading';

export default function MemberWelfarePortalPage() {
  const { toast } = useApp();
  const qc = useQueryClient();
  const { data: myRequests, isLoading: requestsLoading } = useQuery({
    queryKey: ['my-welfare-apps'],
    queryFn: () => apiFetch<Array<any>>('/welfare/applications/me'),
  });
  const submitReq = useApiLoading({ label: 'Submitting welfare request' });

  const [form, setForm] = useState({
    category: 'MEDICAL',
    title: '',
    description: '',
    requestedAmount: '',
    urgencyLevel: 'MEDIUM',
    consentToReview: false,
  });

  async function submitWelfare(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await submitReq.run(() =>
        apiFetch<{ applicationNumber: string }>('/welfare/applications', {
          method: 'POST',
          body: JSON.stringify({
            ...form,
            requestedAmount: form.requestedAmount ? Number(form.requestedAmount) : undefined,
            submitImmediately: true,
          }),
        }),
      );
      if (res) {
        toast(`Welfare request ${res.applicationNumber} submitted confidentially.`, 'success');
      }
      setForm({ category: 'MEDICAL', title: '', description: '', requestedAmount: '', urgencyLevel: 'MEDIUM', consentToReview: false });
      qc.invalidateQueries({ queryKey: ['my-welfare-apps'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Submission failed', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#101D35] flex items-center gap-2">
        <HeartHandshake className="h-6 w-6 text-[#28745B]" /> Confidential Social Welfare Portal
      </h1>

      <Card className="p-6">
        <h2 className="text-lg font-bold text-[#101D35] mb-4">Submit New Assistance Request</h2>
        <form onSubmit={submitWelfare} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              <option value="MEDICAL">Medical Assistance</option>
              <option value="FINANCIAL">Financial Assistance</option>
              <option value="EMERGENCY">Emergency Assistance</option>
              <option value="EDUCATION">Education Assistance</option>
              <option value="SENIOR_CITIZEN">Senior Citizen Support</option>
              <option value="FAMILY_SUPPORT">Family Support</option>
            </Select>
            <Select value={form.urgencyLevel} onChange={(e) => setForm({ ...form, urgencyLevel: e.target.value })}>
              <option value="LOW">Low Urgency</option>
              <option value="MEDIUM">Medium Urgency</option>
              <option value="HIGH">High Urgency</option>
              <option value="CRITICAL">Critical / Immediate</option>
            </Select>
            <Input type="number" placeholder="Requested Amount (INR)" value={form.requestedAmount} onChange={(e) => setForm({ ...form, requestedAmount: e.target.value })} />
          </div>
          <Input required placeholder="Subject / Brief Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
          <Textarea rows={3} required placeholder="Describe situation & assistance needed (visible only to authorized Welfare Committee staff)" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.consentToReview} onChange={(e) => setForm({ ...form, consentToReview: e.target.checked })} />
            <span>I consent to confidential review of this application by authorized Welfare Committee staff.</span>
          </label>
          <ButtonLoader
            type="submit"
            status={submitReq.status}
            loadingText="Submitting Request..."
            successText="Submitted Confidentially"
          >
            Submit Confidential Request
          </ButtonLoader>
        </form>
      </Card>

      <div className="space-y-3">
        <h2 className="text-lg font-bold text-[#101D35]">My Welfare Applications</h2>
        {requestsLoading ? (
          <CardSkeleton hasImage={false} hasButton={false} lines={2} />
        ) : !myRequests || myRequests.length === 0 ? (
          <EmptyState title="No welfare requests submitted" />
        ) : (
          myRequests.map((r) => (
            <Card key={r.id} className="p-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-bold text-[#101D35]">{r.title}</div>
                <div className="text-xs text-[#475569]">
                  {r.applicationNumber} • {r.category} • Urgency: {r.urgencyLevel}
                </div>
              </div>
              <Badge tone={r.status === 'APPROVED' || r.status === 'COMPLETED' ? 'green' : r.status === 'REJECTED' ? 'red' : 'gold'}>
                {r.status}
              </Badge>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
