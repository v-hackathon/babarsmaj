'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Calendar, MapPin, Radio } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { pickLocalizedField } from '@/lib/i18n';
import { Badge, Breadcrumbs, Button, Card, EmptyState } from '@/components/ui/primitives';
import { HeroBanner } from '@/components/layout/HeroBanner';
import { CommunityVisualFrame } from '@/components/media/CommunityVisualFrame';
import { ErrorState, EventCardSkeleton } from '@/components/loading';

const EVENT_CATS = ['ALL', 'CONVENTION', 'CULTURAL', 'FESTIVAL', 'MEETING', 'WORKSHOP', 'YOUTH', 'WOMEN'];

export default function PublicEventsPage() {
  const { locale, dict, user } = useApp();
  const [cat, setCat] = useState('ALL');

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['public-events'],
    queryFn: () => apiFetch<Array<any>>('/events'),
  });

  const filtered = useMemo(() => {
    const items = data || [];
    return cat === 'ALL' ? items : items.filter((e) => e.category === cat);
  }, [data, cat]);

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 space-y-6">
      <Breadcrumbs items={[{ label: dict.nav.home, href: '/' }, { label: dict.nav.upcomingEvents }]} />

      <HeroBanner
        eyebrow={<Badge tone="gold">{dict.nav.events}</Badge>}
        icon={<Calendar className="h-7 w-7 text-[#D6AD4B]" />}
        title={dict.nav.upcomingEvents}
        description="Upcoming Babar Samaj gatherings, cultural festivals, youth conventions, educational summits, and community workshops."
        visual={{
          category: 'convention',
          alt: dict.nav.upcomingEvents,
          caption: 'Community Conventions & Cultural Gatherings',
        }}
        actions={
          <>
            <Link href={user ? '/conventions' : '/login'}>
              <Button variant="gold">My Event Registrations</Button>
            </Link>
            <Link href="/live">
              <Button variant="outlineDark">
                <Radio className="h-4 w-4" /> {dict.nav.pastEvents}
              </Button>
            </Link>
          </>
        }
      />

      <div className="flex flex-wrap gap-2">
        {EVENT_CATS.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCat(c)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors cursor-pointer ${
              cat === c
                ? 'bg-[#101E38] text-[#D6AD4B] border-[#101E38]'
                : 'bg-white text-[#17243A] border-[#e5dfd0] hover:border-[#D6AD4B]'
            }`}
          >
            {c === 'ALL' ? 'All Categories' : c.replace('_', ' ')}
          </button>
        ))}
      </div>

      {isLoading && <EventCardSkeleton count={4} />}
      {isError && (
        <ErrorState
          title="Unable to load upcoming events"
          description="Please check your connection and try again."
          onRetry={() => refetch()}
        />
      )}
      {!isLoading && !isError && filtered.length === 0 && (
        <EmptyState
          title="No upcoming events matching this category"
          description="Explore Live & Past Events to browse previous community conventions and highlights."
        />
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {filtered.map((ev) => {
          const photoUrl = ev.galleryItems?.[0]?.imageUrl || null;
          return (
            <Card key={ev.id} className="overflow-hidden flex flex-col justify-between bg-white">
              <div>
                <div className="p-4 pb-0">
                  <CommunityVisualFrame
                    imageUrl={photoUrl}
                    alt={pickLocalizedField(ev, 'title', locale)}
                    category="convention"
                    aspectClass="aspect-[16/9]"
                  />
                </div>
                <div className="p-6 pt-4">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone="navy">{ev.category.replace('_', ' ')}</Badge>
                    <span className="text-xs font-medium text-[#475569]">
                      {ev._count?.registrations ?? 0} registered
                    </span>
                  </div>
                  <h2 className="mt-3 text-xl font-bold text-[#101E38]">
                    {pickLocalizedField(ev, 'title', locale)}
                  </h2>
                  <p className="mt-2 text-sm text-[#475569] line-clamp-3">
                    {pickLocalizedField(ev, 'description', locale)}
                  </p>
                  <div className="mt-4 space-y-1.5 text-sm text-[#17243A]">
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-[#23785B] shrink-0" />
                      <span>{ev.venue}, {ev.city}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-[#D6AD4B] shrink-0" />
                      <span>{new Date(ev.startAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div className="px-6 py-4 border-t border-[#efeae0]">
                <Link href={user ? '/conventions' : '/login'}>
                  <Button variant="gold" size="sm" className="w-full">
                    Register &amp; Get QR Pass
                  </Button>
                </Link>
              </div>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
