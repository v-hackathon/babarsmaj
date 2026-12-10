'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Calendar, Download, QrCode } from 'lucide-react';
import { API_BASE, apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { pickLocalizedField } from '@/lib/i18n';
import { Badge, Button, Card, EmptyState, Input, Skeleton } from '@/components/ui/primitives';

export default function MemberConventionsPage() {
  const { locale, toast } = useApp();
  const qc = useQueryClient();
  const [isMinor, setIsMinor] = useState(false);
  const [guardianName, setGuardianName] = useState('');
  const [guardianConsent, setGuardianConsent] = useState(false);
  const [academicInfo, setAcademicInfo] = useState('');

  const { data: events, isLoading } = useQuery({
    queryKey: ['member-events-list'],
    queryFn: () => apiFetch<Array<any>>('/events'),
  });

  const { data: myRegs } = useQuery({
    queryKey: ['my-event-regs'],
    queryFn: () => apiFetch<Array<any>>('/events/registrations/me'),
  });

  async function registerEvent(eventId: string) {
    try {
      await apiFetch(`/events/${eventId}/register`, {
        method: 'POST',
        body: JSON.stringify({
          isMinor,
          guardianName: isMinor ? guardianName : undefined,
          guardianConsent: isMinor ? guardianConsent : undefined,
          academicInfo: academicInfo || undefined,
        }),
      });
      toast('Registered successfully! Your QR pass is ready below.', 'success');
      qc.invalidateQueries({ queryKey: ['my-event-regs'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Registration failed', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-[#101D35] flex items-center gap-2">
        <Calendar className="h-6 w-6 text-[#D6A84B]" /> Conventions & Community Events
      </h1>

      <Card className="p-5 space-y-3">
        <h2 className="text-base font-bold text-[#101D35]">Registration Details</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input placeholder="Academic Course / Year (for Students' Convention)" value={academicInfo} onChange={(e) => setAcademicInfo(e.target.value)} />
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={isMinor} onChange={(e) => setIsMinor(e.target.checked)} />
            <span>Participant is a minor (under 18)</span>
          </label>
        </div>
        {isMinor && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
            <Input required placeholder="Parent / Guardian Full Name" value={guardianName} onChange={(e) => setGuardianName(e.target.value)} />
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={guardianConsent} onChange={(e) => setGuardianConsent(e.target.checked)} />
              <span>Guardian gives explicit consent for participation</span>
            </label>
          </div>
        )}
      </Card>

      <div className="space-y-4">
        <h2 className="text-lg font-bold text-[#101D35]">Available Events & Conventions</h2>
        {isLoading && <Skeleton className="h-32" />}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {events?.map((ev) => (
            <Card key={ev.id} className="p-5 flex flex-col justify-between">
              <div>
                <Badge tone="navy">{ev.category}</Badge>
                <h3 className="mt-2 text-lg font-bold text-[#101D35]">{pickLocalizedField(ev, 'title', locale)}</h3>
                <p className="text-xs text-[#475569] mt-1">{ev.venue}, {ev.city} • {new Date(ev.startAt).toLocaleString()}</p>
              </div>
              <Button size="sm" variant="gold" className="mt-4" onClick={() => registerEvent(ev.id)}>
                Register Now
              </Button>
            </Card>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        <h2 className="text-lg font-bold text-[#101D35] flex items-center gap-2">
          <QrCode className="h-5 w-5 text-[#28745B]" /> My Passes & Certificates
        </h2>
        {(!myRegs || myRegs.length === 0) ? (
          <EmptyState title="No event registrations yet" />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {myRegs.map((reg) => (
              <Card key={reg.id} className="p-5 flex items-center gap-4">
                {reg.qrDataUrl && (
                  <img src={reg.qrDataUrl} alt="QR Pass" className="h-24 w-24 rounded border border-[#e5dfd0]" />
                )}
                <div className="space-y-1 flex-1 min-w-0">
                  <div className="font-bold text-[#101D35] truncate">{reg.event?.title}</div>
                  <div className="text-xs text-[#475569]">Code: <strong>{reg.registrationCode}</strong></div>
                  <Badge tone={reg.attendance ? 'green' : 'gold'}>
                    {reg.attendance ? 'Checked In' : reg.status}
                  </Badge>
                  <div className="pt-2">
                    <a href={`${API_BASE}/events/registrations/${reg.id}/certificate`} target="_blank" rel="noreferrer">
                      <Button size="sm" variant="outline"><Download className="h-3.5 w-3.5" /> Certificate PDF</Button>
                    </a>
                  </div>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
