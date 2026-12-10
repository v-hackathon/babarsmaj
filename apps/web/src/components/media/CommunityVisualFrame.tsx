'use client';

import React from 'react';
import {
  Award,
  BookOpen,
  Building2,
  Droplets,
  GraduationCap,
  Heart,
  HeartHandshake,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react';
import { cn } from '@/components/ui/primitives';
import { LazyImage } from '@/components/loading';

export type CommunityVisualCategory =
  | 'gathering'
  | 'culture'
  | 'convention'
  | 'leadership'
  | 'awards'
  | 'scholarship'
  | 'matrimonial'
  | 'blood'
  | 'welfare'
  | 'education';

const CATEGORY_META: Record<
  CommunityVisualCategory,
  {
    label: string;
    subtitle: string;
    accentHex: string;
    Icon: React.ComponentType<{ className?: string }>;
  }
> = {
  gathering: {
    label: 'Babar Samaj Gathering',
    subtitle: 'Connecting families across cities with unity and pride',
    accentHex: '#D6AD4B',
    Icon: Users,
  },
  culture: {
    label: 'Gujarati Cultural Heritage',
    subtitle: 'Preserving community traditions, festivals, and shared values',
    accentHex: '#D6AD4B',
    Icon: Sparkles,
  },
  convention: {
    label: "Students' Convention",
    subtitle: 'Youth guidance, merit honors, and leadership workshops',
    accentHex: '#23785B',
    Icon: GraduationCap,
  },
  leadership: {
    label: 'Samaj Leadership & Chapters',
    subtitle: 'Accountable office bearers & city committees across India',
    accentHex: '#D6AD4B',
    Icon: Building2,
  },
  awards: {
    label: 'Academic Merit & Awards',
    subtitle: 'Recognizing top scholars, achievers, and community role models',
    accentHex: '#D6AD4B',
    Icon: Award,
  },
  scholarship: {
    label: 'Scholarship Distribution',
    subtitle: 'Confidential education grants supporting deserving students',
    accentHex: '#23785B',
    Icon: Award,
  },
  matrimonial: {
    label: 'Verified Family Matrimonial',
    subtitle: 'Dignified family introductions with privacy safeguards',
    accentHex: '#D6AD4B',
    Icon: Heart,
  },
  blood: {
    label: 'Emergency Blood Donor Seva',
    subtitle: 'Consent-based rapid blood support network across chapters',
    accentHex: '#EF4444',
    Icon: Droplets,
  },
  welfare: {
    label: 'Social Welfare & Medical Aid',
    subtitle: 'Confidential committee-reviewed support for families & elders',
    accentHex: '#23785B',
    Icon: HeartHandshake,
  },
  education: {
    label: 'Education & Career Mentorship',
    subtitle: 'Structured academic planning, jobs, and mentor guidance',
    accentHex: '#23785B',
    Icon: BookOpen,
  },
};

/**
 * Displays an authentic CMS/Gallery photograph with AVIF/WebP optimization,
 * or renders a clean Indian Samaj cultural SVG-patterned architectural placeholder
 * when real community photographs are not yet uploaded in the CMS.
 */
export function CommunityVisualFrame({
  imageUrl,
  alt,
  category = 'gathering',
  caption,
  aspectClass = 'aspect-[16/10]',
  priority = false,
  className,
}: {
  imageUrl?: string | null;
  alt: string;
  category?: CommunityVisualCategory;
  caption?: string;
  aspectClass?: string;
  priority?: boolean;
  className?: string;
}) {
  const meta = CATEGORY_META[category] || CATEGORY_META.gathering;
  const Icon = meta.Icon;
  const hasRealPhoto = Boolean(imageUrl && imageUrl.trim().length > 0);

  if (hasRealPhoto) {
    return (
      <div
        className={cn(
          'relative overflow-hidden rounded-xl border border-white/15 bg-[#101E38]',
          aspectClass,
          className,
        )}
      >
        <LazyImage
          src={imageUrl!}
          alt={alt}
          priority={priority}
          aspectClass={aspectClass}
          className="h-full w-full object-cover"
        />
        {caption ? (
          <>
            <div className="absolute inset-0 bg-gradient-to-t from-[#101E38]/90 via-[#101E38]/20 to-transparent pointer-events-none" />
            <div className="absolute inset-x-0 bottom-0 p-3.5 text-white">
              <div className="text-xs font-semibold text-white line-clamp-1">{caption}</div>
            </div>
          </>
        ) : null}
      </div>
    );
  }

  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-xl border border-[#D6AD4B]/40 bg-[#101E38] text-white p-5 flex flex-col justify-between',
        aspectClass,
        className,
      )}
      role="img"
      aria-label={alt}
    >
      {/* Subtle Traditional Gujarati Toran / Mandap geometric motif in background */}
      <svg
        aria-hidden="true"
        className="absolute inset-0 h-full w-full opacity-[0.12] pointer-events-none"
        viewBox="0 0 400 240"
        preserveAspectRatio="none"
      >
        <defs>
          <pattern id={`toran-${category}`} width="48" height="48" patternUnits="userSpaceOnUse">
            <path d="M24 4 L44 24 L24 44 L4 24 Z" fill="none" stroke="#D6AD4B" strokeWidth="1" />
            <circle cx="24" cy="24" r="3.5" fill="#D6AD4B" />
          </pattern>
        </defs>
        <rect width="400" height="240" fill={`url(#toran-${category})`} />
        <path
          d="M0 0 Q 100 32 200 0 Q 300 32 400 0"
          fill="none"
          stroke="#D6AD4B"
          strokeWidth="2"
        />
      </svg>

      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#172744] border border-[#D6AD4B]/50 px-2.5 py-1 text-[11px] font-semibold text-[#F6CA6E]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#D6AD4B]" aria-hidden="true" />
          Babar Samaj Official
        </span>
        <div className="h-9 w-9 rounded-lg bg-[#172744] border border-[#D6AD4B]/40 flex items-center justify-center">
          <Icon className="h-4 w-4 text-[#D6AD4B]" aria-hidden="true" />
        </div>
      </div>

      <div className="relative z-10 space-y-1 pt-4">
        <div className="text-sm sm:text-base font-bold text-white leading-snug">
          {caption || meta.label}
        </div>
        <p className="text-xs text-slate-200 leading-relaxed line-clamp-2">{meta.subtitle}</p>
      </div>
    </div>
  );
}
