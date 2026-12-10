'use client';

import React from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { Calendar, MapPin, Radio } from 'lucide-react';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { pickLocalizedField } from '@/lib/i18n';
import { Badge, Breadcrumbs, Button, Card, EmptyState, Skeleton } from '@/components/ui/primitives';
import { HeroBanner } from '@/components/layout/HeroBanner';
import { CommunityVisualFrame } from '@/components/media/CommunityVisualFrame';

export default function LiveAndPastEventsPage() {
  const { locale, dict } = useApp();

  const { data: liveData, isLoading: liveLoading } = useQuery({
    queryKey: ['live-events-page'],
    queryFn: () => apiFetch<any>('/gallery/live-events'),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const { data: pastEvents = [], isLoading: pastLoading } = useQuery({
    queryKey: ['past-community-events'],
    queryFn: () => apiFetch<Array<any>>('/events?includePast=true&limit=24'),
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-10 space-y-8">
      <Breadcrumbs
        items={[
          { label: dict.nav.home, href: '/' },
          { label: dict.nav.events, href: '/events' },
          { label: dict.nav.pastEvents },
        ]}
      />

      <HeroBanner
        eyebrow={<Badge tone="gold">{dict.nav.events}</Badge>}
        icon={<Radio className="h-7 w-7 text-red-400" />}
        title={dict.nav.pastEvents}
        description="Live community broadcasts, recorded video archives, previous Students' Conventions, and photo highlights."
        visual={{
          category: 'gathering',
          alt: dict.nav.pastEvents,
          caption: 'Live Broadcasts & Past Events Archive',
        }}
        actions={
          <>
            <Link href="/events">
              <Button variant="gold" size="sm">
                <Calendar className="h-4 w-4" /> {dict.nav.upcomingEvents}
              </Button>
            </Link>
            <Link href="/gallery">
              <Button variant="outlineDark" size="sm">{dict.nav.communityMediaGallery}</Button>
            </Link>
          </>
        }
      />

      {liveLoading && <Skeleton className="h-72" />}

      {!liveLoading && liveData?.activeLive ? (
        <Card className="overflow-hidden border-2 border-red-600">
          <div className="aspect-video w-full bg-black">
            <iframe
              src={liveData.activeLive.embedUrl}
              title={pickLocalizedField(liveData.activeLive, 'title', locale)}
              className="h-full w-full"
              allow="accelerometer; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
          <div className="p-6">
            <div className="flex items-center gap-2">
              <Badge tone="red">{dict.gallery.liveNow}</Badge>
              <span className="text-xs text-[#475569]">
                {new Date(liveData.activeLive.scheduledStartAt).toLocaleString('en-IN', {
                  timeZone: 'Asia/Kolkata',
                })}
              </span>
            </div>
            <h2 className="mt-2 text-2xl font-bold text-[#101D35]">
              {pickLocalizedField(liveData.activeLive, 'title', locale)}
            </h2>
            <p className="mt-2 text-sm text-[#475569]">
              {pickLocalizedField(liveData.activeLive, 'description', locale)}
            </p>
          </div>
        </Card>
      ) : (
        !liveLoading && (
          <Card className="p-8 text-center space-y-3">
            <Radio className="mx-auto h-10 w-10 text-[#475569]" />
            <h2 className="text-xl font-bold text-[#101D35]">{dict.gallery.noLiveTitle}</h2>
            <p className="text-sm text-[#475569] max-w-lg mx-auto">{dict.gallery.noLiveDesc}</p>
          </Card>
        )
      )}

      {liveData?.upcomingEvents?.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-[#101D35] flex items-center gap-2">
            <Calendar className="h-5 w-5 text-[#D6AA48]" /> Scheduled Live Broadcasts
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {liveData.upcomingEvents.map((ev: any) => (
              <Card key={ev.id} className="p-5">
                <Badge tone="gold">{dict.gallery.upcoming}</Badge>
                <h3 className="mt-2 font-bold text-[#101D35]">{pickLocalizedField(ev, 'title', locale)}</h3>
                <p className="text-xs text-[#475569] mt-1">
                  {new Date(ev.scheduledStartAt).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
                </p>
              </Card>
            ))}
          </div>
        </div>
      )}

      {liveData?.completedRecordings?.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-[#101D35]">{dict.gallery.recorded}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {liveData.completedRecordings.map((ev: any) => (
              <Card key={ev.id} className="overflow-hidden">
                <div className="aspect-video bg-black">
                  <iframe
                    src={ev.embedUrl}
                    title={pickLocalizedField(ev, 'title', locale)}
                    className="h-full w-full"
                    allowFullScreen
                  />
                </div>
                <div className="p-4">
                  <Badge tone="slate">{dict.gallery.recorded}</Badge>
                  <h3 className="mt-2 font-bold text-[#101D35]">{pickLocalizedField(ev, 'title', locale)}</h3>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {/* Past Community Events Archive */}
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-[#101D35] flex items-center gap-2">
          <Calendar className="h-5 w-5 text-[#1A5C46]" /> Past Community Events Archive
        </h2>
        {pastLoading ? (
          <Skeleton className="h-40 w-full rounded-xl" />
        ) : pastEvents.length === 0 ? (
          <EmptyState
            title="No archived past events yet"
            description="Completed events and annual conventions appear here automatically after their end date."
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {pastEvents.map((ev: any) => (
              <Card key={ev.id} className="p-5 space-y-3 bg-white">
                <CommunityVisualFrame
                  imageUrl={ev.galleryItems?.[0]?.imageUrl || null}
                  alt={pickLocalizedField(ev, 'title', locale)}
                  category="culture"
                  aspectClass="aspect-[16/9]"
                />
                <div className="flex items-center justify-between gap-2">
                  <Badge tone="navy">{ev.category}</Badge>
                  <span className="text-xs text-[#475569]">
                    {ev._count?.registrations ?? 0} attendees
                  </span>
                </div>
                <h3 className="text-lg font-bold text-[#101D35]">
                  {pickLocalizedField(ev, 'title', locale)}
                </h3>
                <p className="text-xs text-[#475569] line-clamp-2">
                  {pickLocalizedField(ev, 'description', locale)}
                </p>
                <div className="pt-2 border-t border-[#efeae0] flex flex-wrap items-center justify-between gap-2 text-xs text-[#17243A]">
                  <span className="flex items-center gap-1">
                    <MapPin className="h-3.5 w-3.5 text-[#1A5C46]" /> {ev.venue}, {ev.city}
                  </span>
                  <span>
                    {new Date(ev.startAt).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })}
                  </span>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
