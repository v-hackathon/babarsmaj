'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Images,
  Play,
  Radio,
  Star,
  X,
} from 'lucide-react';
import { MediaKind } from '@babar/shared-types';
import { Dictionary, pickLocalizedField } from '@/lib/i18n';
import { SupportedLocale } from '@babar/config';
import { Badge, Button, Card } from '@/components/ui/primitives';
import { GallerySkeleton, LazyImage } from '@/components/loading';
import { HomepageGalleryItem } from './HomepageTypes';

export function HomeGalleryShowcase({
  items,
  categories,
  activeLiveTitle,
  isLoading,
  locale,
  dict,
}: {
  items: HomepageGalleryItem[];
  categories: Array<{
    id: string;
    slug: string;
    nameEn: string;
    nameGu: string;
    nameHi: string;
  }>;
  activeLiveTitle?: string | null;
  isLoading: boolean;
  locale: SupportedLocale;
  dict: Dictionary;
}) {
  const [selectedSlug, setSelectedSlug] = useState<string>('all');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [videoItem, setVideoItem] = useState<HomepageGalleryItem | null>(null);

  const availableCategories = useMemo(() => {
    const usedSlugs = new Set(items.map((m) => m.category?.slug).filter(Boolean));
    return categories.filter((c) => usedSlugs.has(c.slug));
  }, [items, categories]);

  const filtered = useMemo(() => {
    if (selectedSlug === 'all') return items;
    return items.filter((m) => m.category?.slug === selectedSlug);
  }, [items, selectedSlug]);

  const imageList = useMemo(
    () => filtered.filter((m) => m.mediaKind === MediaKind.IMAGE),
    [filtered],
  );

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      if (e.key === 'ArrowRight' && imageList.length > 0) {
        setLightboxIdx((i) => (i !== null ? (i + 1) % imageList.length : null));
      }
      if (e.key === 'ArrowLeft' && imageList.length > 0) {
        setLightboxIdx((i) =>
          i !== null ? (i - 1 + imageList.length) % imageList.length : null,
        );
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, imageList.length]);

  useEffect(() => {
    if (!videoItem) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setVideoItem(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [videoItem]);

  return (
    <section className="mx-auto max-w-7xl px-4 py-14 sm:py-16">
      <div className="flex flex-wrap items-end justify-between gap-4 mb-6">
        <div>
          <span className="text-xs font-bold uppercase tracking-[0.18em] text-[#237A5B]">
            {dict.nav.gallery}
          </span>
          <h2 className="mt-1 text-2xl sm:text-3xl font-bold text-[#111D35]">
            {dict.home.galleryTitle}
          </h2>
          <p className="mt-1 text-sm text-[#475569] max-w-2xl">
            {dict.home.gallerySubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {activeLiveTitle && (
            <Link href="/live">
              <Button variant="danger" size="sm">
                <Radio className="h-3.5 w-3.5 animate-pulse" />
                {dict.gallery.liveNow}: {activeLiveTitle}
              </Button>
            </Link>
          )}
          <Link href="/gallery">
            <Button variant="outline" size="sm">
              {dict.hero.ctaGallery} <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>
      </div>

      {/* Category Filter Pills (shown when real categories have published items) */}
      {availableCategories.length > 1 && (
        <div className="flex gap-2 overflow-x-auto pb-3 mb-5">
          <button
            type="button"
            onClick={() => setSelectedSlug('all')}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
              selectedSlug === 'all'
                ? 'bg-[#111D35] text-white border-[#111D35]'
                : 'bg-white text-[#17243A] border-[#d6cfc0] hover:border-[#111D35]'
            }`}
          >
            {dict.gallery.tabAll}
          </button>
          {availableCategories.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setSelectedSlug(c.slug)}
              className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold border transition-colors cursor-pointer ${
                selectedSlug === c.slug
                  ? 'bg-[#111D35] text-white border-[#111D35]'
                  : 'bg-white text-[#17243A] border-[#d6cfc0] hover:border-[#111D35]'
              }`}
            >
              {pickLocalizedField(c, 'name', locale)}
            </button>
          ))}
        </div>
      )}

      {isLoading ? (
        <GallerySkeleton count={6} />
      ) : filtered.length === 0 ? (
        <Card className="p-8 text-center space-y-3 bg-white border-dashed border-[#d6cfc0]">
          <Images className="mx-auto h-9 w-9 text-[#D6AA48]" />
          <h3 className="text-base font-bold text-[#111D35]">
            {dict.gallery.emptyTitle}
          </h3>
          <p className="text-sm text-[#475569] max-w-lg mx-auto">
            {dict.gallery.emptyDesc}
          </p>
          <div className="pt-1">
            <Link href="/gallery">
              <Button variant="gold" size="sm">
                {dict.hero.ctaGallery}
              </Button>
            </Link>
          </div>
        </Card>
      ) : (
        <div
          className={`grid grid-cols-1 sm:grid-cols-2 ${
            filtered.length >= 3 ? 'lg:grid-cols-4 auto-rows-[210px]' : 'lg:grid-cols-2 auto-rows-[240px]'
          } gap-4`}
        >
          {filtered.slice(0, 7).map((item, idx) => {
            const isHeroTile = filtered.length >= 3 && idx === 0;
            const isVideo = item.mediaKind !== MediaKind.IMAGE;
            const imgIndex = imageList.findIndex((x) => x.id === item.id);
            const titleText = pickLocalizedField(item, 'title', locale);
            const catText = item.category
              ? pickLocalizedField(item.category, 'name', locale)
              : '';

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (isVideo) setVideoItem(item);
                  else if (imgIndex >= 0) setLightboxIdx(imgIndex);
                }}
                className={`group relative overflow-hidden rounded-2xl border border-[#e5dfd0] bg-[#111D35] text-white text-left cursor-pointer shadow-xs hover:border-[#D6AA48] transition-all ${
                  isHeroTile ? 'sm:col-span-2 sm:row-span-2' : ''
                }`}
              >
                {item.thumbnailUrl ? (
                  <LazyImage
                    priority={false}
                    sizes={isHeroTile ? '(max-width: 768px) 100vw, 600px' : '(max-width: 768px) 100vw, 320px'}
                    src={item.thumbnailUrl}
                    alt={titleText}
                    aspectClass="h-full w-full"
                    containerClassName="absolute inset-0"
                    className="group-hover:scale-105 transition-transform duration-500"
                  />
                ) : (
                  <div className="absolute inset-0 flex items-center justify-center bg-[#18294A] text-[#D6AA48]">
                    <Play className="h-10 w-10" />
                  </div>
                )}

                <div className="absolute inset-0 bg-gradient-to-t from-[#111D35]/90 via-[#111D35]/20 to-transparent" />

                {isVideo && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#D6AA48] text-[#111D35] shadow-lg group-hover:scale-105 transition-transform">
                      <Play className="h-5 w-5 fill-current ml-0.5" />
                    </span>
                  </div>
                )}

                {item.isFeatured && (
                  <span className="absolute top-3 left-3 inline-flex items-center gap-1 rounded-full bg-[#111D35]/90 border border-[#D6AA48]/50 px-2.5 py-0.5 text-[10px] font-semibold text-[#D6AA48]">
                    <Star className="h-3 w-3 fill-current" /> Featured
                  </span>
                )}

                <div className="absolute inset-x-0 bottom-0 p-4">
                  {catText && (
                    <span className="inline-block rounded-md bg-white/15 backdrop-blur-xs px-2 py-0.5 text-[10px] font-semibold text-[#D6AA48] mb-1.5">
                      {catText}
                    </span>
                  )}
                  <h3
                    className={`font-bold text-white line-clamp-2 ${
                      isHeroTile ? 'text-base sm:text-xl' : 'text-sm'
                    }`}
                  >
                    {titleText}
                  </h3>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Lightbox Modal */}
      {lightboxIdx !== null && imageList[lightboxIdx] && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setLightboxIdx(null)}
        >
          <div
            className="relative max-w-4xl w-full space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between text-white">
              <div>
                <h3 className="font-bold text-base sm:text-lg">
                  {pickLocalizedField(imageList[lightboxIdx], 'title', locale)}
                </h3>
                {imageList[lightboxIdx].eventDate && (
                  <p className="text-xs text-slate-300">
                    {new Date(imageList[lightboxIdx].eventDate as string).toLocaleDateString()}
                  </p>
                )}
              </div>
              <button
                type="button"
                aria-label="Close lightbox"
                onClick={() => setLightboxIdx(null)}
                className="p-2 rounded-full bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="relative rounded-2xl overflow-hidden bg-black flex items-center justify-center max-h-[75vh]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={(imageList[lightboxIdx].mediaUrl || imageList[lightboxIdx].thumbnailUrl) as string}
                alt={pickLocalizedField(imageList[lightboxIdx], 'title', locale)}
                className="max-h-[75vh] w-auto object-contain"
              />
              {imageList.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Previous image"
                    onClick={() =>
                      setLightboxIdx((lightboxIdx - 1 + imageList.length) % imageList.length)
                    }
                    className="absolute left-3 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next image"
                    onClick={() => setLightboxIdx((lightboxIdx + 1) % imageList.length)}
                    className="absolute right-3 p-2 rounded-full bg-black/60 text-white hover:bg-black/80 cursor-pointer"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Video Player Modal */}
      {videoItem && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4"
          onClick={() => setVideoItem(null)}
        >
          <Card
            className="w-full max-w-3xl overflow-hidden bg-[#111D35] border-[#D6AA48]/50 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-4 py-3 flex items-center justify-between border-b border-white/10">
              <span className="font-bold text-sm truncate">
                {pickLocalizedField(videoItem, 'title', locale)}
              </span>
              <button
                type="button"
                aria-label="Close video"
                onClick={() => setVideoItem(null)}
                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="aspect-video w-full bg-black">
              {videoItem.embedUrl ? (
                <iframe
                  src={videoItem.embedUrl}
                  title={pickLocalizedField(videoItem, 'title', locale)}
                  className="h-full w-full"
                  allow="autoplay; encrypted-media; picture-in-picture"
                  allowFullScreen
                />
              ) : videoItem.mediaUrl ? (
                <video src={videoItem.mediaUrl} controls autoPlay className="h-full w-full" />
              ) : null}
            </div>
            <div className="p-3 bg-[#111D35] flex justify-end">
              <Badge tone="gold">{dict.gallery.tabVideos}</Badge>
            </div>
          </Card>
        </div>
      )}
    </section>
  );
}
