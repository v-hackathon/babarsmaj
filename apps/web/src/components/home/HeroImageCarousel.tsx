'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { SupportedLocale } from '@babar/config';
import { pickLocalizedField } from '@/lib/i18n';
import { LazyImage } from '@/components/loading';
import { CommunityVisualFrame } from '@/components/media/CommunityVisualFrame';
import { HomepageGalleryItem, HomepagePayload } from './HomepageTypes';

export interface HeroSlide {
  id: string;
  imageUrl: string;
  alt: string;
  badge: string;
  title: string;
  dateLabel?: string;
  href: string;
}

export function HeroImageCarousel({
  banners,
  cmsHeroUrl,
  photos,
  locale,
  fallbackCaption,
}: {
  banners?: HomepagePayload['banners'];
  cmsHeroUrl?: string;
  photos: HomepageGalleryItem[];
  locale: SupportedLocale;
  fallbackCaption: string;
}) {
  const slides: HeroSlide[] = [];
  const seenUrls = new Set<string>();

  if (banners && banners.length > 0) {
    for (const b of banners) {
      const url = (b.imageUrl || '').trim();
      if (url && !seenUrls.has(url)) {
        seenUrls.add(url);
        slides.push({
          id: `banner-${b.id}`,
          imageUrl: url,
          alt: pickLocalizedField(b, 'title', locale),
          badge: pickLocalizedField(b, 'subtitle', locale) || 'Official Samaj Highlight',
          title: pickLocalizedField(b, 'title', locale),
          href: b.ctaUrl || '/gallery',
        });
      }
    }
  }

  if (cmsHeroUrl && cmsHeroUrl.trim() && !seenUrls.has(cmsHeroUrl.trim())) {
    const clean = cmsHeroUrl.trim();
    seenUrls.add(clean);
    slides.push({
      id: 'cms-hero',
      imageUrl: clean,
      alt: fallbackCaption,
      badge: 'Babar Samaj Showcase',
      title: fallbackCaption,
      href: '/gallery',
    });
  }

  for (const p of photos) {
    const url = (p.thumbnailUrl || p.mediaUrl || '').trim();
    if (!url || seenUrls.has(url)) continue;
    seenUrls.add(url);
    const title = pickLocalizedField(p, 'title', locale);
    const catName = p.category
      ? locale === 'gu'
        ? p.category.nameGu
        : locale === 'hi'
          ? p.category.nameHi
          : p.category.nameEn
      : 'Featured Moment';
    slides.push({
      id: `photo-${p.id}`,
      imageUrl: url,
      alt: title,
      badge: catName,
      title,
      dateLabel: p.eventDate
        ? new Date(p.eventDate).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' })
        : undefined,
      href: '/gallery',
    });
    if (slides.length >= 6) break;
  }

  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (slides.length <= 1 || paused) return;
    const timer = setInterval(() => {
      setIndex((cur) => (cur + 1) % slides.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [slides.length, paused]);

  if (slides.length === 0) {
    return (
      <div className="space-y-3">
        <CommunityVisualFrame
          alt={fallbackCaption}
          category="gathering"
          caption={fallbackCaption}
          aspectClass="aspect-[16/10]"
          priority
        />
        <div className="grid grid-cols-2 gap-3">
          <CommunityVisualFrame
            alt="Annual Students Convention & Awards"
            category="convention"
            aspectClass="aspect-[16/10]"
          />
          <CommunityVisualFrame
            alt="Gujarati Cultural Gathering"
            category="culture"
            aspectClass="aspect-[16/10]"
          />
        </div>
      </div>
    );
  }

  const active = slides[index % slides.length];
  const secondaryThumbs = slides.filter((_, i) => i !== index % slides.length).slice(0, 2);

  return (
    <div
      className="space-y-3"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
    >
      <div className="group relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-white/15 bg-[#101E38]">
        <Link href={active.href} className="block h-full w-full">
          <LazyImage
            priority={index === 0}
            sizes="(max-width: 1024px) 100vw, 560px"
            src={active.imageUrl}
            alt={active.alt}
            aspectClass="aspect-[16/10]"
            className="group-hover:scale-105 transition-transform duration-500"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#101E38]/92 via-[#101E38]/20 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-4 flex items-end justify-between gap-3">
            <div className="min-w-0">
              <span className="inline-block rounded bg-[#D6AD4B] px-2 py-0.5 text-[10px] font-bold text-[#101E38] uppercase">
                {active.badge}
              </span>
              <div className="mt-1 text-sm sm:text-base font-bold text-white truncate">
                {active.title}
              </div>
            </div>
            {active.dateLabel && (
              <span suppressHydrationWarning className="text-[11px] font-medium text-[#F6CA6E] shrink-0">
                {active.dateLabel}
              </span>
            )}
          </div>
        </Link>

        {slides.length > 1 && (
          <>
            <button
              type="button"
              aria-label="Previous slide"
              onClick={() => setIndex((cur) => (cur - 1 + slides.length) % slides.length)}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-[#101E38]/80 text-white border border-white/25 hover:bg-[#D6AD4B] hover:text-[#101E38] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              aria-label="Next slide"
              onClick={() => setIndex((cur) => (cur + 1) % slides.length)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 h-8 w-8 rounded-full bg-[#101E38]/80 text-white border border-white/25 hover:bg-[#D6AD4B] hover:text-[#101E38] flex items-center justify-center transition-colors cursor-pointer"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <div className="absolute top-3 right-3 flex items-center gap-1.5 rounded-full bg-[#101E38]/75 px-2.5 py-1 border border-white/15">
              {slides.map((s, i) => (
                <button
                  key={s.id}
                  type="button"
                  aria-label={`Slide ${i + 1}`}
                  onClick={() => setIndex(i)}
                  className={`h-2 rounded-full transition-all cursor-pointer ${
                    i === index % slides.length ? 'w-5 bg-[#D6AD4B]' : 'w-2 bg-white/50 hover:bg-white'
                  }`}
                />
              ))}
            </div>
          </>
        )}
      </div>

      {secondaryThumbs.length > 0 && (
        <div className="grid grid-cols-2 gap-3">
          {secondaryThumbs.map((item) => (
            <Link
              key={item.id}
              href={item.href}
              className="group relative aspect-[16/10] overflow-hidden rounded-xl border border-white/15 bg-[#101E38]"
            >
              <LazyImage
                sizes="(max-width: 1024px) 50vw, 280px"
                src={item.imageUrl}
                alt={item.alt}
                aspectClass="aspect-[16/10]"
                className="group-hover:scale-105 transition-transform duration-500"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#101E38]/88 via-transparent to-transparent" />
              <span className="absolute inset-x-2.5 bottom-2 text-xs font-semibold text-white truncate">
                {item.title}
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
