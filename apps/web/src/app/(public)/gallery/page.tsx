'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Award,
  Calendar,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Images,
  MessageSquare,
  Play,
  Radio,
  Search,
  Star,
  X,
} from 'lucide-react';
import { CommunityPostCategory, MediaKind } from '@babar/shared-types';
import { apiFetch } from '@/lib/api';
import { useApp } from '@/components/providers';
import { pickLocalizedField } from '@/lib/i18n';
import {
  Badge,
  Breadcrumbs,
  Button,
  Card,
  Input,
  Pagination,
  Skeleton,
} from '@/components/ui/primitives';
import {
  ErrorState,
  GallerySkeleton,
  LazyImage,
  SearchLoader,
} from '@/components/loading';
import { CommunitySharePanel } from '@/components/community/CommunitySharePanel';
import { HeroBanner } from '@/components/layout/HeroBanner';

function CommunityMediaAndGalleryContent() {
  const { locale, dict } = useApp();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab') || 'all';

  const [filterTab, setFilterTab] = useState<string>(tabParam);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [videoModalItem, setVideoModalItem] = useState<any | null>(null);

  useEffect(() => {
    setFilterTab(tabParam);
    setPage(1);
  }, [tabParam]);

  const isLiveTab = filterTab === 'live-events';
  const isVideosTab = filterTab === 'videos';
  const isPhotosTab = filterTab === 'photos';
  const isFeaturedTab = filterTab === 'featured';
  const isCommunityShareTab = filterTab === 'community-share' || filterTab === 'memories';
  const isAchievementsTab = filterTab === 'achievements';
  const showCommunityFeed = isCommunityShareTab || isAchievementsTab;

  const { data: mediaData, isLoading, isFetching, isError, refetch } = useQuery({
    queryKey: ['gallery-media', filterTab, search, page],
    queryFn: () => {
      const qs = new URLSearchParams({ page: String(page), limit: '24' });
      if (isFeaturedTab) qs.set('featured', 'true');
      else if (isVideosTab) qs.set('videosOnly', 'true');
      else if (isPhotosTab) qs.set('mediaKind', MediaKind.IMAGE);
      else if (filterTab !== 'all' && !isLiveTab && !showCommunityFeed) qs.set('category', filterTab);
      if (search.trim()) qs.set('search', search.trim());
      return apiFetch<{ items: Array<any>; meta: { page: number; totalPages: number } }>(
        `/gallery/media?${qs.toString()}`,
      );
    },
    enabled: !isLiveTab && !showCommunityFeed,
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const { data: liveData, isLoading: liveLoading } = useQuery({
    queryKey: ['gallery-live-events'],
    queryFn: () => apiFetch<any>('/gallery/live-events'),
    staleTime: 0,
    refetchOnMount: 'always',
  });

  const tabs = [
    { key: 'all', label: dict.gallery.tabAll },
    { key: 'photos', label: 'Photo Gallery' },
    { key: 'videos', label: dict.gallery.tabVideos },
    { key: 'community-share', label: 'Community Share & Memories' },
    { key: 'achievements', label: 'Community Achievements' },
    { key: 'featured', label: dict.gallery.tabFeatured },
    { key: 'community-events', label: dict.gallery.tabEvents },
    { key: 'students-convention', label: dict.gallery.tabConvention },
    { key: 'live-events', label: dict.gallery.tabLive },
  ];

  const items = mediaData?.items || [];
  const imageItems = items.filter((m) => m.mediaKind === MediaKind.IMAGE);
  const relatedVideos = items.filter(
    (m) => m.mediaKind !== MediaKind.IMAGE && m.id !== videoModalItem?.id,
  );

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight') {
        setLightboxIdx((prev) => (prev !== null ? (prev + 1) % imageItems.length : null));
      }
      if (e.key === 'ArrowLeft') {
        setLightboxIdx((prev) =>
          prev !== null ? (prev - 1 + imageItems.length) % imageItems.length : null,
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, imageItems.length]);

  useEffect(() => {
    if (!videoModalItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setVideoModalItem(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [videoModalItem]);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-8 space-y-5">
      <Breadcrumbs items={[{ label: dict.nav.home, href: '/' }, { label: dict.nav.communityMediaGallery }]} />

      <HeroBanner
        eyebrow={<Badge tone="gold">{dict.brand.trustLabel}</Badge>}
        icon={<Images className="h-7 w-7 text-[#D6AD4B]" />}
        title={dict.nav.communityMediaGallery}
        description="Explore verified Babar Samaj photo albums, cultural festival highlights, Students' Convention award ceremonies, and recorded community broadcasts."
        visual={{
          category: 'culture',
          alt: dict.nav.communityMediaGallery,
          caption: 'Community Media Archive & Live Events',
        }}
        actions={
          <>
            <Button
              size="sm"
              variant={showCommunityFeed ? 'gold' : 'primary'}
              onClick={() => setFilterTab('community-share')}
            >
              <MessageSquare className="h-4 w-4" /> Submit Community Memory
            </Button>
            <Link href="/live">
              <Button variant={liveData?.activeLive ? 'danger' : 'outlineDark'} size="sm">
                <Radio className={`h-4 w-4 ${liveData?.activeLive ? 'animate-pulse' : ''}`} />
                {liveData?.activeLive ? dict.gallery.liveNow : dict.nav.liveEvents}
              </Button>
            </Link>
          </>
        }
      />

      {/* Category & Section Tabs */}
      <div className="space-y-2.5">
        {!isLiveTab && !showCommunityFeed && (
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[#475569]" />
            <Input
              className="pl-9"
              placeholder={dict.gallery.searchPlaceholder}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
            />
          </div>
        )}
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setFilterTab(t.key);
                setPage(1);
              }}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                filterTab === t.key
                  ? 'bg-[#101D35] text-white border-[#101D35]'
                  : 'bg-white text-[#17243A] border-[#d6cfc0] hover:border-[#101D35]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Merged Community Share & Achievements Section */}
      {showCommunityFeed ? (
        <div className="space-y-4">
          <Card className="p-4 bg-[#111D35] text-white flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm">
              {isAchievementsTab ? (
                <Award className="h-5 w-5 text-[#D6AA48]" />
              ) : (
                <MessageSquare className="h-5 w-5 text-[#D6AA48]" />
              )}
              <span>
                {isAchievementsTab
                  ? 'Celebrating student milestones, academic awards, and community achievements.'
                  : 'Verified members can share approved community stories, photos, videos, and memories.'}
              </span>
            </div>
          </Card>
          <CommunitySharePanel
            initialCategory={isAchievementsTab ? CommunityPostCategory.STUDENT_ACHIEVEMENTS : ''}
          />
        </div>
      ) : isLiveTab ? (
        <div className="space-y-5">
          {liveLoading && <Skeleton className="h-56" />}
          {!liveLoading && !liveData?.activeLive && (
            <Card className="p-6 text-center space-y-2">
              <Radio className="mx-auto h-8 w-8 text-[#475569]" />
              <h2 className="text-lg font-bold text-[#101D35]">{dict.gallery.noLiveTitle}</h2>
              <p className="text-sm text-[#475569] max-w-lg mx-auto">{dict.gallery.noLiveDesc}</p>
            </Card>
          )}
          {liveData?.activeLive && (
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
              <div className="p-4 sm:p-5">
                <Badge tone="red">{dict.gallery.liveNow}</Badge>
                <h2 className="mt-2 text-xl font-bold text-[#101D35]">
                  {pickLocalizedField(liveData.activeLive, 'title', locale)}
                </h2>
                <p className="mt-1 text-sm text-[#475569]">
                  {pickLocalizedField(liveData.activeLive, 'description', locale)}
                </p>
              </div>
            </Card>
          )}
          {liveData?.completedRecordings?.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-base font-bold text-[#101D35]">{dict.gallery.recorded}</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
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
                    <div className="p-3.5">
                      <Badge tone="slate">{dict.gallery.recorded}</Badge>
                      <h4 className="mt-1.5 font-bold text-sm text-[#101D35]">
                        {pickLocalizedField(ev, 'title', locale)}
                      </h4>
                    </div>
                  </Card>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <>
          {isLoading && <GallerySkeleton count={8} className="xl:grid-cols-4 gap-4" />}

          {isError && (
            <ErrorState title="Unable to load gallery" onRetry={() => refetch()} />
          )}

          {!isLoading && !isError && items.length === 0 && (
            <Card className="p-6 text-center space-y-2 border-dashed border-[#d6cfc0]">
              <Images className="mx-auto h-8 w-8 text-[#475569]" />
              <h2 className="text-base font-bold text-[#101D35]">{dict.gallery.emptyTitle}</h2>
              <p className="text-xs sm:text-sm text-[#475569] max-w-md mx-auto">
                {dict.gallery.emptyDesc}
              </p>
            </Card>
          )}

          {!isLoading && isFetching && <SearchLoader active label="Updating gallery..." />}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {items.map((item, idx) => {
              const isVideo = item.mediaKind !== MediaKind.IMAGE;
              const imgIndex = imageItems.findIndex((x) => x.id === item.id);
              const titleText = pickLocalizedField(item, 'title', locale);
              const descText = pickLocalizedField(item, 'description', locale);

              return (
                <Card
                  key={item.id}
                  className="overflow-hidden flex flex-col hover:border-[#D6A84B] transition-colors group"
                >
                  <button
                    type="button"
                    className="w-full text-left flex-1 flex flex-col cursor-pointer"
                    onClick={() => {
                      if (isVideo) setVideoModalItem(item);
                      else if (imgIndex >= 0) setLightboxIdx(imgIndex);
                    }}
                  >
                    <div className="relative aspect-[16/10] w-full bg-[#101D35] overflow-hidden">
                      {item.thumbnailUrl ? (
                        <LazyImage
                          priority={idx === 0}
                          src={item.thumbnailUrl}
                          alt={titleText}
                          aspectClass="aspect-[16/10]"
                          className="group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="h-full w-full flex items-center justify-center text-[#D6A84B]">
                          <Play className="h-10 w-10" />
                        </div>
                      )}
                      {isVideo && (
                        <div className="absolute inset-0 flex items-center justify-center bg-black/25 group-hover:bg-black/35 transition-colors">
                          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#D6A84B] text-[#101D35] shadow-md">
                            <Play className="h-5 w-5 fill-current ml-0.5" />
                          </span>
                        </div>
                      )}
                      {item.isFeatured && (
                        <span className="absolute top-2 left-2 inline-flex items-center gap-1 rounded-full bg-[#101D35]/90 px-2.5 py-0.5 text-[11px] font-semibold text-[#D6A84B]">
                          <Star className="h-3 w-3 fill-current" /> {dict.gallery.tabFeatured}
                        </span>
                      )}
                    </div>

                    <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <Badge tone="navy">
                            {pickLocalizedField(item.category || {}, 'name', locale) ||
                              item.category?.slug}
                          </Badge>
                          {item.eventDate && (
                            <span className="inline-flex items-center gap-1 text-[11px] text-[#475569]">
                              <Calendar className="h-3 w-3" />
                              {new Date(item.eventDate).toLocaleDateString('en-IN', {
                                timeZone: 'Asia/Kolkata',
                              })}
                            </span>
                          )}
                        </div>
                        <h2 className="mt-2 text-sm font-bold text-[#101D35] line-clamp-2">
                          {titleText}
                        </h2>
                        {descText && (
                          <p className="mt-1 text-xs text-[#475569] line-clamp-2">{descText}</p>
                        )}
                      </div>
                    </div>
                  </button>
                </Card>
              );
            })}
          </div>

          {mediaData?.meta && (
            <Pagination
              page={mediaData.meta.page}
              totalPages={mediaData.meta.totalPages}
              onPageChange={setPage}
            />
          )}
        </>
      )}

      {/* Photo Lightbox */}
      {lightboxIdx !== null && imageItems[lightboxIdx] && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxIdx(null)}
        >
          <button
            type="button"
            onClick={() => setLightboxIdx(null)}
            aria-label="Close"
            className="absolute top-4 right-4 h-10 w-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
          {imageItems.length > 1 && (
            <>
              <button
                type="button"
                aria-label="Previous"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx((lightboxIdx - 1 + imageItems.length) % imageItems.length);
                }}
                className="absolute left-3 h-10 w-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button
                type="button"
                aria-label="Next"
                onClick={(e) => {
                  e.stopPropagation();
                  setLightboxIdx((lightboxIdx + 1) % imageItems.length);
                }}
                className="absolute right-3 h-10 w-10 rounded-full bg-white/15 text-white flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          )}
          <div className="max-w-4xl w-full space-y-3" onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={imageItems[lightboxIdx].mediaUrl}
              alt={pickLocalizedField(imageItems[lightboxIdx], 'title', locale)}
              className="w-full max-h-[75vh] object-contain rounded-xl bg-black"
            />
            <div className="text-center text-white">
              <div className="font-bold text-base">
                {pickLocalizedField(imageItems[lightboxIdx], 'title', locale)}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Video Player Modal */}
      {videoModalItem && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setVideoModalItem(null)}
        >
          <div
            className="w-full max-w-4xl rounded-2xl bg-[#101D35] border border-[#D6A84B]/40 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 text-white">
              <h2 className="font-bold text-sm sm:text-base truncate">
                {pickLocalizedField(videoModalItem, 'title', locale)}
              </h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setVideoModalItem(null)}
                className="h-8 w-8 rounded-full bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              {videoModalItem.embedUrl ? (
                <iframe
                  src={videoModalItem.embedUrl}
                  title={pickLocalizedField(videoModalItem, 'title', locale)}
                  className="h-full w-full"
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              ) : (
                <video src={videoModalItem.mediaUrl} controls autoPlay className="h-full w-full" />
              )}
            </div>
            <div className="p-4 bg-white space-y-3">
              {videoModalItem.watchUrl && (
                <a
                  href={videoModalItem.watchUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1A5C46] hover:underline"
                >
                  Open Source Media <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              {relatedVideos.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2 border-t border-[#efeae0]">
                  {relatedVideos.slice(0, 3).map((rv) => (
                    <button
                      key={rv.id}
                      type="button"
                      onClick={() => setVideoModalItem(rv)}
                      className="text-left rounded-lg border border-[#e5dfd0] p-2 hover:border-[#D6A84B] text-xs font-semibold text-[#101D35] truncate cursor-pointer"
                    >
                      {pickLocalizedField(rv, 'title', locale)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function GalleryPage() {
  return (
    <Suspense fallback={<div className="mx-auto max-w-7xl px-4 py-10"><GallerySkeleton count={8} /></div>}>
      <CommunityMediaAndGalleryContent />
    </Suspense>
  );
}
