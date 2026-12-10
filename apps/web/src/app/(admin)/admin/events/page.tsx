'use client';

import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch, ApiError } from '@/lib/api';
import { useApp } from '@/components/providers';
import { Badge, Card, EmptyState, Input, Select, Textarea } from '@/components/ui/primitives';
import { ButtonLoader, TableSkeleton } from '@/components/loading';
import { useApiLoading } from '@/hooks/useLoading';

export default function AdminEventsPage() {
  const { toast } = useApp();
  const qc = useQueryClient();
  const [cityIdFilter, setCityIdFilter] = useState('');

  const { data: cities = [] } = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ['public-cities'],
    queryFn: () => apiFetch('/cities/public'),
  });

  const { data: events, isLoading: eventsLoading } = useQuery({
    queryKey: ['admin-events', cityIdFilter],
    queryFn: () => apiFetch<Array<any>>(`/events?all=true${cityIdFilter ? `&cityId=${cityIdFilter}` : ''}`),
  });
  const createEventReq = useApiLoading({ label: 'Publishing community event' });
  const qrCheckInReq = useApiLoading({ label: 'Checking in QR pass' });

  const [qrToken, setQrToken] = useState('');
  const [evForm, setEvForm] = useState({
    slug: '',
    category: 'COMMUNITY_MEETING',
    title: '',
    description: '',
    venue: '',
    city: '',
    startAt: '2026-12-25T10:00',
    endAt: '2026-12-25T16:00',
  });

  async function createEvent(e: React.FormEvent) {
    e.preventDefault();
    try {
      await createEventReq.run(() =>
        apiFetch('/events', {
          method: 'POST',
          body: JSON.stringify({
            ...evForm,
            startAt: new Date(evForm.startAt).toISOString(),
            endAt: new Date(evForm.endAt).toISOString(),
          }),
        }),
      );
      toast('Event created.', 'success');
      qc.invalidateQueries({ queryKey: ['admin-events'] });
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Failed', 'error');
    }
  }

  async function handleQrCheckIn(e: React.FormEvent) {
    e.preventDefault();
    try {
      const res = await qrCheckInReq.run(() =>
        apiFetch<any>('/events/admin/check-in', {
          method: 'POST',
          body: JSON.stringify({ qrToken }),
        }),
      );
      if (res) {
        toast(
          res.alreadyCheckedIn
            ? `Already checked in: ${res.registration.member.fullName}`
            : `Checked in: ${res.registration.member.fullName}!`,
          'success',
        );
      }
      setQrToken('');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Check-in failed', 'error');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs sm:text-sm text-[#475569]">
          Manage upcoming conventions, community events, and participant QR attendance check-in.
        </p>
        <div className="w-56">
          <Select value={cityIdFilter} onChange={(e) => setCityIdFilter(e.target.value)}>
            <option value="">All Accessible Cities</option>
            {cities.map((c) => (
              <option key={c.id} value={c.id}>{c.name}</option>
            ))}
          </Select>
        </div>
      </div>

      <Card className="p-6 space-y-3">
        <h2 className="text-lg font-bold text-[#101D35]">QR Attendance Check-In</h2>
        <form onSubmit={handleQrCheckIn} className="flex flex-wrap gap-3">
          <Input required className="flex-1" placeholder="Paste or scan participant QR token..." value={qrToken} onChange={(e) => setQrToken(e.target.value)} />
          <ButtonLoader
            type="submit"
            variant="secondary"
            status={qrCheckInReq.status}
            loadingText="Checking In..."
            successText="Checked In"
          >
            Check In Participant
          </ButtonLoader>
        </form>
      </Card>

      <Card className="p-6 space-y-3">
        <h2 className="text-lg font-bold text-[#101D35]">Create Community Event</h2>
        <form onSubmit={createEvent} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Input required placeholder="Slug (e.g. winter-gathering-2026)" value={evForm.slug} onChange={(e) => setEvForm({ ...evForm, slug: e.target.value })} />
            <Select value={evForm.category} onChange={(e) => setEvForm({ ...evForm, category: e.target.value })}>
              <option value="CONVENTION">Convention</option>
              <option value="COMMUNITY_MEETING">Community Meeting</option>
              <option value="CULTURAL_PROGRAM">Cultural Program</option>
              <option value="FESTIVAL">Festival</option>
              <option value="YOUTH_PROGRAM">Youth Program</option>
              <option value="WOMENS_PROGRAM">Women's Program</option>
              <option value="ANNUAL_GATHERING">Annual Gathering</option>
            </Select>
            <Input required placeholder="Event Title" value={evForm.title} onChange={(e) => setEvForm({ ...evForm, title: e.target.value })} />
            <Input required placeholder="Venue" value={evForm.venue} onChange={(e) => setEvForm({ ...evForm, venue: e.target.value })} />
            <Input required placeholder="City" value={evForm.city} onChange={(e) => setEvForm({ ...evForm, city: e.target.value })} />
            <Input type="datetime-local" required value={evForm.startAt} onChange={(e) => setEvForm({ ...evForm, startAt: e.target.value })} />
          </div>
          <Textarea rows={2} required placeholder="Description" value={evForm.description} onChange={(e) => setEvForm({ ...evForm, description: e.target.value })} />
          <ButtonLoader
            type="submit"
            status={createEventReq.status}
            loadingText="Publishing..."
            successText="Published"
          >
            Publish Event
          </ButtonLoader>
        </form>
      </Card>

      <div className="space-y-2">
        {eventsLoading ? (
          <TableSkeleton rows={4} cols={3} />
        ) : !events?.length ? (
          <EmptyState title="No events or conventions created yet" />
        ) : (
          events.map((ev) => (
            <Card key={ev.id} className="p-4 flex items-center justify-between text-sm">
              <div>
                <strong>{ev.title}</strong> ({ev.city}) — {ev._count?.registrations ?? 0} registrations
              </div>
              <div className="flex items-center gap-2">
                {ev.isFallbackAssigned && <Badge tone="gold">Fallback Assigned</Badge>}
                <Badge tone="navy">{ev.status}</Badge>
              </div>
            </Card>
          ))
        )}
      </div>
    </div>
  );
}
